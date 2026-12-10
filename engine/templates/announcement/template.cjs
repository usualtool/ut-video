const SCENE = `
import {
  makeScene2D,
  Rect,
  Txt,
  Node,
  Circle,
  Gradient,
  Line,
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

const AUDIO = PROPS.audio || {};
const FPS = 30;
function fw(s: number): number {
  return Math.ceil(s * FPS - 0.001) / FPS;
}
const narrDur = (key: string): number => (AUDIO[key] ? Number(AUDIO[key].duration) || 0 : 0);

const INK = '#111827';
const INK_SOFT = '#4b5563';
const INK_FAINT = '#9ca3af';
const BASE = '#ffffff';
const ACC = PROPS.accent || '#1e40af';
const SOFT = PROPS.soft || '#dbeafe';
const W = 1080;
const H = 1920;

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function textW(s: string, fs: number): number {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 127 ? fs : fs * 0.58;
  return w;
}

function splitLines(s: string, maxCh: number): string[] {
  if (!s) return [];
  const lines: string[] = [];
  let cur = '';
  for (const ch of String(s)) {
    cur += ch;
    if (cur.length >= maxCh && /[，。！？；：\s]/.test(ch)) {
      lines.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.slice(0, 4);
}

function decoDots(acc: string): JSX.Element[] {
  return ([
    <Circle x={-W / 2 + 120} y={-H / 2 + 120} size={8} fill={rgba(acc, 0.35)} />,
    <Circle x={W / 2 - 120} y={-H / 2 + 120} size={8} fill={rgba(acc, 0.35)} />,
    <Circle x={-W / 2 + 120} y={H / 2 - 120} size={8} fill={rgba(acc, 0.35)} />,
    <Circle x={W / 2 - 120} y={H / 2 - 120} size={8} fill={rgba(acc, 0.35)} />,
  ]) as any;
}

export default makeScene2D(function* (view) {
  view.add(<Rect size={[W, H]} fill={BASE} />);

  // ====== COVER ======
  const cover = createRef<Node>();
  const cTitle = createRef<Txt>();
  const cSub = createRef<Txt>();

  view.add(
    <Node ref={cover} opacity={0}>
      <Rect width={W} height={H} fill={new Gradient({
        type: 'linear',
        from: [0, -H / 2],
        to: [0, H / 2],
        stops: [
          { offset: 0, color: ACC },
          { offset: 0.45, color: rgba(ACC, 0.92) },
          { offset: 1, color: rgba(ACC, 0.78) },
        ],
      })} />
      <Circle x={-W / 2 + 200} y={-H / 2 + 300} size={500} fill={'#ffffff'} opacity={0.06} />
      <Circle x={W / 2 - 180} y={H / 2 - 280} size={420} fill={'#ffffff'} opacity={0.05} />
      {decoDots('#ffffff')}
      <Txt
        ref={cTitle}
        y={-120}
        width={W - 200}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={900}
        fontSize={96}
        fill={'#ffffff'}
        opacity={0}
      >
        {(PROPS.cover && PROPS.cover.tag ? PROPS.cover.tag : '') + (PROPS.cover && PROPS.cover.title || '')}
      </Txt>
      <Txt
        ref={cSub}
        y={180}
        width={W - 240}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={500}
        fontSize={42}
        fill={'rgba(255,255,255,0.82)'}
        letterSpacing={2}
        opacity={0}
      >
        {PROPS.cover && PROPS.cover.subtitle || ''}
      </Txt>
    </Node>,
  );

  yield* tween(fw(0.35), t => cover().opacity(t));
  yield* tween(fw(0.7), t => {
    cTitle().opacity(t);
    cTitle().position.y(-120 + 36 * (1 - easeOutExpo(t)));
  });
  yield* tween(fw(0.55), t => {
    cSub().opacity(t);
    cSub().position.y(180 + 20 * (1 - easeOutCubic(t)));
  });
  const animC = fw(0.35) + fw(0.7) + fw(0.55);
  if (narrDur('cover')) {
    yield* tween(fw(Math.max(0.4, narrDur('cover') + 0.5 - animC)), () => {});
  } else {
    yield* tween(fw(1.2), () => {});
  }
  yield* tween(fw(0.35), t => cover().opacity(1 - t));
  yield* tween(fw(0.15), () => {});

  // ====== ITEM PAGES ======
  const items = PROPS.items || [];

  function splitLinesAuto(s: string, maxW: number, fs: number, maxLines: number): string[] {
    if (!s) return [];
    const lines: string[] = [];
    let cur = '';
    let curW = 0;
    const chars = String(s);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cw = ch.charCodeAt(0) > 127 ? fs : fs * 0.58;
      if (curW + cw > maxW && cur) {
        if (lines.length < maxLines - 1) {
          lines.push(cur);
          cur = ch;
          curW = cw;
        } else {
          let rest = chars.slice(i);
          cur += rest;
          curW = 0;
          for (const c of cur) curW += c.charCodeAt(0) > 127 ? fs : fs * 0.58;
          if (curW > maxW) {
            while (cur.length > 1) {
              const last = cur[cur.length - 1];
              curW -= last.charCodeAt(0) > 127 ? fs : fs * 0.58;
              cur = cur.slice(0, -1);
              if (curW + fs <= maxW) break;
            }
            cur = cur.replace(/[，。！？；：、,\.!\?;:]$/, '') + '…';
          }
          lines.push(cur);
          return lines;
        }
      } else {
        cur += ch;
        curW += cw;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  const CONTENT_MAX_W = W - 240;
  const CONTENT_FS = 48;
  const CONTENT_LH = 1.6;

  for (let pi = 0; pi < items.length; pi++) {
    const item = items[pi];
    const page = createRef<Node>();
    const pTitle = createRef<Txt>();

    const titleY = -H / 2 + 420;
    const contentY = titleY + 240;

    const contentLines = splitLinesAuto(item.content || '', CONTENT_MAX_W, CONTENT_FS, 4);
    const contentRefs: Ref<Txt>[] = [];
    const contentBlocks: JSX.Element[] = [];
    for (let i = 0; i < contentLines.length; i++) {
      const cref = createRef<Txt>();
      contentRefs.push(cref);
      contentBlocks.push(
        <Txt
          ref={cref}
          x={0}
          y={contentY + i * CONTENT_FS * CONTENT_LH}
          width={CONTENT_MAX_W}
          textAlign={'center'}
          fontFamily={'CN'}
          fontWeight={400}
          fontSize={CONTENT_FS}
          fill={'rgba(255,255,255,0.85)'}
          opacity={0}
        >
          {contentLines[i]}
        </Txt>,
      );
    }

    view.add(
      <Node ref={page} opacity={0}>
        <Rect width={W} height={H} fill={new Gradient({
          type: 'linear',
          from: [0, -H / 2],
          to: [0, H / 2],
          stops: [
            { offset: 0, color: ACC },
            { offset: 0.45, color: rgba(ACC, 0.92) },
            { offset: 1, color: rgba(ACC, 0.78) },
          ],
        })} />
        <Circle x={-W / 2 + 200} y={-H / 2 + 300} size={500} fill={'#ffffff'} opacity={0.06} />
        <Circle x={W / 2 - 180} y={H / 2 - 280} size={420} fill={'#ffffff'} opacity={0.05} />
        {decoDots('#ffffff')}
        <Txt
          ref={pTitle}
          x={0}
          y={titleY}
          width={W - 240}
          textAlign={'center'}
          fontFamily={'CN'}
          fontWeight={900}
          fontSize={96}
          fill={'#ffffff'}
          opacity={0}
        >
          {item.title || ''}
        </Txt>
        {...contentBlocks}
      </Node>,
    );

    yield* tween(fw(0.3), t => page().opacity(t));
    yield* tween(fw(0.6), t => {
      pTitle().opacity(t);
      pTitle().position.y(titleY + 24 * (1 - easeOutQuart(t)));
    });
    for (let i = 0; i < contentRefs.length; i++) {
      const cref = contentRefs[i];
      spawn(function* () {
        yield* tween(fw(0.35), t => {
          cref().opacity(t);
          cref().position.y(contentY + i * CONTENT_FS * CONTENT_LH + 16 * (1 - easeOutCubic(t)));
        });
      });
      yield* tween(fw(0.06), () => {});
    }
    const animP = fw(0.3) + fw(0.6) + contentRefs.length * fw(0.06) + fw(0.35);
    if (narrDur(String(pi))) {
      yield* tween(fw(Math.max(0.4, narrDur(String(pi)) + 0.5 - animP)), () => {});
    } else {
      yield* tween(fw(1.2), () => {});
    }
    yield* tween(fw(0.3), t => page().opacity(1 - t));
    yield* tween(fw(0.15), () => {});
  }

  // ====== OUTRO ======
  const outro = createRef<Node>();
  const oIssuer = createRef<Txt>();
  const oDate = createRef<Txt>();
  const oContact = createRef<Txt>();
  const oDivider = createRef<Line>();

  view.add(
    <Node ref={outro} opacity={0}>
      <Rect width={W} height={H} fill={new Gradient({
        type: 'linear',
        from: [0, -H / 2],
        to: [0, H / 2],
        stops: [
          { offset: 0, color: ACC },
          { offset: 1, color: rgba(ACC, 0.88) },
        ],
      })} />
      <Circle x={-W / 2 + 200} y={H / 2 - 400} size={360} fill={'#ffffff'} opacity={0.06} />
      <Circle x={W / 2 - 180} y={-H / 2 + 350} size={320} fill={'#ffffff'} opacity={0.05} />
      {decoDots('#ffffff')}
      <Line
        ref={oDivider}
        points={[[-160, -240], [160, -240]]}
        stroke={'#ffffff'}
        lineWidth={2}
        opacity={0}
      />
      <Txt
        ref={oIssuer}
        y={-320}
        width={W - 240}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={800}
        fontSize={72}
        fill={'#ffffff'}
        opacity={0}
      >
        {PROPS.outro && PROPS.outro.issuer || ''}
      </Txt>
      <Txt
        ref={oDate}
        y={-100}
        width={W - 240}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={500}
        fontSize={44}
        fill={'rgba(255,255,255,0.85)'}
        opacity={0}
      >
        {PROPS.outro && PROPS.outro.date || ''}
      </Txt>
      <Txt
        ref={oContact}
        y={60}
        width={W - 240}
        textAlign={'center'}
        fontFamily={'CN'}
        fontWeight={500}
        fontSize={40}
        fill={'rgba(255,255,255,0.75)'}
        opacity={0}
      >
        {PROPS.outro && PROPS.outro.contact || ''}
      </Txt>
    </Node>,
  );

  yield* tween(fw(0.35), t => outro().opacity(t));
  yield* tween(fw(0.55), t => {
    oIssuer().opacity(t);
    oIssuer().position.y(-320 + 28 * (1 - easeOutQuart(t)));
  });
  yield* tween(fw(0.4), t => oDivider().opacity(t));
  yield* tween(fw(0.5), t => {
    oDate().opacity(t);
    oDate().position.y(-100 + 22 * (1 - easeOutCubic(t)));
  });
  yield* tween(fw(0.5), t => {
    oContact().opacity(t);
    oContact().position.y(60 + 18 * (1 - easeOutCubic(t)));
  });
  const animO = fw(0.35) + fw(0.4) + fw(0.55) + fw(0.5) + fw(0.5);
  if (narrDur('outro')) {
    yield* tween(fw(Math.max(0.6, narrDur('outro') + 1.5 - animO)), () => {});
  } else {
    yield* tween(fw(1.5), () => {});
  }
});
`;

