const SCENE = `
import {
  makeScene2D,
  Circle,
  Rect,
  Txt,
  Node,
  Gradient,
} from '@motion-canvas/2d';
import {
  waitFor,
  tween,
  all,
  any,
  spawn,
  easeOutCubic,
  easeOutBack,
  easeInOutSine,
  createRef,
  type Ref,
} from '@motion-canvas/core';

const PROPS = __PROPS_JSON__;

// 配音对齐：props.audio = { key: { src, duration } }（引擎 TTS 合成后注入，混流由 ffmpeg adelay 完成）
// key 映射：cover=封面、'0'..'n-1'=条目卡片、outro=结尾
const AUDIO = PROPS.audio || {};
const FPS = 30;
function fw(s: number): number {
  return Math.ceil(s * FPS - 0.001) / FPS;
}
const narrDur = (key: string): number => (AUDIO[key] ? Number(AUDIO[key].duration) || 0 : 0);

const PALETTES: Record<string, string[]> = {
  sunset: ['#ff8a3d', '#f43f5e', '#8b5cf6'],
  ocean: ['#22d3ee', '#3b82f6', '#6366f1'],
  candy: ['#fb7185', '#e879f9', '#a78bfa'],
  forest: ['#4ade80', '#10b981', '#0ea5e9'],
};
const PAL = PALETTES[PROPS.palette] || PALETTES.sunset;
const P = PROPS.orientation === 'landscape';
const W = P ? 1920 : 1080;
const H = P ? 1080 : 1920;
const INK = '#1e293b';
const SUB = '#5b6472';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function* drift(node: Node, bx: number, by: number, ax: number, ay: number, period: number) {
    while (true) {
      yield* tween(period, t => {
        const e = easeInOutSine(t);
        node.position.x(bx + ax * Math.sin(Math.PI * e));
        node.position.y(by + ay * Math.sin(Math.PI * e));
      });
      yield* tween(period, t => {
        const e = easeInOutSine(t);
        node.position.x(bx + ax * Math.sin(Math.PI * (1 - e)));
        node.position.y(by + ay * Math.sin(Math.PI * (1 - e)));
      });
    }
}

interface CardRefs {
  card: Ref<Rect>;
  chip: Ref<Rect>;
  name: Ref<Txt>;
  desc: Ref<Txt>;
}

export default makeScene2D(function* (view) {
  const BG = new Gradient({
    type: 'linear',
    from: [-W / 2, -H / 2],
    to: [W / 2, H / 2],
    stops: [
      { offset: 0, color: PAL[0] },
      { offset: 0.52, color: PAL[1] },
      { offset: 1, color: PAL[2] },
    ],
  });
  view.add(<Rect size={[W, H]} fill={BG} />);

  const rand = rng(7);
  const floatNodes: any[] = [];
  const floatSpecs: { ref: Ref<Circle>; x: number; y: number; ax: number; ay: number; p: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const ref = createRef<Circle>();
    const x = (rand() - 0.5) * (W - 200);
    const y = (rand() - 0.5) * (H - 200);
    const size = 180 + rand() * 340;
    floatSpecs.push({ ref, x, y, ax: 40 + rand() * 50, ay: 35 + rand() * 45, p: 6 + rand() * 4 });
    floatNodes.push(
      <Circle ref={ref} x={x} y={y} size={size} fill={'#ffffff'} opacity={0.08 + rand() * 0.07} />,
    );
  }
  view.add(<Node>{floatNodes}</Node>);
  for (const f of floatSpecs) {
    spawn(drift(f.ref(), f.x, f.y, f.ax, f.ay, f.p));
  }

  const pillW = Math.min(W - 200, PROPS.tag.length * 30 + 96);
  const alignLeft = P;
  const LX = -880;
  const LW = 760;
  const pillY = P ? -380 : -856;
  const titleY = P ? -244 : -712;
  const pill = createRef<Rect>();
  const title = createRef<Txt>();
  const TITLE = PROPS.title;
  view.add(
    <Rect
      ref={pill}
      x={alignLeft ? LX + pillW / 2 : 0}
      y={pillY}
      width={pillW}
      height={62}
      radius={31}
      fill={'rgba(255,255,255,0.16)'}
      stroke={'rgba(255,255,255,0.40)'}
      lineWidth={1.5}
      scale={0}
    >
      <Txt fontFamily={'CN'} fontWeight={500} fontSize={28} fill={'#ffffff'} letterSpacing={3}>
        {PROPS.tag}
      </Txt>
    </Rect>,
  );
  view.add(
    <Txt
      ref={title}
      x={alignLeft ? LX + LW / 2 : 0}
      y={titleY + 44}
      width={alignLeft ? LW : W - 140}
      textAlign={alignLeft ? 'left' : 'center'}
      fontFamily={'CN'}
      fontWeight={900}
      fontSize={P ? 92 : 108}
      fill={'#ffffff'}
      shadowColor={'rgba(0,0,0,0.25)'}
      shadowBlur={24}
      shadowOffset={[0, 8]}
      opacity={0}
      rotation={alignLeft ? -0.5 : 2}
    />,
  );
  title().text(TITLE);
  yield* any(
    tween(fw(0.5), t => pill().scale(easeOutBack(t))),
    tween(fw(0.6), t => {
      title().opacity(t);
      title().position.y(titleY + 44 * (1 - easeOutCubic(t)));
      title().rotation((alignLeft ? -0.5 : 2) * (1 - easeOutBack(t)));
    }),
  );

  // 等待必须用 tween 而非 waitFor：waitFor 提前一帧退出且与并发线程互相干扰，
  // 逐段累计导致成片比时间线短、配音尾句被截。
  const animC = fw(0.5);
  if (narrDur('cover')) {
    yield* tween(fw(Math.max(0.3, narrDur('cover') + 0.5 - animC)), () => {});
  }

  const n = PROPS.items.length;
  const cardW = P ? 740 : 920;
  const cardH = n >= 4 ? (P ? 158 : 210) : (P ? 178 : 234);
  const gap = n >= 4 ? (P ? 198 : 300) : (P ? 234 : 350);
  const itemsCenterY = P ? -30 : -56;
  const startY = itemsCenterY - ((n - 1) * gap) / 2;
  const cardX = P ? 430 : 0;

  const refs: CardRefs[] = [];
  const cardAnim = fw(0.45) + fw(0.35) + fw(0.15);
  for (let i = 0; i < n; i++) {
    const r: CardRefs = {
      card: createRef<Rect>(),
      chip: createRef<Rect>(),
      name: createRef<Txt>(),
      desc: createRef<Txt>(),
    };
    refs.push(r);
    const spec = PROPS.items[i];
    const y = startY + i * gap;
    const zig = P ? 0 : (i % 2 === 1 ? 22 : -22);
    const textX = -(cardW / 2 - 62) + 42 + 30;
    const textW = cardW - 2 * 62 - 84 - 30;
    view.add(
      <Rect
        ref={r.card}
        x={cardX + zig}
        y={y + 40}
        width={cardW}
        height={cardH}
        radius={28}
        fill={'#ffffff'}
        shadowColor={'rgba(0,0,0,0.18)'}
        shadowBlur={30}
        shadowOffset={[0, 12]}
        opacity={0}
        scale={0.82}
      >
        <Rect
          ref={r.chip}
          width={84}
          height={84}
          radius={26}
          x={-(cardW / 2 - 62)}
          fill={new Gradient({
            type: 'linear',
            from: [-42, -42],
            to: [42, 42],
            stops: [
              { offset: 0, color: PAL[0] },
              { offset: 1, color: PAL[2] },
            ],
          })}
          shadowColor={'rgba(0,0,0,0.22)'}
          shadowBlur={16}
          shadowOffset={[0, 8]}
          opacity={0}
        >
          <Txt fontFamily={'CN'} fontWeight={800} fontSize={36} fill={'#ffffff'}>
            {String(i + 1).padStart(2, '0')}
          </Txt>
        </Rect>
        <Txt
          ref={r.name}
          x={textX + textW / 2}
          y={spec.desc ? -38 : 0}
          width={textW}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={700}
          fontSize={P ? 38 : 44}
          fill={INK}
        >
          {spec.name}
        </Txt>
        {spec.desc ? (
          <Txt
            ref={r.desc}
            x={textX + textW / 2}
            y={40}
            width={textW}
            textAlign={'left'}
            fontFamily={'CN'}
            fontWeight={400}
            fontSize={P ? 25 : 27}
            fill={SUB}
          >
            {spec.desc}
          </Txt>
        ) : null}
      </Rect>,
    );
    yield* any(
      tween(fw(0.45), t => {
        r.card().opacity(t);
        r.card().scale(0.82 + 0.18 * easeOutBack(t));
      }),
      tween(fw(0.5), t => r.card().position.y(y + 40 - 40 * easeOutCubic(t))),
    );
    yield* tween(fw(0.35), t => {
      r.chip().opacity(easeOutCubic(t));
      r.chip().scale(0.7 + 0.3 * easeOutBack(t));
    });
    yield* tween(fw(0.15), () => {});
    if (narrDur(String(i))) {
      yield* tween(fw(Math.max(0.2, narrDur(String(i)) + 0.5 - cardAnim)), () => {});
    }
  }

  const bottom = startY + (n - 1) * gap + cardH / 2;
  const outroY = P ? 320 : Math.max(700, bottom + 215);
  const line2W = Math.min(W - 200, PROPS.outro.line2.length * 24 + 88);
  const out = createRef<Node>();
  view.add(
    <Node ref={out} y={outroY} opacity={0}>
      <Txt
        x={alignLeft ? LX + LW / 2 : 0}
        width={alignLeft ? LW : W - 140}
        textAlign={alignLeft ? 'left' : 'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 56 : 64}
        fill={'#ffffff'}
        shadowColor={'rgba(0,0,0,0.25)'}
        shadowBlur={22}
        shadowOffset={[0, 8]}
      >
        {PROPS.outro.line1}
      </Txt>
      <Rect
        y={P ? 96 : 104}
        x={alignLeft ? LX + line2W / 2 : 0}
        width={line2W}
        height={58}
        radius={29}
        fill={'rgba(255,255,255,0.18)'}
        stroke={'rgba(255,255,255,0.35)'}
        lineWidth={1.5}
      >
        <Txt fontFamily={'CN'} fontWeight={500} fontSize={26} fill={'#ffffff'} letterSpacing={2}>
          {PROPS.outro.line2}
        </Txt>
      </Rect>
    </Node>,
  );
  yield* all(
    tween(fw(0.5), t => out().opacity(t)),
    tween(fw(0.55), t => out().position.y(outroY + 28 * (1 - easeOutCubic(t)))),
  );
  const animO = fw(0.55);
  if (narrDur('outro')) {
    yield* tween(fw(Math.max(0.4, narrDur('outro') + 1.3 - animO)), () => {});
  } else {
    yield* tween(fw(0.8), () => {});
    yield* tween(fw(PROPS.hold), () => {});
  }
});
`;

