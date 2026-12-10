const { spawn, execFile } = require('node:child_process');
const { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync, rmSync, copyFileSync } = require('node:fs');
const { join, basename } = require('node:path');
const net = require('node:net');
const puppeteer = require('puppeteer-core');

const ROOT = join(__dirname);
const ENGINE_OUTPUT = join(ROOT, 'output');
const ENGINE_PUBLIC = join(ROOT, 'public');
const ENGINE_IMAGES = join(ENGINE_PUBLIC, 'images');

const jobDir = process.argv[2];
if (!jobDir || !existsSync(join(jobDir, 'job.json'))) {
  console.error('usage: node render-job.cjs <jobDir>');
  process.exit(1);
}

let viteProc = null;
let browserProc = null;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const log = m => { try { require('node:fs').writeSync(1, '[' + new Date().toISOString() + '] ' + m + '\n'); } catch {} };

function crash(kind, err) {
  try { if (viteProc) killTree(viteProc.pid); } catch {}
  try { if (browserProc) killTree(browserProc.process().pid); } catch {}
  try {
    writeStatus({ state: 'error', message: kind + ': ' + String(err && err.stack || err).slice(0, 400) });
  } catch {}
  try { log('CRASH ' + kind + ': ' + String(err && err.stack || err)); } catch {}
  try { rmSync(join(ROOT, '.lock'), { recursive: true, force: true }); } catch {}
  process.exit(1);
}
process.on('uncaughtException', e => crash('uncaughtException', e));
process.on('unhandledRejection', e => crash('unhandledRejection', e));

function writeStatus(obj) {
  writeFileSync(join(jobDir, 'status.json'), JSON.stringify(
    Object.assign({ updatedAt: new Date().toISOString() }, obj),
    null, 2
  ));
}

async function acquireLock() {
  const lockDir = join(ROOT, '.lock');
  const owner = join(lockDir, 'owner.json');
  const start = Date.now();
  while (true) {
    try {
      mkdirSync(lockDir);
      try { writeFileSync(owner, JSON.stringify({ pid: process.pid, ts: Date.now() })); } catch {}
      return;
    } catch (e) {
      let stale = false;
      try {
        const o = JSON.parse(readFileSync(owner, 'utf8'));
        let alive = false;
        try { process.kill(o.pid, 0); alive = true; } catch (err) { alive = err.code === 'EPERM'; }
        const age = Date.now() - (Number(o.ts) || statSync(lockDir).mtimeMs);
        if (!alive || age > 1800000) stale = true;
      } catch (err) {
        try { stale = Date.now() - statSync(lockDir).mtimeMs > 1800000; } catch (err2) { stale = true; }
      }
      if (stale) {
        try { rmSync(lockDir, { recursive: true, force: true }); log('stale lock removed'); continue; } catch (err3) {}
      }
      if (Date.now() - start > 900000) throw new Error('lock timeout, another render is stuck');
      await sleep(2000);
    }
  }
}

function releaseLock() {
  try { rmSync(join(ROOT, '.lock'), { recursive: true, force: true }); } catch {}
}

function killTree(pid) {
  if (process.platform === 'win32') {
    try { execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { timeout: 15000 }, () => {}); } catch {}
  } else {
    try { process.kill(pid, 'SIGKILL'); } catch {}
  }
}

function killOrphans() {
  if (process.platform !== 'win32') return;
  const me = process.pid;
  const script = [
    '$me = ' + me,
    "Get-CimInstance Win32_Process | Where-Object {",
    "  $_.ProcessId -ne $me -and $_.CommandLine -and (",
    "    ($_.CommandLine -like '*ut-video*' -and $_.CommandLine -notlike '*render-job.cjs*') -or",
    "    ($_.Name -in @('chrome.exe','msedge.exe') -and $_.CommandLine -like '*puppeteer*')",
    "  )",
    "} | ForEach-Object { try { & taskkill /PID $_.ProcessId /T /F 2>$null | Out-Null } catch {} }",
  ].join('; ');
  try {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeout: 30000, windowsHide: true }, () => {});
    log('orphan cleanup issued');
  } catch (e) {
    log('orphan cleanup skipped: ' + (e && e.message || 'unknown').slice(0, 120));
  }
}