const FPS = 30;
function fw(s) { return Math.ceil(s * FPS - 0.001) / FPS; }

const HEX = /^#[0-9a-fA-F]{6}$/;

function vw(s) {
  let w = 0;
  for (const ch of String(s)) w += ch.charCodeAt(0) > 127 ? 1 : 0.58;
  return w;
}

function validate(props) {
  const errors = [];
  if (!props || typeof props !== 'object') return ['props must be an object'];
  if (props.orientation && props.orientation !== 'portrait') errors.push('orientation must be portrait only');
  if (!props.accent || !HEX.test(props.accent)) errors.push('accent must be 6-digit hex');
  if (props.soft && !HEX.test(props.soft)) errors.push('soft must be 6-digit hex');
  const c = props.cover;
  if (!c || typeof c !== 'object') errors.push('cover required');
  if (c) {
    if (c.tag && vw(c.tag) > 6) errors.push('cover.tag visual width <= 6');
    if (!c.title || vw(c.title) > 10) errors.push('cover.title required, visual width <= 10');
    if (c.subtitle && vw(c.subtitle) > 14) errors.push('cover.subtitle visual width <= 14');
  }
  if (!Array.isArray(props.items) || props.items.length < 2 || props.items.length > 6) {
    errors.push('items needs 2-6 entries');
  }
  (props.items || []).forEach((it, i) => {
    if (!it || typeof it !== 'object') { errors.push('items[' + i + '] must be object'); return; }
    if (!it.title || vw(it.title) > 12) errors.push('items[' + i + '].title required, visual width <= 12');
    if (!it.content) errors.push('items[' + i + '].content required');
  });
  const o = props.outro;
  if (!o || !o.issuer) errors.push('outro.issuer required');
  if (o && o.issuer && vw(o.issuer) > 12) errors.push('outro.issuer visual width <= 12');
  if (o && o.date && vw(o.date) > 14) errors.push('outro.date visual width <= 14');
  if (o && o.contact && vw(o.contact) > 18) errors.push('outro.contact visual width <= 18');
  return errors;
}

