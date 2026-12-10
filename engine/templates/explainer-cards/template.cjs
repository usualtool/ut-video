const SCENE = `
import {
  makeScene2D,
  Circle,
  Rect,
  Txt,
  Node,
  Line,
  Gradient,
} from '@motion-canvas/2d';
import {
  waitFor,
  tween,
  all,
  spawn,
  easeOutCubic,
  easeOutExpo,
  easeOutQuart,
  easeOutBack,
  createRef,
  type Ref,
} from '@motion-canvas/core';

const PROPS = __PROPS_JSON__;

const INK = '#232733';
const INK_SOFT = '#565d6e';
const BASE = '#fafafc';
const P = false;
const W = P ? 1920 : 1080;
const H = P ? 1080 : 1920;

const THEMES: Record<string, { accent: string; deep: string }> = {
  purple: { accent: '#8b5cf6', deep: '#3b2a6e' },
  blue: { accent: '#2563eb', deep: '#1e3a8a' },
  red: { accent: '#dc2626', deep: '#7f1d1d' },
  green: { accent: '#16a34a', deep: '#14532d' },
  orange: { accent: '#ea580c', deep: '#7c2d12' },
  teal: { accent: '#0d9488', deep: '#134e4a' },
};

function theme(name?: string) {
  return THEMES[name || 'blue'] || THEMES.blue;
}

function rgba(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function textW(s: string, fs: number): number {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 127 ? fs : fs * 0.58;
  return w;
}

interface PageRefs {
  node: Ref<Node>;
  title: Ref<Txt>;
  subtitle: Ref<Txt>;
  bullets: Ref<Node>[];
}

function pill(text: string, accent: string, fs: number, y: number, x: number): [JSX.Element, Ref<Node>] {
  const ref = createRef<Node>();
  const w = textW(text, fs) + fs * 1.35;
  const h = fs * 1.9;
  return ([
    <Node ref={ref} x={x} y={y} opacity={0}>
      <Rect width={w} height={h} radius={h / 2} fill={'rgba(255,255,255,0.85)'} stroke={rgba(accent, 0.75)} lineWidth={1.6} />
      <Txt fontFamily={'CN'} fontWeight={600} fontSize={fs} fill={accent}>{text}</Txt>
    </Node>,
    ref,
  ]) as any;
}

function blob(x: number, y: number, r: number, accent: string, a: number): JSX.Element {
  return (
    <Rect x={x} y={y} width={r * 2} height={r * 2} fill={new Gradient({
      type: 'radial',
      from: [0, 0],
      fromRadius: 0,
      to: [0, 0],
      toRadius: r,
      stops: [
        { offset: 0, color: rgba(accent, a) },
        { offset: 1, color: rgba(accent, 0) },
      ],
    })} />
  );
}

function bgLayer(accent: string, tint: string): JSX.Element[] {
  return ([
    <Rect width={W} height={H} fill={tint} />,
    blob(P ? -W * 0.18 : -W * 0.22, -H * 0.30, P ? 620 : 480, accent, 0.26),
    blob(W * 0.24, H * 0.16, P ? 700 : 520, accent, 0.14),
    blob(-W * 0.10, H * 0.42, P ? 560 : 430, accent, 0.10),
  ]) as any;
}

function deco(kind: string, x: number, y: number, fs: number, rot: number): JSX.Element {
  return (
    <Txt x={x} y={y} fontFamily={'CN'} fontWeight={700} fontSize={fs} fill={'rgba(35,39,51,0.10)'} rotation={rot}>{kind}</Txt>
  );
}

const LX = -W / 2 + 110;
const CW = W - 220;

// 播放器会把每个动画时长向下量化到整帧，逐段累计导致成片比时间线短数秒、配音尾句被截断。
// 所有时长统一向上取整到 30fps 帧网格（与 project.meta fps 一致），保证成片时间线 >= 理想时间线。
const FPS = 30;
function fw(s: number): number {
  return Math.ceil(s * FPS - 0.001) / FPS;
}

export default makeScene2D(function* (view) {
  view.add(<Rect size={[W, H]} fill={BASE} />);

  // 配音对齐：props.audio = { key: { src, duration } }（引擎 TTS 合成后注入，混流在渲染完成后由 ffmpeg 完成）
  // 场景内只按 duration 控制各段停留时长；各段音频的精确起点由 narrationOffsets() 计算并交给 ffmpeg 定位
  const AUDIO: Record<string, { src: string; duration: number }> = PROPS.audio || {};
  const narrDur = (key: string): number => (AUDIO[key] ? Number(AUDIO[key].duration) || 0 : 0);

  const cover = createRef<Node>();
  const cKicker = createRef<Node>();
  const cTitle = createRef<Txt>();
  const cHigh = createRef<Txt>();
  const cPills: Ref<Node>[] = [];
  const th0 = theme('purple');
  let cKickY = P ? -430 : -705;
  let cTitleY = P ? -310 : -570;
  let cHighY = P ? -200 : -452;
  let cPillY = P ? -60 : -298;
  {
    const cdy = -80 - ((cKickY - 30) + (cPillY + 40)) / 2;
    cKickY += cdy;
    cTitleY += cdy;
    cHighY += cdy;
    cPillY += cdy;
  }
  view.add(
    <Node ref={cover} opacity={0}>
      {bgLayer(th0.accent, '#f7f6fb')}
      {deco('</>', W / 2 - 150, -H / 2 + 150, 64, 10)}
      {deco('{ }', -W / 2 + 140, H / 2 - 160, 56, -8)}
      <Node ref={cKicker} y={cKickY} opacity={0}>
        <Rect x={-(textW(PROPS.kicker, 46) + 6 * PROPS.kicker.length) / 2 - 66} width={58} height={2.5} fill={rgba(th0.accent, 0.8)} />
        <Txt fontFamily={'CN'} fontWeight={600} fontSize={46} fill={INK_SOFT} letterSpacing={6}>{PROPS.kicker}</Txt>
        <Rect x={(textW(PROPS.kicker, 46) + 6 * PROPS.kicker.length) / 2 + 66} width={58} height={2.5} fill={rgba(th0.accent, 0.8)} />
      </Node>
      <Txt
        ref={cTitle}
        y={cTitleY}
        width={W - 160}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 84 : 96}
        fill={INK}
        opacity={0}
      >
        {PROPS.cover.title}
      </Txt>
      <Txt
        ref={cHigh}
        y={cHighY}
        width={W - 160}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 84 : 96}
        fill={th0.accent}
        opacity={0}
      >
        {PROPS.cover.highlight}
      </Txt>
    </Node>,
  );
  {
    const cTags = PROPS.cover.tags;
    const fs = 40;
    const gap = 16;
    const widths = cTags.map((t: string) => textW(t, fs) + fs * 1.5);
    const total = widths.reduce((a: number, b: number) => a + b, 0) + gap * (cTags.length - 1);
    let x = -total / 2;
    for (let i = 0; i < cTags.length; i++) {
      x += widths[i] / 2;
      const [jsx, ref] = pill(cTags[i], th0.accent, fs, cPillY, x);
      cPills.push(ref);
      cover().add(jsx);
      x += widths[i] / 2 + gap;
    }
  }

  yield* tween(fw(0.5), t => {
    cover().opacity(t);
    cKicker().opacity(t);
    cKicker().position.y(cKickY + 18 * (1 - easeOutCubic(t)));
  });
  yield* tween(fw(0.55), t => {
    cTitle().opacity(t);
    cTitle().position.y(cTitleY + 34 * (1 - easeOutQuart(t)));
  });
  yield* tween(fw(0.55), t => {
    cHigh().opacity(t);
    cHigh().position.y(cHighY + 34 * (1 - easeOutQuart(t)));
  });
  for (const pr of cPills) {
    spawn(function* () {
      yield* tween(fw(0.35), t => {
        pr().opacity(t);
        pr().scale(0.7 + 0.3 * easeOutBack(t));
      });
    });
    yield* tween(fw(0.07), () => {});
  }
  if (narrDur('cover')) {
    const animT = fw(0.5) + fw(0.55) + fw(0.55) + cPills.length * fw(0.07);
    // 等待必须用 tween 而非 waitFor：waitFor 提前一帧退出（targetTime - step > fixed），
    // 且与 spawn 并发收尾时会被截断，逐段累计导致成片比时间线短、配音尾句被截。
    yield* tween(fw(Math.max(0.3, narrDur('cover') + 0.5 - animT)), () => {});
  } else {
    yield* tween(fw(0.45 + (PROPS.hold.cover || 1)), () => {});
  }
  yield* tween(fw(0.4), t => cover().opacity(1 - t));

  for (let pi = 0; pi < PROPS.pages.length; pi++) {
    const spec = PROPS.pages[pi];
    const th = theme(spec.theme);
    const node = createRef<Node>();
    const title = createRef<Txt>();
    const subtitle = createRef<Txt>();
    const bullets: Ref<Node>[] = [];
    let titleY = P ? -360 : -660;
    let subY = P ? -248 : -528;
    let bStart = P ? -130 : -400;
    const bGap = P ? 96 : 110;
    {
      const titleTop = titleY - (P ? 96 : 112) * 0.72;
      const blockBottom = bStart + (spec.bullets.length - 1) * bGap + 44;
      const dy = -60 - (titleTop + blockBottom) / 2;
      titleY += dy;
      subY += dy;
      bStart += dy;
    }
    view.add(
      <Node ref={node} opacity={0}>
        {bgLayer(th.accent, '#fbfbfd')}
        {deco('</>', W / 2 - 150, -H / 2 + 150, 64, 10)}
        {deco('{ }', -W / 2 + 140, H / 2 - 160, 56, -8)}
        <Txt
          ref={title}
          y={titleY + 30}
          x={LX + CW / 2}
          width={CW}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={900}
          fontSize={P ? 96 : 112}
          fill={th.deep}
          opacity={0}
        >
          {spec.title}
        </Txt>
        <Txt
          ref={subtitle}
          y={subY + 20}
          x={LX + CW / 2}
          width={CW}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={700}
          fontSize={P ? 44 : 54}
          fill={th.accent}
          opacity={0}
        >
          {spec.subtitle}
        </Txt>
      </Node>,
    );
    spec.bullets.forEach((b: string, i: number) => {
      const bref = createRef<Node>();
      const by = bStart + i * bGap;
      node().add(
        <Node ref={bref} x={LX} y={by} opacity={0}>
          <Line
            points={[[-6, 2], [2, 12], [20, -10]]}
            stroke={th.accent}
            lineWidth={6}
            lineCap={'round'}
            lineJoin={'round'}
            x={P ? 22 : 26}
          />
          <Txt
            x={(P ? 22 : 26) + 62 + (CW - 90) / 2 - (P ? 22 : 26)}
            width={CW - 90}
            textAlign={'left'}
            fontFamily={'CN'}
            fontWeight={500}
            fontSize={P ? 44 : 56}
            fill={INK}
          >
            {b}
          </Txt>
        </Node>,
      );
      bullets.push(bref);
    });

    yield* tween(fw(0.4), t => node().opacity(t));
    yield* all(
      tween(fw(0.5), t => {
        title().opacity(t);
        title().position.y(titleY + 30 * (1 - easeOutQuart(t)));
      }),
    );
    yield* tween(fw(0.4), t => {
      subtitle().opacity(t);
      subtitle().position.y(subY + 20 * (1 - easeOutCubic(t)));
    });
    for (const b of bullets) {
      spawn(function* () {
        yield* tween(fw(0.4), t => {
          b().opacity(t);
          b().scale(0.85 + 0.15 * easeOutCubic(t));
        });
      });
      yield* tween(fw(0.28), () => {});
    }
    if (narrDur(String(pi))) {
      const pAnim = fw(0.4) + fw(0.5) + fw(0.4) + bullets.length * fw(0.28);
      yield* tween(fw(Math.max(0.4, narrDur(String(pi)) + 0.5 - pAnim)), () => {});
      yield* tween(fw(0.55), () => {});
    } else {
      yield* tween(fw(0.55 + (PROPS.hold.page || 1.6)), () => {});
    }
    yield* tween(fw(0.38), t => node().opacity(1 - t));
    yield* tween(fw(0.16), () => {});
  }

  const out = createRef<Node>();
  const oLine1 = createRef<Txt>();
  const oLine2 = createRef<Txt>();
  const thE = theme('teal');
  view.add(
    <Node ref={out} opacity={0}>
      {bgLayer(thE.accent, '#f6fafa')}
      {deco('{ }', W / 2 - 160, -H / 2 + 170, 60, 8)}
      {deco('</>', -W / 2 + 150, H / 2 - 170, 56, -10)}
      <Txt
        ref={oLine1}
        y={P ? -95 : -115}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 72 : 84}
        fill={INK}
        opacity={0}
      >
        {PROPS.outro.line1}
      </Txt>
      <Txt
        ref={oLine2}
        y={P ? 5 : -7}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 72 : 84}
        fill={thE.deep}
        opacity={0}
      >
        {PROPS.outro.line2}
      </Txt>
    </Node>,
  );
  yield* tween(fw(0.45), t => out().opacity(t));
  yield* all(
    tween(fw(0.55), t => {
      oLine1().opacity(t);
      oLine1().position.y((P ? -95 : -115) + 30 * (1 - easeOutQuart(t)));
    }),
  );
  yield* tween(fw(0.55), t => {
    oLine2().opacity(t);
    oLine2().position.y((P ? 5 : -7) + 30 * (1 - easeOutQuart(t)));
  });
  const animO = fw(0.45) + fw(0.55) + fw(0.55);
  if (narrDur('outro')) {
    yield* tween(fw(Math.max(0.4, narrDur('outro') + 1.3 - animO)), () => {});
  } else {
    yield* tween(fw(0.6 + (PROPS.hold.outro || 1)), () => {});
  }
});
`;

