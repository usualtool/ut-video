// kinetic-cinema —— 通用动感模板（多场景 + 大片视觉）
// 结构：封面 → 内容页×N（大字页/列表页/强调页按内容自动选择，转场轮换）→ 结尾
// 视觉：暗夜霓虹 —— 深空底 + 漂移光晕 + 呼吸星点 + 逐字/逐词大字排版 + 色带运动
// 约束：Motion Canvas 3.17，帧网格 fw() 全链路一致；等待全部用 tween，不用 waitFor
// 时间线：scene 入场段用占位 tween 保证精确时长，模块级 sceneDurOf 与 scene 内公式严格一致

const FPS = 30;
function fw(s) {
  return Math.ceil(s * FPS - 0.001) / FPS;
}
const TRANS = fw(0.6); // 页间转场时长
const ENTR_C = fw(1.5); // 封面入场总时长
const ENTR_P = fw(1.0); // 内容页入场总时长
const ENTR_O = fw(0.8); // 结尾入场总时长

// ---- 每个 scene 文件的公共前奏：常量、工具函数、电影感背景 ----
const PRELUDE = `
const FPS = 30;
function fw(s: number): number { return Math.ceil(s * FPS - 0.001) / FPS; }
const ENTR_C = fw(1.5);
const ENTR_P = fw(1.0);
const ENTR_O = fw(0.8);
const PROPS = __PROPS_JSON__;
const AUDIO = PROPS.audio || {};
const narrDur = (k: string): number => (AUDIO[k] ? Number(AUDIO[k].duration) || 0 : 0);
const ACC = PROPS.accent || '#00E5FF';
const ACC2 = PROPS.accent2 || '#FF2D95';
const ACC3 = PROPS.accent3 || '#FFB300';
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
function* drift(node: any, bx: number, by: number, ax: number, ay: number, period: number) {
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
// 中英混排大字号自适应
function cjkSize(text: string, max: number, min: number): number {
  const cjk = [...text].filter(c => c.charCodeAt(0) > 0x2e7f).length;
  const width = cjk * 1.02 + (text.length - cjk) * 0.55;
  return Math.min(max, Math.max(min, (W * 0.84) / Math.max(1, width)));
}
// 电影感背景：深空渐变 + 漂移光晕 + 斜向光带 + 网格纹理 + 暗角 + 星点 + 内边框
function addBackdrop(view: any, seedN: number) {
  // 基底：带冷色层次的深空渐变（顶部微蓝、中部沉黑、底部回升）
  view.add(
    <Rect size={[W, H]} fill={new Gradient({
      type: 'linear',
      from: [0, -H / 2],
      to: [0, H / 2],
      stops: [
        { offset: 0, color: '#0a0c13' },
        { offset: 0.4, color: '#050609' },
        { offset: 0.75, color: '#030304' },
        { offset: 1, color: '#090a10' },
      ],
    })} />,
  );
  const rand = rng(seedN);
  const blobs: { x: number; y: number; s: number; c: string; o: number }[] = [
    { x: (rand() - 0.5) * W * 0.8, y: -H * 0.3, s: P ? 1100 : 980, c: ACC, o: 0.30 },
    { x: W * 0.34, y: H * 0.22, s: P ? 920 : 840, c: ACC2, o: 0.24 },
    { x: -W * 0.3, y: H * 0.34, s: P ? 780 : 700, c: ACC3, o: 0.18 },
  ];
  const rgbOf = (h: string) => { const n = parseInt(h.slice(1), 16); return String((n >> 16) & 255) + ',' + String((n >> 8) & 255) + ',' + String(n & 255); };
  for (const b of blobs) {
    const ref = createRef<Circle>();
    const rgb = rgbOf(b.c);
    view.add(<Circle ref={ref} x={b.x} y={b.y} size={b.s} fill={new Gradient({
      type: 'radial',
      from: [0, 0],
      fromRadius: 0,
      to: [0, 0],
      toRadius: b.s / 2,
      stops: [
        { offset: 0, color: 'rgba(' + rgb + ',' + b.o + ')' },
        { offset: 0.6, color: 'rgba(' + rgb + ',' + b.o * 0.35 + ')' },
        { offset: 1, color: 'rgba(' + rgb + ',0)' },
      ],
    })} />);
    spawn(drift(ref(), b.x, b.y, 70 + rand() * 40, 50 + rand() * 40, 7 + rand() * 3));
  }
  // 斜向光带：两层极淡高光，增加纵深与"扫光"质感
  view.add(<Rect size={[W * 1.6, 300]} rotation={-14} y={-H * 0.1} fill={new Gradient({
    type: 'linear',
    from: [-W * 0.8, 0],
    to: [W * 0.8, 0],
    stops: [
      { offset: 0, color: 'rgba(255,255,255,0)' },
      { offset: 0.5, color: 'rgba(255,255,255,0.05)' },
      { offset: 1, color: 'rgba(255,255,255,0)' },
    ],
  })} />);
  view.add(<Rect size={[W * 1.6, 220]} rotation={-14} y={H * 0.18} fill={new Gradient({
    type: 'linear',
    from: [-W * 0.8, 0],
    to: [W * 0.8, 0],
    stops: [
      { offset: 0, color: 'rgba(120,180,255,0)' },
      { offset: 0.5, color: 'rgba(120,180,255,0.045)' },
      { offset: 1, color: 'rgba(120,180,255,0)' },
    ],
  })} />);
  // 网格纹理：极淡的 blueprint 质感
  const gridC = 'rgba(255,255,255,0.045)';
  for (let gx = -W / 2 + 120; gx < W / 2; gx += 120) {
    view.add(<Rect size={[1, H]} x={gx} fill={gridC} />);
  }
  for (let gy = -H / 2 + 120; gy < H / 2; gy += 120) {
    view.add(<Rect size={[W, 1]} y={gy} fill={gridC} />);
  }
  // 暗角：边缘压暗，聚焦中心（电影感）
  view.add(<Rect size={[W, H]} fill={new Gradient({
    type: 'radial',
    from: [0, 0],
    fromRadius: 0,
    to: [0, 0],
    toRadius: Math.hypot(W, H) / 2,
    stops: [
      { offset: 0, color: 'rgba(0,0,0,0)' },
      { offset: 0.55, color: 'rgba(0,0,0,0)' },
      { offset: 1, color: 'rgba(0,0,0,0.5)' },
    ],
  })} />);
  for (let i = 0; i < 20; i++) {
    const ref = createRef<Circle>();
    const base = 0.1 + rand() * 0.35;
    const dur = 1.8 + rand() * 2.4;
    const delay = rand() * 3;
    view.add(<Circle ref={ref} x={(rand() - 0.5) * (W - 120)} y={(rand() - 0.5) * (H - 120)} size={2 + rand() * 3} fill={'#dbe6ff'} opacity={base} />);
    spawn(function* () {
      yield* tween(delay, () => {});
      while (true) {
        yield* tween(dur, t => ref().opacity(base + (1 - base) * Math.sin(Math.PI * t)));
      }
    });
  }
  view.add(<Rect width={W - 80} height={H - 80} radius={30} stroke={'rgba(255,255,255,0.09)'} lineWidth={1.5} fill={null} />);
}
// 进度指示点（内容页底部），返回容器 ref 供入场淡入
function addProgress(view: any, idx: number, total: number) {
  const box = createRef<Layout>();
  const dots: any[] = [];
  for (let i = 0; i < total; i++) {
    dots.push(<Circle size={i === idx ? 14 : 8} fill={i === idx ? ACC : 'rgba(255,255,255,0.25)'} margin={10} />);
  }
  view.add(<Layout ref={box} layout alignItems={'center'} y={H / 2 - 96} opacity={0}>{dots}</Layout>);
  return box;
}
`;