const HEX = /^#[0-9a-fA-F]{6}$/;

function validate(props) {
  const errors = [];
  if (!props || typeof props !== 'object') {
    return ['props must be an object'];
  }
  if (props.orientation && !['portrait', 'landscape'].includes(props.orientation)) {
    errors.push('orientation must be portrait or landscape');
  }
  const palettes = ['sunset', 'ocean', 'candy', 'forest'];
  if (props.palette && !palettes.includes(props.palette)) {
    errors.push('palette must be one of: ' + palettes.join(', '));
  }
  if (typeof props.tag !== 'string' || !props.tag) errors.push('tag is required');
  if (props.tag && props.tag.length > 16) errors.push('tag max 16 chars');
  if (typeof props.title !== 'string' || !props.title) errors.push('title is required');
  if (props.title && props.title.length > 14) errors.push('title max 14 chars');
  if (!Array.isArray(props.items) || props.items.length < 2 || props.items.length > 4) {
    errors.push('items needs 2-4 items');
  }
  (props.items || []).forEach((s, i) => {
    if (!s.name) errors.push('items[' + i + '] missing name');
    if (s.name && s.name.length > 12) errors.push('items[' + i + '].name max 12 chars');
    if (s.desc && s.desc.length > 22) errors.push('items[' + i + '].desc max 22 chars');
  });
  if (!props.outro || !props.outro.line1 || !props.outro.line2) errors.push('outro.line1/line2 required');
  if (props.outro && props.outro.line1 && props.outro.line1.length > 14) errors.push('outro.line1 max 14 chars');
  if (props.outro && props.outro.line2 && props.outro.line2.length > 20) errors.push('outro.line2 max 20 chars');
  if (props.hold !== undefined && (typeof props.hold !== 'number' || props.hold < 0 || props.hold > 10)) {
    errors.push('hold must be 0-10 seconds');
  }
  return errors;
}

