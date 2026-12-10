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
  sequence,
  easeOutCubic,
  easeOutBack,
  easeInOutCubic,
  createRef,
  type Ref,
} from '@motion-canvas/core';

const PROPS = __PROPS_JSON__;

const DARK = '#1e2a44';

const BG = new Gradient({
  type: 'linear',
  from: [0, -960],
  to: [0, 960],
  stops: [
    { offset: 0, color: '#f7f9fc' },
    { offset: 1, color: '#e7ebf5' },
  ],
});

function tint(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

interface CardSpec {
  name: string;
  point: string;
  pointColor: string;
  rows: { color: string; text: string }[];
  chips: string[];
  meterLabel: string;
  meterRatio: number;
}

interface CardRefs {
  card: Ref<Rect>;
  name: Ref<Txt>;
  point: Ref<Txt>;
  rows: Ref<Rect>[];
  chips: Ref<Rect>[];
  meterFill: Ref<Rect>;
}

function cardNode(spec: CardSpec, refs: CardRefs) {
  const chipBg = tint(spec.pointColor, 0.14);
  refs.rows = spec.rows.map(() => createRef<Rect>());
  refs.chips = spec.chips.map(() => createRef<Rect>());
  return (
    <Rect
      ref={refs.card}
      width={920}
      height={940}
      radius={48}
      fill={'#ffffff'}
      y={40}
      opacity={0}
      scale={0.92}
      shadowColor={'rgba(30,42,68,0.10)'}
      shadowBlur={44}
      shadowOffset={[0, 18]}
    >
      <Txt
        ref={refs.name}
        y={-350}
        fontFamily={'CN'}
        fontSize={76}
        fontWeight={900}
        fill={DARK}
        opacity={0}
      >
        {spec.name}
      </Txt>
      <Txt
        ref={refs.point}
        y={-258}
        fontFamily={'CN'}
        fontSize={42}
        fontWeight={700}
        fill={spec.pointColor}
        opacity={0}
      >
        {spec.point}
      </Txt>
      {refs.rows.map((ref, i) => (
        <Rect
          key={'row-' + spec.name + '-' + i}
          ref={ref}
          layout
          width={700}
          height={60}
          justifyContent={'start'}
          alignItems={'center'}
          gap={16}
          x={-55}
          y={-150 + i * 95}
          opacity={0}
        >
          <Circle size={18} fill={spec.rows[i].color} />
          <Txt
            fontFamily={'CN'}
            fontSize={36}
            fontWeight={500}
            fill={DARK}
            opacity={0.85}
          >
            {spec.rows[i].text}
          </Txt>
        </Rect>
      ))}
      <Rect
        layout
        y={175}
        alignItems={'center'}
        justifyContent={'center'}
        gap={16}
      >
        {refs.chips.map((ref, i) => (
          <Rect
            key={'chip-' + spec.name + '-' + i}
            ref={ref}
            layout
            height={56}
            radius={28}
            fill={chipBg}
            paddingLeft={26}
            paddingRight={26}
            alignItems={'center'}
            justifyContent={'center'}
            opacity={0}
            scale={0}
          >
            <Txt fontFamily={'CN'} fontSize={30} fontWeight={700} fill={spec.pointColor}>
              {spec.chips[i]}
            </Txt>
          </Rect>
        ))}
      </Rect>
      <Rect
        layout
        y={330}
        alignItems={'center'}
        justifyContent={'center'}
        gap={20}
      >
        <Txt fontFamily={'CN'} fontSize={28} fontWeight={500} fill={spec.pointColor}>
          {spec.meterLabel}
        </Txt>
        <Rect width={380} height={12} radius={6} fill={chipBg}>
          <Rect
            ref={refs.meterFill}
            size={[380, 12]}
            radius={6}
            fill={spec.pointColor}
            offset={[-1, 0]}
            x={-190}
            scaleX={0}
          />
        </Rect>
      </Rect>
    </Rect>
  );
}

function* playCard(spec: CardSpec, refs: CardRefs) {
  yield* refs.card().opacity(1, 0.3);
  yield* refs.card().scale(1, 0.4, easeOutBack);
  yield* any(
    tween(0.5, t => refs.name().y(-350 + 46 * (1 - easeOutBack(t)))),
    tween(0.3, t => refs.name().opacity(t)),
  );
  yield* any(
    tween(0.5, t => refs.point().x(-60 * (1 - easeOutBack(t)))),
    tween(0.3, t => refs.point().opacity(t)),
  );
  for (const row of refs.rows) {
    yield* any(
      tween(0.45, t => row().x(-135 + 80 * easeOutCubic(t))),
      tween(0.3, t => row().opacity(t)),
    );
  }
  yield* refs.meterFill().scale.x(spec.meterRatio, 0.6, easeInOutCubic);
  yield* sequence(
    0.1,
    ...refs.chips.map(c =>
      all(
        tween(0.4, t => c().scale(easeOutBack(t))),
        tween(0.25, t => c().opacity(t)),
      ),
    ),
  );
  yield* waitFor(0.4);
}

export default makeScene2D(function* (view) {
  view.add(
    <Rect size={[1080, 1920]} fill={BG} />,
    <Circle size={760} x={410} y={-790} fill={'#dbeafe'} opacity={0.55} />,
    <Circle size={700} x={-430} y={770} fill={'#ede9fe'} opacity={0.5} />,
  );

  const title = createRef<Txt>();
  const underline = createRef<Rect>();
  const TITLE = PROPS.title;
  view.add(
    <Txt
      ref={title}
      y={-790}
      fontFamily={'CN'}
      fontSize={84}
      fontWeight={900}
      fill={DARK}
    />,
  );
  title().text('');
  yield* tween(1.2, t => {
    title().text(TITLE.slice(0, Math.round(t * TITLE.length)));
  });
  view.add(
    <Rect ref={underline} y={-722} size={[150, 12]} radius={6} fill={PROPS.accent} scaleX={0} />,
  );
  yield* underline().scale.x(1, 0.35, easeOutCubic);

  const allRefs: CardRefs[] = [];
  for (const spec of PROPS.cards) {
    const refs: CardRefs = {
      card: createRef<Rect>(),
      name: createRef<Txt>(),
      point: createRef<Txt>(),
      rows: [],
      chips: [],
      meterFill: createRef<Rect>(),
    };
    allRefs.push(refs);
    view.add(cardNode(spec, refs));
    if (allRefs.length > 1) {
      const prev = allRefs[allRefs.length - 2];
      yield* all(
        prev.card().opacity(0, 0.35),
        prev.card().scale(0.92, 0.35, easeInOutCubic),
      );
    }
    yield* playCard(spec, refs);
  }

  const out1 = createRef<Txt>();
  const out2 = createRef<Txt>();
  view.add(
    <Node opacity={0}>
      <Txt ref={out1} y={-70} fontFamily={'CN'} fontSize={84} fontWeight={900} fill={DARK}>
        {PROPS.outro.line1}
      </Txt>
      <Txt ref={out2} y={70} fontFamily={'CN'} fontSize={84} fontWeight={900} fill={PROPS.accent}>
        {PROPS.outro.line2}
      </Txt>
    </Node>,
  );
  const last = allRefs[allRefs.length - 1];
  yield* all(
    last.card().opacity(0, 0.3),
    last.card().y(120, 0.3, easeInOutCubic),
    title().opacity(0.25, 0.3),
    underline().opacity(0.25, 0.3),
  );
  const group = out1().parent();
  yield* all(
    tween(0.5, t => group.opacity(t)),
    tween(0.7, t => group.position.y(-40 * (1 - easeOutCubic(t)))),
  );
  yield* waitFor(0.5);
});
`;

const HEX = /^#[0-9a-fA-F]{6}$/;

function validate(props) {
  const errors = [];
  if (!props || typeof props !== 'object') {
    return ['props must be an object'];
  }
  if (typeof props.title !== 'string' || !props.title) errors.push('title is required');
  if (props.title && props.title.length > 12) errors.push('title max 12 chars');
  if (!HEX.test(props.accent || '')) errors.push('accent must be 6-digit hex');
  if (!Array.isArray(props.cards) || props.cards.length < 1 || props.cards.length > 3) {
    errors.push('cards needs 1-3 items');
  }
  (props.cards || []).forEach((c, i) => {
    if (!c.name || !c.point) errors.push('cards[' + i + '] missing name/point');
    if (c.name && c.name.length > 6) errors.push('cards[' + i + '].name max 6 chars');
    if (c.point && c.point.length > 12) errors.push('cards[' + i + '].point max 12 chars');
    if (c.pointColor && !HEX.test(c.pointColor)) errors.push('cards[' + i + '].pointColor hex');
    if (!Array.isArray(c.rows) || c.rows.length < 2 || c.rows.length > 3) {
      errors.push('cards[' + i + '].rows needs 2-3 items');
    }
    (c.rows || []).forEach((r, j) => {
      if (!r.text || r.text.length > 18) errors.push('cards[' + i + '].rows[' + j + '].text max 18 chars');
      if (r.color && !HEX.test(r.color)) errors.push('cards[' + i + '].rows[' + j + '].color hex');
    });
    if (!Array.isArray(c.chips) || c.chips.length < 2 || c.chips.length > 4) {
      errors.push('cards[' + i + '].chips needs 2-4 items');
    }
    (c.chips || []).forEach((t, j) => {
      if (typeof t !== 'string' || t.length > 6) errors.push('cards[' + i + '].chips[' + j + '] max 6 chars');
    });
    if (typeof c.meterRatio === 'number' && (c.meterRatio < 0.3 || c.meterRatio > 1)) {
      errors.push('cards[' + i + '].meterRatio between 0.3 and 1');
    }
  });
  if (!props.outro || !props.outro.line1 || !props.outro.line2) errors.push('outro.line1/line2 required');
  return errors;
}

function build(props) {
  const cards = props.cards.map(c => ({
    name: c.name,
    point: c.point,
    pointColor: c.pointColor || '#b45309',
    rows: c.rows.map(r => ({ color: r.color || '#22c55e', text: r.text })),
    chips: c.chips,
    meterLabel: c.meterLabel || '资质完备度',
    meterRatio: typeof c.meterRatio === 'number' ? c.meterRatio : 0.75,
  }));
  const normalized = {
    title: props.title,
    accent: props.accent,
    cards,
    outro: { line1: props.outro.line1, line2: props.outro.line2 },
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

module.exports = { name: 'vertical-cards', validate, build, estimateSeconds(props) {
  const cards = (props.cards || []).map(c => ({
    rows: (c.rows || []).length,
    chips: (c.chips || []).length,
  }));
  const per = cards.reduce(
    (s, c) => s + 0.3 + 0.4 + 1.0 + c.rows * 0.45 + 0.6 + Math.max(0, c.chips - 1) * 0.1 + 0.75,
    0
  );
  return Math.round((1.55 + per + 2.0) * 10) / 10;
} };