const HEADER = `import { makeScene2D, Circle, Rect, Txt, Node, Layout, Gradient } from '@motion-canvas/2d';
import {
  tween,
  all,
  spawn,
  sequence,
  easeOutCubic,
  easeOutBack,
  easeInOutSine,
  createRef,
  slideTransition,
  Direction,
  type Ref,
} from '@motion-canvas/core';
`;

// ---- 封面：色带扫入 + 品牌小字 + 大标题逐字弹入 + 副标题 ----
const COVER = HEADER + PRELUDE + `
export default makeScene2D(function* (view) {
  addBackdrop(view, 20261208);

  // 斜切主色带：从左扫入，停在标题后方（基点 -0.25W），随后缓慢漂移
  const band = createRef<Rect>();
  view.add(<Rect ref={band} size={[W * 1.8, 200]} rotation={-7} x={-W * 1.6} y={-H * 0.08} fill={tint(ACC, 0.16)} />);

  const tag = createRef<Txt>();
  view.add(
    <Txt ref={tag} y={-H * 0.34} fontFamily={'CN'} fontWeight={700} fontSize={38}
      fill={lighten(ACC, 0.3)} letterSpacing={10} opacity={0}>
      {(PROPS.cover && PROPS.cover.tag) || ''}
    </Txt>,
  );

  // 大标题逐字弹入（Layout 横排自适应宽度）
  const TITLE = (PROPS.cover && PROPS.cover.title) || '';
  const chars: Ref<Txt>[] = [];
  const charSize = cjkSize(TITLE, 210, 88);
  view.add(
    <Layout layout gap={8} alignItems={'center'} justifyContent={'center'} width={W - 120} y={-H * 0.1}>
      {TITLE.split('').map((ch, i) => {
        const r = createRef<Txt>();
        chars.push(r);
        return (
          <Txt ref={r} fontFamily={'CN'} fontWeight={900} fontSize={charSize}
            fill={i % 2 ? lighten(ACC, 0.35) : '#f2f6ff'} opacity={0} scale={0}>
            {ch}
          </Txt>
        );
      })}
    </Layout>,
  );

  const sub = createRef<Txt>();
  const SUBY = H * 0.06;
  view.add(
    <Txt ref={sub} y={SUBY} fontFamily={'CN'} fontWeight={500} fontSize={54}
      fill={'rgba(230,238,255,0.85)'} opacity={0}>
      {(PROPS.cover && PROPS.cover.subtitle) || ''}
    </Txt>,
  );

  const interval = Math.min(0.12, 0.4 / Math.max(1, TITLE.length - 1));
  yield* all(
    tween(fw(0.6), t => {
      band().x(-W * 1.6 + W * 1.35 * easeOutCubic(t));
      tag().opacity(t);
    }),
    tween(fw(0.3), () => {}),
  );
  spawn(drift(band(), -W * 0.25, -H * 0.08, W * 0.1, 12, 5.5));
  yield* all(
    sequence(interval, ...chars.map(ch =>
      all(ch().opacity(1, 0.3), ch().scale(1, 0.5, easeOutBack)),
    )),
    tween(fw(0.35), t => {
      sub().opacity(t);
      sub().position.y(SUBY + 24 * (1 - easeOutCubic(t)));
    }),
    tween(fw(0.9), () => {}), // 占位：保证入场段精确 0.9s
  );

  const dc = narrDur('cover');
  if (dc) {
    yield* tween(fw(Math.max(0.5, dc + 0.7 - ENTR_C)), () => {});
  } else {
    yield* tween(fw(Math.max(Number(PROPS.hold) || 0, 1.2)), () => {});
  }
  yield* tween(fw(0.5), () => {});
});
`;

