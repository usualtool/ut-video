# ut-video — UT Framework 视频生成引擎（依赖包）

Prop 进，视频出。基于 Motion Canvas headless 渲染 + Edge TTS 自动配音的声明式视频引擎。

---

## 谁在用它

```
ut-lib/Ai.php
  ├── ToolDo_video_templates()   → Video::templates()
  ├── ToolDo_create_video()      → Video::render($template, $props)   // 异步，立即返回 job id
  ├── ToolDo_video_status()      → Video::status($jobId)              // 轮询
  └── ToolDo_video_unlock()      → Video::unlock()
```

AI Agent 通过 `video_templates` 先取模板契约，再用 `create_video` 发起渲染，数分钟后用 `video_status` 查结果。整个流程 Agent 不触碰 Node 引擎细节。

---

## 架构总览

```
┌──────────────────────────────────────────────────────────────┐
│ 上游调用方：AI 工具链                                        │
│  video_templates / create_video / video_status / unlock      │
└────────────────────┬─────────────────────────────────────────┘
                     │
                     ▼
┌──────────────────────────────────────────────────────────────┐
│ 本包：UsualTool\Video\Video（PHP 门面类）                    │
│  Video::render($template, $props) → jobId                    │
│  Video::status($jobId) → {state, file, url, duration}        │
│  Video::templates() → [{name, title, description}]           │
│  Video::installed() / Video::unlock()                        │
└────────────────────┬─────────────────────────────────────────┘
                     │ 创建 jobs/{hash}/job.json + popen Node
                     ▼
┌──────────────────────────────────────────────────────────────┐
│  Node 引擎（runtime/ut-video/engine/render-job.cjs）         │
│  1. 读 job.json → 校验模板                                   │
│  2. 合成配音（tts.cjs）→ 逐段 download .mp3                  │
│  3. 处理图片（prepareImages）→ copy / fetch → public/        │
│  4. template.build(props) → 生成 TSX 场景                    │
│  5. vite dev + chrome headless → puppeteer Render            │
│  6. ffprobe 轮询等待 .mp4 moov atom 收尾                     │
│  7. ffmpeg downscale + mux narration → output.mp4            │
│  8. 拷贝公开副本 + 更新 status.json                          │
└────────────────────┬─────────────────────────────────────────┘
                     │
         ┌────────────┼────────────┐
         ▼            ▼            ▼
   templates/     tts.cjs    fonts/
   (模板)   (Edge TTS)   (免费商用)
```

**核心定位**：被 AI 工具链调用的视频生成基础设施。PHP 层不碰渲染细节，只做调度和状态管理；Node 引擎自包含，重启即恢复；模板通过纯 JS 对象描述场景，类型安全。

---

## 目录结构

```
vendor/usualtool/ut-video/
├── composer.json              # post-install 自动安装 Node 引擎
├── install-engine.php         # vendor → runtime 同步脚本
├── src/
│   ├── Video.php              # PHP 门面类
│   └── chat-notify.php        # 渲染完成通知脚本
└── engine/                    # Node 引擎（vendor + runtime 双份）
    ├── render-job.cjs         # 主渲染管线
    ├── tts.cjs                # Edge TTS 配音引擎
    ├── generate.cjs           # TSX 编译工具
    ├── vite.config.ts
    ├── tsconfig.json
    ├── package.json           # motion-canvas + puppeteer + msedge-tts
    ├── .gitignore              # 忽略 node_modules / output / public
    ├── fonts/                  # 阿里巴巴普惠体 CN 家族 + JetBrains Mono + Noto Serif SC
    ├── src/
    │   ├── project.ts         # Motion Canvas 项目入口
    │   ├── scenes/generated.tsx
    │   ├── styles.css
    │   └── motion-canvas.d.ts
    └── templates/              # 模板
```

**为什么双份**：vendor 是源码仓库，runtime 是运行时快照。`install-engine.php` 在 composer install/update 时把 engine/ 整体同步到 runtime/ut-video/engine/，PHP 层从 runtime 读，保证版本一致。

---

## PHP API

