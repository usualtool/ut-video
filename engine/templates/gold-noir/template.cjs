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
  easeOutQuart,
  easeOutBack,
  easeInOutSine,
  createRef,
  type Ref,
} from '@motion-canvas/core';

const PROPS = __PROPS_JSON__;

const GOLD = '#d4af37';
const GOLD_SOFT = 'rgba(212,175,55,0.55)';
const PAPER = '#f6efdd';
const DIM = '#a4977a';
const P = PROPS.orientation === 'landscape';
const W = P ? 1920 : 1080;
const H = P ? 1080 : 1920;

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

interface RowRefs {
  row: Ref<Node>;
  rule: Ref<Rect>;
  num: Ref<Txt>;
  name: Ref<Txt>;
  desc: Ref<Txt>;
}

export default makeScene2D(function* (view) {
  view.add(<Rect size={[W, H]} fill={'#0a0906'} />);

  const glow1 = createRef<Circle>();
  const glow2 = createRef<Circle>();
  const g1 = P ? [-320, -560] : [-260, -880];
  const g2 = P ? [520, 560] : [320, 920];
  view.add(<Circle ref={glow1} x={g1[0]} y={g1[1]} size={P ? 1400 : 1200} fill={GOLD} opacity={0.10} />);
  view.add(<Circle ref={glow2} x={g2[0]} y={g2[1]} size={P ? 1050 : 900} fill={'#8a6d2f'} opacity={0.08} />);
  spawn(function* () {
    while (true) {
      yield* tween(8, t => {
        const e = easeInOutSine(t);
        glow1().position.x(g1[0] + 70 * Math.sin(Math.PI * e));
        glow1().position.y(g1[1] + 50 * Math.sin(Math.PI * e));
      });
      yield* tween(8, t => {
        const e = easeInOutSine(t);
        glow1().position.x(g1[0] + 70 * Math.sin(Math.PI * (1 - e)));
        glow1().position.y(g1[1] + 50 * Math.sin(Math.PI * (1 - e)));
      });
    }
  });
  spawn(function* () {
    while (true) {
      yield* tween(10, t => {
        const e = easeInOutSine(t);
        glow2().position.x(g2[0] - 60 * Math.sin(Math.PI * e));
        glow2().position.y(g2[1] - 45 * Math.sin(Math.PI * e));
      });
      yield* tween(10, t => {
        const e = easeInOutSine(t);
        glow2().position.x(g2[0] - 60 * Math.sin(Math.PI * (1 - e)));
        glow2().position.y(g2[1] - 45 * Math.sin(Math.PI * (1 - e)));
      });
    }
  });

  const rand = rng(88);
  for (let i = 0; i < 18; i++) {
    const dot = createRef<Circle>();
    const x0 = (rand() - 0.5) * (W - 200);
    const dur = 9 + rand() * 6;
    const size = 3 + rand() * 3;
    const delay = rand() * 9;
    view.add(
      <Circle ref={dot} x={x0} y={H / 2 + 30} size={size} fill={GOLD} opacity={0} />,
    );
    spawn(function* () {
      yield* waitFor(delay);
      while (true) {
        yield* tween(dur, t => {
          dot().position.y(H / 2 + 30 - (H + 120) * t);
          const fade = t < 0.15 ? t / 0.15 : (t > 0.85 ? (1 - t) / 0.15 : 1);
          dot().opacity(0.55 * fade);
        });
        dot().position.y(H / 2 + 30);
        dot().x((rand() - 0.5) * (W - 200));
      }
    });
  }

  const inset = 70;
  view.add(
    <Rect
      width={W - 2 * inset}
      height={H - 2 * inset}
      stroke={'rgba(212,175,55,0.30)'}
      lineWidth={1.5}
      fill={null}
    />,
  );
  const marks: any[] = [];
  const cx = W / 2 - inset;
  const cy = H / 2 - inset;
  const corners = [
    [-cx, -cy, 1, 1],
    [cx, -cy, -1, 1],
    [-cx, cy, 1, -1],
    [cx, cy, -1, -1],
  ];
  for (const [mx, my, sx, sy] of corners) {
    marks.push(
      <Rect x={mx + sx * 22} y={my} width={44} height={3} fill={GOLD} opacity={0.85} />,
      <Rect x={mx} y={my + sy * 22} width={3} height={44} fill={GOLD} opacity={0.85} />,
    );
  }
  view.add(<Node>{marks}</Node>);

  const alignLeft = P;
  const LX = -880;
  const LW = 760;
  const kickerY = P ? -350 : -840;
  const titleY = P ? -210 : -706;
  const ruleY = P ? -120 : -598;
  const kicker = createRef<Node>();
  const title = createRef<Txt>();
  const rule = createRef<Rect>();
  const TITLE = PROPS.title;
  view.add(
    <Node ref={kicker} x={alignLeft ? LX + 160 : 0} y={kickerY} opacity={0}>
      <Rect x={-310} width={130} height={1.5} fill={GOLD_SOFT} />
      <Rect x={310} width={130} height={1.5} fill={GOLD_SOFT} />
      <Rect x={-224} size={12} rotation={45} fill={GOLD} />
      <Rect x={224} size={12} rotation={45} fill={GOLD} />
      <Txt
        fontFamily={'CN'}
        fontWeight={700}
        fontSize={28}
        fill={GOLD}
        letterSpacing={8}
      >
        {PROPS.tag}
      </Txt>
    </Node>,
  );
  view.add(
    <Txt
      ref={title}
      x={alignLeft ? LX + LW / 2 : 0}
      y={titleY + 40}
      width={alignLeft ? LW : W - 160}
      textAlign={alignLeft ? 'left' : 'center'}
      fontFamily={'CN'}
      fontWeight={900}
      fontSize={P ? 88 : 108}
      fill={PAPER}
      opacity={0}
    >
      {TITLE}
    </Txt>,
  );
  view.add(
    <Rect
      ref={rule}
      x={alignLeft ? LX : 0}
      y={ruleY}
      width={300}
      height={2}
      fill={GOLD}
      scaleX={0}
    />,
  );
  yield* tween(0.55, t => {
    kicker().opacity(t);
    kicker().position.y(kickerY + 22 * (1 - easeOutCubic(t)));
  });
  yield* all(
    tween(0.6, t => {
      title().opacity(t);
      title().position.y(titleY + 40 * (1 - easeOutQuart(t)));
    }),
  );
  yield* rule().scale.x(1, 0.5, easeOutExpo);

  const n = PROPS.items.length;
  const rowW = P ? 760 : 880;
  const gap = n >= 4 ? (P ? 190 : 198) : (P ? 230 : 240);
  const blockCenterY = P ? -30 : -240;
  const startY = blockCenterY - ((n - 1) * gap) / 2;
  const rowX = P ? 440 : 0;

  const rows: RowRefs[] = [];
  for (let i = 0; i < n; i++) {
    const r: RowRefs = {
      row: createRef<Node>(),
      rule: createRef<Rect>(),
      num: createRef<Txt>(),
      name: createRef<Txt>(),
      desc: createRef<Txt>(),
    };
    rows.push(r);
    const spec = PROPS.items[i];
    const y = startY + i * gap;
    const textX = -rowW / 2 + 110;
    const textW = rowW - 130;
    const bandC = gap / 2 - 70;
    view.add(
      <Node ref={r.row} x={rowX} y={y} opacity={0}>
        <Rect
          ref={r.rule}
          x={-rowW / 2}
          y={-70}
          width={rowW}
          height={1.5}
          fill={new Gradient({
            type: 'linear',
            from: [-rowW / 2, 0],
            to: [rowW / 2, 0],
            stops: [
              { offset: 0, color: 'rgba(212,175,55,0)' },
              { offset: 0.12, color: 'rgba(212,175,55,0.55)' },
              { offset: 0.88, color: 'rgba(212,175,55,0.55)' },
              { offset: 1, color: 'rgba(212,175,55,0)' },
            ],
          })}
          scaleX={0}
        />
        <Txt
          ref={r.num}
          x={-rowW / 2 + 40}
          y={bandC}
          fontFamily={'CN'}
          fontWeight={800}
          fontSize={34}
          fill={GOLD}
          opacity={0}
        >
          {String(i + 1).padStart(2, '0')}
        </Txt>
        <Txt
          x={textX + textW / 2}
          y={spec.desc ? bandC - 34 : bandC}
          width={textW}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={700}
          fontSize={P ? 40 : 48}
          fill={'#f2ead2'}
          opacity={0}
        >
          {spec.name}
        </Txt>
        {spec.desc ? (
          <Txt
            x={textX + textW / 2}
            y={bandC + 38}
            width={textW}
            textAlign={'left'}
            fontFamily={'CN'}
            fontWeight={400}
            fontSize={P ? 25 : 28}
            fill={DIM}
            opacity={0}
          >
            {spec.desc}
          </Txt>
        ) : null}
      </Node>,
    );
    const texts = r.row().children().filter(c => c instanceof Txt) as Txt[];
    yield* all(
      tween(0.4, t => r.row().opacity(t)),
      tween(0.45, t => r.rule().scale.x(easeOutExpo(t))),
      tween(0.5, t => r.row().position.y(y + 30 * (1 - easeOutCubic(t)))),
    );
    yield* tween(0.35, t => {
      r.num().opacity(t);
      r.num().scale(0.7 + 0.3 * easeOutBack(t));
    });
    for (const t2 of texts) {
      yield* tween(0.35, t => t2.opacity(t));
    }
    yield* waitFor(0.15);
  }

  const bottom = startY + (n - 1) * gap;
  const outroY = P ? 300 : Math.max(660, bottom + 300);
  const out = createRef<Node>();
  view.add(
    <Node ref={out} y={outroY + 30} opacity={0}>
      <Rect
        x={alignLeft ? LX + 90 : 0}
        width={180}
        height={1.5}
        fill={GOLD}
        scaleX={0}
      />
      <Txt
        y={54}
        x={alignLeft ? LX + LW / 2 : 0}
        width={alignLeft ? LW : W - 160}
        textAlign={alignLeft ? 'left' : 'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={P ? 52 : 60}
        fill={PAPER}
      >
        {PROPS.outro.line1}
      </Txt>
      <Txt
        y={P ? 138 : 148}
        x={alignLeft ? LX + LW / 2 : 0}
        width={alignLeft ? LW : W - 160}
        textAlign={alignLeft ? 'left' : 'center'}
        fontFamily={'CN'}
        fontWeight={400}
        fontSize={26}
        fill={GOLD}
        letterSpacing={6}
      >
        {PROPS.outro.line2}
      </Txt>
    </Node>,
  );
  yield* all(
    tween(0.5, t => {
      out().opacity(t);
      out().position.y(outroY + 30 * (1 - easeOutCubic(t)));
    }),
  );
  yield* waitFor(0.8);
  yield* waitFor(PROPS.hold);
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
  if (props.tag && (props.tag.length > 14 || /[\u4e00-\u9fff]/.test(props.tag))) {
    errors.push('tag max 14 chars, ASCII only');
  }
  if (typeof props.title !== 'string' || !props.title) errors.push('title is required');
  if (props.title && props.title.length > 14) errors.push('title max 14 chars');
  if (props.accent && !HEX.test(props.accent)) errors.push('accent must be 6-digit hex');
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
    accent: props.accent || '#d4af37',
    items: props.items.map(s => ({
      name: s.name,
      desc: s.desc || '',
    })),
    outro: { line1: props.outro.line1, line2: props.outro.line2 },
    hold: Math.min(10, Math.max(0, Number(props.hold) || 0)),
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

module.exports = {
  name: 'gold-noir',
  width: p => ((p && p.orientation === 'landscape') ? 1920 : 1080),
  height: p => ((p && p.orientation === 'landscape') ? 1080 : 1920),
  background: '#0a0906',
  validate,
  build,
  estimateSeconds(props) {
    const n = (props.items || []).length || 2;
    const hold = Number(props.hold) || 0;
    return Math.round((1.5 + n * 1.45 + hold) * 10) / 10;
  },
};