// 模块级帧网格取整：narrationOffsets 的理想时间线必须与场景内 fw() 公式一致
const FPS = 30;
function fw(s) {
  return Math.ceil(s * FPS - 0.001) / FPS;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const THEMES = ['purple', 'blue', 'red', 'green', 'orange', 'teal'];

function vw(s) {
  let w = 0;
  for (const ch of String(s)) w += ch.charCodeAt(0) > 127 ? 1 : 0.58;
  return w;
}

function validate(props) {
  const errors = [];
  if (!props || typeof props !== 'object') {
    return ['props must be an object'];
  }
  if (props.orientation && props.orientation !== 'portrait') {
    errors.push('orientation must be portrait (landscape not supported)');
  }
  if (typeof props.kicker !== 'string' || !props.kicker) errors.push('kicker is required');
  if (props.kicker && vw(props.kicker) > 10) errors.push('kicker max width 10 (CJK=1, latin=0.58)');
  const c = props.cover;
  if (!c || typeof c !== 'object') errors.push('cover is required');
  if (c) {
    if (!c.title || vw(c.title) > 8) errors.push('cover.title required, max width 8');
    if (!c.highlight || vw(c.highlight) > 8) errors.push('cover.highlight required, max width 8');
    if (!Array.isArray(c.tags) || c.tags.length < 2 || c.tags.length > 5) errors.push('cover.tags needs 2-5 items');
    (c.tags || []).forEach((t, i) => { if (!t || vw(t) > 6) errors.push('cover.tags[' + i + '] max width 6'); });
  }
  if (!Array.isArray(props.pages) || props.pages.length < 2 || props.pages.length > 8) {
    errors.push('pages needs 2-8 pages');
  }
  (props.pages || []).forEach((p, i) => {
    if (!p || typeof p !== 'object') { errors.push('pages[' + i + '] must be object'); return; }
    if (!p.title || vw(p.title) > 9) errors.push('pages[' + i + '].title required, max width 9');
    if (!p.subtitle || vw(p.subtitle) > 15) errors.push('pages[' + i + '].subtitle required, max width 15');
    if (p.theme && !THEMES.includes(p.theme)) errors.push('pages[' + i + '].theme must be one of ' + THEMES.join('/'));
    if (!Array.isArray(p.bullets) || p.bullets.length < 2 || p.bullets.length > 10) errors.push('pages[' + i + '].bullets needs 2-10 items');
    (p.bullets || []).forEach((b, j) => { if (!b || vw(b) > 13) errors.push('pages[' + i + '].bullets[' + j + '] max width 13'); });
  });
  const o = props.outro;
  if (!o || typeof o !== 'object') errors.push('outro is required');
  if (o) {
    if (!o.line1 || vw(o.line1) > 7) errors.push('outro.line1 required, max width 7');
    if (!o.line2 || vw(o.line2) > 8) errors.push('outro.line2 required, max width 8');
  }
  const h = props.hold || {};
  for (const k of ['cover', 'page', 'outro']) {
    if (h[k] !== undefined && (typeof h[k] !== 'number' || h[k] < 0 || h[k] > 8)) {
      errors.push('hold.' + k + ' must be 0-8 seconds');
    }
  }
  return errors;
}

function holdVal(h, key, def) {
  const v = h && h[key];
  return (typeof v === 'number' && v >= 0 && v <= 8) ? v : def;
}

function build(props) {
  const normalized = {
    orientation: 'portrait',
    kicker: props.kicker,
    cover: { title: props.cover.title, highlight: props.cover.highlight, tags: props.cover.tags },
    pages: props.pages.map(p => ({
      title: p.title,
      subtitle: p.subtitle,
      theme: p.theme || 'blue',
      bullets: p.bullets,
    })),
    outro: { line1: props.outro.line1, line2: props.outro.line2 },
    audio: props.audio || {},
    hold: {
      cover: holdVal(props.hold, 'cover', 1),
      page: holdVal(props.hold, 'page', 1.6),
      outro: holdVal(props.hold, 'outro', 1),
    },
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

// 配音时间线：必须与场景内的停留时长公式完全一致
function narrationOffsets(props) {
  const A = props.audio || {};
  const dur = (k) => (A[k] && Number(A[k].duration)) || 0;
  const offsets = {};
  let t = 0;
  const nTags = Array.isArray(props.cover && props.cover.tags) ? props.cover.tags.length : 0;
  const animC = fw(0.5) + fw(0.55) + fw(0.55) + nTags * fw(0.07);
  const dc = dur('cover');
  if (dc) offsets.cover = t;
  t += Math.max(animC + fw(0.3), dc + 0.5) + fw(0.4);
  (Array.isArray(props.pages) ? props.pages : []).forEach((p, i) => {
    const nB = p && Array.isArray(p.bullets) ? p.bullets.length : 0;
    const anim = fw(0.4) + fw(0.5) + fw(0.4) + nB * fw(0.28);
    const dp = dur(String(i));
    if (dp) offsets[String(i)] = t;
    t += Math.max(anim + fw(0.4), dp + 0.5) + fw(0.55) + fw(0.38) + fw(0.16);
  });
  const animO = fw(0.45) + fw(0.55) + fw(0.55);
  const doo = dur('outro');
  if (doo) offsets.outro = t;
  // 结尾多留 1.3 秒：保证尾句完整；t 累计使用帧网格值与场景实际时长一致
  t += Math.max(animO + fw(0.4), doo + 1.3);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'explainer-cards',
  width: () => 1080,
  height: () => 1920,
  background: '#fafafc',
  validate,
  build,
  narrationOffsets,
  estimateSeconds(props) {
    const n = Array.isArray(props.pages) ? props.pages.length : 2;
    const h = props.hold || {};
    const A = props.audio || {};
    const ad = (k) => (A[k] && Number(A[k].duration)) || 0;
    const cover = ad('cover') ? Math.max(2.0, ad('cover') + 0.6) : 2.0 + (Number(h.cover) || 1);
    let pages = 0;
    for (let i = 0; i < n; i++) {
      const p = Array.isArray(props.pages) ? props.pages[i] : null;
      const nB = p && Array.isArray(p.bullets) ? p.bullets.length : 4;
      pages += ad(String(i)) ? Math.max(2.2 + nB * 0.28 + 0.55, ad(String(i)) + 0.7) : 2.2 + nB * 0.28 + (Number(h.page) || 1.6);
    }
    const outro = ad('outro') ? Math.max(2.4, ad('outro') + 0.9) : 2.4 + (Number(h.outro) || 1);
    return Math.round((cover + pages + outro) * 10) / 10;
  },
};