function build(props) {
  const normalized = {
    orientation: props.orientation || 'portrait',
    palette: props.palette || 'sunset',
    tag: props.tag,
    title: props.title,
    items: props.items.map(s => ({
      name: s.name,
      desc: s.desc || '',
    })),
    outro: { line1: props.outro.line1, line2: props.outro.line2 },
    hold: Math.min(10, Math.max(0, Number(props.hold) || 0)),
    audio: props.audio || {},
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

// 模块级帧网格取整：narrationOffsets 的理想时间线必须与场景内 fw() 公式一致
const FPS = 30;
function fw(s) {
  return Math.ceil(s * FPS - 0.001) / FPS;
}

// 各段配音的理想起点（秒）与总时长，render-job 用它做 ffmpeg adelay 定位
function narrationOffsets(props) {
  const A = props.audio || {};
  const dur = k => (A[k] && Number(A[k].duration)) || 0;
  const offsets = {};
  let t = 0;
  const animC = fw(0.5);
  const dc = dur('cover');
  if (dc) offsets.cover = t;
  t += dc ? Math.max(animC + fw(0.3), dc + 0.5) : animC;
  const cardAnim = fw(0.45) + fw(0.35) + fw(0.15);
  (Array.isArray(props.items) ? props.items : []).forEach((s, i) => {
    const di = dur(String(i));
    if (di) offsets[String(i)] = t;
    t += di ? Math.max(cardAnim + fw(0.2), di + 0.5) : cardAnim;
  });
  const animO = fw(0.55);
  const doo = dur('outro');
  if (doo) offsets.outro = t;
  // 结尾多留 1.3 秒：保证尾句完整
  t += doo ? Math.max(animO + fw(0.4), doo + 1.3) : animO + fw(0.8) + fw(Number(props.hold) || 0);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'pop-gradient',
  width: p => ((p && p.orientation === 'landscape') ? 1920 : 1080),
  height: p => ((p && p.orientation === 'landscape') ? 1080 : 1920),
  background: p => {
    const palettes = {
      sunset: '#f43f5e',
      ocean: '#3b82f6',
      candy: '#e879f9',
      forest: '#10b981',
    };
    return palettes[(p && p.palette) || 'sunset'];
  },
  validate,
  build,
  narrationOffsets,
  estimateSeconds(props) {
    const n = (props.items || []).length || 2;
    const hold = Number(props.hold) || 0;
    const A = props.audio || {};
    const hasAudio = Object.keys(A).some(k => Number(A[k] && A[k].duration) > 0);
    if (hasAudio) return Math.round(narrationOffsets(props).total * 10) / 10;
    return Math.round((0.55 + n * 0.95 + hold) * 10) / 10;
  },
};
