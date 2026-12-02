/* Pond Light Lab — six driver turns in one pond scene.
   No accounts, no names, no storage: everything lives in memory and the
   "Ready for the next group" button clears it. */
(function () {
  'use strict';

  var O = window.PondOptics;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Scene measurements (SVG units) ---------- */
  var W = 1200, H = 600;
  var DECK_Y = 250, DECK_X2 = 500;
  var WATER_Y = 330, FLOOR_Y = 560;
  var WATER = { y: WATER_Y, x1: DECK_X2, x2: 1046 };
  var FLASH = { x: 90, y: 222, deg: 60 };          // fixed flashlight for steps 2, 3, 6
  var HOOKS = [60, 130, 200].map(function (t) {     // three hooks along that beam
    var d = O.dirFromDeg(FLASH.deg);
    return { x: FLASH.x + d.x * t, y: FLASH.y + d.y * t };
  });
  var TOP_HOOK = HOOKS[2];
  var MARKER = { id: 'marker', cx: 1110, cy: 50, r: 20 };
  var COMMON_RECTS = [
    { id: 'dock', x: 0, y: DECK_Y, w: DECK_X2, h: 16 },
    { id: 'bank', x: 1046, y: 180, w: 154, h: 420 },
    { id: 'reeds', x: 1074, y: 64, w: 66, h: 116 },
    { id: 'mast', x: 20, y: 30, w: 8, h: 220 }
  ];
  function baseScene(extraRects, circles, mirrors) {
    return {
      w: W, h: H,
      rects: COMMON_RECTS.concat(extraRects || []),
      circles: circles || [MARKER],
      mirrors: mirrors || [],
      water: WATER, floorY: FLOOR_Y
    };
  }

  var GOAL = 'We can predict where light will go, test our ideas, and use evidence to explain what happened.';

  var WORDS = {
    SOURCE: 'A light source is where light comes from. The flashlight is our source. Light leaves it and travels in a straight line.',
    REFLECTION: 'Reflection is when light bounces off a surface, like a mirror, and heads off in a new direction.',
    ANGLE: 'An angle tells how much something is tilted or turned. Turn the mirror and the light bounces away at a new angle.',
    REFRACTION: 'Refraction is when light bends as it crosses from one clear material into another, like from air into water.',
    ABSORPTION: 'Absorption is when a material takes in light instead of bouncing it back. The light it takes in warms it up.',
    EVIDENCE: 'Evidence is what we see or measure that helps us explain what happened. It shows whether our idea was right.'
  };
  var STEP_WORDS = ['SOURCE', 'REFLECTION', 'ANGLE', 'REFRACTION', 'ABSORPTION', 'EVIDENCE'];
  var STEP_TITLES = [
    'Find the ranger’s marker',
    'Bounce around the post',
    'Send a two-flash code',
    'Predict the underwater landing',
    'Solve the mystery of the warm dock',
    'Deliver the underwater signal'
  ];

  /* ---------- Tiny DOM helpers ---------- */
  function s(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function h(tag, props) {
    var e = document.createElement(tag);
    for (var k in (props || {})) {
      var v = props[k];
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (n) {
        if (n == null) return;
        e.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
      });
    }
    return e;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lbl(x, y, text, parent, cls) {
    var t = s('text', { x: x, y: y, 'class': 'lbl ' + (cls || '') }, parent);
    t.textContent = text;
    return t;
  }
  function place(el, x, y) {
    el.style.left = (x / W * 100) + '%';
    el.style.top = (y / H * 100) + '%';
  }

  var svg = $('scene'), overlay = $('overlay'), panel = $('panel'), curtain = $('curtain');
  var L = {
    backdrop: $('layerBackdrop'), under: $('layerUnder'), beams: $('layerBeams'),
    props: $('layerProps'), marks: $('layerMarks')
  };

  /* ---------- App state ---------- */
  var App = { size: 0, turns: [], ti: 0, carry: {}, frozen: true, pointer: null, stop: null, doneSteps: {} };

  function buildTurns(n) {
    var parts = [[1, 'full'], [2, 'full'], [3, 'full'], [4, 'full'], [5, 'full'], [6, 'full']];
    if (n >= 7) parts.splice(5, 1, [6, 'a'], [6, 'b']);
    if (n >= 8) parts.splice(2, 1, [3, 'a'], [3, 'b']);
    return parts.map(function (p, i) { return { step: p[0], part: p[1], driver: (i % n) + 1 }; });
  }

  /* ---------- Feedback line ---------- */
  function say(kind, text) {
    var f = $('feedback');
    f.className = 'feedback ' + kind;
    var tag = kind === 'miss' ? 'Clue' : kind === 'hit' ? 'It worked' : 'Next';
    f.replaceChildren(h('strong', { text: tag }), text);
  }

  /* ---------- Word tags and dialog ---------- */
  function openWord(word) {
    $('wordKicker').textContent = 'Science word';
    $('wordTitle').textContent = word.charAt(0) + word.slice(1).toLowerCase();
    $('wordBody').textContent = WORDS[word];
    $('wordDialog').showModal();
  }
  function wordTag(word, x, y) {
    var b = h('button', { type: 'button', 'class': 'wordtag', 'data-word': word, 'aria-label': word + ': tap for meaning', onclick: function () { openWord(word); } }, word);
    overlay.appendChild(b);
    b.move = function (nx, ny) { place(b, nx, ny); };
    b.move(x, y);
    return b;
  }
  function hot(label, x, y, aria, onclick) {
    var b = h('button', { type: 'button', 'class': 'hot act', 'aria-label': aria, onclick: onclick }, label);
    overlay.appendChild(b);
    place(b, x, y);
    return b;
  }
  $('goalBtn').addEventListener('click', function () {
    $('wordKicker').textContent = 'Our goal';
    $('wordTitle').textContent = 'What we are learning';
    $('wordBody').textContent = GOAL;
    $('wordDialog').showModal();
  });

  /* ---------- Pointer input on the diagram ---------- */
  function svgPoint(evt) {
    var pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  var dragging = false;
  svg.addEventListener('pointerdown', function (e) {
    if (!App.pointer || App.frozen) return;
    dragging = true;
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    App.pointer(svgPoint(e));
  });
  svg.addEventListener('pointermove', function (e) {
    if (dragging && App.pointer && !App.frozen) App.pointer(svgPoint(e));
  });
  ['pointerup', 'pointercancel'].forEach(function (t) {
    svg.addEventListener(t, function () { dragging = false; });
  });

  /* ---------- Drawing: light paths ---------- */
  function arrowhead(x, y, ang, g) {
    s('path', { d: 'M-9,-7 L8,0 L-9,7 Z', 'class': 'arrow', transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (ang * 180 / Math.PI).toFixed(1) + ')' }, g);
  }
  function drawPath(pts, cls, parent) {
    var g = s('g', { 'class': 'path ' + cls }, parent);
    var d = pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    if (cls === 'beam') s('polyline', { points: d, 'class': 'beam-edge' }, g);
    s('polyline', { points: d, 'class': 'line' }, g);
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      var len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 60) continue;
      var n = len > 420 ? 2 : 1;
      for (var k = 1; k <= n; k++) {
        var f = k / (n + 1);
        arrowhead(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, Math.atan2(b.y - a.y, b.x - a.x), g);
      }
    }
    return g;
  }
  /* Keeps the current tested beam, and turns it into a dotted "last try". */
  function beamKeeper() {
    var ghost = s('g', {}, L.under), live = s('g', {}, L.beams), last = null;
    return {
      live: live,
      show: function (pts) { live.replaceChildren(); last = pts; return drawPath(pts, 'beam', live); },
      toGhost: function (from) {
        live.replaceChildren();
        if (!last) return;
        var pts = last.slice(from || 0);
        ghost.replaceChildren();
        drawPath(pts, 'ghost', ghost);
        var a = pts[pts.length - 2], b = pts[pts.length - 1];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 70) lbl(a.x + (b.x - a.x) * 0.72 + 8, a.y + (b.y - a.y) * 0.72 - 8, 'last try', ghost, 'small');
        last = null;
      },
      clearGhost: function () { ghost.replaceChildren(); },
      hasLive: function () { return !!last; }
    };
  }
  function drawShadow(at, d, parent) {
    var n = { x: -d.y, y: d.x }, len = 190;
    var p = function (t, w) { return (at.x + d.x * t + n.x * w).toFixed(1) + ',' + (at.y + d.y * t + n.y * w).toFixed(1); };
    s('polygon', { points: [p(0, 5), p(len, 28), p(len, -28), p(0, -5)].join(' '), 'class': 'shadow' }, parent);
    lbl(at.x + d.x * 130, at.y + d.y * 130 + 5, 'shadow', parent, 'lbl-shadow mid');
  }
  function arcPath(p, u, v, r) {
    var cross = u.x * v.y - u.y * v.x;
    return 'M' + (p.x + u.x * r).toFixed(1) + ',' + (p.y + u.y * r).toFixed(1) +
      ' A' + r + ',' + r + ' 0 0 ' + (cross > 0 ? 1 : 0) + ' ' + (p.x + v.x * r).toFixed(1) + ',' + (p.y + v.y * r).toFixed(1);
  }
  /* Dashed perpendicular plus two matching arcs at a mirror bounce. */
  function drawEqualAngles(b, parent) {
    var back = { x: -b.inDir.x, y: -b.inDir.y };
    var n = b.normal;
    if (n.x * back.x + n.y * back.y < 0) n = { x: -n.x, y: -n.y };
    s('line', { x1: b.at.x, y1: b.at.y, x2: b.at.x + n.x * 62, y2: b.at.y + n.y * 62, 'class': 'perp' }, parent);
    s('path', { d: arcPath(b.at, back, n, 34), 'class': 'arc' }, parent);
    s('path', { d: arcPath(b.at, n, b.outDir, 34), 'class': 'arc' }, parent);
    s('path', { d: arcPath(b.at, n, b.outDir, 39), 'class': 'arc' }, parent);
    s('path', { d: arcPath(b.at, back, n, 39), 'class': 'arc' }, parent);
    lbl(b.at.x + n.x * 74, b.at.y + n.y * 74 + 5, 'equal angles', parent, 'small mid');
  }
  /* Dashed perpendicular where a beam crosses the waterline. */
  function drawWaterPerp(at, parent, withLabel) {
    s('line', { x1: at.x, y1: at.y - 46, x2: at.x, y2: at.y + 86, 'class': 'perp' }, parent);
    if (withLabel) lbl(at.x - 8, at.y + 84, 'straight-down line', parent, 'small end');
  }

  /* ---------- Drawing: props ---------- */
  function makeFlashlight(parent) {
    var g = s('g', {}, parent);
    var legs = s('path', { 'class': 'fl-legs' }, g);
    var body = s('g', {}, g);
    s('rect', { x: -30, y: -9, width: 37, height: 18, rx: 4, 'class': 'fl-body' }, body);
    s('path', { d: 'M6,-9 L24,-14 L24,14 L6,9 Z', 'class': 'fl-head' }, body);
    s('rect', { x: 22, y: -14, width: 4, height: 28, 'class': 'fl-lens' }, body);
    return {
      place: function (x, y, deg) {
        legs.setAttribute('d', 'M' + x + ',' + y + ' L' + (x - 13) + ',' + DECK_Y + ' M' + x + ',' + y + ' L' + (x + 13) + ',' + DECK_Y);
        body.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + (-deg) + ')');
      }
    };
  }
  function lensOf(x, y, deg) {
    var d = O.dirFromDeg(deg);
    return { x: x + d.x * 26, y: y + d.y * 26, d: d };
  }
  function makeMirror(parent, len) {
    var g = s('g', {}, parent);
    s('rect', { x: -len / 2, y: -8, width: len, height: 7, 'class': 'mirror-back' }, g);
    s('line', { x1: -len / 2, y1: 0, x2: len / 2, y2: 0, 'class': 'mirror-edge' }, g);
    s('line', { x1: -len / 2, y1: 0, x2: len / 2, y2: 0, 'class': 'mirror-face' }, g);
    return { g: g, place: function (cx, cy, deg) { g.setAttribute('transform', 'translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') rotate(' + (-deg) + ')'); } };
  }
  function fixedFlashlight() {
    var fl = makeFlashlight(L.props);
    fl.place(FLASH.x, FLASH.y, FLASH.deg);
    lbl(FLASH.x + 30, FLASH.y + 20, 'flashlight', L.props, 'small');
    return lensOf(FLASH.x, FLASH.y, FLASH.deg);
  }
  function signTarget(c, name, order, code, drawPic) {
    var g = s('g', { 'class': 'target', 'data-target': c.id }, L.props);
    s('rect', { x: c.cx - 4, y: c.cy + c.r - 2, width: 8, height: WATER_Y - c.cy - c.r + 26, 'class': 'wood-dark' }, g);
    s('circle', { cx: c.cx, cy: c.cy, r: c.r + 9, 'class': 'halo' }, g);
    s('circle', { cx: c.cx, cy: c.cy, r: c.r, 'class': 'face' }, g);
    var pic = s('g', { 'class': 'pic', transform: 'translate(' + c.cx + ' ' + c.cy + ')' }, g);
    drawPic(pic);
    var t = s('text', { x: c.cx, y: c.cy + 8, 'class': 'code' }, g);
    t.textContent = code;
    lbl(c.cx, c.cy - c.r - 12, order + ' ' + name, g, 'small mid');
    return g;
  }
  function heronPic(g) {
    s('ellipse', { cx: 2, cy: 2, rx: 11, ry: 6, 'class': 'ink' }, g);
    s('path', { d: 'M-6,-1 C-14,-6 -4,-12 -10,-18', 'class': 'ink-line' }, g);
    s('path', { d: 'M-10,-18 L-21,-15', 'class': 'ink-line' }, g);
    s('path', { d: 'M0,7 L-2,20 M5,7 L7,20', 'class': 'ink-line' }, g);
  }
  function turtlePic(g) {
    s('path', { d: 'M-14,5 Q0,-17 14,5 Z', 'class': 'ink' }, g);
    s('circle', { cx: 18, cy: 1, r: 4.5, 'class': 'ink' }, g);
    s('path', { d: 'M-9,6 L-11,12 M9,6 L11,12 M-14,4 L-19,6', 'class': 'ink-line' }, g);
  }

  /* ---------- Backdrop: the pond every step shares ---------- */
  function drawBackdrop() {
    var g = L.backdrop;
    var defs = s('defs', {}, g);
    var sky = s('linearGradient', { id: 'gSky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s('stop', { offset: 0, 'stop-color': '#bfe2f1' }, sky);
    s('stop', { offset: 1, 'stop-color': '#eef5df' }, sky);
    var wat = s('linearGradient', { id: 'gWater', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s('stop', { offset: 0, 'stop-color': '#7cc4dc' }, wat);
    s('stop', { offset: 1, 'stop-color': '#2f7fa6' }, wat);

    s('rect', { x: 0, y: 0, width: W, height: WATER_Y, fill: 'url(#gSky)' }, g);
    s('path', { d: 'M640,58 q14,-18 34,-8 q20,-16 36,2 q22,0 22,16 l-104,0 q-8,-10 12,-10Z', fill: '#fff', opacity: .7 }, g);
    s('path', { d: 'M330,96 q12,-14 28,-6 q16,-12 28,2 q18,0 18,12 l-84,0 q-6,-8 10,-8Z', fill: '#fff', opacity: .6 }, g);
    s('path', { d: 'M0,268 C140,222 300,250 470,236 S820,214 1046,244 L1200,220 L1200,330 L0,330Z', fill: '#a9cf9a' }, g);
    s('path', { d: 'M0,296 C200,268 420,290 640,276 S960,270 1200,286 L1200,330 L0,330Z', fill: '#86b77c' }, g);

    // steep far bank
    s('path', { d: 'M1046,600 L1046,192 Q1046,180 1060,180 L1200,174 L1200,600Z', fill: '#7c8f5a', stroke: '#3d4a2a', 'stroke-width': 2 }, g);
    s('path', { d: 'M1046,330 L1046,192 Q1046,180 1060,180 L1090,179 L1082,330Z', fill: '#8b8472', opacity: .8 }, g);

    // pond floor, dock posts, then the water over them
    s('rect', { x: 0, y: WATER_Y, width: 1046, height: H - WATER_Y, fill: '#d8ecf2' }, g);
    s('path', { d: 'M0,560 L1046,560 L1046,600 L0,600Z', fill: '#c9b27c', stroke: '#6f5a2c', 'stroke-width': 2 }, g);
    [[120, 574], [300, 586], [470, 578], [640, 588], [780, 576], [930, 586], [1010, 578]].forEach(function (p) {
      s('ellipse', { cx: p[0], cy: p[1], rx: 9, ry: 5, fill: '#9c8656' }, g);
    });
    [60, 250, 470].forEach(function (x) { s('rect', { x: x, y: DECK_Y + 14, width: 16, height: FLOOR_Y - DECK_Y - 10, 'class': 'wood-dark' }, g); });
    s('rect', { x: 0, y: WATER_Y, width: 1046, height: FLOOR_Y - WATER_Y, fill: 'url(#gWater)', opacity: .72 }, g);
    s('line', { x1: 0, y1: WATER_Y, x2: 1046, y2: WATER_Y, stroke: '#1d5673', 'stroke-width': 3 }, g);
    [[540, 342], [760, 346], [900, 340], [980, 348], [200, 344]].forEach(function (p) {
      s('path', { d: 'M' + p[0] + ',' + p[1] + ' q10,-5 20,0 q10,5 20,0', fill: 'none', stroke: '#eaf7fb', 'stroke-width': 2, opacity: .8 }, g);
    });
    lbl(512, 318, 'AIR', g, 'medium');
    lbl(512, 352, 'WATER', g, 'medium');
    lbl(60, 590, 'pond floor', g, 'small');

    // dock
    s('rect', { x: 0, y: DECK_Y, width: DECK_X2, height: 16, 'class': 'wood' }, g);
    for (var x = 50; x < DECK_X2; x += 50) s('line', { x1: x, y1: DECK_Y, x2: x, y2: DECK_Y + 16, stroke: '#4a2e18', 'stroke-width': 1.5 }, g);
    lbl(8, 284, 'dock', g, 'small');

    // signal mast with three hooks
    s('rect', { x: 20, y: 30, width: 8, height: 220, 'class': 'wood-dark' }, g);
    HOOKS.forEach(function (hk) {
      s('line', { x1: 28, y1: hk.y, x2: hk.x - 6, y2: hk.y, stroke: '#3f2713', 'stroke-width': 4 }, g);
      s('circle', { cx: hk.x, cy: hk.y, r: 5, fill: '#fffcf1', stroke: '#3f2713', 'stroke-width': 2.5 }, g);
    });
    lbl(34, 24, 'signal mast', g, 'small');

    // trail marker on the bank, partly behind reeds
    var mk = s('g', { id: 'marker' }, g);
    s('rect', { x: 1107, y: 60, width: 6, height: 122, 'class': 'wood-dark' }, mk);
    s('circle', { cx: MARKER.cx, cy: MARKER.cy, r: MARKER.r - 2.5, 'class': 'marker-disc' }, mk);
    s('path', { d: 'M1110,38 L1121,50 L1110,62 L1099,50Z', 'class': 'marker-mark' }, mk);
    s('path', { d: 'M1110,12 L1110,24 M1078,30 L1088,36 M1142,30 L1132,36 M1070,50 L1082,50 M1150,50 L1138,50', 'class': 'glint' }, mk);
    lbl(1150, 96, 'marker', g, 'small');
    for (var i = 0; i < 10; i++) {
      var rx = 1078 + i * 6.4, top = 66 + ((i * 37) % 44);
      s('path', { d: 'M' + rx + ',180 Q' + (rx + (i % 2 ? 5 : -5)) + ',' + ((180 + top) / 2) + ' ' + (rx + (i % 3 - 1) * 2) + ',' + top, fill: 'none', stroke: i % 2 ? '#2f6b34' : '#3f7f3c', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
      if (i % 3 === 0) s('rect', { x: rx - 3 + (i % 3 - 1) * 2, y: top, width: 6, height: 20, rx: 3, fill: '#5c3b21' }, g);
    }
    lbl(1060, 204, 'reeds', g, 'small');

    // the ranger and radio
    var r = s('g', { id: 'ranger' }, g);
    s('rect', { x: 1163, y: 136, width: 18, height: 40, rx: 5, fill: '#4f6b3a', stroke: '#1f2a1e', 'stroke-width': 2 }, r);
    s('circle', { cx: 1172, cy: 126, r: 9, fill: '#e8c39e', stroke: '#1f2a1e', 'stroke-width': 2 }, r);
    s('path', { d: 'M1158,120 L1186,120 M1164,120 Q1172,104 1180,120Z', fill: '#6d4526', stroke: '#1f2a1e', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, r);
    s('rect', { x: 1152, y: 150, width: 10, height: 15, rx: 2, fill: '#1f2a1e' }, r);
    s('path', { d: 'M1146,146 q-7,8 0,18 M1139,141 q-11,13 0,28', 'class': 'radio-waves' }, r);
    lbl(1196, 198, 'ranger', g, 'small end');
  }

  /* ---------- Panel pieces ---------- */
  function stepper(o) {
    var out = h('output', { 'for': o.id });
    var range = h('input', { type: 'range', id: o.id, min: o.min, max: o.max, step: o.step, value: o.value });
    function set(v, fire) {
      v = clamp(v, o.min, o.max);
      range.value = v;
      out.textContent = o.show ? o.show(Number(range.value)) : '';
      if (fire) o.onInput(Number(range.value));
    }
    range.addEventListener('input', function () { set(Number(range.value), true); });
    var bs = o.btnStep || o.step;
    var minus = h('button', { type: 'button', 'class': 'btn', 'aria-label': o.minusAria || o.minus, onclick: function () { set(Math.ceil(Number(range.value) / bs - 1e-9) * bs - bs, true); } }, o.minus);
    var plus = h('button', { type: 'button', 'class': 'btn', 'aria-label': o.plusAria || o.plus, onclick: function () { set(Math.floor(Number(range.value) / bs + 1e-9) * bs + bs, true); } }, o.plus);
    var wrap = h('div', { 'class': 'stepper' }, h('label', { 'for': o.id, text: o.label }), h('div', { 'class': 'stepper-row' }, minus, range, plus), out);
    wrap.set = function (v) { set(v, false); };
    wrap.lock = function (on) { range.disabled = minus.disabled = plus.disabled = on; };
    set(o.value, false);
    return wrap;
  }
  var predictEl, controlsEl, actionsEl;
  function panelPlay(predict) {
    var t = App.turns[App.ti];
    predictEl = h('p', { id: 'predictText', text: predict });
    controlsEl = h('section', { 'class': 'card' }, h('h2', { text: 'Driver ' + t.driver + ': your controls' }));
    actionsEl = h('div', { 'class': 'row' });
    panel.replaceChildren(
      h('section', { 'class': 'card predict' }, h('h2', { text: 'Team: predict out loud' }), predictEl),
      controlsEl, actionsEl
    );
  }
  function setPredict(text) { predictEl.textContent = text; }

  /* ---------- Flow: setup, handoff, play, freeze, final ---------- */
  function clearScene() {
    if (App.stop) { App.stop(); App.stop = null; }
    [L.under, L.beams, L.props, L.marks].forEach(function (g) { g.replaceChildren(); });
    overlay.replaceChildren();
    App.pointer = null;
    svg.classList.remove('aimable');
    $('marker').classList.remove('glinting');
    $('ranger').classList.remove('received');
  }
  function renderTrail() {
    var cur = App.turns.length ? App.turns[Math.min(App.ti, App.turns.length - 1)].step : 0;
    $('trail').replaceChildren.apply($('trail'), STEP_WORDS.map(function (w, i) {
      var cls = App.doneSteps[i + 1] ? 'done' : (i + 1 === cur && !App.frozenAll ? 'now' : '');
      return h('li', { 'class': cls, text: (i + 1) + ' ' + w });
    }));
  }
  function planList(n) {
    return h('ol', { 'class': 'plan', id: 'plan' }, buildTurns(n).map(function (t) {
      var part = t.part === 'a' ? ' (part 1)' : t.part === 'b' ? ' (part 2)' : '';
      return h('li', { text: 'Step ' + t.step + part + ' · Driver ' + t.driver });
    }));
  }
  function showSetup() {
    clearScene();
    App.size = 0; App.turns = []; App.ti = 0; App.carry = {}; App.frozen = true; App.doneSteps = {}; App.frozenAll = false;
    $('status').textContent = 'Getting ready';
    $('goal').textContent = 'Choose your group size to begin.';
    $('feedback').className = 'feedback';
    $('feedback').replaceChildren();
    panel.replaceChildren();
    renderTrail();
    var planBox = h('div', { id: 'planBox' });
    var startBtn = h('button', { type: 'button', 'class': 'btn big', id: 'startGroup', disabled: true, onclick: function () { startGroup(App.size); } }, 'Start with Driver 1');
    var sizeBtns = [2, 3, 4, 5, 6, 7, 8].map(function (n) {
      return h('button', {
        type: 'button', 'class': 'btn', 'data-size': n, 'aria-pressed': 'false', onclick: function (e) {
          App.size = n;
          sizeBtns.forEach(function (b) { b.setAttribute('aria-pressed', b === e.currentTarget ? 'true' : 'false'); });
          planBox.replaceChildren(
            h('p', { text: 'Sit in order. Seat 1 is Driver 1, seat 2 is Driver 2, and so on. Here is who drives each step:' }),
            planList(n)
          );
          startBtn.disabled = false;
        }
      }, String(n));
    });
    curtain.replaceChildren(h('div', { 'class': 'sheet' },
      h('p', { 'class': 'kicker', text: 'Grade 4 science · light' }),
      h('h1', { text: 'Pond Light Lab' }),
      h('p', { text: 'A ranger needs to send a light signal from the dock to a sensor under the pond. Take turns driving the computer. Everyone else predicts, talks, and sketches in a science notebook.' }),
      h('p', { 'class': 'goal-quote', text: GOAL }),
      h('p', { text: 'How many students are in your group?' }),
      h('div', { 'class': 'size-row', role: 'group', 'aria-label': 'Group size' }, sizeBtns),
      planBox, startBtn
    ));
    curtain.hidden = false;
  }
  function startGroup(n) {
    App.size = n; App.turns = buildTurns(n); App.ti = 0; App.carry = {}; App.doneSteps = {};
    showHandoff();
  }
  function showHandoff() {
    var t = App.turns[App.ti];
    var go = h('button', { type: 'button', 'class': 'btn big', id: 'startTurn', onclick: startTurn }, 'I’m Driver ' + t.driver + ' — start my turn');
    curtain.replaceChildren(h('div', { 'class': 'sheet handoff' },
      h('p', { 'class': 'kicker', text: 'Pass the computer' }),
      h('p', { 'class': 'driver-num', text: 'Driver ' + t.driver }),
      h('p', { text: 'Step ' + t.step + ' of 6: ' + STEP_TITLES[t.step - 1] + (t.part === 'a' ? ' (part 1 of 2)' : t.part === 'b' ? ' (part 2 of 2)' : '') }),
      h('p', { text: 'Everyone else: open your notebook and get ready to predict.' }),
      go
    ));
    curtain.hidden = false;
    go.focus();
  }
  function startTurn() {
    var t = App.turns[App.ti];
    curtain.hidden = true;
    clearScene();
    App.frozen = false;
    Object.keys(svg.dataset).forEach(function (k) { delete svg.dataset[k]; });
    svg.dataset.step = t.step; svg.dataset.part = t.part; svg.dataset.result = '';
    $('status').textContent = 'Step ' + t.step + ' of 6 · Driver ' + t.driver;
    renderTrail();
    STEPS[t.step](t.part);
  }
  function finishTurn(notebook) {
    var t = App.turns[App.ti];
    var last = App.ti === App.turns.length - 1;
    App.frozen = true; App.pointer = null;
    svg.classList.remove('aimable');
    svg.dataset.result = 'done';
    overlay.querySelectorAll('.act').forEach(function (b) { b.disabled = true; });
    if (t.part !== 'a') App.doneSteps[t.step] = true;
    renderTrail();
    var next = last ? null : App.turns[App.ti + 1];
    panel.replaceChildren(
      h('section', { 'class': 'card done' }, h('h2', { text: 'Result saved' }), h('p', { text: 'The diagram is frozen so everyone can study it.' })),
      h('section', { 'class': 'card notebook' }, h('h2', { text: 'Science notebook' }), h('p', { id: 'notebookText', text: notebook })),
      last
        ? h('button', { type: 'button', 'class': 'btn big', id: 'finishBtn', onclick: showFinal }, 'Show our finished mission')
        : h('button', { type: 'button', 'class': 'btn big', id: 'passBtn', onclick: function () { App.ti++; showHandoff(); } }, 'Pass the computer to Driver ' + next.driver)
    );
  }
  function showFinal() {
    App.frozenAll = true;
    $('status').textContent = 'Mission complete · 6 of 6';
    $('goal').textContent = 'Signal delivered! Trace the whole light path with your finger.';
    renderTrail();
    panel.replaceChildren(
      h('section', { 'class': 'card done' }, h('h2', { text: 'Signal delivered' }), h('p', { text: GOAL })),
      h('section', { 'class': 'card' }, h('h2', { text: 'Your six science words' }),
        h('p', { 'class': 'hint', text: 'Tap a word. Can your group explain it before you read it?' }),
        h('div', { 'class': 'word-list', id: 'finalWords' }, STEP_WORDS.map(function (w, i) {
          return h('button', { type: 'button', 'class': 'wordtag', 'data-word': w, onclick: function () { openWord(w); } }, (i + 1) + ' ' + w);
        }))),
      h('button', { type: 'button', 'class': 'btn big', id: 'resetBtn', onclick: showSetup }, 'Ready for the next group')
    );
  }

  /* =====================================================================
     STEP 1 — SOURCE: find a clear straight path to the marker
     ===================================================================== */
  function step1() {
    var SPOTS = [{ name: 'A', x: 70 }, { name: 'B', x: 150 }, { name: 'C', x: 330 }];
    var PY = 222;
    var st = { spot: 0, aim: 30 };
    var scene = baseScene([
      { id: 'post', x: 104, y: 140, w: 18, h: 110 },
      { id: 'crates', x: 366, y: 202, w: 42, h: 48 }
    ]);
    $('goal').textContent = 'Shine the flashlight on the ranger’s marker.';

    s('rect', { x: 104, y: 140, width: 18, height: 110, 'class': 'wood-dark' }, L.props);
    lbl(113, 132, 'post', L.props, 'small mid');
    s('rect', { x: 366, y: 226, width: 42, height: 24, 'class': 'crate' }, L.props);
    s('rect', { x: 366, y: 202, width: 42, height: 24, 'class': 'crate' }, L.props);
    s('path', { d: 'M366,202 L408,226 M366,226 L408,250', stroke: '#5c3b21', 'stroke-width': 2 }, L.props);
    lbl(387, 194, 'crates', L.props, 'small mid');
    var pads = SPOTS.map(function (p) { return s('rect', { x: p.x - 16, y: DECK_Y - 4, width: 32, height: 6, 'class': 'pad' }, L.props); });
    var fl = makeFlashlight(L.props);
    var stub = s('g', {}, L.marks);
    var keeper = beamKeeper();
    var tag = wordTag('SOURCE', 70, 322);
    var spotBtns = [], hots = [];

    function refresh() {
      var p = SPOTS[st.spot];
      fl.place(p.x, PY, st.aim);
      var ln = lensOf(p.x, PY, st.aim);
      stub.replaceChildren();
      s('line', { x1: ln.x, y1: ln.y, x2: ln.x + ln.d.x * 70, y2: ln.y + ln.d.y * 70, 'class': 'aim-stub' }, stub);
      s('path', { d: 'M-8,-6 L6,0 L-8,6Z', 'class': 'aim-tip', transform: 'translate(' + (ln.x + ln.d.x * 74) + ' ' + (ln.y + ln.d.y * 74) + ') rotate(' + (-st.aim) + ')' }, stub);
      pads.forEach(function (r, i) { r.setAttribute('class', 'pad' + (i === st.spot ? ' on' : '')); });
      spotBtns.concat(hots).forEach(function (b, i) { b.setAttribute('aria-pressed', (i % 3) === st.spot ? 'true' : 'false'); });
      tag.move(Math.max(64, p.x), 322);
    }
    function changed() {
      if (keeper.hasLive()) keeper.toGhost();
      stub.style.display = '';
      refresh();
    }
    function setSpot(i) { if (App.frozen) return; st.spot = i; changed(); }
    function setAim(v) { st.aim = clamp(Math.round(v * 2) / 2, -5, 80); tilt.set(st.aim); changed(); }

    function test() {
      var p = SPOTS[st.spot], ln = lensOf(p.x, PY, st.aim);
      var res = O.trace({ x: ln.x, y: ln.y }, ln.d, scene);
      keeper.show(res.points);
      stub.style.display = 'none';
      svg.dataset.lastEnd = res.end.id;
      var id = res.end.id;
      if (id === 'marker') {
        keeper.clearGhost();
        $('marker').classList.add('glinting');
        s('circle', { cx: TOP_HOOK.x, cy: TOP_HOOK.y, r: 20, 'class': 'reveal-ring' }, L.marks);
        lbl(TOP_HOOK.x + 28, TOP_HOOK.y + 6, 'signal mirror goes here', L.marks);
        say('hit', 'A clear straight path! The marker glints, and the glint shows where the ranger’s signal mirror belongs: the top hook of the mast.');
        finishTurn('Draw an arrow from the source to the marker. What blocked your first path?');
        return;
      }
      var clue;
      if (id === 'post' || id === 'crates' || id === 'reeds' || id === 'mast') {
        drawShadow(res.end.at, res.end.dir, keeper.live);
        clue = id === 'reeds'
          ? 'So close. The reeds stopped the beam just under the marker. Tilt the flashlight a little higher.'
          : 'The beam stopped at the ' + (id === 'crates' ? 'crates' : id) + '. Light travels in a straight line, so it cannot curve around. See the shadow behind? Find a spot with a clear straight path.';
      } else if (id === 'dock' || id === 'bank' || id === 'water' || id === 'floor') {
        clue = 'The beam went too low and hit the ' + (id === 'floor' ? 'pond' : id) + '. Tilt the flashlight higher.';
      } else {
        var yAt = ln.y + ln.d.y * (MARKER.cx - ln.x) / ln.d.x;
        clue = yAt < MARKER.cy
          ? 'Nothing blocked this path, but the beam passed above the marker. Tilt the flashlight lower.'
          : 'Nothing blocked this path, but the beam passed below the marker. Tilt the flashlight higher.';
      }
      say('miss', clue);
    }

    panelPlay('The flashlight starts at spot A. Which spot, A, B, or C, gives the light a clear straight path to the marker? Say why.');
    spotBtns = SPOTS.map(function (p, i) {
      return h('button', { type: 'button', 'class': 'btn', 'data-spot': p.name, 'aria-pressed': 'false', onclick: function () { setSpot(i); } }, 'Spot ' + p.name);
    });
    hots = SPOTS.map(function (p, i) { return hot(p.name, p.x, 278, 'Move flashlight to spot ' + p.name, function () { setSpot(i); }); });
    var tilt = stepper({
      id: 'tilt', label: 'Tilt the flashlight', min: -5, max: 80, step: 0.5, btnStep: 1, value: st.aim,
      minus: 'Lower', plus: 'Higher', onInput: function (v) { st.aim = v; changed(); },
      show: function () { return 'Or click a place in the picture to aim there.'; }
    });
    controlsEl.append(h('p', { 'class': 'group-label', text: 'Move the flashlight' }), h('div', { 'class': 'row' }, spotBtns), tilt);
    actionsEl.append(h('button', { type: 'button', 'class': 'btn primary', id: 'testBtn', onclick: test }, 'Test the light'));
    App.pointer = function (pt) {
      var p = SPOTS[st.spot];
      setAim(Math.atan2(PY - pt.y, pt.x - p.x) * 180 / Math.PI);
    };
    svg.classList.add('aimable');
    refresh();
    say('info', 'Predict first. Then move the flashlight, aim it, and press Test the light.');
  }

  /* =====================================================================
     STEP 2 — REFLECTION: bounce the beam over the post to the bell
     ===================================================================== */
  function step2() {
    var POST = { id: 'post', x: 330, y: 165, w: 22, h: 85 };
    var BELL = { id: 'bell', cx: 478, cy: 215, r: 20 };
    var PARK = { x: 245, y: 238 };
    var st = { hook: -1, tilt: -15 };
    $('goal').textContent = 'Bounce the light around the post to light the bell.';

    s('rect', { x: POST.x, y: POST.y, width: POST.w, height: POST.h, 'class': 'wood-dark' }, L.props);
    lbl(POST.x + 11, POST.y - 8, 'post', L.props, 'small mid');
    s('path', { d: 'M498,250 L498,178 L478,178 L478,197', 'class': 'thin' }, L.props);
    var bell = s('g', { 'class': 'bell' }, L.props);
    s('circle', { cx: BELL.cx, cy: BELL.cy, r: 30, 'class': 'halo' }, bell);
    var sw = s('g', { 'class': 'swinger' }, bell);
    s('path', { d: 'M462,229 Q461,199 478,197 Q495,199 494,229 Z', 'class': 'bell-body' }, sw);
    s('circle', { cx: 478, cy: 232, r: 4.5, 'class': 'bell-body' }, sw);
    lbl(478, 168, 'bell', L.props, 'small mid');
    var lens = fixedFlashlight();
    var mirror = makeMirror(L.props, 44);
    var incoming = s('g', {}, L.beams);
    var keeper = beamKeeper();
    var tag = wordTag('REFLECTION', PARK.x, PARK.y - 46);
    var parkLbl = lbl(PARK.x, PARK.y - 14, 'mirror', L.marks, 'small mid');
    var hookBtns = [], hots = [], tiltBtn, testBtn;

    function scene() {
      var m = st.hook < 0 ? [] : [{ id: 'mirror', cx: HOOKS[st.hook].x, cy: HOOKS[st.hook].y, len: 44, deg: st.tilt }];
      return baseScene([POST], [MARKER, BELL], m);
    }
    function refresh() {
      var pos = st.hook < 0 ? PARK : HOOKS[st.hook];
      mirror.place(pos.x, pos.y, st.tilt);
      if (st.hook < 0) tag.move(PARK.x, PARK.y - 46); else tag.move(pos.x + 100, pos.y - 18);
      parkLbl.style.display = st.hook < 0 ? '' : 'none';
      var res = O.trace({ x: lens.x, y: lens.y }, lens.d, scene());
      incoming.replaceChildren();
      drawPath(res.points.slice(0, 2), 'beam', incoming);
      hookBtns.concat(hots).forEach(function (b, i) { b.setAttribute('aria-pressed', (i % 3) === st.hook ? 'true' : 'false'); });
      testBtn.disabled = st.hook < 0;
      tiltBtn.textContent = 'Flip the tilt (now ' + (st.tilt > 0 ? 'right end up' : 'right end down') + ')';
      if (st.hook >= 0) setPredict('Point to where the beam will go after it hits the mirror. Will it get past the post to the bell?');
    }
    function changed() { if (keeper.hasLive()) keeper.toGhost(1); refresh(); }
    function setHook(i) { if (App.frozen) return; st.hook = i; changed(); }

    function test() {
      var res = O.trace({ x: lens.x, y: lens.y }, lens.d, scene());
      incoming.replaceChildren();
      keeper.show(res.points);
      svg.dataset.lastEnd = res.end.id;
      var id = res.end.id;
      if (id === 'bell') {
        keeper.clearGhost();
        bell.classList.add('lit');
        drawEqualAngles(res.bounces[0], keeper.live);
        say('hit', 'The light bounced off the mirror, cleared the top of the post, and lit the bell. Watch it swing!');
        finishTurn('Mark the exact spot where the light changed direction.');
        return;
      }
      drawEqualAngles(res.bounces[0], keeper.live);
      var clue;
      if (id === 'post') {
        drawShadow(res.end.at, res.end.dir, keeper.live);
        clue = 'The light bounced, but it ran into the post. The bell is in the post’s shadow from here. Where could the bounce start so the beam clears the top of the post?';
      } else if (st.tilt < 0) {
        clue = 'With this tilt the light bounced straight down onto the dock. Flip the tilt to send it toward the bell.';
      } else if (id === 'dock') {
        clue = 'The light bounced toward the bell but landed on the dock before the post. Start the bounce from a higher hook.';
      } else {
        clue = 'The light bounced, but it missed the bell. Try another hook or flip the tilt.';
      }
      say('miss', clue);
    }

    panelPlay('The post blocks the bell. Which hook, 1, 2, or 3, and which tilt will bounce the light around the post?');
    hookBtns = HOOKS.map(function (hk, i) {
      return h('button', { type: 'button', 'class': 'btn', 'data-hook': i + 1, 'aria-pressed': 'false', onclick: function () { setHook(i); } }, 'Hook ' + (i + 1));
    });
    hots = HOOKS.map(function (hk, i) { return hot(String(i + 1), hk.x - 34, hk.y - 16, 'Mount mirror on hook ' + (i + 1), function () { setHook(i); }); });
    tiltBtn = h('button', { type: 'button', 'class': 'btn', id: 'flipBtn', onclick: function () { st.tilt = -st.tilt; changed(); } }, 'Flip the tilt');
    testBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'testBtn', onclick: test }, 'Test the bounce');
    controlsEl.append(h('p', { 'class': 'group-label', text: 'Slide the mirror onto a hook' }), h('div', { 'class': 'row' }, hookBtns),
      h('p', { 'class': 'group-label', text: 'Mirror tilt' }), h('div', { 'class': 'row' }, tiltBtn));
    actionsEl.append(testBtn);
    refresh();
    say('info', 'The mirror is resting on the dock. Slide it into the beam, choose a tilt, then test.');
  }

  /* =====================================================================
     STEP 3 — ANGLE: one mirror, two angles, heron then turtle
     ===================================================================== */
  function step3(part) {
    var HERON = { id: 'heron', cx: 787, cy: 112, r: 26 };
    var TURTLE = { id: 'turtle', cx: 623, cy: 299, r: 26 };
    var saved = App.carry[3];
    var st = { deg: saved ? saved.deg : 40, phase: saved ? 'turtle' : 'heron', heronDeg: saved ? saved.deg : null };
    $('goal').textContent = part === 'b' ? 'Turn the mirror to flash the turtle sign.' : 'Turn the mirror to flash the heron, then the turtle.';

    var heronG = signTarget(HERON, 'heron', '1st:', 'PO', heronPic);
    var turtleG = signTarget(TURTLE, 'turtle', '2nd:', 'ND', turtlePic);
    var lens = fixedFlashlight();
    var savedG = s('g', {}, L.under);
    var mirror = makeMirror(L.props, 50);
    var incoming = s('g', {}, L.beams);
    var keeper = beamKeeper();
    wordTag('ANGLE', 290, 20);

    function sceneAt(deg) {
      return baseScene([], [MARKER, HERON, TURTLE], [{ id: 'mirror', cx: TOP_HOOK.x, cy: TOP_HOOK.y, len: 50, deg: deg }]);
    }
    function run(deg) { return O.trace({ x: lens.x, y: lens.y }, lens.d, sceneAt(deg)); }
    function refresh() {
      mirror.place(TOP_HOOK.x, TOP_HOOK.y, st.deg);
      if (!keeper.hasLive()) { incoming.replaceChildren(); drawPath(run(st.deg).points.slice(0, 2), 'beam', incoming); }
    }
    function saveHeron() {
      var res = run(st.heronDeg);
      savedG.replaceChildren();
      drawPath(res.points.slice(1), 'saved', savedG);
      var u = O.dirFromDeg(st.heronDeg);
      s('line', { x1: TOP_HOOK.x - u.x * 40, y1: TOP_HOOK.y - u.y * 40, x2: TOP_HOOK.x + u.x * 40, y2: TOP_HOOK.y + u.y * 40, 'class': 'mirror-ghost' }, savedG);
      lbl(520, 62, 'heron path (saved)', savedG, 'small');
      heronG.classList.add('lit');
    }
    function turtlePhase() {
      st.phase = 'turtle';
      setPredict('The heron path is saved as a dashed line. Which way must the mirror turn to reach the turtle: ↺ or ↻? Point, then test.');
    }
    function towards(target, res) {
      var want = Math.atan2(TOP_HOOK.y - target.cy, target.cx - TOP_HOOK.x) * 180 / Math.PI;
      var got = O.degFromDir(res.bounces[0].outDir);
      return got > want
        ? 'The beam went above the ' + target.id + ' sign. Turn the mirror ↻ to swing the beam down.'
        : 'The beam went below the ' + target.id + ' sign. Turn the mirror ↺ to swing the beam up.';
    }
    function test() {
      var res = run(st.deg);
      incoming.replaceChildren();
      keeper.show(res.points);
      svg.dataset.lastEnd = res.end.id;
      var id = res.end.id;
      if (st.phase === 'heron') {
        if (id === 'heron') {
          keeper.clearGhost();
          st.heronDeg = st.deg;
          App.carry[3] = { deg: st.deg };
          saveHeron();
          if (part === 'a') {
            say('hit', 'The heron sign is flashing. Its path is saved for the next driver.');
            finishTurn('Sketch the outgoing arrow to the heron. The next driver will add the turtle arrow.');
          } else {
            turtlePhase();
            say('hit', 'The heron sign is flashing. Now turn the same mirror to reach the turtle.');
          }
        } else if (id === 'turtle') {
          say('miss', 'That beam found the turtle, but the code starts with the heron. Turn the mirror ↺ to swing the beam up.');
        } else {
          say('miss', towards(HERON, res));
        }
        return;
      }
      if (id === 'turtle') {
        var turn = Math.abs(st.heronDeg - st.deg), swing = turn * 2;
        keeper.clearGhost();
        turtleG.classList.add('lit');
        heronG.classList.add('coded'); turtleG.classList.add('coded');
        lbl(705, 215, 'ranger code: POND', L.marks, 'mid');
        say('hit', 'Both signs flashed in order and the code appears: POND. The mirror turned ' + turn + '° and the beam swung ' + swing + '°.');
        finishTurn('Sketch both outgoing arrows. What did the driver change?');
      } else if (id === 'heron') {
        say('miss', 'That is the heron path again. The turtle sign is lower. Turn the mirror ↻ to swing the beam down.');
      } else {
        say('miss', towards(TURTLE, res));
      }
    }

    panelPlay(part === 'b'
      ? 'The last driver lit the heron. Which way must the mirror turn to reach the turtle: ↺ or ↻? Point, then test.'
      : 'The mirror stays on the top hook. Which way must it turn to send the beam to the heron: ↺ or ↻?');
    var turn = stepper({
      id: 'mirrorTurn', label: 'Turn the mirror', min: 0, max: 45, step: 1, value: st.deg,
      minus: '↻ Turn', plus: '↺ Turn', minusAria: 'Turn mirror clockwise', plusAria: 'Turn mirror counterclockwise',
      onInput: function (v) { st.deg = v; if (keeper.hasLive()) keeper.toGhost(1); refresh(); },
      show: function (v) { return 'Mirror tilt: ' + v + '°' + (st.heronDeg != null ? ' · heron was ' + st.heronDeg + '°' : ''); }
    });
    controlsEl.append(turn);
    actionsEl.append(h('button', { type: 'button', 'class': 'btn primary', id: 'testBtn', onclick: test }, 'Test the flash'));
    if (saved) { saveHeron(); turn.set(st.deg); }
    refresh();
    say('info', saved ? 'The heron path is saved. Turn the mirror, then test.' : 'Turn the mirror, then press Test the flash to see the bounce.');
  }

  /* =====================================================================
     STEP 4 — REFRACTION: plant a flag, then reveal the underwater path
     ===================================================================== */
  function step4() {
    var LAMP = { x: 580, y: 170 };
    var FIRST = [0, 40], FRESH = [46, 34, 43, 31, 37];
    var TOL = 32;
    var st = { t: 0, flagX: null, revealed: false, g: null };
    var scene = baseScene([], []);
    $('goal').textContent = 'Plant a flag where each beam will land on the pond floor.';

    s('path', { d: 'M486,250 L486,150 L' + LAMP.x + ',150 L' + LAMP.x + ',' + LAMP.y, 'class': 'thin' }, L.props);
    var lampG = s('g', {}, L.props);
    s('path', { d: 'M-12,-8 L12,-8 L17,20 L-17,20 Z', 'class': 'metal' }, lampG);
    s('rect', { x: -17, y: 18, width: 34, height: 5, 'class': 'fl-lens' }, lampG);
    lbl(LAMP.x + 24, LAMP.y - 16, 'lamp', L.props, 'small');
    var savedG = s('g', {}, L.under), failG = s('g', {}, L.under), guideG = s('g', {}, L.under);
    var cur = s('g', {}, L.beams), flags = s('g', {}, L.marks), failFlag = s('g', {}, L.marks);
    var tag = wordTag('REFRACTION', LAMP.x + 90, 306);
    var flagEl = null, testBtn, nextBtn, mover;

    function angle() { return st.t < 2 ? FIRST[st.t] : FRESH[(st.t - 2) % FRESH.length]; }
    function geom(a) {
      var r = a * Math.PI / 180, d = { x: Math.sin(r), y: Math.cos(r) };
      var res = O.trace({ x: LAMP.x + d.x * 22, y: LAMP.y + d.y * 22 }, d, scene);
      return { res: res, entry: res.points[1], land: res.points[2], guideX: LAMP.x + (FLOOR_Y - LAMP.y) * Math.tan(r) };
    }
    function makeFlag(n, parent) {
      var g = s('g', { 'class': 'flag' }, parent);
      s('line', { x1: 0, y1: 0, x2: 0, y2: -50, 'class': 'flag-pole' }, g);
      s('path', { d: 'M0,-50 L36,-39 L0,-28 Z', 'class': 'flag-cloth' }, g);
      var t = s('text', { x: 11, y: -34, 'class': 'flag-num' }, g); t.textContent = n;
      return g;
    }
    function setupTrial() {
      var a = angle(), n = st.t + 1;
      st.flagX = null; st.revealed = false; st.g = geom(a);
      lampG.setAttribute('transform', 'translate(' + LAMP.x + ' ' + LAMP.y + ') rotate(' + (-a) + ')');
      cur.replaceChildren(); guideG.replaceChildren();
      drawPath(st.g.res.points.slice(0, 2), 'beam', cur);
      if (a > 0) {
        drawPath([st.g.entry, { x: st.g.guideX, y: FLOOR_Y }], 'guide', guideG);
        lbl((st.g.entry.x + st.g.guideX) / 2 + 14, 440, 'straight-line guide', guideG, 'small');
      }
      flagEl = null;
      tag.move(st.g.entry.x + 96, 308);
      testBtn.textContent = 'Test beam ' + n;
      testBtn.disabled = true; testBtn.hidden = false; nextBtn.hidden = true;
      mover.lock(false); mover.set(540);
      svg.dataset.trial = n; svg.dataset.revealed = '';
      setPredict(st.t === 0
        ? 'The lamp points straight down. Where on the pond floor will the light land? Tell the driver where to plant flag 1.'
        : st.t === 1
          ? 'Now the lamp is slanted. Will the light follow the faint straight-line guide, or land somewhere else? Agree or disagree, then plant flag 2.'
          : 'A fresh angle. Use what beams 1 and 2 showed you. Where will this one land?');
    }
    function setFlag(x) {
      if (st.revealed || App.frozen) return;
      st.flagX = clamp(Math.round(x / 5) * 5, 520, 1030);
      if (!flagEl) flagEl = makeFlag(st.t + 1, flags);
      flagEl.setAttribute('transform', 'translate(' + st.flagX + ' ' + FLOOR_Y + ')');
      mover.set(st.flagX);
      testBtn.disabled = false;
    }
    function keepTrial() {            // trials 1 and 2 stay as labelled dashed beams
      var pts = st.g.res.points;
      drawPath(pts, 'saved', savedG);
      lbl(pts[2].x + 10, 500 - st.t * 22, 'beam ' + (st.t + 1), savedG, 'small');
      flagEl.classList.add('old');
    }
    function test() {
      var g = st.g, a = angle(), off = st.flagX - g.land.x, close = Math.abs(off) <= TOL;
      st.revealed = true;
      svg.dataset.revealed = '1'; svg.dataset.landX = g.land.x.toFixed(1);
      cur.replaceChildren();
      drawPath(g.res.points, 'beam', cur);
      drawWaterPerp(g.entry, cur, a > 0);
      mover.lock(true); testBtn.hidden = true;
      var side = off > 0 ? 'left of your flag, closer to the lamp' : 'right of your flag, farther from the lamp';
      if (st.t === 0) {
        say(close ? 'hit' : 'miss', (close ? 'Your flag was close. ' : 'The beam landed ' + side + '. ') + 'A beam that enters the water straight down keeps going straight. It did not bend.');
        nextBtn.textContent = 'Next: a slanted beam'; nextBtn.hidden = false;
      } else if (st.t === 1) {
        say(close ? 'hit' : 'miss', (close ? 'Your flag was close. ' : 'The beam landed ' + side + '. ') + 'The slanted beam bent at the waterline, toward the straight-down line. It landed short of the straight-line guide.');
        nextBtn.textContent = 'Next: a fresh angle'; nextBtn.hidden = false;
      } else if (close) {
        s('path', { d: 'M' + (g.land.x - TOL) + ',552 L' + (g.land.x - TOL) + ',566 L' + (g.land.x + TOL) + ',566 L' + (g.land.x + TOL) + ',552', 'class': 'zone' }, cur);
        say('hit', 'Your flag is in the landing zone. You predicted how far the beam bends when it crosses from air into water.');
        failG.replaceChildren(); failFlag.replaceChildren();
        finishTurn('Which beam changed direction at the waterline? Sketch what you saw.');
      } else {
        say('miss', 'Not yet. The beam landed ' + side + '. '
          + (off > 0 ? 'Light bends toward the straight-down line when it enters water, so it lands short of the guide.' : 'It bends toward the straight-down line, but not all the way.')
          + ' Try a fresh angle.');
        nextBtn.textContent = 'Try a fresh angle'; nextBtn.hidden = false;
      }
    }
    function next() {
      if (st.t < 2) keepTrial();
      else {                           // a missed challenge try stays as a dotted "last try"
        failG.replaceChildren(); failFlag.replaceChildren();
        drawPath(st.g.res.points, 'ghost', failG);
        lbl(st.g.land.x + 8, 536, 'last try', failG, 'small');
        flagEl.classList.add('old'); failFlag.appendChild(flagEl);
      }
      st.t++;
      setupTrial();
      say('info', 'Plant flag ' + (st.t + 1) + ' before you test. The underwater path stays hidden until then.');
    }

    panelPlay('');
    mover = stepper({
      id: 'flagMove', label: 'Move the flag along the pond floor', min: 520, max: 1030, step: 5, btnStep: 10, value: 540,
      minus: '← Left', plus: 'Right →', onInput: setFlag,
      show: function () { return 'Or click the pond floor to plant the flag there.'; }
    });
    testBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'testBtn', onclick: test }, 'Test beam 1');
    nextBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'nextBtn', hidden: true, onclick: next }, 'Next');
    controlsEl.append(mover);
    actionsEl.append(testBtn, nextBtn);
    App.pointer = function (pt) { if (pt.y > WATER_Y + 20) setFlag(pt.x); };
    setupTrial();
    say('info', 'Plant flag 1 before you test. The underwater path stays hidden until then.');
  }

  /* =====================================================================
     STEP 5 — ABSORPTION: black tile, white tile, same lamp, same time
     ===================================================================== */
  function step5() {
    var DATA = {
      black: { name: 'Black tile', bright: 6, rise: 9, rays: 1 },
      white: { name: 'White tile', bright: 82, rise: 2, rays: 5 }
    };
    var START = 20, SECS = 60, PADX = 270;
    var HOME = { black: 385, white: 458 };
    var st = { on: null, done: {}, running: false, phase: 'test', tile: null, row: null };
    $('goal').textContent = 'Find the tile that absorbs more light.';

    s('path', { d: 'M338,250 L338,104 L' + PADX + ',104 L' + PADX + ',118', 'class': 'thin' }, L.props);
    s('path', { d: 'M' + (PADX - 14) + ',118 L' + (PADX + 14) + ',118 L' + (PADX + 20) + ',146 L' + (PADX - 20) + ',146 Z', 'class': 'metal' }, L.props);
    s('rect', { x: PADX - 20, y: 144, width: 40, height: 5, 'class': 'fl-lens' }, L.props);
    lbl(PADX + 28, 128, 'lamp', L.props, 'small');
    s('rect', { x: PADX - 40, y: DECK_Y - 3, width: 80, height: 5, 'class': 'pad on' }, L.props);
    s('path', { d: 'M338,190 L318,190', 'class': 'thin' }, L.props);
    s('rect', { x: 304, y: 182, width: 16, height: 16, rx: 3, 'class': 'metal' }, L.props);
    lbl(348, 186, 'light meter', L.props, 'small');
    s('path', { d: 'M' + (PADX - 44) + ',246 L' + (PADX - 86) + ',246 L' + (PADX - 86) + ',210', 'class': 'thin' }, L.props);
    s('rect', { x: PADX - 94, y: 150, width: 16, height: 62, rx: 8, 'class': 'metal' }, L.props);
    var mercury = s('rect', { x: PADX - 89, y: 196, width: 6, height: 12, fill: '#c8432b' }, L.props);
    lbl(PADX - 86, 142, 'thermometer', L.props, 'small mid');
    var rays = s('g', {}, L.beams);
    var tiles = {};
    ['black', 'white'].forEach(function (k) {
      var g = s('g', {}, L.props);
      s('rect', { x: -32, y: -13, width: 64, height: 13, 'class': 'tile ' + k }, g);
      var heat = s('rect', { x: -36, y: -17, width: 72, height: 21, rx: 4, 'class': 'heat' }, g);
      tiles[k] = { g: g, heat: heat };
    });
    lbl(HOME.black, 284, 'black', L.marks, 'small mid');
    lbl(HOME.white, 284, 'white', L.marks, 'small mid');
    wordTag('ABSORPTION', PADX - 40, 318);

    // results board (HTML so each reading can be a real button)
    var cells = {};
    function row(key, label, tapKey) {
      var b = h('button', { type: 'button', 'class': 'r act', 'data-row': key, disabled: true, onclick: function () { pickRow(tapKey || key); } },
        h('span', { text: label }), cells[key + 'B'] = h('span', { text: '—' }), cells[key + 'W'] = h('span', { text: '—' }));
      return b;
    }
    var rowEls = {
      start: row('start', 'Starting temperature'),
      time: row('time', 'Time under the lamp'),
      bright: row('bright', 'Reflected brightness'),
      rise: row('rise', 'Temperature change')
    };
    var note = h('p', { 'class': 'note', text: 'Same lamp, same distance, same time for both tiles.' });
    var board = h('div', { 'class': 'board', id: 'board' },
      h('p', { 'class': 'cap', text: 'Simulated readings' }),
      h('div', { 'class': 'grid' },
        h('div', { 'class': 'r head' }, h('span', { text: 'Reading' }), h('span', {}, h('i', { 'class': 'sw black' }), 'Black'), h('span', {}, h('i', { 'class': 'sw white' }), 'White')),
        rowEls.start, rowEls.time, rowEls.bright, rowEls.rise),
      note);
    overlay.appendChild(board);
    cells.startB.textContent = cells.startW.textContent = START + ' °C';

    var moveBtns = {}, runBtn, chooseBox, chooseBtns = {};
    function layout() {
      ['black', 'white'].forEach(function (k) {
        tiles[k].g.setAttribute('transform', 'translate(' + (st.on === k ? PADX : HOME[k]) + ' ' + DECK_Y + ')');
        moveBtns[k].setAttribute('aria-pressed', st.on === k ? 'true' : 'false');
      });
      runBtn.disabled = !st.on || st.running;
      runBtn.textContent = st.on ? 'Run 60 seconds on the ' + st.on + ' tile' : 'Run 60 seconds of light';
    }
    function putTile(k) {
      if (st.running || App.frozen) return;
      st.on = k; rays.replaceChildren();
      layout();
      say('info', 'The ' + k + ' tile is under the lamp. Run the light for 60 seconds. The time-lapse plays it fast.');
    }
    function drawRays(k, f) {
      rays.replaceChildren();
      [-12, 0, 12].forEach(function (dx) {
        s('line', { x1: PADX + dx, y1: 151, x2: PADX + dx, y2: DECK_Y - 15, 'class': 'ray-edge' }, rays);
        s('line', { x1: PADX + dx, y1: 151, x2: PADX + dx, y2: DECK_Y - 15, 'class': 'ray' }, rays);
      });
      var n = DATA[k].rays;
      for (var i = 0; i < n; i++) {
        var d = O.dirFromDeg(n === 1 ? 50 : 150 - i * 30);
        var x0 = PADX + (n === 1 ? 14 : -26 + i * 13), y0 = DECK_Y - 17, x1 = x0 + d.x * 46, y1 = y0 + d.y * 46;
        var g = s('g', { 'class': 'path beam', opacity: n === 1 ? .6 : 1 }, rays);
        s('line', { x1: x0, y1: y0, x2: x1, y2: y1, 'class': 'ray-edge' }, g);
        s('line', { x1: x0, y1: y0, x2: x1, y2: y1, 'class': 'ray' }, g);
        arrowhead(x1 + d.x * 4, y1 + d.y * 4, Math.atan2(d.y, d.x), g);
      }
      lbl(PADX, 284, n === 1 ? 'a little light reflects' : 'most light reflects', rays, 'small mid');
      tiles[k].heat.style.opacity = (f * DATA[k].rise / 9).toFixed(2);
    }
    function runTest() {
      var k = st.on, d = DATA[k], col = k === 'black' ? 'B' : 'W';
      var dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 3000;
      var t0 = null, raf;
      st.running = true; layout();
      Object.keys(moveBtns).forEach(function (m) { moveBtns[m].disabled = true; });
      say('info', 'Time-lapse running: 60 seconds of lamp light on the ' + k + ' tile.');
      function frame(ts) {
        if (t0 === null) t0 = ts;
        var f = clamp((ts - t0) / dur, 0, 1);
        cells['time' + col].textContent = Math.round(f * SECS) + ' s';
        cells['bright' + col].textContent = d.bright + ' of 100';
        cells['rise' + col].textContent = '+' + (f * d.rise).toFixed(1) + ' °C';
        mercury.setAttribute('height', 12 + f * d.rise * 4);
        mercury.setAttribute('y', 196 - f * d.rise * 4);
        drawRays(k, f);
        if (f < 1) { raf = requestAnimationFrame(frame); return; }
        cells['rise' + col].textContent = '+' + d.rise + ' °C';
        st.running = false; st.done[k] = true; App.stop = null;
        svg.dataset['done' + col] = '1';
        Object.keys(moveBtns).forEach(function (m) { moveBtns[m].disabled = false; });
        layout();
        if (st.done.black && st.done.white) choosePhase();
        else say('info', 'Reading saved on the board. Now test the ' + (k === 'black' ? 'white' : 'black') + ' tile the same way.');
      }
      raf = requestAnimationFrame(frame);
      App.stop = function () { cancelAnimationFrame(raf); };
    }
    function choosePhase() {
      if (st.phase === 'choose') return;
      st.phase = 'choose';
      note.textContent = 'Both tiles reflect some light and absorb some light. Same lamp, same distance, same time.';
      Object.keys(rowEls).forEach(function (r) { rowEls[r].disabled = false; rowEls[r].classList.add('tappable'); });
      chooseBox.hidden = false;
      setPredict('Which tile should the ranger use? Which reading on the board is the best evidence? Agree before the driver taps.');
      say('info', 'Both tests are on the board. Choose a tile for the ranger, then tap the reading that supports your choice.');
    }
    function pickTile(k) {
      st.tile = k;
      Object.keys(chooseBtns).forEach(function (m) { chooseBtns[m].setAttribute('aria-pressed', m === k ? 'true' : 'false'); });
      if (st.row) judge(); else say('info', 'You chose the ' + k + ' tile. Now tap the reading on the board that supports your choice.');
    }
    function pickRow(r) {
      if (st.phase !== 'choose' || App.frozen) return;
      st.row = r;
      Object.keys(rowEls).forEach(function (m) { rowEls[m].classList.toggle('picked', m === r); });
      if (st.tile) judge(); else say('info', 'Reading picked. Now choose which tile the ranger should use.');
    }
    function judge() {
      svg.dataset.choice = st.tile + ':' + st.row;
      if (st.row === 'start' || st.row === 'time') {
        say('miss', 'That reading is the same for both tiles. It kept the test fair, but it cannot tell the tiles apart. Tap a reading that is different for black and white.');
      } else if (st.tile === 'white') {
        say('miss', st.row === 'rise'
          ? 'Look again at the temperature change. Which tile warmed more? Absorbed light warms a tile, so the warmer tile absorbed more.'
          : 'Look again at the reflected brightness. The white tile bounced most of its light away. The ranger needs the tile that kept more light.');
      } else {
        say('hit', st.row === 'rise'
          ? 'The black tile warmed 9 °C and the white tile warmed 2 °C in the same light. Absorbed light warms a tile, so the black tile absorbed more.'
          : 'The black tile reflected 6 of 100 and the white tile reflected 82 of 100. Less light bounced off the black tile, so it absorbed more.');
        Object.keys(chooseBtns).forEach(function (m) { chooseBtns[m].disabled = true; });
        Object.keys(rowEls).forEach(function (m) { rowEls[m].classList.remove('tappable'); });
        finishTurn('Which tile absorbed more light? Write one comparison that supports your answer.');
      }
    }

    panelPlay('Which tile will get warmer under the lamp? Which will bounce back more light? Point to your pick.');
    ['black', 'white'].forEach(function (k) {
      moveBtns[k] = h('button', { type: 'button', 'class': 'btn', 'data-tile': k, 'aria-pressed': 'false', onclick: function () { putTile(k); } }, (k === 'black' ? 'Black' : 'White') + ' tile');
      var b = hot(k === 'black' ? 'B' : 'W', HOME[k], 222, 'Put the ' + k + ' tile under the lamp', function () { putTile(k); });
      b.dataset.tileHot = k;
      chooseBtns[k] = h('button', { type: 'button', 'class': 'btn', 'data-choose': k, 'aria-pressed': 'false', onclick: function () { pickTile(k); } }, (k === 'black' ? 'Black' : 'White') + ' tile');
    });
    runBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'testBtn', onclick: runTest }, 'Run 60 seconds of light');
    chooseBox = h('div', { id: 'chooseBox', hidden: true },
      h('p', { 'class': 'group-label', text: 'Which tile should the ranger use?' }), h('div', { 'class': 'row' }, chooseBtns.black, chooseBtns.white),
      h('p', { 'class': 'hint', text: 'Then tap a reading on the board.' }));
    controlsEl.append(h('p', { 'class': 'group-label', text: 'Put a tile under the lamp' }), h('div', { 'class': 'row' }, moveBtns.black, moveBtns.white), chooseBox);
    actionsEl.append(runBtn);
    layout();
    say('info', 'The tiles are the same except for color. Put one under the lamp to start.');
  }

  /* =====================================================================
     STEP 6 — EVIDENCE: mirror to the window, then predict under water
     ===================================================================== */
  function step6(part) {
    var WIN = { x1: 650, x2: 725 };
    var TOL = 32;
    var saved = App.carry[6];
    var st = { deg: saved ? saved.deg : 26, phase: saved ? 'b' : 'a', sx: 610, moved: false, sent: false };
    var lens = fixedFlashlight();
    var winG = s('g', {}, L.props);
    s('line', { x1: WIN.x1, y1: WATER_Y, x2: WIN.x2, y2: WATER_Y, 'class': 'window-bar' }, winG);
    [WIN.x1, WIN.x2].forEach(function (x) { s('rect', { x: x - 5, y: WATER_Y - 16, width: 10, height: 24, rx: 4, 'class': 'window-post' }, winG); });
    lbl((WIN.x1 + WIN.x2) / 2, WATER_Y - 22, 'window', winG, 'small mid');
    var mirror = makeMirror(L.props, 50);
    var live = s('g', {}, L.beams);
    var keeper = beamKeeper();
    var sensor = null;
    var tag = wordTag('EVIDENCE', (WIN.x1 + WIN.x2) / 2, 360);
    var turn, lockBtn, sendBtn, mover;

    function run() {
      return O.trace({ x: lens.x, y: lens.y }, lens.d, baseScene([], [MARKER], [{ id: 'mirror', cx: TOP_HOOK.x, cy: TOP_HOOK.y, len: 50, deg: st.deg }]));
    }
    function airPoints(res) {          // everything above the waterline
      var i = res.bounces.findIndex(function (b) { return b.kind === 'refract'; });
      return i < 0 ? res.points : res.points.slice(0, i + 2);
    }
    function entryOf(res) {
      var b = res.bounces.filter(function (x) { return x.kind === 'refract'; })[0];
      return b ? b.at : null;
    }
    function drawAir() {
      mirror.place(TOP_HOOK.x, TOP_HOOK.y, st.deg);
      live.replaceChildren();
      drawPath(airPoints(run()), 'beam', live);
    }

    /* part A: live above-water beam, lock it on the window */
    function lock() {
      var res = run(), e = entryOf(res);
      svg.dataset.lastEnd = e ? 'water' : res.end.id;
      if (e && e.x >= WIN.x1 && e.x <= WIN.x2) {
        App.carry[6] = { deg: st.deg };
        turn.lock(true); lockBtn.hidden = true;
        if (part === 'a') {
          say('hit', 'The beam bounces off the mirror and meets the water inside the window, at a slant. It is locked for the next driver.');
          finishTurn('Sketch the path so far: flashlight, mirror, window. The next driver will finish it under water.');
        } else {
          say('hit', 'The beam is locked on the window. Now place the sensor where the light will land under water.');
          partB();
        }
        return;
      }
      var clue;
      if (e) clue = e.x < WIN.x1
        ? 'The beam meets the water before the window, too close to the dock. Turn the mirror ↺ to swing it farther out.'
        : 'The beam meets the water past the window. Turn the mirror ↻ to bring it closer.';
      else if (res.end.id === 'dock') clue = 'The beam bounces down onto the dock. Turn the mirror ↺ to lift it over the dock’s end.';
      else clue = 'The beam is not reaching the water yet. Turn the mirror ↻ to tilt it down toward the window.';
      say('miss', clue);
    }

    /* part B: hidden underwater path, place the sensor, send */
    function placeSensor(x) {
      if (App.frozen) return;
      st.sx = clamp(Math.round(x / 5) * 5, 600, 1030);
      sensor.setAttribute('transform', 'translate(' + st.sx + ' ' + FLOOR_Y + ')');
      tag.move(st.sx, 584);
      mover.set(st.sx);
      st.moved = true; sendBtn.disabled = false;
      if (st.sent) { keeper.toGhost(2); drawAir(); st.sent = false; }
    }
    function partB() {
      st.phase = 'b';
      $('goal').textContent = 'Put the sensor where the light will land, then send the signal.';
      turn.lock(true); lockBtn.hidden = true;
      sensor = s('g', { 'class': 'sensor' }, L.marks);
      s('circle', { cx: 0, cy: -10, r: 26, 'class': 'pulse' }, sensor);
      s('path', { d: 'M-22,0 Q-22,-22 0,-22 Q22,-22 22,0 Z', 'class': 'sensor-body' }, sensor);
      s('circle', { cx: 0, cy: -10, r: 6, 'class': 'sensor-eye' }, sensor);
      sensor.setAttribute('transform', 'translate(' + st.sx + ' ' + FLOOR_Y + ')');
      lbl(0, -30, 'sensor', sensor, 'small mid');
      tag.move(st.sx, 584);
      mover = stepper({
        id: 'sensorMove', label: 'Move the sensor along the pond floor', min: 600, max: 1030, step: 5, btnStep: 10, value: st.sx,
        minus: '← Left', plus: 'Right →', onInput: placeSensor,
        show: function () { return 'Or click the pond floor to put the sensor there.'; }
      });
      sendBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'sendBtn', disabled: true, onclick: send }, 'Send signal');
      controlsEl.append(mover);
      actionsEl.append(sendBtn);
      App.pointer = function (pt) { if (pt.y > WATER_Y + 20) placeSensor(pt.x); };
      setPredict('The beam crosses into the water at a slant. Where will the light travel next? Point to the spot on the pond floor.');
      svg.dataset.phase = 'b';
    }
    function send() {
      var res = run(), land = res.points[res.points.length - 1], off = st.sx - land.x;
      live.replaceChildren();
      keeper.clearGhost();
      keeper.show(res.points);
      st.sent = true;
      svg.dataset.lastEnd = res.end.id; svg.dataset.landX = land.x.toFixed(1);
      if (Math.abs(off) <= TOL) {
        sensor.classList.add('on');
        $('ranger').classList.add('received');
        res.bounces.forEach(function (b) {
          if (b.kind === 'reflect') s('line', { x1: b.at.x, y1: b.at.y, x2: b.at.x + b.normal.x * -58, y2: b.at.y + b.normal.y * -58, 'class': 'perp' }, keeper.live);
          else drawWaterPerp(b.at, keeper.live, false);
        });
        lbl(1040, 150, 'SIGNAL RECEIVED', L.marks, 'end');
        say('hit', 'The sensor pulses and the ranger gets your signal. The light left the flashlight, bounced off the mirror, bent at the waterline, and reached the sensor.');
        finishTurn('Point to evidence of reflection. Point to evidence of refraction. How can you tell them apart?');
      } else {
        res.bounces.forEach(function (b) { if (b.kind === 'refract') drawWaterPerp(b.at, keeper.live, true); });
        say('miss', 'The signal missed. The light landed ' + (off > 0 ? 'left of the sensor, closer to the dock' : 'right of the sensor, farther from the dock')
          + '. At the waterline it bent toward the straight-down line. Study the path, then move the sensor and send again.');
      }
    }

    $('goal').textContent = saved ? 'Put the sensor where the light will land, then send the signal.' : 'Turn the mirror so the beam hits the window on the water.';
    panelPlay('Which way must the mirror turn, ↺ or ↻, so the beam meets the water inside the window?');
    turn = stepper({
      id: 'mirrorTurn', label: 'Turn the signal mirror', min: 0, max: 45, step: 1, value: st.deg,
      minus: '↻ Turn', plus: '↺ Turn', minusAria: 'Turn mirror clockwise', plusAria: 'Turn mirror counterclockwise',
      onInput: function (v) { st.deg = v; drawAir(); },
      show: function (v) { return 'Mirror tilt: ' + v + '°'; }
    });
    lockBtn = h('button', { type: 'button', 'class': 'btn primary', id: 'lockBtn', onclick: lock }, 'Lock the beam');
    controlsEl.append(turn);
    actionsEl.append(lockBtn);
    drawAir();
    if (saved) {
      partB();
      say('info', 'The last driver locked the beam on the window. Place the sensor, then send the signal. The underwater path is hidden until you send.');
    } else {
      say('info', 'You can see the beam above the water. Turn the mirror until it meets the window, then lock it.');
    }
  }

  var STEPS = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

  drawBackdrop();
  showSetup();
  window.PondLab = { buildTurns: buildTurns, state: App };
})();