```php
use UsualTool\Video\Video;

// 1. 渲染（异步，立即返回 job id）
$jobId = Video::render('product-showcase', [
    'accent' => '#e94b3c',
    'cover'  => ['image' => '/path/to/cover.png', 'brand' => '零度可乐', 'title' => '夏日酷爽'],
    'products' => [
        ['image' => 'classic.png', 'name' => '经典原味', 'tagline' => '无糖 零卡路里',
         'features' => ['纯正可乐风味', '零卡无负担'],
         'specs' => [['key' => '净含量', 'value' => '500ml']]],
    ],
]);

// 2. 查状态（轮询）
$status = Video::status($jobId);
// ['state' => 'done', 'file' => '/abs/path/output.mp4', 'duration' => 21.3, ...]
// state 取值: queued | rendering | narrating | done | failed

// 3. 列出可用模板
$templates = Video::templates();
// [['name' => 'announcement', 'title' => '公告通知', 'description' => '...'], ...]

// 4. 检查引擎是否就绪
Video::installed(); // bool
```

---

## 模板系统

每个模板是一个目录，包含三个文件：

| 文件 | 作用 |
|---|---|
| `template.cjs` | 模板核心：`validate()` / `build()` / `estimateSeconds()` / `narrationOffsets()` |
| `schema.json` | Props 定义 + 配音配置说明 + 元信息（title / description） |
| `example.json` | 示例 props，用于调试和文档 |

### 模板接口

```js
// template.cjs 导出对象，PHP 层通过 require 加载
module.exports = {
  // 校验 props，返回错误数组（空数组 = 通过）
  validate(props),

  // 估算视频秒数（无配音时），用于进度展示
  estimateSeconds(props),

  // 生成 Motion Canvas TSX 场景字符串
  build(props),

  // 配音时间线：返回各段在成片中的理想起点（秒）
  // 用于 ffmpeg adelay + amix 合成母带
  narrationOffsets(props),

  // 配音 key 数组（可选，默认 ['cover', '0', '1', ..., 'outro']）
  narrationKeys(props),
};
```

### 依赖自带模板

| 模板 | 画面 | 场景数 | 适用 |
|---|---|---|---|
| `explainer-cards` | 卡片式多页交叉淡入 | 多（2–10） | 知识讲解、教程 |
| `aurora-glass` | 玻璃态单场景条目切换 | 单（2–4 条） | 亮点展示、功能列表 |
| `pop-gradient` | 霓虹渐变单场景条目切换 | 单（2–4 条） | 潮流风格、产品卖点 |
| `product-showcase` | 产品大图 + 特性 + 规格 | 多（2–6 页） | 电商、产品介绍 |
| `announcement` | 深蓝渐变 + 白色大字 | 多（2–6 页） | 公告、通知、声明 |

### 配音 key 映射

所有模板统一约定配音 key：

```
cover                    → 封面
'0', '1', '2', ... 'n-1' → 各内容页（按顺序）
outro                    → 结尾 CTA / 落款
```

模板的 `narrationOffsets()` 根据 prop 自动计算各段的理想起点，引擎据此合成音轨。

---

## 自动配音

### 引擎

使用 Node 版 `msedge-tts`（基于微软 Azure TTS 公共端点），**无需 API key**。

```json
"msedge-tts": "^2.1.1"
```

### 音色关键词映射（tts.cjs VOICE_MAP）

| 关键词 | 映射 |
|---|---|
| 男声 / 男 | `zh-CN-YunxiNeural`（默认，阳光） |
| 播音腔 / 新闻 / 磁性 | `zh-CN-YunyangNeural` |
| 女声 / 女 | `zh-CN-XiaoxiaoNeural` |
| 少年 | `zh-CN-YunxiaNeural` |
| 女少年 / 温柔女 | `zh-CN-XiaoyiNeural` |

用户在 props 里写 `voice: '播音腔'` 或 `voice: '女声'`，引擎自动查表映射。未指定则用默认 `YunxiNeural`。

### 合成策略

