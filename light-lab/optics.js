/* Pond Light Lab — light path model.
   Straight segments in one material, equal-angle reflection at mirrors,
   and bending toward the perpendicular when light enters water from air.
   Everything the page draws and every hit check comes from trace(). */
(function (root) {
  'use strict';

  var N_AIR = 1.0;
  var N_WATER = 1.33;
  var EPS = 1e-6;

  function rad(deg) { return deg * Math.PI / 180; }

  /* Angles are measured the way a student sees them: 0° points right,
     positive angles tilt up. Screen y grows downward, so y is flipped. */
  function dirFromDeg(deg) {
    var r = rad(deg);
    return { x: Math.cos(r), y: -Math.sin(r) };
  }
  function degFromDir(d) { return Math.atan2(-d.y, d.x) * 180 / Math.PI; }

  /* Mirror: angle in = angle out, measured from the perpendicular n. */
  function reflect(d, n) {
    var k = 2 * (d.x * n.x + d.y * n.y);
    return { x: d.x - k * n.x, y: d.y - k * n.y };
  }

  /* Air into water across a level surface (Snell's law).
     d.x is the sine of the angle from the perpendicular. */
  function refractIntoWater(d) {
    var s = d.x * N_AIR / N_WATER;
    return { x: s, y: Math.sqrt(1 - s * s) };
  }

  function mirrorGeom(m) {
    var u = dirFromDeg(m.deg);
    var h = m.len / 2;
    return {
      a: { x: m.cx - u.x * h, y: m.cy - u.y * h },
      b: { x: m.cx + u.x * h, y: m.cy + u.y * h },
      n: { x: u.y, y: -u.x }
    };
  }

  function hitRect(o, d, r) {
    var tmin = -Infinity, tmax = Infinity, t1, t2, lo, hi;
    if (Math.abs(d.x) < EPS) {
      if (o.x < r.x || o.x > r.x + r.w) return null;
    } else {
      t1 = (r.x - o.x) / d.x; t2 = (r.x + r.w - o.x) / d.x;
      lo = Math.min(t1, t2); hi = Math.max(t1, t2);
      tmin = Math.max(tmin, lo); tmax = Math.min(tmax, hi);
    }
    if (Math.abs(d.y) < EPS) {
      if (o.y < r.y || o.y > r.y + r.h) return null;
    } else {
      t1 = (r.y - o.y) / d.y; t2 = (r.y + r.h - o.y) / d.y;
      lo = Math.min(t1, t2); hi = Math.max(t1, t2);
      tmin = Math.max(tmin, lo); tmax = Math.min(tmax, hi);
    }
    if (tmax < tmin || tmax < EPS) return null;
    return tmin > EPS ? tmin : null;
  }

  function hitCircle(o, d, c) {
    var fx = o.x - c.cx, fy = o.y - c.cy;
    var b = fx * d.x + fy * d.y;
    var q = fx * fx + fy * fy - c.r * c.r;
    var disc = b * b - q;
    if (disc < 0) return null;
    var t = -b - Math.sqrt(disc);
    return t > EPS ? t : null;
  }

  function hitSegment(o, d, a, b) {
    var sx = b.x - a.x, sy = b.y - a.y;
    var den = d.x * sy - d.y * sx;
    if (Math.abs(den) < EPS) return null;
    var t = ((a.x - o.x) * sy - (a.y - o.y) * sx) / den;
    var u = ((a.x - o.x) * d.y - (a.y - o.y) * d.x) / den;
    if (t > 1e-3 && u >= 0 && u <= 1) return t;
    return null;
  }

  function hitBounds(o, d, w, h) {
    var t = Infinity;
    if (d.x > EPS) t = Math.min(t, (w - o.x) / d.x);
    if (d.x < -EPS) t = Math.min(t, (0 - o.x) / d.x);
    if (d.y > EPS) t = Math.min(t, (h - o.y) / d.y);
    if (d.y < -EPS) t = Math.min(t, (0 - o.y) / d.y);
    return t;
  }

  /* scene: { w, h, rects:[{id,x,y,w,h}], circles:[{id,cx,cy,r}],
              mirrors:[{id,cx,cy,len,deg}], water:{y,x1,x2}, floorY } */
  function trace(origin, dir, scene) {
    var o = { x: origin.x, y: origin.y };
    var d = { x: dir.x, y: dir.y };
    var medium = 'air';
    var points = [o], bounces = [], end = null;

    for (var i = 0; i < 8 && !end; i++) {
      var best = { t: hitBounds(o, d, scene.w, scene.h), kind: 'edge', obj: { id: 'edge' } };
      var consider = function (t, kind, obj) {
        if (t !== null && t > EPS && t < best.t) best = { t: t, kind: kind, obj: obj };
      };
      (scene.rects || []).forEach(function (r) { consider(hitRect(o, d, r), 'block', r); });
      (scene.circles || []).forEach(function (c) { consider(hitCircle(o, d, c), 'block', c); });
      (scene.mirrors || []).forEach(function (m) {
        var g = mirrorGeom(m);
        consider(hitSegment(o, d, g.a, g.b), 'mirror', m);
      });
      if (scene.water && medium === 'air' && d.y > EPS && o.y < scene.water.y) {
        var tw = (scene.water.y - o.y) / d.y;
        var xw = o.x + d.x * tw;
        if (xw >= scene.water.x1 && xw <= scene.water.x2) consider(tw, 'water', { id: 'water' });
      }
      if (medium === 'water' && d.y > EPS) {
        consider((scene.floorY - o.y) / d.y, 'floor', { id: 'floor' });
      }

      var p = { x: o.x + d.x * best.t, y: o.y + d.y * best.t };
      points.push(p);

      if (best.kind === 'mirror') {
        var n = mirrorGeom(best.obj).n;
        var out = reflect(d, n);
        bounces.push({ kind: 'reflect', at: p, inDir: d, outDir: out, normal: n });
        d = out; o = p;
      } else if (best.kind === 'water') {
        var bent = refractIntoWater(d);
        bounces.push({ kind: 'refract', at: p, inDir: d, outDir: bent, normal: { x: 0, y: -1 } });
        d = bent; o = p; medium = 'water';
      } else {
        end = { kind: best.kind, id: best.obj.id, at: p, dir: d, medium: medium };
      }
    }
    if (!end) end = { kind: 'edge', id: 'edge', at: points[points.length - 1], dir: d, medium: medium };
    return { points: points, bounces: bounces, end: end };
  }

  var api = {
    N_WATER: N_WATER,
    dirFromDeg: dirFromDeg,
    degFromDir: degFromDir,
    reflect: reflect,
    refractIntoWater: refractIntoWater,
    mirrorGeom: mirrorGeom,
    trace: trace
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PondOptics = api;
})(typeof window !== 'undefined' ? window : this);
