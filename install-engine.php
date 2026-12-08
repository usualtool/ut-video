<?php

error_reporting(E_ALL);
ini_set('display_errors', '1');

if (PHP_SAPI !== 'cli') {
    exit("[ut-video] install-engine.php must run in CLI\n");
}

$pkgRoot = __DIR__;
$utRoot = defined('UTF_ROOT') ? UTF_ROOT : dirname($pkgRoot, 3);
$tmpDir = rtrim($utRoot, '/\\') . DIRECTORY_SEPARATOR . 'runtime';
$targetRoot = $tmpDir . DIRECTORY_SEPARATOR . 'ut-video';
$engineTarget = $targetRoot . DIRECTORY_SEPARATOR . 'engine';

echo "[ut-video] package: {$pkgRoot}\n";
echo "[ut-video] target: {$targetRoot}\n";

if (!is_dir($tmpDir) && !mkdir($tmpDir, 0755, true) && !is_dir($tmpDir)) {
    exit("[ut-video] FAILED: cannot create runtime dir\n");
}

function utv_node_version(): ?string
{
    $out = shell_exec('node -v 2>&1');
    if (!is_string($out) || !preg_match('/^v(\d+)\.(\d+)\.(\d+)/', trim($out), $m)) {
        return null;
    }
    return "{$m[1]}.{$m[2]}.{$m[3]}";
}

function utv_version_gte(string $a, string $b): bool
{
    return version_compare($a, $b, '>=');
}

function utv_copy_dir(string $src, string $dst): void
{
    if (!is_dir($dst)) {
        mkdir($dst, 0755, true);
    }
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($src, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::LEAVES_ONLY
    );
    foreach ($it as $item) {
        $rel = str_replace('\\', '/', substr($item->getPathname(), strlen($src) + 1));
        // 保护本机配置：目标已存在 config.json 时跳过覆盖（chrome/ffmpeg/ffprobe/publicDir 等自定义键不丢失）
        if ($rel === 'config.json' && is_file($dst . DIRECTORY_SEPARATOR . 'config.json')) {
            continue;
        }
        // 跳过生成的体积目录：node_modules 由 npm 安装、output 为渲染产物
        if (strpos($rel, 'node_modules') === 0 || strpos($rel, 'output') === 0) {
            continue;
        }
        $to = $dst . DIRECTORY_SEPARATOR . $rel;
        if (!is_dir(dirname($to))) {
            mkdir(dirname($to), 0755, true);
        }
        copy($item->getPathname(), $to);
    }
}

function utv_read_config(string $engineDir): array
{
    $file = $engineDir . DIRECTORY_SEPARATOR . 'config.json';
    $data = is_file($file) ? json_decode((string)file_get_contents($file), true) : [];
    return is_array($data) ? $data : [];
}