// ---- 内容页生成器 ----
function pageScene(i, layout, dir) {
  const tail = `
  const di = narrDur('${i}');
  if (di) {
    yield* tween(fw(Math.max(0.5, di + 0.7 - ENTR_P)), () => {});
  } else {
    yield* tween(fw(Math.max(Number(PROPS.hold) || 0, 1.2)), () => {});
  }
  yield* tween(fw(0.5), () => {});
});
`;
  const progress = `
  const prog = addProgress(view, ${i}, PROPS.sections.length);
`;

  if (layout === 'statement') {
    // 大字页：heading 逐字弹入占满屏 + note 副行 + 斜色带漂移
    return `// 内容页 ${i}：大字页
` + HEADER + PRELUDE + `
export default makeScene2D(function* (view) {
  yield* slideTransition(Direction.${dir});
  addBackdrop(view, 9000 + ${i});

  const band = createRef<Rect>();
  view.add(<Rect ref={band} size={[W * 1.7, 130]} rotation={-9} x={0} y={H * 0.3} fill={tint(ACC2, 0.13)} />);
  spawn(drift(band(), 0, H * 0.3, 140, 0, 6));

  const HEAD = (PROPS.sections[${i}] && PROPS.sections[${i}].heading) || '';
  const chars: Ref<Txt>[] = [];
  const cs = cjkSize(HEAD, 150, 72);
  view.add(
    <Layout layout gap={6} alignItems={'center'} justifyContent={'center'} width={W - 140} y={-H * 0.12}>
      {HEAD.split('').map((ch, c) => {
        const r = createRef<Txt>();
        chars.push(r);
        return <Txt ref={r} fontFamily={'CN'} fontWeight={900} fontSize={cs} fill={c % 2 ? lighten(ACC, 0.3) : '#f2f6ff'} opacity={0} scale={0}>{ch}</Txt>;
      })}
    </Layout>,
  );

  const bar = createRef<Rect>();
  view.add(<Rect ref={bar} size={[180, 8]} radius={4} y={H * 0.02} fill={ACC} scale={{ x: 0, y: 1 }} />);

  const NOTE = (PROPS.sections[${i}] && PROPS.sections[${i}].note) || '';
  const note = createRef<Txt>();
  const NOTEY = H * 0.12;
  view.add(
    <Txt ref={note} y={NOTEY} width={W - 220} textAlign={'center'} fontFamily={'CN'} fontWeight={500}
      fontSize={52} fill={'rgba(230,238,255,0.8)'} opacity={0}>
      {NOTE}
    </Txt>,
  );
${progress}
  const iv = Math.min(0.08, 0.4 / Math.max(1, HEAD.length - 1));
  yield* all(
    sequence(iv, ...chars.map(ch => all(ch().opacity(1, 0.25), ch().scale(1, 0.4, easeOutBack)))),
    tween(fw(0.3), t => prog().opacity(t)),
    tween(fw(0.55), () => {}),
  );
  yield* all(
    tween(fw(0.4), t => bar().scale.x(easeOutCubic(t))),
    tween(fw(0.25), t => {
      note().opacity(NOTE ? t : 0);
      note().position.y(NOTEY + 20 * (1 - easeOutCubic(t)));
    }),
    tween(fw(0.45), () => {}),
  );
${tail}`;
  }

  if (layout === 'list') {
    // 列表页：标题 + 玻璃卡片条目（序号 + 强调条）
    const rowXExpr = 'const ROWX = -W / 2 + 116;';
    return `// 内容页 ${i}：列表页
` + HEADER + PRELUDE + `
export default makeScene2D(function* (view) {
  yield* slideTransition(Direction.${dir});
  addBackdrop(view, 9000 + ${i});
  ${rowXExpr}

  const head = createRef<Txt>();
  const block = createRef<Rect>();
  view.add(<Rect ref={block} size={[16, 44]} radius={4} x={ROWX - 20} y={-H * 0.30} fill={ACC} scale={{ x: 1, y: 0 }} />);
  view.add(
    <Txt ref={head} x={0} width={W - 232} y={-H * 0.30} textAlign={'left'}
      fontFamily={'CN'} fontWeight={700} fontSize={60} fill={'#f2f6ff'} opacity={0}>
      {(PROPS.sections[${i}] && PROPS.sections[${i}].heading) || ''}
    </Txt>,
  );

  const LINES: string[] = (PROPS.sections[${i}] && PROPS.sections[${i}].lines) || [];
  const n = Math.max(1, LINES.length);
  const CW = W - 192;
  const CX = ROWX + CW / 2;
  const cardH = n <= 3 ? 150 : 120;
  const pitch = cardH + 28;
  const rows: { node: Ref<Node>; baseY: number }[] = [];
  view.add(
    <Node>
      {LINES.map((line, k) => {
        const g = createRef<Node>();
        const baseY = -H * 0.245 + cardH / 2 + k * pitch;
        rows.push({ node: g, baseY: baseY });
        const ac = k % 2 ? ACC2 : ACC;
        return (
          <Node ref={g} x={CX} y={baseY} opacity={0}>
            <Rect size={[CW, cardH]} radius={22}
              fill={'rgba(255,255,255,0.06)'} stroke={'rgba(255,255,255,0.10)'} lineWidth={1.5} />
            <Rect size={[6, cardH - 56]} radius={3} x={-CW / 2 + 34} fill={ac} />
            <Txt x={-CW / 2 + 94} fontFamily={'CN'} fontWeight={800} fontSize={40} fill={ac} opacity={0.9}>
              {'0' + (k + 1)}
            </Txt>
            <Txt x={45} width={CW - 210} textAlign={'left'}
              fontFamily={'CN'} fontWeight={500} fontSize={cardH <= 120 ? 42 : 46} fill={'rgba(238,244,255,0.94)'}>
              {line}
            </Txt>
          </Node>
        );
      })}
    </Node>,
  );
${progress}
  yield* all(
    tween(fw(0.35), t => {
      head().opacity(t);
      block().scale.y(easeOutBack(t));
    }),
    tween(fw(0.3), t => prog().opacity(t)),
    tween(fw(0.35), () => {}),
  );
  yield* all(
    tween(fw(0.45), t => {
      for (const r of rows) {
        r.node().opacity(t);
        r.node().position.y(r.baseY + 36 * (1 - easeOutCubic(t)));
      }
    }),
    tween(fw(0.6), () => {}),
  );
${tail}`;
  }

  // stat 强调页：heading + 超大数值弹入 + 光圈扩散
  return `// 内容页 ${i}：强调页
` + HEADER + PRELUDE + `
export default makeScene2D(function* (view) {
  yield* slideTransition(Direction.${dir});
  addBackdrop(view, 9000 + ${i});

  // 双光圈循环扩散（强调氛围）
  for (let k = 0; k < 2; k++) {
    const ring = createRef<Circle>();
    view.add(<Circle ref={ring} size={0} stroke={k ? ACC2 : ACC} lineWidth={3} fill={null} opacity={0} />);
    spawn(function* () {
      yield* tween(k * 1.2, () => {});
      while (true) {
        yield* tween(2.4, t => {
          ring().size(1400 * t);
          ring().opacity(0.4 * (1 - t));
        });
      }
    });
  }

  const head = createRef<Txt>();
  view.add(
    <Txt ref={head} y={-H * 0.26} width={W - 220} textAlign={'center'} fontFamily={'CN'}
      fontWeight={700} fontSize={52} fill={lighten(ACC, 0.3)} letterSpacing={6} opacity={0}>
      {(PROPS.sections[${i}] && PROPS.sections[${i}].heading) || ''}
    </Txt>,
  );

  const VAL = (PROPS.sections[${i}] && PROPS.sections[${i}].stat && PROPS.sections[${i}].stat.value) || '';
  const big = createRef<Txt>();
  view.add(
    <Txt ref={big} y={0} fontFamily={'CN'} fontWeight={900} fontSize={cjkSize(VAL, 200, 96)}
      fill={'#f2f6ff'} opacity={0} scale={0.4}>
      {VAL}
    </Txt>,
  );

  const LABEL = (PROPS.sections[${i}] && PROPS.sections[${i}].stat && PROPS.sections[${i}].stat.label) || '';
  const label = createRef<Txt>();
  view.add(
    <Txt ref={label} y={H * 0.14} fontFamily={'CN'} fontWeight={500} fontSize={48}
      fill={'rgba(230,238,255,0.75)'} opacity={0}>
      {LABEL}
    </Txt>,
  );

  const NOTE = (PROPS.sections[${i}] && PROPS.sections[${i}].note) || '';
  const note = createRef<Txt>();
  view.add(
    <Txt ref={note} y={H * 0.22} width={W - 240} textAlign={'center'} fontFamily={'CN'}
      fontWeight={500} fontSize={46} fill={tint(ACC3, 0.9)} opacity={0}>
      {NOTE}
    </Txt>,
  );
${progress}
  yield* all(
    tween(fw(0.35), t => head().opacity(t)),
    tween(fw(0.3), t => prog().opacity(t)),
    tween(fw(0.35), () => {}),
  );
  yield* all(
    tween(fw(0.4), t => {
      big().opacity(t);
      big().scale(0.4 + 0.6 * easeOutBack(t));
    }),
    tween(fw(0.4), () => {}),
  );
  yield* tween(fw(0.25), t => {
    label().opacity(LABEL ? t : 0);
    note().opacity(NOTE ? t : 0);
  });
${tail}`;
}

