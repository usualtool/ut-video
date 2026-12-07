<?php
namespace UsualTool\Video;
class Video{
    public static function root(): string{
        if (defined('UTF_ROOT')) {
            return UTF_ROOT;
        }
        return dirname(__DIR__, 4);
    }
    public static function engineDir(): string{
        return self::root() . DIRECTORY_SEPARATOR . 'runtime' . DIRECTORY_SEPARATOR . 'ut-video' . DIRECTORY_SEPARATOR . 'engine';
    }
    public static function jobsDir(): string{
        return self::root() . DIRECTORY_SEPARATOR . 'runtime' . DIRECTORY_SEPARATOR . 'ut-video' . DIRECTORY_SEPARATOR . 'jobs';
    }
    public static function notifyScript(): string
    {
        return __DIR__ . DIRECTORY_SEPARATOR . 'chat-notify.php';
    }
    public static function lockDir(): string{
        return self::engineDir() . DIRECTORY_SEPARATOR . '.lock';
    }
    public static function unlock(): bool{
        $dir = self::lockDir();
        if (!is_dir($dir)) {
            return true;
        }
        if (is_file($dir . DIRECTORY_SEPARATOR . 'owner.json')) {
            $owner = json_decode((string)file_get_contents($dir . DIRECTORY_SEPARATOR . 'owner.json'), true);
            $pid = is_array($owner) ? (int)($owner['pid'] ?? 0) : 0;
            if ($pid > 0 && PHP_OS_FAMILY !== 'Windows') {
                if (file_exists('/proc/' . $pid)) {
                    return false;
                }
            }
        }
        foreach (glob($dir . DIRECTORY_SEPARATOR . '*') ?: [] as $file) {
            @unlink($file);
        }
        return @rmdir($dir);
    }
    public static function installed(): bool{
        return is_file(self::engineDir() . DIRECTORY_SEPARATOR . 'config.json')
            && is_dir(self::engineDir() . DIRECTORY_SEPARATOR . 'node_modules');
    }
    public static function templates(): array{
        $dir = self::engineDir() . DIRECTORY_SEPARATOR . 'templates';
        $out = [];
        if (!is_dir($dir)) {
            return $out;
        }
        foreach (glob($dir . DIRECTORY_SEPARATOR . '*' . DIRECTORY_SEPARATOR . 'schema.json') ?: [] as $file) {
            $meta = json_decode((string)file_get_contents($file), true);
            if (!is_array($meta)) {
                continue;
            }
            $out[] = [
                'name' => basename(dirname($file)),
                'title' => $meta['title'] ?? '',
                'description' => $meta['description'] ?? '',
            ];
        }
        return $out;
    }
    public static function render(string $template, array $props): string{
        if (!self::installed()) {
            throw new \RuntimeException('ut-video engine not installed, run composer install or php install-engine.php');
        }
        $tplDir = self::engineDir() . DIRECTORY_SEPARATOR . 'templates' . DIRECTORY_SEPARATOR . $template;
        if (!is_file($tplDir . DIRECTORY_SEPARATOR . 'template.cjs')) {
            throw new \InvalidArgumentException('unknown template: ' . $template);
        }
        $jobsDir = self::jobsDir();
        if (!is_dir($jobsDir) && !mkdir($jobsDir, 0755, true) && !is_dir($jobsDir)) {
            throw new \RuntimeException('cannot create jobs dir: ' . $jobsDir);
        }
        $id = md5(uniqid((string)mt_rand(), true));
        $jobDir = $jobsDir . DIRECTORY_SEPARATOR . $id;
        if (!mkdir($jobDir, 0755, true) && !is_dir($jobDir)) {
            throw new \RuntimeException('cannot create job dir: ' . $jobDir);
        }
        $job = [
            'id' => $id,
            'template' => $template,
            'props' => $props,
            'createdAt' => date('c'),
        ];
        file_put_contents($jobDir . DIRECTORY_SEPARATOR . 'job.json', json_encode($job, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        self::writeStatus($jobDir, 'queued', 'job created');
        $log = $jobDir . DIRECTORY_SEPARATOR . 'run.log';
        $script = self::engineDir() . DIRECTORY_SEPARATOR . 'render-job.cjs';
        putenv('NODE_OPTIONS');
        putenv('NODE_PATH');
        if (DIRECTORY_SEPARATOR === '\\') {
            $cmd = 'start /B cmd /c ""node" "' . $script . '" "' . $jobDir . '" > "' . $log . '" 2>&1"';
            pclose(popen($cmd, 'r'));
        } else {
            exec('nohup node ' . escapeshellarg($script) . ' ' . escapeshellarg($jobDir) . ' > ' . escapeshellarg($log) . ' 2>&1 &');
        }
        return $id;
    }
    public static function status(string $id): array{
        $file = self::jobsDir() . DIRECTORY_SEPARATOR . basename($id) . DIRECTORY_SEPARATOR . 'status.json';
        if (!is_file($file)) {
            return ['state' => 'unknown', 'id' => $id];
        }
        $data = json_decode((string)file_get_contents($file), true);
        $data['id'] = $id;
        if (!empty($data['file'])) {
            $out = self::jobsDir() . DIRECTORY_SEPARATOR . basename($id) . DIRECTORY_SEPARATOR . 'output.mp4';
            $data['file'] = $out;
        }
        return $data;
    }
    private static function writeStatus(string $jobDir, string $state, string $message = '', array $extra = []): void{
        $data = array_merge([
            'state' => $state,
            'message' => $message,
            'updatedAt' => date('c'),
        ], $extra);
        file_put_contents($jobDir . DIRECTORY_SEPARATOR . 'status.json', json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
}