function build(props) {
  const normalized = {
    orientation: 'portrait',
    accent: props.accent || '#1e40af',
    soft: props.soft || '#dbeafe',
    cover: {
      tag: props.cover && props.cover.tag || '公告',
      title: props.cover && props.cover.title || '',
      subtitle: props.cover && props.cover.subtitle || '',
    },
    items: (props.items || []).map(it => ({
      title: it && it.title || '',
      content: it && it.content || '',
    })),
    outro: {
      issuer: props.outro && props.outro.issuer || '',
      date: props.outro && props.outro.date || '',
      contact: props.outro && props.outro.contact || '',
    },
    audio: props.audio || {},
  };
  return SCENE.replace('__PROPS_JSON__', JSON.stringify(normalized, null, 2));
}

function narrationOffsets(props) {
  const A = props.audio || {};
  const dur = k => (A[k] && Number(A[k].duration)) || 0;
  const offsets = {};
  let t = 0;
  const animC = fw(0.35) + fw(0.5) + fw(0.45) + fw(0.7) + fw(0.4) + fw(0.55);
  const dc = dur('cover');
  if (dc) offsets.cover = t;
  t += dc ? Math.max(animC + fw(0.4), dc + 0.5) + fw(0.35) + fw(0.15) : animC + fw(1.2) + fw(0.35) + fw(0.15);
  (Array.isArray(props.items) ? props.items : []).forEach((it, i) => {
    const animP = fw(0.3) + fw(0.4) + fw(0.5) + fw(0.6) + fw(0.7);
    const di = dur(String(i));
    if (di) offsets[String(i)] = t;
    t += di ? Math.max(animP + fw(0.4), di + 0.5) + fw(0.3) + fw(0.15) : animP + fw(1.2) + fw(0.3) + fw(0.15);
  });
  const animO = fw(0.35) + fw(0.4) + fw(0.55) + fw(0.5) + fw(0.5);
  const doo = dur('outro');
  if (doo) offsets.outro = t;
  t += doo ? Math.max(animO + fw(0.6), doo + 1.5) : animO + fw(1.5);
  return { offsets, total: Math.round(t * 1000) / 1000 };
}

module.exports = {
  name: 'announcement',
  width: () => 1080,
  height: () => 1920,
  background: '#ffffff',
  validate,
  build,
  narrationOffsets,
  estimateSeconds(props) {
    return Math.round(narrationOffsets(props).total * 10) / 10;
  },
};