// ---- 结尾：光圈收场 + line1 逐字 + line2 ----
const OUTRO = HEADER + PRELUDE + `
export default makeScene2D(function* (view) {
  yield* slideTransition(Direction.Left);
  addBackdrop(view, 7777);

  for (let k = 0; k < 3; k++) {
    const ring = createRef<Circle>();
    view.add(<Circle ref={ring} size={0} stroke={[ACC, ACC2, ACC3][k]} lineWidth={2.5} fill={null} opacity={0} />);
    spawn(function* () {
      yield* tween(k * 0.8, () => {});
      while (true) {
        yield* tween(2.8, t => {
          ring().size(1600 * t);
          ring().opacity(0.35 * (1 - t));
        });
      }
    });
  }

  const L1 = (PROPS.outro && PROPS.outro.line1) || '';
  const chars: Ref<Txt>[] = [];
  view.add(
    <Layout layout gap={8} alignItems={'center'} justifyContent={'center'} width={W - 140} y={-H * 0.08}>
      {L1.split('').map((ch, i) => {
        const r = createRef<Txt>();
        chars.push(r);
        return <Txt ref={r} fontFamily={'CN'} fontWeight={900} fontSize={cjkSize(L1, 170, 80)} fill={i % 2 ? lighten(ACC, 0.35) : '#f2f6ff'} opacity={0} scale={0}>{ch}</Txt>;
      })}
    </Layout>,
  );

  const l2 = createRef<Txt>();
  const L2Y = H * 0.08;
  view.add(
    <Txt ref={l2} y={L2Y} width={W - 220} textAlign={'center'} fontFamily={'CN'} fontWeight={500}
      fontSize={54} fill={'rgba(230,238,255,0.85)'} opacity={0}>
      {(PROPS.outro && PROPS.outro.line2) || ''}
    </Txt>,
  );

  const iv = Math.min(0.09, 0.35 / Math.max(1, L1.length - 1));
  yield* all(
    sequence(iv, ...chars.map(ch => all(ch().opacity(1, 0.25), ch().scale(1, 0.45, easeOutBack)))),
    tween(fw(0.5), () => {}),
  );
  yield* tween(fw(0.3), t => {
    l2().opacity(t);
    l2().position.y(L2Y + 18 * (1 - easeOutCubic(t)));
  });

  const doo = narrDur('outro');
  if (doo) {
    yield* tween(fw(Math.max(0.5, doo + 1.1 - ENTR_O)), () => {});
  } else {
    yield* tween(fw(Math.max(Number(PROPS.hold) || 0, 1.4)), () => {});
  }
  yield* tween(fw(1.0), () => {});
});
`;

