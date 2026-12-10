const SCENE = `
import {
  makeScene2D,
  Rect,
  Txt,
  Node,
  Img,
  Circle,
  Gradient,
} from '@motion-canvas/2d';
import {
  tween,
  all,
  spawn,
  easeOutCubic,
  easeOutQuart,
  easeOutExpo,
  easeOutBack,
  easeInOutSine,
  createRef,
  type Ref,
} from '@motion-canvas/core';

const PROPS = __PROPS_JSON__;

// 配音对齐：props.audio = { key: { src, duration } }
const AUDIO = PROPS.audio || {};
const FPS = 30;
function fw(s: number): number {
  return Math.ceil(s * FPS - 0.001) / FPS;
}
const narrDur = (key: string): number => (AUDIO[key] ? Number(AUDIO[key].duration) || 0 : 0);

const INK = '#1a1d26';
const INK_SOFT = '#586073';
const BASE = '#faf7f2';
const ACC = PROPS.accent || '#e94b3c';
const SOFT = PROPS.soft || '#f5e8e5';
const P = false;
const W = 1080;
const H = 1920;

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

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function textW(s: string, fs: number): number {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 127 ? fs : fs * 0.58;
  return w;
}

function blob(x: number, y: number, r: number, hex: string, a: number): JSX.Element {
  return (
    <Circle x={x} y={y} size={r * 2} fill={new Gradient({
      type: 'radial',
      from: [0, 0],
      fromRadius: 0,
      to: [0, 0],
      toRadius: r,
      stops: [
        { offset: 0, color: rgba(hex, a) },
        { offset: 1, color: rgba(hex, 0) },
      ],
    })} />
  );
}

function bgLayer(acc: string, soft: string): JSX.Element[] {
  return ([
    <Rect width={W} height={H} fill={BASE} />,
    blob(-240, -380, 520, acc, 0.10),
    blob(260, 420, 580, soft, 0.55),
    blob(-180, 520, 420, acc, 0.06),
  ]) as any;
}

function deco(num: number, x: number, y: number, fs: number, acc: string): JSX.Element {
  return (
    <Txt x={x} y={y} fontFamily={'CN'} fontWeight={800} fontSize={fs} fill={rgba(acc, 0.10)}>{num}</Txt>
  );
}

export default makeScene2D(function* (view) {
  view.add(<Rect size={[W, H]} fill={BASE} />);

  // ====== COVER ======
  const cover = createRef<Node>();
  const cImg = createRef<Img>();
  const cBrand = createRef<Rect>();
  const cTitle = createRef<Txt>();
  const cSub = createRef<Txt>();
  const cDecor = createRef<Txt>();

  const imgH = 720;
  const imgW = 720;
  const imgY = -340;
  const brandY = 120;
  const titleY = 260;
  const subY = 390;
  const decorY = H / 2 - 120;

  view.add(
    <Node ref={cover} opacity={0}>
      {bgLayer(ACC, SOFT)}
      {deco('01', W / 2 - 80, decorY, 280, ACC)}
      <Rect
        ref={cImg}
        x={0}
        y={imgY + 30}
        width={imgW}
        height={imgH}
        radius={48}
        fill={'#ffffff'}
        stroke={rgba(ACC, 0.12)}
        lineWidth={2}
        shadowColor={'rgba(26,29,38,0.16)'}
        shadowBlur={60}
        shadowOffset={[0, 24]}
        clip
        opacity={0}
        scale={0.88}
      >
        {PROPS.cover && PROPS.cover.image ? (
          <Img src={PROPS.cover.image} width={imgW} height={imgH} alpha={1} />
        ) : (
          <Rect width={imgW} height={imgH} fill={new Gradient({
            type: 'linear',
            from: [-imgW / 2, -imgH / 2],
            to: [imgW / 2, imgH / 2],
            stops: [
              { offset: 0, color: SOFT },
              { offset: 1, color: rgba(ACC, 0.25) },
            ],
          })} />
        )}
      </Rect>
      <Rect
        ref={cBrand}
        x={0}
        y={brandY + 18}
        width={Math.max(200, textW(PROPS.cover && PROPS.cover.brand || '', 36) + 120)}
        height={72}
        radius={36}
        fill={'#ffffff'}
        stroke={rgba(ACC, 0.30)}
        lineWidth={1.6}
        opacity={0}
        scale={0.7}
      >
        <Txt fontFamily={'CN'} fontWeight={700} fontSize={36} fill={ACC}>{PROPS.cover && PROPS.cover.brand || ''}</Txt>
      </Rect>
      <Txt
        ref={cTitle}
        y={titleY + 36}
        width={W - 160}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={96}
        fill={INK}
        opacity={0}
      >
        {PROPS.cover && PROPS.cover.title || ''}
      </Txt>
      <Txt
        ref={cSub}
        y={subY + 24}
        width={W - 200}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={500}
        fontSize={44}
        fill={INK_SOFT}
        letterSpacing={2}
        opacity={0}
      >
        {PROPS.cover && PROPS.cover.subtitle || ''}
      </Txt>
    </Node>,
  );

  yield* tween(fw(0.45), t => cover().opacity(t));
  yield* tween(fw(0.7), t => {
    cImg().opacity(t);
    cImg().scale(0.88 + 0.12 * easeOutBack(t));
    cImg().position.y(imgY + 30 * (1 - easeOutQuart(t)));
  });
  yield* tween(fw(0.4), t => {
    cBrand().opacity(t);
    cBrand().scale(0.7 + 0.3 * easeOutBack(t));
    cBrand().position.y(brandY + 18 * (1 - easeOutCubic(t)));
  });
  yield* tween(fw(0.55), t => {
    cTitle().opacity(t);
    cTitle().position.y(titleY + 36 * (1 - easeOutQuart(t)));
  });
  yield* tween(fw(0.5), t => {
    cSub().opacity(t);
    cSub().position.y(subY + 24 * (1 - easeOutCubic(t)));
  });
  const animC = fw(0.45) + fw(0.7) + fw(0.4) + fw(0.55) + fw(0.5);
  if (narrDur('cover')) {
    yield* tween(fw(Math.max(0.3, narrDur('cover') + 0.5 - animC)), () => {});
  } else {
    yield* tween(fw(1.2), () => {});
  }
  yield* tween(fw(0.35), t => cover().opacity(1 - t));
  yield* tween(fw(0.15), () => {});

  // ====== PRODUCT PAGES ======
  const products = PROPS.products || [];
  for (let pi = 0; pi < products.length; pi++) {
    const spec = products[pi];
    const page = createRef<Node>();
    const pImg = createRef<Img>();
    const pNum = createRef<Txt>();
    const pName = createRef<Txt>();
    const pTag = createRef<Txt>();
    const features: Ref<Node>[] = [];
    const chips: Ref<Node>[] = [];

    const pImgH = 680;
    const pImgW = 680;
    const pImgY = -480;
    const pNumY = -50;
    const pNameY = 70;
    const pTagY = 170;

    view.add(
      <Node ref={page} opacity={0}>
        {bgLayer(ACC, SOFT)}
        {deco(String(pi + 1).padStart(2, '0'), -W / 2 + 80, decorY, 240, ACC)}
        <Rect
          ref={pImg}
          x={0}
          y={pImgY + 30}
          width={pImgW}
          height={pImgH}
          radius={36}
          fill={'#ffffff'}
          stroke={rgba(ACC, 0.10)}
          lineWidth={1.5}
          shadowColor={'rgba(26,29,38,0.14)'}
          shadowBlur={48}
          shadowOffset={[0, 18]}
          clip
          opacity={0}
          scale={0.9}
        >
          {spec.image ? (
            <Img src={spec.image} width={pImgW} height={pImgH} alpha={1} />
          ) : (
            <Rect width={pImgW} height={pImgH} fill={new Gradient({
              type: 'linear',
              from: [-pImgW / 2, -pImgH / 2],
              to: [pImgW / 2, pImgH / 2],
              stops: [
                { offset: 0, color: SOFT },
                { offset: 1, color: rgba(ACC, 0.20) },
              ],
            })} />
          )}
        </Rect>
        <Txt
          ref={pNum}
          x={-W / 2 + 140}
          y={pNumY}
          fontFamily={'CN'}
          fontWeight={800}
          fontSize={56}
          fill={rgba(ACC, 0.55)}
          opacity={0}
        >
          {String(pi + 1).padStart(2, '0')}
        </Txt>
        <Txt
          ref={pName}
          x={-W / 2 + 100 + (W - 200) / 2}
          y={pNameY + 28}
          width={W - 200}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={900}
          fontSize={96}
          fill={INK}
          opacity={0}
        >
          {spec.name || ''}
        </Txt>
        <Txt
          ref={pTag}
          x={-W / 2 + 100 + (W - 200) / 2}
          y={pTagY + 18}
          width={W - 200}
          textAlign={'left'}
          fontFamily={'CN'}
          fontWeight={500}
          fontSize={48}
          fill={ACC}
          letterSpacing={1}
          opacity={0}
        >
          {spec.tagline || ''}
        </Txt>
      </Node>,
    );

    // features
    const featuresStartY = pTagY + 95;
    (spec.features || []).slice(0, 4).forEach((f: string, fi: number) => {
      const fref = createRef<Node>();
      const fy = featuresStartY + fi * 88;
      page().add(
        <Node ref={fref} x={-W / 2 + 100} y={fy} opacity={0}>
          <Circle x={18} size={16} fill={ACC} />
          <Txt
            x={64 + (W - 200 - 64) / 2}
            width={W - 200 - 64}
            textAlign={'left'}
            fontFamily={'CN'}
            fontWeight={500}
            fontSize={54}
            fill={INK}
          >
            {f}
          </Txt>
        </Node>,
      );
      features.push(fref);
    });

    // specs chips
    const specs = spec.specs || [];
    if (specs.length) {
      const chipsStartY = featuresStartY + (spec.features || []).slice(0, 4).length * 88 + 10;
      let chipX = -W / 2 + 100;
      chips.length = 0;
      specs.slice(0, 4).forEach((s: { key: string; value: string }, si: number) => {
        const cref = createRef<Node>();
        const chipW = textW(s.key || '', 30) + textW(s.value || '', 34) + 100;
        page().add(
          <Node ref={cref} x={chipX + chipW / 2} y={chipsStartY} opacity={0}>
            <Rect width={chipW} height={64} radius={32} fill={'#ffffff'} stroke={rgba(ACC, 0.22)} lineWidth={1.2}>
              <Txt fontFamily={'CN'} fontWeight={600} fontSize={30} fill={ACC} x={-chipW / 2 + 30}>
                {s.key || ''}
              </Txt>
              <Txt fontFamily={'CN'} fontWeight={700} fontSize={34} fill={INK} x={chipW / 2 - 30 - textW(s.value || '', 34) / 2}>
                {s.value || ''}
              </Txt>
            </Rect>
          </Node>,
        );
        chips.push(cref);
        chipX += chipW + 16;
      });
    }

    yield* tween(fw(0.35), t => page().opacity(t));
    yield* tween(fw(0.6), t => {
      pImg().opacity(t);
      pImg().scale(0.9 + 0.1 * easeOutBack(t));
      pImg().position.y(pImgY + 30 * (1 - easeOutCubic(t)));
    });
    yield* tween(fw(0.35), t => pNum().opacity(t));
    yield* tween(fw(0.45), t => {
      pName().opacity(t);
      pName().position.y(pNameY + 28 * (1 - easeOutQuart(t)));
    });
    yield* tween(fw(0.4), t => {
      pTag().opacity(t);
      pTag().position.y(pTagY + 18 * (1 - easeOutCubic(t)));
    });
    for (const f of features) {
      spawn(function* () {
        yield* tween(fw(0.35), t => {
          f().opacity(t);
          f().scale(0.9 + 0.1 * easeOutCubic(t));
        });
      });
      yield* tween(fw(0.08), () => {});
    }
    for (const c of chips) {
      spawn(function* () {
        yield* tween(fw(0.35), t => {
          c().opacity(t);
          c().scale(0.75 + 0.25 * easeOutBack(t));
        });
      });
      yield* tween(fw(0.07), () => {});
    }
    const pAnim = fw(0.35) + fw(0.6) + fw(0.35) + fw(0.45) + fw(0.4) + features.length * fw(0.08) + chips.length * fw(0.07);
    if (narrDur(String(pi))) {
      yield* tween(fw(Math.max(0.4, narrDur(String(pi)) + 0.5 - pAnim)), () => {});
    } else {
      yield* tween(fw(1.0), () => {});
    }
    yield* tween(fw(0.35), t => page().opacity(1 - t));
    yield* tween(fw(0.15), () => {});
  }

  // ====== OUTRO ======
  const outro = createRef<Node>();
  const oBox = createRef<Rect>();
  const oLine1 = createRef<Txt>();
  const oLine2 = createRef<Txt>();
  const oBrand = createRef<Txt>();

  view.add(
    <Node ref={outro} opacity={0}>
      <Rect width={W} height={H} fill={ACC} />
      <Circle x={W / 2 - 200} y={-H / 2 + 300} size={600} fill={'#ffffff'} opacity={0.08} />
      <Circle x={-W / 2 + 150} y={H / 2 - 250} size={500} fill={'#ffffff'} opacity={0.06} />
      <Rect
        ref={oBox}
        x={0}
        y={0}
        width={W - 160}
        height={420}
        radius={40}
        fill={'rgba(255,255,255,0.10)'}
        stroke={'rgba(255,255,255,0.22)'}
        lineWidth={1.5}
        opacity={0}
        scale={0.92}
      >
        <Txt
          ref={oLine1}
          y={-80}
          width={W - 320}
          textAlign={'center'}
          fontFamily={'CN'}
          fontWeight={900}
          fontSize={72}
          fill={'#ffffff'}
          opacity={0}
        >
          {PROPS.outro && PROPS.outro.line1 || ''}
        </Txt>
        <Txt
          ref={oLine2}
          y={40}
          width={W - 320}
          textAlign={'center'}
          fontFamily={'CN'}
          fontWeight={800}
          fontSize={52}
          fill={'#ffffff'}
          opacity={0}
        >
          {PROPS.outro && PROPS.outro.line2 || ''}
        </Txt>
        <Txt
          ref={oBrand}
          y={150}
          fontFamily={'CN'}
          fontWeight={600}
          fontSize={26}
          fill={'rgba(255,255,255,0.70)'}
          letterSpacing={6}
          opacity={0}
        >
          {PROPS.cover && PROPS.cover.brand ? '· ' + PROPS.cover.brand + ' ·' : ''}
        </Txt>
      </Rect>
    </Node>,
  );

  yield* tween(fw(0.45), t => outro().opacity(t));
  yield* tween(fw(0.5), t => {
    oBox().opacity(t);
    oBox().scale(0.92 + 0.08 * easeOutBack(t));
  });
  yield* all(
    tween(fw(0.55), t => {
      oLine1().opacity(t);
      oLine1().position.y(-80 + 24 * (1 - easeOutQuart(t)));
    }),
  );
  yield* tween(fw(0.55), t => {
    oLine2().opacity(t);
    oLine2().position.y(40 + 24 * (1 - easeOutQuart(t)));
  });
  yield* tween(fw(0.4), t => oBrand().opacity(t));
  const animO = fw(0.45) + fw(0.5) + fw(0.55) + fw(0.55) + fw(0.4);
  if (narrDur('outro')) {
    yield* tween(fw(Math.max(0.6, narrDur('outro') + 1.3 - animO)), () => {});
  } else {
    yield* tween(fw(1.2), () => {});
  }
});
`;