- **每段独立 WebSocket 连接**：微软单连接多次合成约第 3 段必断流，所以每段 `new MsEdgeTTS()` + 3 次重试
- **逐段下载 `.mp3`**：存在临时目录，成功后 ffmpeg 合并
- **混流**：模板 `narrationOffsets()` 返回各段理想起点 → ffmpeg `anullsrc + adelay + amix` 合成母带 → `-c:v copy -c:a aac` 覆写视频音轨
- **无 `-shortest`**：配音结束后保留视频尾部余量，避免视频被截断

### 触发条件

props 里必须有 `narration.items` 对象，key 对应模板的 narration keys：

```json
{
  "props": {
    "narration": {
      "voice": "播音腔",
      "items": {
        "cover": "关于系统升级通知",
        "0": "升级目的，提升系统整体稳定性",
        "1": "升级范围包括核心数据库",
        "outro": "产品运营部，2026年12月"
      }
    }
  }
}
```

---

## 图片处理（product-showcase）

product-showcase 模板支持三种图片来源，渲染前自动统一：

| 来源 | 处理 |
|---|---|
| 本地绝对路径 `C:\images\cover.png` | 直接 copy 到 `engine/public/images/` |
| 本地相对路径 `cover.png` | 按 job.json 所在目录解析后 copy |
| HTTP(S) URL `https://...` | fetch 下载（20s 超时 + UA 伪装 + 跟随重定向）存到 public |
| 不传 image | 渲染渐变占位卡片，保证视频能生成 |

Vite 以 `engine/public/` 为静态资源目录，场景里统一用同源 `/images/xxx.png` 加载，彻底绕开浏览器 CORS 限制。下载前校验 PNG/JPEG/GIF/WEBP/BMP 文件头，防止把 404 HTML 当图片存。

---

## Motion Canvas 核心约束与踩坑

这部分是实战经验，后续加模板时务必注意。

### 等待动画必须用 `tween`，别用 `waitFor`

Motion Canvas 3.17 的 `waitFor` 源码循环条件是 `targetTime - step > thread.fixed`，**提前一帧退出**，导致每段等待少 1 帧，累积下来尾部会被截断。正确写法：

```ts
// 错：少一帧
yield* waitFor(fw(1.0));

// 对：帧伸缩精确
yield* tween(fw(1.0), () => {});
```

### spawn 并发会被截断

页面收尾时，`spawn` 启动的淡出动画如果和后续 `waitFor`/`tween` 并发，主 goroutine 结束后 spawn 的子线程也会被提前杀死。解决方案：**页面内所有动画顺序执行**，不要 spawn 关键路径。

### 帧网格函数必须一致

```ts
const FPS = 30;
function fw(s: number): number {
  return Math.ceil(s * FPS - 0.001) / FPS;
}
```

场景内和模板级 `narrationOffsets()` 各自一份 `fw()`，公式必须严格一致。差 0.001s 配音就会错位。

### Txt 组件不支持自动换行

跟 CSS 不一样，`<Txt>` 不会按容器宽度自动折行。正文必须手动拆行：

```ts
function splitLinesAuto(s, maxW, fs, maxLines) {
  // 中文字符宽 fs，英文 fs*0.58
  // 逐字累加宽度，超 maxW 换行
  // 最多 maxLines 行，超了加 … 截断
}
```

### Txt 的 x 是中心点，不是左缘

`<Txt x={0}>` 表示文字中心在画面中心，不是左对齐。做左对齐时要手动算 `-W/2 + padding + width/2`。

---

## 字体

| 字体 | 用途 | 许可证 |
|---|---|---|
| 阿里巴巴普惠体 CN（Regular / Medium / Bold / Heavy） | 主字体，覆盖中英日韩 | 免费商用 |
| JetBrains Mono（400 / 700 / 800） | 代码等宽场景（预留） | OFL |
| Noto Serif SC（400 / 700 / 900） | 衬线中文场景（预留） | OFL |

模板通过 `<Txt fontFamily={'CN'}>` 引用普惠体家族，motion-canvas 的字体匹配会按字重自动选 woff2 文件。

---

## 渲染管线时序