// 模块级时间线：与 scene 内公式严格一致
function sceneDurOf(key, entrance, hasTrans, props) {
  const A = (props && props.audio) || {};
  const nd = A[key] ? Number(A[key].duration) || 0 : 0;
  const rest = nd ? Math.max(0.5, nd + 0.7 - entrance) : Math.max(Number(props && props.hold) || 0, key === 'outro' ? 1.4 : 1.2);
  const tail = key === 'outro' ? fw(1.0) : fw(0.5);
  return (hasTrans ? TRANS : 0) + entrance + rest + tail;
}

function validate(props) {
  const errors = [];
  if (!props || typeof props !== 'object') return ['props must be an object'];
  if (!props.cover || !props.cover.title) errors.push('cover.title is required');
  if (!Array.isArray(props.sections) || props.sections.length < 2 || props.sections.length > 6) {
    errors.push('sections needs 2-6 items');
  }
  (props.sections || []).forEach((s, i) => {
    if (!s || !s.heading) errors.push('sections[' + i + '].heading required');
    if (s && s.stat && !s.stat.value) errors.push('sections[' + i + '].stat.value required');
    if (s && Array.isArray(s.lines) && s.lines.length > 5) errors.push('sections[' + i + '].lines max 5');
  });
  if (!props.outro || !props.outro.line1) errors.push('outro.line1 is required');
  return errors;
}