function freePort() {
  return new Promise(resolve => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function ffprobeValid(file) {
  return new Promise(resolve => {
    execFile(resolveTool('ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'format=duration', '-of', 'json', file],
      { timeout: 15000, shell: true }, (err, stdout) => {
        if (err) { log('ffprobe err: ' + (err && err.message || 'unknown') + ' | stdout: ' + String(stdout || '').slice(0, 80)); return resolve(null); }
        try {
          const d = JSON.parse(stdout).format?.duration;
          resolve(d ? parseFloat(d) : null);
        } catch { log('ffprobe parse fail: ' + String(stdout || '').slice(0, 120)); resolve(null); }
      });
  });
}

async function waitForValidVideo(dir, minMtime, timeoutMs = 360000, liveness = null) {
  const start = Date.now();
  let lastSize = -1;
  let lastLog = 0;
  while (Date.now() - start < timeoutMs) {
    if (liveness && !liveness()) {
      log('render process died, stop waiting for output');
      return null;
    }
    if (Date.now() - lastLog > 30000) {
      lastLog = Date.now();
      const files = existsSync(dir) ? readdirSync(dir) : [];
      log('waiting ' + Math.round((Date.now() - start) / 1000) + 's, output dir: ' + (files.join(', ') || '(empty)'));
    }
    if (existsSync(dir)) {
      for (const f of readdirSync(dir)) {
        if (!f.endsWith('.mp4')) continue;
        const full = join(dir, f);
        if (statSync(full).mtimeMs < minMtime) continue;
        const size = statSync(full).size;
        if (size < 10000 || size !== lastSize) { lastSize = size; break; }
        log('probing ' + full + ' size=' + size);
        const dur = await ffprobeValid(full);
        log('probe result: ' + dur);
        if (dur && dur > 1) return { file: full, duration: dur };
        lastSize = -1;
      }
    }
    await sleep(3000);
  }
  return null;
}

function resolveChrome() {
  const fromEnv = process.env.UT_VIDEO_CHROME;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  try {
    const config = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
    if (config.chrome && existsSync(config.chrome)) return config.chrome;
  } catch {}
  if (process.platform === 'win32') {
    const candidates = [
      join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    for (const c of candidates) {
      if (c && existsSync(c)) return c;
    }
  } else {
    for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      try {
        const p = require('node:child_process').execSync(`which ${bin} 2>/dev/null`).toString().trim();
        if (p && existsSync(p)) return p;
      } catch {}
    }
  }
  const toolsDir = join(ROOT, 'tools');
  if (existsSync(toolsDir)) {
    for (const dir of readdirSync(toolsDir)) {
      if (!dir.startsWith('chrome-headless-shell-')) continue;
      const bin = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
      const full = join(toolsDir, dir, 'chrome-headless-shell-' + (process.platform === 'win32' ? 'win64' : 'linux64'), bin);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

// 解析外部工具：UT_VIDEO_FFMPEG/UT_VIDEO_FFPROBE 环境变量 → config.json 的 ffmpeg/ffprobe 字段 → PATH
function resolveTool(kind) {
  const upper = kind.toUpperCase();
  const envP = process.env['UT_VIDEO_' + upper] || process.env[upper];
  if (envP && existsSync(envP)) return envP;
  try {
    const config = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
    if (config[kind] && existsSync(config[kind])) return config[kind];
  } catch {}
  return kind;
}

function downscale(input, output, w, h) {
  return new Promise((resolve, reject) => {
    execFile(resolveTool('ffmpeg'), ['-y', '-i', input, '-vf', 'scale=' + w + ':' + h + ':flags=lanczos', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', output],
      { timeout: 300000, shell: true }, err => (err ? reject(err) : resolve()));
  });
}

async function startVite(url, port) {
  const vite = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  log('vite spawned pid=' + vite.pid);
  let viteTail = '';
  vite.stderr.on('data', d => { viteTail = (viteTail + d.toString()).slice(-2000); });
  vite.stdout.on('data', d => { viteTail = (viteTail + d.toString()).slice(-2000); });
  vite.on('error', e => { viteTail += '\n[spawn error] ' + (e && e.message); });
  vite.on('exit', (code, sig) => { viteTail += '\n[vite exit] code=' + code + ' sig=' + sig; });
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) { ready = true; break; }
    } catch {}
    await sleep(1000);
  }
  if (!ready && viteTail) log('[vite] tail: ' + viteTail.slice(-400));
  return { ready, vite, tail: viteTail };
}

async function launchEditor(urlFor, portFor) {
  let lastTail = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const port = await freePort();
    const url = urlFor(port);
    log(`vite attempt ${attempt}/3 on :${port}`);
    const v = await startVite(url, port);
    if (v.ready) { v.port = port; v.url = url; return v; }
    killTree(v.vite.pid);
    lastTail = v.tail;
    await sleep(3000);
  }
  throw new Error('vite failed to start after 3 attempts. tail: ' + (lastTail || '(no output)').slice(-600));
}

// TTS 配置：读项目根 .ut-ai.env（覆盖）与 vendor/usualtool/ut-ai/src/.env（兜底）
// 与 ut-lib Ai::Tts 同一配置、同一 OpenAI 兼容协议；未配置时自动回退 edge-tts（微软）
function readTtsEnv() {
  const root = join(__dirname, '..', '..', '..');
  const files = [join(root, 'vendor', 'usualtool', 'ut-ai', 'src', '.env'), join(root, '.ut-ai.env')];
  const env = {};
  for (const f of files) {
    try {
      if (!existsSync(f)) continue;
      for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
        const s = line.trim();
        if (!s || s.startsWith('#') || !s.includes('=')) continue;
        const i = s.indexOf('=');
        const k = s.slice(0, i).trim();
        const v = s.slice(i + 1).trim();
        if (k && v) env[k] = v;
      }
    } catch (e) { /* ignore */ }
  }
  return env;
}

async function synthesizeNarration(job) {
  const narr = job.props && job.props.narration;
  if (!narr || job.props.audio) return;
  const items = Array.isArray(narr.items) ? narr.items.filter(x => x && x.key && x.text) : [];
  if (!items.length) return;
  const audioDir = join(jobDir, 'audio');
  mkdirSync(audioDir, { recursive: true });
  const env = readTtsEnv();
  const ttsCfg = (env.TTS_BASE_URL && env.TTS_API_KEY) ? {
    base_url: env.TTS_BASE_URL,
    api_key: env.TTS_API_KEY,
    model: env.TTS_MODEL || '',
    voice: env.TTS_VOICE || ''
  } : null;
  const request = { voice: narr.voice, rate: narr.rate, volume: narr.volume, pitch: narr.pitch, items };
  if (ttsCfg) {
    request.provider = 'openai';
    request.tts = ttsCfg;
    log('tts provider: openai (model=' + ttsCfg.model + ', voice=' + (ttsCfg.voice || '(default)') + ')');
  } else {
    request.provider = 'edge';
    log('tts provider: edge (no TTS_BASE_URL/TTS_API_KEY configured)');
  }
  writeFileSync(join(audioDir, 'request.json'), JSON.stringify(request, null, 2));
  writeStatus({ state: 'tts', message: 'synthesizing narration (' + items.length + ' clips)' });
  await new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [join(__dirname, 'tts.cjs'), audioDir, join(audioDir, 'request.json')], { cwd: ROOT });
    let tail = '';
    p.stdout.on('data', d => { tail += String(d); });
    p.stderr.on('data', d => { tail += String(d); });
    p.on('exit', code => (code === 0 ? resolve() : reject(new Error('tts failed: ' + tail.slice(-400)))));
  });
  const durations = JSON.parse(readFileSync(join(audioDir, 'durations.json'), 'utf8'));
  const engineAudio = join(ROOT, 'audio');
  mkdirSync(engineAudio, { recursive: true });
  try {
    const now = Date.now();
    for (const f of readdirSync(engineAudio)) {
      if (!f.endsWith('.mp3')) continue;
      const full = join(engineAudio, f);
      if (now - statSync(full).mtimeMs > 86400000) { try { rmSync(full); } catch (e) { /* ignore */ } }
    }
  } catch (e) { /* ignore */ }
  const audio = {};
  for (const key of Object.keys(durations)) {
    const name = (job.id || 'job') + '-' + key + '.mp3';
    copyFileSync(join(audioDir, key + '.mp3'), join(engineAudio, name));
    audio[key] = { src: '/audio/' + name, duration: durations[key] };
  }
  job.props.audio = audio;
  job._narration = true;
}

