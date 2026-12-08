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
  easeOutExpo,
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

const ACC = PROPS.accent;
const P = PROPS.orientation === 'landscape';
const W = P ? 1920 : 1080;
const H = P ? 1080 : 1920;

function tint(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function lighten(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + Math.round(255 * amt));
  const g = Math.min(255, ((n >> 8) & 255) + Math.round(255 * amt));
  const b = Math.min(255, (n & 255) + Math.round(255 * amt));
  return '#' + ((r << 16) + (g << 8) + b).toString(16).padStart(6, '0');
}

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

interface ItemRefs {
  card: Ref<Rect>;
  num: Ref<Rect>;
  name: Ref<Txt>;
  desc: Ref<Txt>;
}

export default makeScene2D(function* (view) {
  const BG = new Gradient({
    type: 'linear',
    from: [0, -H / 2],
    to: [0, H / 2],
    stops: [
      { offset: 0, color: '#050810' },
      { offset: 0.55, color: '#0a0f26' },
      { offset: 1, color: '#0d1430' },
    ],
  });
  view.add(<Rect size={[W, H]} fill={BG} />);

  const blob1 = createRef<Circle>();
  const blob2 = createRef<Circle>();
  const blob3 = createRef<Circle>();
  const b1 = P ? [-620, -430] : [-430, -640];
  const b2 = P ? [760, 340] : [510, 430];
  const b3 = P ? [-140, 530] : [-130, 840];
  const s1 = P ? 1250 : 1050;
  const s2 = P ? 1000 : 880;
  const s3 = P ? 800 : 720;
  view.add(<Circle ref={blob1} x={b1[0]} y={b1[1]} size={s1} fill={ACC} opacity={0.26} />);
  view.add(<Circle ref={blob2} x={b2[0]} y={b2[1]} size={s2} fill={'#8b5cf6'} opacity={0.24} />);
  view.add(<Circle ref={blob3} x={b3[0]} y={b3[1]} size={s3} fill={'#38bdf8'} opacity={0.18} />);
  spawn(drift(blob1(), b1[0], b1[1], 90, 70, 7));
  spawn(drift(blob2(), b2[0], b2[1], -70, 90, 9));
  spawn(drift(blob3(), b3[0], b3[1], 80, -60, 8));

  const rand = rng(20261207);
  const dotSpecs: { ref: Ref<Circle>; base: number; dur: number; delay: number }[] = [];
  const dotNodes: any[] = [];
  for (let i = 0; i < 26; i++) {
    const ref = createRef<Circle>();
    const base = 0.14 + rand() * 0.4;
    dotSpecs.push({ ref, base, dur: 1.8 + rand() * 2.4, delay: rand() * 3.2 });
    dotNodes.push(
      <Circle
        ref={ref}
        x={(rand() - 0.5) * (W - 140)}
        y={(rand() - 0.5) * (H - 140)}
        size={2 + rand() * 3}
        fill={'#dbe6ff'}
        opacity={base}
      />,
    );
  }
  view.add(<Node>{dotNodes}</Node>);
  for (const d of dotSpecs) {
    spawn(function* () {
      yield* waitFor(d.delay);
      while (true) {
        yield* tween(d.dur, t => d.ref().opacity(d.base + (1 - d.base) * Math.sin(Math.PI * t)));
      }
    });
  }

  view.add(
    <Rect
      width={W - 88}
      height={H - 88}
      radius={36}
      stroke={'rgba(255,255,255,0.10)'}
      lineWidth={1.5}
      fill={null}
    />,
  );

  const alignLeft = P;
  const LX = -860;
  const LW = 800;
  const tagY = P ? -370 : -856;
  const titleY = P ? -238 : -726;
  const barY = P ? -140 : -628;
  const tag = createRef<Txt>();
  const title = createRef<Txt>();
  const bar = createRef<Rect>();
  const TITLE = PROPS.title;
  view.add(
    <Txt
      ref={tag}
      x={alignLeft ? LX + LW / 2 : 0}
      y={tagY}
      width={alignLeft ? LW : W - 140}
      textAlign={alignLeft ? 'left' : 'center'}
      fontFamily={'CN'}
      fontWeight={700}
      fontSize={30}
      fill={lighten(ACC, 0.25)}
      letterSpacing={10}
      opacity={0}
    >
      {PROPS.tag}
    </Txt>,
  );
  view.add(
    <Txt
      ref={title}
      x={alignLeft ? LX + LW / 2 : 0}
      y={titleY}
      width={alignLeft ? LW : W - 120}
      textAlign={alignLeft ? 'left' : 'center'}
      fontFamily={'CN'}
      fontWeight={900}
      fontSize={P ? 96 : 106}
      fill={'#f2f6ff'}
    />,
  );
  tag().position.y(tagY + 26);
  title().text('');
  yield* any(
    tween(fw(0.5), t => {
      tag().opacity(t);
      tag().position.y(tagY + 26 * (1 - easeOutCubic(t)));
    }),
    tween(fw(0.85), t => {
      title().text(TITLE.slice(0, Math.round(t * TITLE.length)));
    }),
  );
  view.add(
    <Rect
      ref={bar}
      x={alignLeft ? LX + 120 : 0}
      y={barY}
      size={[240, 8]}
      radius={4}
      fill={new Gradient({
        type: 'linear',
        from: [-120, 0],
        to: [120, 0],
        stops: [
          { offset: 0, color: ACC },
          { offset: 1, color: '#8b5cf6' },
        ],
      })}
      scaleX={0}
    />,
  );
  yield* bar().scale.x(1, fw(0.5), easeOutExpo);

  // 等待必须用 tween 而非 waitFor：waitFor 提前一帧退出且与并发线程互相干扰，
  // 逐段累计导致成片比时间线短、配音尾句被截。
  const animC = fw(0.5) + fw(0.5);
  if (narrDur('cover')) {
    yield* tween(fw(Math.max(0.3, narrDur('cover') + 0.5 - animC)), () => {});
  }

  const n = PROPS.items.length;
  const cardW = P ? 760 : 920;
  const cardH = n >= 4 ? (P ? 160 : 216) : (P ? 180 : 236);
  const gap = n >= 4 ? (P ? 196 : 296) : (P ? 232 : 348);
  const itemsCenterY = P ? -30 : -60;
  const startY = itemsCenterY - ((n - 1) * gap) / 2;
  const cardX = P ? 430 : 0;

  const refs: ItemRefs[] = [];
  const cardAnim = fw(0.45) + fw(0.3) + fw(0.4);
  for (let i = 0; i < n; i++) {
    const r: ItemRefs = {
      card: createRef<Rect>(),
      num: createRef<Rect>(),
      name: createRef<Txt>(),
      desc: createRef<Txt>(),
    };
    refs.push(r);
    const spec = PROPS.items[i];
    const y = startY + i * gap;
    const textX = -(cardW / 2 - 66) + 44 + 30;
    const textW = cardW - 2 * 66 - 88 - 30;
    view.add(
      <Rect
        ref={r.card}
        x={cardX}
        y={y}
        width={cardW}
        height={cardH}
        radius={26}
        fill={'rgba(255,255,255,0.07)'}
        stroke={'rgba(255,255,255,0.20)'}
        lineWidth={1.5}
        shadowColor={'rgba(2,6,18,0.45)'}
        shadowBlur={38}
        shadowOffset={[0, 16]}
        opacity={0}
      >
        <Rect width={cardW - 56} height={1} x={0} y={-(cardH / 2 - 1)} fill={'rgba(255,255,255,0.28)'} />
        <Rect
          ref={r.num}
          width={88}
          height={88}
          radius={28}
          x={-(cardW / 2 - 66)}
          fill={new Gradient({
            type: 'linear',
            from: [-44, -44],
            to: [44, 44],
            stops: [
              { offset: 0, color: ACC },
              { offset: 1, color: '#8b5cf6' },
            ],
          })}
          shadowColor={tint(ACC, 0.45)}
          shadowBlur={26}
          shadowOffset={[0, 8]}
          opacity={0}
        >
          <Txt fontFamily={'CN'} fontWeight={800} fontSize={40} fill={'#ffffff'}>
            {String(i + 1).padStart(2, '0')}
          </Txt>
        </Rect>
        <Txt
          ref={r.name}
          x={textX + textW / 2}
          y={spec.desc ? -40 : 0}
          width={textW}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={700}
          fontSize={P ? 40 : 46}
          fill={'#f2f6ff'}
        >
          {spec.name}
        </Txt>
        {spec.desc ? (
          <Txt
            ref={r.desc}
            x={textX + textW / 2}
            y={42}
            width={textW}
            textAlign={'left'}
            fontFamily={'CN'}
            fontWeight={400}
            fontSize={P ? 26 : 30}
            fill={'rgba(226,234,255,0.72)'}
          >
            {spec.desc}
          </Txt>
        ) : null}
      </Rect>,
    );
    yield* any(
      tween(fw(0.45), t => r.card().opacity(t)),
      tween(fw(0.5), t => r.card().position.y(y + 46 * (1 - easeOutCubic(t)))),
    );
    yield* tween(fw(0.3), t => r.num().opacity(t));
    yield* tween(fw(0.4), t => r.num().scale(0.6 + 0.4 * easeOutBack(t)));
    if (narrDur(String(i))) {
      yield* tween(fw(Math.max(0.3, narrDur(String(i)) + 0.5 - cardAnim)), () => {});
    }
  }

  const bottom = startY + (n - 1) * gap + cardH / 2;
  const outroY = P ? 300 : Math.max(700, bottom + 210);
  const out = createRef<Node>();
  view.add(
    <Node ref={out} opacity={0} y={outroY}>
      <Txt
        x={alignLeft ? LX + LW / 2 : 0}
        width={alignLeft ? LW : W - 140}
        textAlign={alignLeft ? 'left' : 'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 58 : 66}
        fill={'#f2f6ff'}
      >
        {PROPS.outro.line1}
      </Txt>
      <Txt
        y={P ? 78 : 88}
        x={alignLeft ? LX + LW / 2 : 0}
        width={alignLeft ? LW : W - 140}
        textAlign={alignLeft ? 'left' : 'center'}
        fontFamily={'CN'}
        fontWeight={400}
        fontSize={28}
        fill={lighten(ACC, 0.2)}
        letterSpacing={4}
      >
        {PROPS.outro.line2}
      </Txt>
    </Node>,
  );
  yield* all(
    tween(fw(0.5), t => out().opacity(t)),
    tween(fw(0.6), t => out().position.y(outroY + 26 * (1 - easeOutCubic(t)))),
  );
  const animO = fw(0.6);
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
  if (typeof props.tag !== 'string' || !props.tag) errors.push('tag is required');
  if (props.tag && (props.tag.length > 22 || /[\u4e00-\u9fff]/.test(props.tag))) {
    errors.push('tag max 22 chars, ASCII only');
  }
  if (typeof props.title !== 'string' || !props.title) errors.push('title is required');
  if (props.title && props.title.length > 14) errors.push('title max 14 chars');
  if (!HEX.test(props.accent || '')) errors.push('accent must be 6-digit hex');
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
  if (props.outro && props.outro.line2 && props.outro.line2.length > 24) errors.push('outro.line2 max 24 chars');
  if (props.hold !== undefined && (typeof props.hold !== 'number' || props.hold < 0 || props.hold > 10)) {
    errors.push('hold must be 0-10 seconds');
  }
  return errors;
}

function build(props) {
  const normalized = {
    orientation: props.orientation || 'portrait',
    tag: props.tag,
    title: props.title,
    accent: props.accent,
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
  const animC = fw(0.5) + fw(0.5);
  const dc = dur('cover');
  if (dc) offsets.cover = t;
  t += dc ? Math.max(animC + fw(0.3), dc + 0.5) : animC;
  const cardAnim = fw(0.45) + fw(0.3) + fw(0.4);
  (Array.isArray(props.items) ? props.items : []).forEach((s, i) => {
    const di = dur(String(i));
    if (di) offsets[String(i)] = t;
    t += di ? Math.max(cardAnim + fw(0.3), di + 0.5) : cardAnim;
  });
  const animO = fw(0.6);
  const doo = dur('outro');
  if (doo) offsets.outro = t;
  // 结尾多留 1.3 秒：保证尾句完整
  t += doo ? Math.max(animO + fw(0.4), doo + 1.3) : animO + fw(0.8) + fw(Number(props.hold) || 0);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'aurora-glass',
  width: p => ((p && p.orientation === 'landscape') ? 1920 : 1080),
  height: p => ((p && p.orientation === 'landscape') ? 1080 : 1920),
  background: '#050810',
  validate,
  build,
  narrationOffsets,
  estimateSeconds(props) {
    const n = (props.items || []).length || 2;
    const hold = Number(props.hold) || 0;
    const A = props.audio || {};
    const hasAudio = Object.keys(A).some(k => Number(A[k] && A[k].duration) > 0);
    if (hasAudio) return Math.round(narrationOffsets(props).total * 10) / 10;
    return Math.round((2.2 + n * 1.15 + hold) * 10) / 10;
  },
};