function normalize(props) {
  return {
    orientation: props.orientation || 'portrait',
    accent: props.accent || '#00E5FF',
    accent2: props.accent2 || '#FF2D95',
    accent3: props.accent3 || '#FFB300',
    cover: {
      tag: (props.cover && props.cover.tag) || '',
      title: (props.cover && props.cover.title) || '',
      subtitle: (props.cover && props.cover.subtitle) || '',
    },
    sections: (props.sections || []).map(s => ({
      heading: s.heading || '',
      lines: Array.isArray(s.lines) ? s.lines : [],
      note: s.note || '',
      stat: s.stat ? { value: s.stat.value || '', label: s.stat.label || '' } : null,
    })),
    outro: {
      line1: (props.outro && props.outro.line1) || '',
      line2: (props.outro && props.outro.line2) || '',
    },
    hold: Math.min(10, Math.max(0, Number(props.hold) || 0)),
    audio: props.audio || {},
  };
}

// 布局自动选择：有 stat → 强调页；lines>=2 → 列表页；否则大字页
function pickLayout(section) {
  if (section && section.stat && section.stat.value) return 'stat';
  if (section && Array.isArray(section.lines) && section.lines.length >= 2) return 'list';
  return 'statement';
}
const DIRS = ['Left', 'Bottom', 'Right', 'Top'];

