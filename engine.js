/* Fujifilm look engine. Order follows the camera: prepare photo > exposure > white balance > dynamic range > film simulation > tone > colour > Color Chrome. */
(function (root) {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, enc = c => c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055;
  function lab(r, g, b) { const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; }
  function unlab(L, a, b) { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; }

  /* ---- film simulation tables: 25-step cubes that turn standard camera colour into each simulation ---- */
  const N = 25, T = {};
  function addTable(rec) { const bin = atob(rec.d), n = bin.length / 2, f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = (bin.charCodeAt(2 * i) + 256 * bin.charCodeAt(2 * i + 1)) / 65535; T[rec.id] = { f, c: rec.c }; }
  function look(t, r, g, b) {
    const M = N - 1, x = clamp(r, 0, 1) * M, y = clamp(g, 0, 1) * M, z = clamp(b, 0, 1) * M, i = Math.min(x | 0, M - 1), j = Math.min(y | 0, M - 1), k = Math.min(z | 0, M - 1), fx = x - i, fy = y - j, fz = z - k, c = t.c, o = [0, 0, 0], f = t.f, p = (k * N + j) * N + i, S = N, Q = N * N;
    for (let q = 0; q < c; q++) { const v = d => f[(p + d) * c + q]; o[q] = mix(mix(mix(v(0), v(1), fx), mix(v(S), v(S + 1), fx), fy), mix(mix(v(Q), v(Q + 1), fx), mix(v(Q + S), v(Q + S + 1), fx), fy), fz); }
    if (c === 1) o[1] = o[2] = o[0]; return o;
  }

  /* ---- how far the photo is from a standard rendering ---- */
  const CAMS = { iphone: { name: 'iPhone', deep: .55, sat: .97, soft: .22 }, gopro: { name: 'GoPro', deep: .25, sat: .9, soft: .32 }, dji: { name: 'DJI', deep: .2, sat: .95, soft: .22 }, sony: { name: 'Sony', deep: 0, sat: 1, soft: 0 }, other: { name: 'Other camera', deep: 0, sat: 1, soft: 0 } };
  function analyse(px) { // small RGBA copy
    const n = px.length / 4, Y = new Float32Array(n); let gr = 0, gg = 0, gb = 0, gw = 0, ch = 0;
    for (let i = 0; i < n; i++) {
      const r = lin(px[i * 4] / 255), g = lin(px[i * 4 + 1] / 255), b = lin(px[i * 4 + 2] / 255), v = lab(r, g, b), c = Math.hypot(v[1], v[2]);
      Y[i] = enc(.2126 * r + .7152 * g + .0722 * b); ch += c;
      if (v[0] > .3 && v[0] < .97) { const w = Math.exp(-c * c / .0014); gr += r * w; gg += g * w; gb += b * w; gw += w; }
    }
    Y.sort(); const q = p => Y[Math.round(p * (n - 1))];
    return { lo: q(.004), med: q(.5), hi: q(.996), chroma: ch / n, grey: gw > 0 ? [gr / gw, gg / gw, gb / gw] : [1, 1, 1], sure: clamp(gw / n / .25, 0, 1) };
  }
  function prep(a, cam) {
    const C = CAMS[cam] || CAMS.other, flat = a.hi - a.lo < .62 && a.chroma < .06, m = flat ? 1 : .6;
    const lo = clamp(a.lo - .012, 0, flat ? .3 : .12) * m, hi = 1 - clamp(.975 - a.hi, 0, flat ? .4 : .2) * m;
    const mid = clamp((a.med - lo) / (hi - lo), .05, .95), gam = clamp(1 + (Math.log(.45) / Math.log(mid) - 1) * (flat ? .6 : .3), .84, 1.18);
    const G = a.grey.map((v, i) => clamp((a.grey[1] / Math.max(v, 1e-4)) ** (.45 * a.sure), .92, 1.09)); G[1] = 1;
    return { lo, hi, gam, G, deep: C.deep, sat: C.sat * (flat ? 1.25 : 1), soft: C.soft, flat };
  }

  // Colour of light at a given kelvin, as linear RGB.
  function white(K) { const t = 1e3 / clamp(K, 2500, 10000), x = K < 4000 ? -.2661239 * t ** 3 - .234358 * t * t + .8776956 * t + .17991 : -3.0258469 * t ** 3 + 2.1070379 * t * t + .2226347 * t + .24039, y = K < 4000 ? -.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - .16748867 : 3.081758 * x ** 3 - 5.8733867 * x * x + 3.75112997 * x - .37001483;
    const X = x / y, Z = (1 - x - y) / y; return [3.2406 * X - 1.5372 - .4986 * Z, -.9689 * X + 1.8758 + .0415 * Z, .0557 * X - .204 + 1.057 * Z]; }
  const day = white(5500), humpLo = x => { const t = x / .62; return t >= 1 ? 0 : t * (1 - t) ** 2; };

  /* Returns f(r,g,b 0..1) -> [r,g,b] */
  function grade(sim, s, P) {
    const forte = sim === 'forte-chrome', t = T[forte ? 'velvia' : sim], mono = /^(acros|mono)/.test(sim), sepia = sim === 'sepia', bw = mono || sepia;
    const w = white(s.k), W = [0, 1, 2].map(i => day[i] / w[i]); // setting the camera above daylight warms the picture
    const g0 = W[1], g = [W[0] / g0 * (1 + .026 * s.r), 1, W[2] / g0 * (1 + .026 * s.b)], nrm = 1 / (.2126 * g[0] + .7152 + .0722 * g[2]) ** .8, E = 2 ** (s.ev * .9);
    const H = s.h - (s.dr === 400 ? .9 : s.dr === 200 ? .45 : 0) + (forte ? .5 : 0), S = s.s + (forte ? 1.4 : 0), col = 1 + .08 * s.c + (forte ? .1 : 0), k = s.strength / 100, sat = 1 + (s.sat || 0) / 100 * (s.sat > 0 ? .8 : 1);
    const push = Math.max(...g) * nrm * E, knee = push > 1.001 ? 2.5 - 1 / (push - .6) : 0;
    const tone = x => clamp(x - .1 * S * humpLo(x) + .1 * H * humpLo(1 - x), 0, 1);
    return (r, gg, b) => {
      let v = [r, gg, b];
      if (P) {
        v = v.map(x => { x = clamp((x - P.lo) / (P.hi - P.lo), 0, 1) ** P.gam; return x - .1 * P.deep * humpLo(x) ; });
        if (P.sat !== 1 || P.G[0] !== 1 || P.G[2] !== 1) { const l = v.map((x, i) => lin(x) * P.G[i]), y = .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; v = l.map(x => enc(clamp(y + (x - y) * P.sat, 0, 1))); }
      }
      // Anything pushed past white is eased back in, so bright skies keep some tone; with nothing pushed this does nothing.
      let q = v.map((x, i) => { const l = lin(x) * g[i] * nrm * E; return enc(l <= .6 || !knee ? Math.min(l, 1) : .6 + (l - .6) / (1 + (l - .6) * knee)); });
      let o = t ? look(t, q[0], q[1], q[2]) : q;
      if (S || H) o = o.map(tone);
      let [L, a, B] = lab(lin(clamp(o[0], 0, 1)), lin(clamp(o[1], 0, 1)), lin(clamp(o[2], 0, 1)));
      if (bw) {
        if (mono) { const f = Math.min(1, L / .25) * clamp((1.02 - L) / .15, 0, 1); a += (.0011 * s.mg * -1 + .0004 * s.wc) * f; B += .0021 * s.wc * f; }
      } else {
        a *= col; B *= col; const c = Math.hypot(a, B);
        if ((s.cc || s.fx) && c > .02) { // deepen strong colours so they hold tone, blues by their own setting
          const hue = Math.atan2(B, a) * 57.2958, blue = step(-160, -135, hue) * (1 - step(-75, -50, hue)), full = step(.05, .19, c);
          L -= full * (.028 * s.cc * (1 - blue) + .032 * s.fx * blue) * step(.15, .5, L);
        }
        a *= sat; B *= sat; // overall saturation, last
      }
      let m = unlab(L, a, B);
      if (Math.min(...m) < -.0005 || Math.max(...m) > 1.0005) { let lo = 0, hi = 1; L = clamp(L, 0, 1); for (let i = 0; i < 6; i++) { const z = (lo + hi) / 2; m = unlab(L, a * z, B * z); if (Math.min(...m) < -.0005 || Math.max(...m) > 1.0005) hi = z; else lo = z; } m = unlab(L, a * lo, B * lo); }
      return m.map((x, i) => mix([r, gg, b][i], enc(clamp(x, 0, 1)), k));
    };
  }
  function lut(n, sim, s, P) { const f = grade(sim, s, P), o = new Float32Array(n ** 3 * 4), m = n - 1; let p = 0; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const v = f(r / m, g / m, b / m); o[p++] = v[0]; o[p++] = v[1]; o[p++] = v[2]; o[p++] = 1; } return o; }

  /* ---- photo details: which camera, and carrying the date and place into the saved file ---- */
  function exif(buf) { const d = new DataView(buf); if (d.byteLength < 12 || d.getUint16(0) !== 0xFFD8) return null; let p = 2; while (p + 10 < d.byteLength) { const m = d.getUint16(p); if (m === 0xFFDA || (m >> 8) !== 0xFF) break; const l = d.getUint16(p + 2); if (m === 0xFFE1 && d.getUint32(p + 4) === 0x45786966 && p + 2 + l <= d.byteLength) return new Uint8Array(buf.slice(p, p + 2 + l)); p += 2 + l; } return null; }
  function camera(buf) { const u = new Uint8Array(buf, 0, Math.min(buf.byteLength, 262144)); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return /GoPro|HERO\d/.test(s) ? 'gopro' : /\bDJI\b|Osmo/i.test(s) ? 'dji' : /SONY|ILCE-/.test(s) ? 'sony' : /iPhone \d|iPhone\0|iPhone [A-Z]/.test(s) ? 'iphone' : 'other'; }
  function withExif(jpg, seg) { // already upright, so orientation goes to normal and the old thumbnail is dropped
    try { const e = seg.slice(), d = new DataView(e.buffer), le = d.getUint16(10) === 0x4949, i0 = 10 + d.getUint32(14, le), n = d.getUint16(i0, le); for (let i = 0; i < n; i++) if (d.getUint16(i0 + 2 + i * 12, le) === 0x112) d.setUint16(i0 + 10 + i * 12, 1, le); d.setUint32(i0 + 2 + n * 12, 0, le);
      return new Blob([jpg.slice(0, 2), e, jpg.slice(2)], { type: 'image/jpeg' }); } catch { return jpg; } }
  root.Fuji = { T, addTable, analyse, prep, grade, lut, CAMS, exif, camera, withExif };
})(typeof window === 'undefined' ? globalThis : window);