async function muxNarration(job, tpl, finalPath) {
  const narr = job.props.narration;
  const items = narr.items.filter(x => x && x.key && x.text);
  const tl = tpl.narrationOffsets(job.props);
  const audioDir = join(jobDir, 'audio');
  const inputs = ['-f', 'lavfi', '-t', String(tl.total + 1.5), '-i', 'anullsrc=r=24000:cl=mono'];
  const chains = [];
  const maps = ['[0]'];
  items.forEach((it, i) => {
    inputs.push('-i', join(audioDir, it.key + '.mp3'));
    const ms = Math.round((tl.offsets[it.key] || 0) * 1000);
    chains.push('[' + (i + 1) + ']aformat=sample_rates=24000:channel_layouts=mono,adelay=' + ms + '[d' + i + ']');
    maps.push('[d' + i + ']');
  });
  const fc = chains.join(';') + ';' + maps.join('') + 'amix=inputs=' + (items.length + 1) + ':normalize=0[a]';
  const master = join(audioDir, 'master.m4a');
  await new Promise((resolve, reject) => {
    execFile(resolveTool('ffmpeg'), [...inputs, '-filter_complex', fc, '-map', '[a]', '-c:a', 'aac', '-b:a', '96k', '-y', master], { windowsHide: true }, (err, so, se) => {
      if (err) reject(new Error('mix failed: ' + String(se).slice(-300))); else resolve();
    });
  });
  const mixed = join(audioDir, 'mixed.mp4');
  // 不用 -shortest：成片因帧量化略短于母带，取较短流会剪掉尾句；音频超出的部分静止画面自然收尾
  await new Promise((resolve, reject) => {
    execFile(resolveTool('ffmpeg'), ['-i', finalPath, '-i', master, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-y', mixed], { windowsHide: true }, (err, so, se) => {
      if (err) reject(new Error('mux failed: ' + String(se).slice(-300))); else resolve();
    });
  });
  copyFileSync(mixed, finalPath);
}

