/**
 * edge-tts 配音模块（Node 版，无需 Python）
 * 用法：node tts.cjs <输出目录> <请求JSON路径>
 * 请求：{ "voice": "zh-CN-XiaoxiaoNeural", "rate": "+0%", "items": [{ "key": "cover", "text": "..." }] }
 * 输出：输出目录下 <key>.mp3 + durations.json（{ key: 秒 }）
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { existsSync } = require('fs');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const outDir = process.argv[2];
const reqPath = process.argv[3];
if (!outDir || !reqPath) {
  console.error('usage: node tts.cjs <outDir> <request.json>');
  process.exit(2);
}
const req = JSON.parse(fs.readFileSync(reqPath, 'utf8').replace(/^\uFEFF/, ''));
const items = Array.isArray(req.items) ? req.items : [];
if (!items.length) {
  console.error('tts: no items');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

// ffprobe 路径解析：UT_VIDEO_FFPROBE/FFPROBE 环境变量 → config.json → PATH（与 render-job.cjs 同规则）
function ffprobePath() {
  const envP = process.env.UT_VIDEO_FFPROBE || process.env.FFPROBE;
  if (envP && existsSync(envP)) return envP;
  try {
    const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
    if (config.ffprobe && existsSync(config.ffprobe)) return config.ffprobe;
  } catch {}
  return 'ffprobe';
}

function probe(file) {
  try {
    const out = execFileSync(ffprobePath(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
    const d = parseFloat(String(out).trim());
    return isFinite(d) ? d : 0;
  } catch (e) {
    return 0;
  }
}

function rateStr(rate) {
  if (rate === undefined || rate === null || rate === '') return undefined;
  if (typeof rate === 'number') return (rate >= 0 ? '+' : '') + Math.round(rate * 100) + '%';
  return String(rate);
}

// 音色映射：支持中文关键词与模糊写法，代码级硬映射，不依赖调用方自觉
const DEFAULT_VOICE = 'zh-CN-YunxiNeural'; // 阳光男声（默认）
const VOICE_MAP = [
  ['播音腔', 'zh-CN-YunyangNeural'],
  ['播音', 'zh-CN-YunyangNeural'],
  ['新闻', 'zh-CN-YunyangNeural'],
  ['阳光', DEFAULT_VOICE],
  ['磁性', 'zh-CN-YunyangNeural'],
  ['成熟男', DEFAULT_VOICE],
  ['少年', 'zh-CN-YunxiaNeural'],
  ['男孩', 'zh-CN-YunxiaNeural'],
  ['少年女', 'zh-CN-XiaoyiNeural'],
  ['萝莉', 'zh-CN-XiaoyiNeural'],
  ['活泼女', 'zh-CN-XiaoxiaoNeural'],
  ['温柔女', 'zh-CN-XiaoyiNeural'],
  ['女少年', 'zh-CN-XiaoyiNeural'],
  ['女声', 'zh-CN-XiaoxiaoNeural'],
  ['女生', 'zh-CN-XiaoxiaoNeural'],
  ['女', 'zh-CN-XiaoxiaoNeural'],
  ['男声', DEFAULT_VOICE],
  ['男生', DEFAULT_VOICE],
  ['男', DEFAULT_VOICE],
  ['female', 'zh-CN-XiaoxiaoNeural'],
  ['male', DEFAULT_VOICE],
  ['woman', 'zh-CN-XiaoxiaoNeural'],
  ['man', DEFAULT_VOICE],
];

function resolveVoice(v) {
  if (v === undefined || v === null || v === '') return DEFAULT_VOICE;
  const s = String(v).trim();
  if (/^[a-z]{2,3}-[A-Z]/i.test(s)) return s; // 已是 ShortName（zh-CN-XxxNeural）
  if (/^(zh|en|ja|ko)-/i.test(s)) return s;
  for (const [kw, name] of VOICE_MAP) {
    if (s.toLowerCase().includes(kw.toLowerCase())) return name;
  }
  if (/Neural$/i.test(s)) return 'zh-CN-' + s; // 传了 "YunxiNeural" 这类简写
  return DEFAULT_VOICE;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

(async () => {
  const voice = resolveVoice(req.voice);
  const prosody = {};
  const r = rateStr(req.rate);
  if (r) prosody.rate = r;
  if (req.volume !== undefined && req.volume !== null && req.volume !== '') prosody.volume = String(req.volume);
  if (req.pitch !== undefined && req.pitch !== null && req.pitch !== '') prosody.pitch = String(req.pitch);

  const durations = {};
  // 每段独立连接 + 重试：微软对单连接多次合成易断流
  for (const item of items) {
    if (!item || !item.key || !item.text) continue;
    const target = path.join(outDir, item.key + '.mp3');
    let done = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      try {
        if (attempt > 0) await sleep(800 * attempt);
        const tts = new MsEdgeTTS();
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        const res = await tts.toFile(outDir, String(item.text), prosody);
        try { tts.close(); } catch (e) { /* ignore */ }
        const file = res && res.audioFilePath;
        if (!file || !existsSync(file)) throw new Error('no audio file produced');
        if (path.resolve(file) !== path.resolve(target)) fs.renameSync(file, target);
        done = true;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!done) {
      console.error('TTS_FAILED ' + item.key + ': ' + (lastErr && lastErr.message ? lastErr.message : lastErr));
      process.exit(1);
    }
    durations[item.key] = probe(target);
    process.stdout.write('tts: ' + item.key + ' -> ' + durations[item.key].toFixed(2) + 's\n');
    await sleep(200);
  }
  fs.writeFileSync(path.join(outDir, 'durations.json'), JSON.stringify(durations, null, 2));
  process.stdout.write('TTS_DONE ' + Object.keys(durations).length + '\n');
})().catch(err => {
  console.error('TTS_FAILED ' + (err && err.message ? err.message : err));
  process.exit(1);
});