// 模块级帧网格取整
const FPS = 30;
function fw(s) {
  return Math.ceil(s * FPS - 0.001) / FPS;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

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
    errors.push('orientation must be portrait only');
  }
  if (!props.accent || !HEX.test(props.accent)) errors.push('accent must be 6-digit hex');
  if (props.soft && !HEX.test(props.soft)) errors.push('soft must be 6-digit hex');
  const c = props.cover;
  if (!c || typeof c !== 'object') errors.push('cover is required');
  if (c) {
    if (!c.brand || vw(c.brand) > 8) errors.push('cover.brand required, visual width <= 8');
    if (!c.title || vw(c.title) > 9) errors.push('cover.title required, visual width <= 9');
    if (c.subtitle && vw(c.subtitle) > 14) errors.push('cover.subtitle visual width <= 14');
  }
  if (!Array.isArray(props.products) || props.products.length < 2 || props.products.length > 6) {
    errors.push('products needs 2-6 items');
  }
  (props.products || []).forEach((p, i) => {
    if (!p || typeof p !== 'object') { errors.push('products[' + i + '] must be object'); return; }
    if (!p.name || vw(p.name) > 9) errors.push('products[' + i + '].name required, visual width <= 9');
    if (p.tagline && vw(p.tagline) > 12) errors.push('products[' + i + '].tagline visual width <= 12');
    if (Array.isArray(p.features)) {
      if (p.features.length > 4) errors.push('products[' + i + '].features max 4 items');
      p.features.forEach((f, j) => { if (f && vw(f) > 14) errors.push('products[' + i + '].features[' + j + '] visual width <= 14'); });
    }
    if (Array.isArray(p.specs)) {
      if (p.specs.length > 4) errors.push('products[' + i + '].specs max 4 items');
    }
  });
  const o = props.outro;
  if (!o || !o.line1 || !o.line2) errors.push('outro.line1/line2 required');
  if (o && o.line1 && vw(o.line1) > 8) errors.push('outro.line1 visual width <= 8');
  if (o && o.line2 && vw(o.line2) > 8) errors.push('outro.line2 visual width <= 8');
  return errors;
}