// 图片魔数检测：防止把 HTML 错误页/404 页当成图片存下来导致渲染崩溃
function looksLikeImage(buf) {
  if (!buf || buf.length < 12) return false;
  const b = buf;
  const ascii = b.slice(0, 6).toString('latin1');
  return (
    (b[0] === 0x89 && b[1] === 0x50) || // PNG
    (b[0] === 0xff && b[1] === 0xd8) || // JPEG
    (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) || // GIF
    (ascii.startsWith('RIFF') && b.slice(8, 12).toString('latin1') === 'WEBP') || // WEBP
    (ascii.startsWith('BM')) || // BMP
    (b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x00) // 部分 AVIF/HEIC
  );
}

async function fetchRemoteImage(url, dest, timeoutMs = 20000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ut-video-engine' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const type = String(res.headers.get('content-type') || '');
  const buf = Buffer.from(await res.arrayBuffer());
  if (!type.includes('image') && !looksLikeImage(buf)) {
    throw new Error('not an image (content-type: ' + (type || 'unknown') + ')');
  }
  writeFileSync(dest, buf);
  return buf.length;
}

async function prepareImages(job) {
  const props = job.props || {};
  const refs = [];
  if (props.cover && props.cover.image) refs.push({ obj: props.cover, key: 'image' });
  if (Array.isArray(props.products)) {
    props.products.forEach(p => { if (p && p.image) refs.push({ obj: p, key: 'image' }); });
  }
  if (!refs.length) return;
  mkdirSync(ENGINE_IMAGES, { recursive: true });
  // 清理超过 24 小时的旧图片
  try {
    const now = Date.now();
    for (const f of readdirSync(ENGINE_IMAGES)) {
      const full = join(ENGINE_IMAGES, f);
      if (now - statSync(full).mtimeMs > 86400000) { try { rmSync(full); } catch {} }
    }
  } catch {}
  let idx = 0;
  for (const ref of refs) {
    const src = ref.obj[ref.key];
    if (!src) continue;
    if (/^\/images\//.test(src)) { idx++; continue; } // 已经是 /images/ 路径
    let ext = '.png';
    const m = /\.((png|jpe?g|gif|webp|bmp|avif))(?:[?#].*)?$/i.exec(src);
    if (m) ext = '.' + m[1].toLowerCase().replace('jpeg', 'jpg');
    const name = (job.id || 'job') + '-img-' + idx + ext;
    const dest = join(ENGINE_IMAGES, name);
    try {
      if (/^https?:\/\//.test(src)) {
        // 网络图：下载到 public/images 同源加载。直接给 <Img> 外链会因 crossOrigin
        // 匿名请求遭 CORS 拒绝（对方无 CORS 头），渲染直接崩溃，所以必须落地。
        const size = await fetchRemoteImage(src, dest);
        ref.obj[ref.key] = '/images/' + name;
        log('image downloaded: ' + src + ' -> /images/' + name + ' (' + size + 'B)');
      } else {
        // 本地图：绝对路径直取；相对路径按 jobDir 解析
        let local = src;
        if (!existsSync(local) && !require('node:path').isAbsolute(local)) {
          local = join(jobDir, src);
        }
        if (!existsSync(local)) { log('image not found, skip: ' + src); ref.obj[ref.key] = null; continue; }
        const head = Buffer.alloc(12);
        const fd = require('node:fs').openSync(local, 'r');
        try { require('node:fs').readSync(fd, head, 0, 12, 0); } finally { require('node:fs').closeSync(fd); }
        if (!looksLikeImage(head)) { log('image file has no image magic bytes, skip: ' + local); ref.obj[ref.key] = null; continue; }
        copyFileSync(local, dest);
        ref.obj[ref.key] = '/images/' + name;
        log('image staged: ' + local + ' -> /images/' + name);
      }
    } catch (e) {
      log('image failed (' + src + '): ' + (e && e.message || e) + ', fallback to placeholder');
      ref.obj[ref.key] = null;
    }
    idx++;
  }
}

async function main() {
  await acquireLock();
  log('lock acquired');
  killOrphans();
  const job = JSON.parse(readFileSync(join(jobDir, 'job.json'), 'utf8'));
  try {
    await synthesizeNarration(job);
    writeStatus({ state: 'generating', message: 'building scene code' });

    const tpl = require(join(ROOT, 'templates', job.template, 'template.cjs'));
    await prepareImages(job);
    const errors = tpl.validate(job.props);
    if (errors.length) {
      throw new Error('props invalid: ' + errors.join('; '));
    }
    const tsx = tpl.build(job.props);
    // 多场景约定：模板可选导出 buildScenes(props) => { scenes: [{name, tsx}], width?, height?, background? }
    // 有 buildScenes 时写多个 scene 文件并注册到 project；否则走单 scene 旧路径
    let sceneFiles = [{ file: 'generated.tsx', tsx }];
    if (typeof tpl.buildScenes === 'function') {
      const multi = tpl.buildScenes(job.props);
      if (multi && Array.isArray(multi.scenes) && multi.scenes.length) {
        sceneFiles = multi.scenes.map((s, i) => ({
          file: i === 0 ? 'generated.tsx' : 'generated_' + i + '.tsx',
          tsx: s.tsx,
        }));
      }
    }
    const scenesDir = join(ROOT, 'src', 'scenes');
    // 清理旧的多 scene 文件，避免残留
    for (const f of readdirSync(scenesDir)) {
      if (/^generated(_\d+)?\.(tsx|meta)$/.test(f)) {
        try { rmSync(join(scenesDir, f)); } catch {}
      }
    }
    const imports = [];
    sceneFiles.forEach((sf, i) => {
      writeFileSync(join(scenesDir, sf.file), sf.tsx);
      // scene meta 缺失会导致编辑器警告；预置空 timeEvents 的 meta
      writeFileSync(join(scenesDir, sf.file.replace(/\.tsx$/, '.meta')), JSON.stringify({ version: 0, timeEvents: [], seed: (2718970247 + i * 7919) >>> 0 }, null, 2) + '\n');
      const varName = i === 0 ? 'generated' : 'generated_' + i;
      const from = i === 0 ? './scenes/generated' : './scenes/generated_' + i;
      imports.push(`import ${varName} from '${from}?scene';`);
    });
    const width = typeof tpl.width === 'function' ? (Number(tpl.width(job.props)) || 1080) : (Number(tpl.width) || 1080);
    const height = typeof tpl.height === 'function' ? (Number(tpl.height(job.props)) || 1920) : (Number(tpl.height) || 1920);
    const background = typeof tpl.background === 'function' ? (tpl.background(job.props) || '#f7f9fc') : (typeof tpl.background === 'string' ? tpl.background : '#f7f9fc');
    writeFileSync(join(ROOT, 'src', 'project.ts'), `import { makeProject } from '@motion-canvas/core';\nimport './styles.css';\n${imports.join('\n')}\n\nexport default makeProject({\n  scenes: [${imports.map((_, i) => (i === 0 ? 'generated' : 'generated_' + i)).join(', ')}],\n  width: ${width},\n  height: ${height},\n  background: '${background}',\n});\n`);
    let meta = null;
    try { meta = JSON.parse(readFileSync(join(ROOT, 'src', 'project.meta'), 'utf8')); } catch {}
    if (meta && typeof meta === 'object') {
      meta.shared = Object.assign({}, meta.shared, { size: { x: width, y: height } });
      meta.rendering = Object.assign({}, meta.rendering, { resolutionScale: 1 });
      writeFileSync(join(ROOT, 'src', 'project.meta'), JSON.stringify(meta, null, 2));
    }
    writeStatus({ state: 'generated', message: `scene built, estimate ${tpl.estimateSeconds(job.props)}s` });

    mkdirSync(ENGINE_OUTPUT, { recursive: true });
    const minMtime = Date.now() - 5000;
    for (const f of readdirSync(ENGINE_OUTPUT)) {
      if (!f.endsWith('.mp4')) continue;
      const full = join(ENGINE_OUTPUT, f);
      try {
        rmSync(full);
      } catch (e1) {
        await sleep(1500);
        try {
          rmSync(full);
        } catch (e2) {
          throw new Error('output file locked by another process: ' + f + ' (an orphan render may still be running)');
        }
      }
    }

    writeStatus({ state: 'rendering', message: 'vite starting' });

    const { vite, ready, port, url } = await launchEditor(
      p => `http://localhost:${p}/`,
      p => p
    );
    if (!ready) throw new Error('vite failed to start');
    viteProc = vite;
    log('vite ready on :' + port);

    const chrome = resolveChrome();
    if (!chrome) throw new Error('no chrome found, run install-engine.php or set UT_VIDEO_CHROME');
    writeStatus({ state: 'rendering', message: 'headless chrome driving editor' });
    log('chrome: ' + chrome);

    const browser = await puppeteer.launch({
      executablePath: chrome,
      headless: 'new',
      args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--window-size=1600,1000'],
      defaultViewport: { width: 1600, height: 1000 },
    });
    browserProc = browser;
    const page = await browser.newPage();
    let pageError = null;
    page.on('pageerror', e => { pageError = String(e).slice(0, 500); });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(3000);
    log('editor page loaded');
    await page.screenshot({ path: join(jobDir, 'editor-state.png') }).catch(() => {});
    log('screenshot saved');

    const panelOpen = await page.evaluate(() => {
      for (const sel of document.querySelectorAll('select')) {
        const opts = [...sel.options].map(o => o.textContent.trim());
        if (opts.includes('Image sequence')) return true;
      }
      return false;
    });
    if (!panelOpen) {
      await page.evaluate(() => {
        const els = [...document.querySelectorAll('button')];
        const btn = els.find(b => /render|video settings/i.test(`${b.getAttribute('title') || ''}${b.getAttribute('aria-label') || ''}`))
          || els.find(b => /render/i.test(b.textContent || ''));
        if (btn) btn.click();
      });
      await sleep(1500);
    }
    await page.evaluate(() => {
      const nativeSelect = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      for (const sel of document.querySelectorAll('select')) {
        const opts = [...sel.options];
        const texts = opts.map(o => o.textContent.trim());
        if (texts.includes('Image sequence') && texts.includes('Video (FFmpeg)')) {
          const target = opts.find(o => /Video \(FFmpeg\)/i.test(o.textContent));
          if (target && sel.value !== target.value) {
            nativeSelect.call(sel, target.value);
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      }
    });
    const started = await page.evaluate(() => {
      const els = [...document.querySelectorAll('button')];
      const btn = els.find(b => /^render$/i.test((b.textContent || '').trim()));
      if (btn) { btn.click(); return true; }
      return false;
    });
    if (!started) throw new Error('render button not found' + (pageError ? ' pageerror: ' + pageError : ''));
    log('render clicked');
    await sleep(8000);
    await page.screenshot({ path: join(jobDir, 'after-click.png') }).catch(() => {});
    log('post-click editor state captured');

    // 渲染等待上限按时长动态计算：软渲染约 6s/视频秒，上限 60 分钟
    const est = Number(tpl.estimateSeconds(job.props)) || 20;
    const waitMs = Math.min(Math.max(360000, est * 12000), 3600000);
    const result = await waitForValidVideo(ENGINE_OUTPUT, minMtime, waitMs, () => viteProc && viteProc.exitCode === null);
    log('video wait finished: ' + (result ? result.duration + 's' : 'timeout'));
    await page.screenshot({ path: join(jobDir, 'editor-state.png') });
    await browser.close();
    if (!result) {
      throw new Error('render timeout' + (pageError ? ': ' + pageError : ''));
    }

    writeStatus({ state: 'encoding', message: 'finalizing video' });
    const finalPath = join(jobDir, 'output.mp4');
    try {
      await downscale(result.file, finalPath, width, height);
      log('downscale done');
    } catch (e) {
      log('downscale failed (' + (e && e.message || '').slice(0, 120) + '), copying source as final');
      copyFileSync(result.file, finalPath);
    }
    log('final video: ' + finalPath);

    if (job._narration) {
      writeStatus({ state: 'encoding', message: 'mixing narration audio' });
      await muxNarration(job, tpl, finalPath);
      log('narration mixed');
    }

    let publicFile = '';
    try {
      // 公开副本根目录：config.json 的 publicDir（绝对路径）优先，默认相对引擎目录上三级（runtime 布局下为框架根）
      let uploadRoot = '';
      try {
        const cfg = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
        uploadRoot = (typeof cfg.publicDir === 'string' && cfg.publicDir) || '';
      } catch {}
      const uploadDir = uploadRoot
        ? join(uploadRoot, 'assets', 'upload', 'ai')
        : join(ROOT, '..', '..', '..', 'open', 'assets', 'upload', 'ai');
      mkdirSync(uploadDir, { recursive: true });
      publicFile = join(uploadDir, basename(jobDir) + '.mp4');
      copyFileSync(finalPath, publicFile);
      log('public copy: ' + publicFile);
    } catch (e) {
      console.error('public copy failed:', e && e.message);
    }

    writeStatus({ state: 'done', message: 'ok', duration: result.duration, publicFile });
    console.log('JOB_DONE: ' + finalPath);
  } catch (e) {
    writeStatus({ state: 'error', message: String(e && e.message || e).slice(0, 500) });
    console.error('JOB_FAILED:', e && e.message || e);
    process.exitCode = 1;
  } finally {
    try { if (viteProc) killTree(viteProc.pid); } catch {}
    try { if (browserProc) killTree(browserProc.process().pid); } catch {}
    releaseLock();
  }
  process.exit(process.exitCode || 0);
}

main();