function buildScenes(props) {
  const n = normalize(props);
  const files = [];
  files.push({ name: 'cover', tsx: COVER.replace('__PROPS_JSON__', JSON.stringify(n, null, 2)) });
  n.sections.forEach((s, i) => {
    const layout = pickLayout(s);
    const dir = DIRS[(i + 1) % DIRS.length];
    files.push({ name: 'page-' + i, tsx: pageScene(i, layout, dir).replace('__PROPS_JSON__', JSON.stringify(n, null, 2)) });
  });
  files.push({ name: 'outro', tsx: OUTRO.replace('__PROPS_JSON__', JSON.stringify(n, null, 2)) });
  return { scenes: files };
}

function build(props) {
  const scenes = buildScenes(props).scenes;
  return scenes[0].tsx; // 兼容旧管线：build 返回封面 scene
}

function narrationOffsets(props) {
  const A = (props && props.audio) || {};
  const dur = k => (A[k] ? Number(A[k].duration) || 0 : 0);
  const offsets = {};
  let t = 0;
  if (dur('cover')) offsets.cover = t;
  t += sceneDurOf('cover', ENTR_C, false, props);
  const sections = Array.isArray(props.sections) ? props.sections : [];
  sections.forEach((s, i) => {
    if (dur(String(i))) offsets[String(i)] = Math.round((t + TRANS) * 1000) / 1000;
    t += sceneDurOf(String(i), ENTR_P, true, props);
  });
  if (dur('outro')) offsets.outro = Math.round((t + TRANS) * 1000) / 1000;
  t += sceneDurOf('outro', ENTR_O, true, props);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'kinetic-cinema',
  width: p => ((p && p.orientation === 'landscape') ? 1920 : 1080),
  height: p => ((p && p.orientation === 'landscape') ? 1080 : 1920),
  background: '#050505',
  validate,
  build,
  buildScenes,
  narrationOffsets,
  estimateSeconds(props) {
    const n = (props.sections || []).length || 2;
    const A = props.audio || {};
    const hasAudio = Object.keys(A).some(k => Number(A[k] && A[k].duration) > 0);
    if (hasAudio) return Math.round(narrationOffsets(props).total * 10) / 10;
    return Math.round((ENTR_C + 1.2 + 0.5 + n * (TRANS + ENTR_P + 1.2 + 0.5) + TRANS + ENTR_O + 1.4 + 1.0) * 10) / 10;
  },
};