function build(props) {
  const normalized = {
    orientation: 'portrait',
    accent: props.accent || '#e94b3c',
    soft: props.soft || '#f5e8e5',
    cover: {
      image: props.cover && props.cover.image || null,
      brand: props.cover && props.cover.brand || '',
      title: props.cover && props.cover.title || '',
      subtitle: props.cover && props.cover.subtitle || '',
    },
    products: (props.products || []).map(p => ({
      image: p.image || null,
      name: p.name || '',
      tagline: p.tagline || '',
      features: Array.isArray(p.features) ? p.features.slice(0, 4) : [],
      specs: Array.isArray(p.specs) ? p.specs.slice(0, 4).map(s => ({ key: s.key || '', value: s.value || '' })) : [],
    })),
    outro: { line1: props.outro && props.outro.line1 || '', line2: props.outro && props.outro.line2 || '' },
    audio: props.audio || {},
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

// 各段配音的理想起点（秒）与总时长
function narrationOffsets(props) {
  const A = props.audio || {};
  const dur = k => (A[k] && Number(A[k].duration)) || 0;
  const offsets = {};
  let t = 0;
  const animC = fw(0.45) + fw(0.7) + fw(0.4) + fw(0.55) + fw(0.5);
  const dc = dur('cover');
  if (dc) offsets.cover = t;
  t += dc ? Math.max(animC + fw(0.3), dc + 0.5) + fw(0.35) + fw(0.15) : animC + fw(1.2) + fw(0.35) + fw(0.15);
  (Array.isArray(props.products) ? props.products : []).forEach((p, i) => {
    const nF = p && Array.isArray(p.features) ? Math.min(p.features.length, 4) : 0;
    const nS = p && Array.isArray(p.specs) ? Math.min(p.specs.length, 4) : 0;
    const animP = fw(0.35) + fw(0.6) + fw(0.35) + fw(0.45) + fw(0.4) + nF * fw(0.08) + nS * fw(0.07);
    const di = dur(String(i));
    if (di) offsets[String(i)] = t;
    t += di ? Math.max(animP + fw(0.4), di + 0.5) + fw(0.35) + fw(0.15) : animP + fw(1.0) + fw(0.35) + fw(0.15);
  });
  const animO = fw(0.45) + fw(0.5) + fw(0.55) + fw(0.55) + fw(0.4);
  const doo = dur('outro');
  if (doo) offsets.outro = t;
  t += doo ? Math.max(animO + fw(0.4), doo + 1.3) : animO + fw(1.2);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'product-showcase',
  width: () => 1080,
  height: () => 1920,
  background: '#faf7f2',
  validate,
  build,
  narrationOffsets,
  estimateSeconds(props) {
    return Math.round(narrationOffsets(props).total * 10) / 10;
  },
};