function utv_write_config(string $engineDir, array $config): void
{
    file_put_contents(
        $engineDir . DIRECTORY_SEPARATOR . 'config.json',
        json_encode($config, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
    );
}

function utv_scan_chrome(): ?string
{
    $candidates = [];
    $env = getenv('UT_VIDEO_CHROME');
    if ($env) {
        $candidates[] = $env;
    }
    if (DIRECTORY_SEPARATOR === '\\') {
        $localAppData = getenv('LOCALAPPDATA') ?: 'C:\\Users\\' . get_current_user() . '\\AppData\\Local';
        $candidates[] = $localAppData . '\\Google\\Chrome\\Application\\chrome.exe';
        $candidates[] = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
        $candidates[] = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
        $candidates[] = 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
    } else {
        foreach (['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'] as $bin) {
            $p = shell_exec('which ' . $bin . ' 2>/dev/null');
            if (is_string($p) && trim($p) !== '') {
                $candidates[] = trim($p);
            }
        }
    }
    foreach ($candidates as $c) {
        if ($c && is_file($c)) {
            return $c;
        }
    }
    return null;
}

function utv_download(string $url, string $to, int $timeout = 600): bool
{
    $ctx = stream_context_create(['http' => ['timeout' => $timeout, 'follow_location' => 1]]);
    $in = @fopen($url, 'rb', false, $ctx);
    if (!$in) {
        return false;
    }
    $out = @fopen($to, 'wb');
    if (!$out) {
        fclose($in);
        return false;
    }
    while (!feof($in)) {
        fwrite($out, (string)fread($in, 1024 * 512));
    }
    fclose($in);
    fclose($out);
    return filesize($to) > 1024 * 1024;
}

function utv_ensure_chrome(string $engineDir): ?string
{
    $config = utv_read_config($engineDir);
    if (!empty($config['chrome']) && is_file($config['chrome'])) {
        echo "[ut-video] browser (config): {$config['chrome']}\n";
        return $config['chrome'];
    }
    $found = utv_scan_chrome();
    if ($found) {
        $config['chrome'] = $found;
        utv_write_config($engineDir, $config);
        echo "[ut-video] browser (system): {$found}\n";
        return $found;
    }
    echo "[ut-video] no system browser, downloading chrome-headless-shell ...\n";
    $platform = DIRECTORY_SEPARATOR === '\\' ? 'win64' : 'linux64';
    $mirror = 'https://cdn.npmmirror.com/binaries/chrome-for-testing';
    $official = 'https://storage.googleapis.com/chrome-for-testing-public';
    $index = null;
    foreach ([$mirror, $official] as $base) {
        $raw = @file_get_contents($base . '/known-good-versions-with-downloads.json', false, stream_context_create(['http' => ['timeout' => 60]]));
        if (is_string($raw) && strlen($raw) > 1000) {
            $index = json_decode($raw, true);
            if (!empty($index['versions'])) {
                echo "[ut-video] index source: {$base}\n";
                break;
            }
            $index = null;
        }
    }
    if (!$index) {
        echo "[ut-video] WARN: cannot fetch browser index, set config.json chrome manually\n";
        return null;
    }
    $picked = null;
    foreach (array_reverse($index['versions']) as $v) {
        if (empty($v['downloads']['chrome-headless-shell'])) {
            continue;
        }
        foreach ($v['downloads']['chrome-headless-shell'] as $d) {
            if ($d['platform'] === $platform) {
                $picked = ['version' => $v['version'], 'url' => $d['url']];
                break 2;
            }
        }
    }
    if (!$picked) {
        echo "[ut-video] WARN: no chrome-headless-shell build for {$platform}\n";
        return null;
    }
    $zipPath = $engineDir . DIRECTORY_SEPARATOR . 'tools' . DIRECTORY_SEPARATOR . 'chs-' . $picked['version'] . '.zip';
    if (!is_dir(dirname($zipPath))) {
        mkdir(dirname($zipPath), 0755, true);
    }
    $srcUrl = str_replace('https://storage.googleapis.com/chrome-for-testing-public', $mirror, $picked['url']);
    echo "[ut-video] downloading {$picked['version']} ...\n";
    if (!utv_download($srcUrl, $zipPath) && !utv_download($picked['url'], $zipPath)) {
        echo "[ut-video] WARN: download failed\n";
        return null;
    }
    $zip = new ZipArchive();
    if ($zip->open($zipPath) !== true) {
        echo "[ut-video] WARN: cannot open zip\n";
        return null;
    }
    $extractTo = dirname($zipPath) . DIRECTORY_SEPARATOR . 'chrome-headless-shell-' . $picked['version'];
    $zip->extractTo($extractTo);
    $zip->close();
    unlink($zipPath);
    $bin = DIRECTORY_SEPARATOR === '\\' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
    $found = $extractTo . DIRECTORY_SEPARATOR . 'chrome-headless-shell-' . $platform . DIRECTORY_SEPARATOR . $bin;
    if (!is_file($found)) {
        echo "[ut-video] WARN: extracted binary missing\n";
        return null;
    }
    if (DIRECTORY_SEPARATOR !== '\\') {
        chmod($found, 0700);
    }
    $config['chrome'] = $found;
    utv_write_config($engineDir, $config);
    echo "[ut-video] browser (downloaded): {$found}\n";
    return $found;
}

$nodeVer = utv_node_version();
if ($nodeVer === null) {
    echo "[ut-video] WARN: node.js not found, engine not installed. Install node >= 18 then re-run: php install-engine.php\n";
    exit(0);
}
if (!utv_version_gte($nodeVer, '18.0.0')) {
    echo "[ut-video] WARN: node {$nodeVer} < 18, engine not installed.\n";
    exit(0);
}
echo "[ut-video] node {$nodeVer} ok\n";

if (!is_dir($engineTarget)) {
    mkdir($engineTarget, 0755, true);
}
utv_copy_dir($pkgRoot . DIRECTORY_SEPARATOR . 'engine', $engineTarget);
echo "[ut-video] engine copied\n";

// node_modules 已就绪则跳过 npm 安装（幂等，避免 composer 每次操作都重装）
$depsReady = is_dir($engineTarget . DIRECTORY_SEPARATOR . 'node_modules' . DIRECTORY_SEPARATOR . '@motion-canvas' . DIRECTORY_SEPARATOR . 'core');
if ($depsReady) {
    echo "[ut-video] npm deps ok (cached)\n";
} else {
    $hasLock = is_file($engineTarget . DIRECTORY_SEPARATOR . 'package-lock.json');
    $registry = 'https://registry.npmmirror.com';
    $cmd1 = "cd " . escapeshellarg($engineTarget) . " && npm " . ($hasLock ? 'ci' : 'install') . " --registry={$registry} 2>&1";
    echo "[ut-video] npm deps installing ...\n";
    $out1 = shell_exec($cmd1);
    if ($out1 === null || preg_match('/npm error/i', (string)$out1)) {
        echo "[ut-video] primary install failed, retrying with npm install ...\n";
        if ($hasLock) {
            @unlink($engineTarget . DIRECTORY_SEPARATOR . 'package-lock.json');
        }
        $out2 = shell_exec("cd " . escapeshellarg($engineTarget) . " && npm install --registry={$registry} 2>&1");
        if ($out2 === null || preg_match('/npm error/i', (string)$out2)) {
            echo "[ut-video] WARN: npm install failed, engine not ready. Re-run: php install-engine.php\n";
            exit(0);
        }
    }
    echo "[ut-video] npm deps ok\n";
}

utv_ensure_chrome($engineTarget);

// 探测 ffmpeg/ffprobe：PATH（where/which）→ 常见安装位置，找到即写入 config.json，保证配音时长探测与混流可用
function utv_scan_binary(string $name): ?string
{
    $isWin = DIRECTORY_SEPARATOR === '\\';
    $cmd = $isWin ? "where {$name} 2>NUL" : "which {$name} 2>/dev/null";
    $out = @shell_exec($cmd);
    if (is_string($out) && $out !== '') {
        foreach (array_filter(array_map('trim', explode("\n", str_replace("\r", '', $out)))) as $line) {
            if ($line !== '' && is_file($line)) {
                return $line;
            }
        }
    }
    $candidates = $isWin
        ? ['C:\\ffmpeg\\bin\\' . $name . '.exe', 'C:\\Program Files\\ffmpeg\\bin\\' . $name . '.exe']
        : ['/usr/local/bin/' . $name, '/usr/bin/' . $name, '/snap/bin/' . $name];
    foreach ($candidates as $cand) {
        if (is_file($cand)) {
            return $cand;
        }
    }
    return null;
}

$config = utv_read_config($engineTarget);
if (empty($config['ffmpeg']) || empty($config['ffprobe'])) {
    $ff = utv_scan_binary('ffmpeg');
    $fp = utv_scan_binary('ffprobe');
    if ($ff !== null && $fp !== null) {
        $config['ffmpeg'] = $ff;
        $config['ffprobe'] = $fp;
        echo "[ut-video] ffmpeg: {$ff}\n";
        echo "[ut-video] ffprobe: {$fp}\n";
    } else {
        echo "[ut-video] WARN: ffmpeg/ffprobe not found in PATH; narration sync/mix will fail. Set 'ffmpeg'/'ffprobe' in engine config.json\n";
    }
}
$config['nodeVersion'] = $nodeVer;
$config['installedAt'] = date('c');
utv_write_config($engineTarget, $config);

echo "[ut-video] DONE. Call from PHP: \\UsualTool\\Video\\Video::render('vertical-cards', \$props)\n";