```
PHP Video::render()
  │ 创建 jobs/{hash}/job.json
  │ popen("node render-job.cjs jobDir")
  ▼
render-job.cjs
  │ [1] 读 job.json → 更新 status:queued
  │ [2] template.validate() → 失败直接 status:failed
  │ [3] tts.synthesizeNarration()（如果 narration.items 非空）
  │     → 逐段 download .mp3，3 次重试
  │ [4] product-showcase.prepareImages()（如果用了模板）
  │     → copy / download → engine/public/images/
  │ [5] template.build(props) → 写 src/scenes/generated.tsx
  │ [6] vite dev + chrome headless 打开 editor 页面
  │     → puppeteer 点击 Render 按钮
  │     → 轮询 ffprobe 等待 .mp4 moov atom 就绪（~30-90s）
  │ [7] downscale: 1920k → -crf 23 aac 128k
  │ [8] tts.muxNarration()（如果有配音）
  │     → narrationOffsets() 算起点
  │     → ffmpeg anullsrc + adelay + amix
  │     → -c:v copy -c:a aac 覆写音轨
  │ [9] 拷贝到 open/assets/upload/ai/（公开副本）
  │ [10] 写 status:done + output.mp4 路径
  │ [11] 调 chat-notify.php（如果配置了）
```

---

## 渲染参数

| 参数 | 默认 | 说明 |
|---|---|---|
| 分辨率 | 1080 × 1920 | 竖屏，移动端视频标准 |
| FPS | 30 | Motion Canvas 默认 |
| 编码 | H.264 + AAC | `-c:v libx264 -crf 23 -preset medium -c:a aac -b:a 128k` |
| 时长 | 由模板决定 | explainer 约 20s / 5 页，announcement 约 49s / 6 页 |

横屏视频需在 props 显式指定（暂未实现，保留接口）。

---

## 安装与初始化

```bash
cd vendor/usualtool/ut-video
composer install          # post-install-cmd 自动跑 install-engine.php
# install-engine.php 做的事：
#   1. 检查 Node.js >= 18
#   2. npm install（engine/package.json）
#   3. 拷贝 engine/ → runtime/ut-video/engine/

# 手动安装（如果 composer hook 没触发）
php install-engine.php
```

**依赖**：Node.js ≥ 18、Chrome / Chromium、ffmpeg（在 PATH 中）。

---

## 新增模板 checklist

1. 在 `engine/templates/` 下创建新目录，放 `template.cjs` / `schema.json` / `example.json`
2. `template.cjs` 实现 5 个接口：validate / estimateSeconds / build / narrationOffsets / narrationKeys（可选）
3. 用 Motion Canvas 3.17 API 写 TSX 场景，遵守上面的约束（等待用 tween、手动拆行、帧网格 fw()）
4. `npm install` 后跑 `node render-job.cjs <jobDir>` 端到端验证
5. vendor → runtime 同步（install-engine.php 或手动 copy）
6. 在 runtime 里再跑一遍渲染验证

---

## 常见问题

| 现象 | 原因 | 解决 |
|---|---|---|
| 视频尾句被截断 | 用了 waitFor 或 spawn 并发关键动画 | 全改成 tween 等待 + 页面内顺序执行 |
| 配音只有前两段，后面没了 | msedge-tts 单连接断流 | 每段独立 new MsEdgeTTS() + 重试 |
| 图片加载失败报 CORS | motion-canvas Img 用匿名跨域拉取 | 本地 copy / 网络下载落地到 engine/public/ |
| 图片路径找不到 | 相对路径按 cwd 解析，不是 jobDir | prepareImages() 已处理，自动按 jobDir 回退 |
| 渲染卡在 "moov atom not found" | 视频还在写，不是真报错 | 等 ffprobe 轮询返回 duration 即可 |
| ps5 Set-Content 带 BOM | PowerShell 默认 UTF-8 带 BOM | tts.cjs 做了 `.replace(/^\uFEFF/,'')` 容错 |
| 中文字体渲染成豆腐块 □□ | ffmpeg drawtext 找不到中文字体 | 用 motion-canvas Txt 组件渲染文字，不依赖 ffmpeg 字体 |

---

## License

Apache-2.0（同 UT Framework）。字体各自由其原始许可证覆盖：阿里巴巴普惠体免费商用，JetBrains Mono 和 Noto Serif SC 为 OFL。
