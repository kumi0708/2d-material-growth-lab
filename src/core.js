// 素材を育てるための共通部品。乱数・継ぎ目のないノイズ・ぼかし・図形の塗り。
// 座標はすべて「タイル 1 枚 = 1」。解像度を変えても同じ絵が育つ。

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mod = (x, n) => ((x % n) + n) % n;
/** 輪になった数直線での最短の差（-0.5〜0.5） */
export const wrapD = (d) => d - Math.round(d);
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** 整数 3 つから決まる 32bit ハッシュ */
export function hash(x, y = 0, s = 0) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hashf = (x, y, s) => hash(x, y, s) / 4294967296;

/** 種から同じ列が出る乱数（mulberry32） */
export class Rng {
  constructor(seed) { this.a = hash(seed, 77, 5); }
  f() {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.f(); }
  int(n) { return Math.floor(this.f() * n); }
  pick(a) { return a[this.int(a.length)]; }
  normal() { return Math.sqrt(-2 * Math.log(this.f() + 1e-9)) * Math.cos(TAU * this.f()); }
}

/**
 * 端と端がつながる fbm（非整数ブラウン運動）。だいたい -1〜1。
 * fx, fy はタイル 1 枚に入る波の数。違う値にすると一方向へ伸びた繊維になる。
 * gain = 2^-H。H は荒さの指数で、割れた岩は 0.8 前後。
 */
export function fbm(w, h, seed, fx, fy, oct = 4, gain = 0.5) {
  const out = new Float32Array(w * h);
  let amp = 1, sum = 0;
  const xi = new Int32Array(w), xf = new Float32Array(w), xu = new Float32Array(w);
  for (let o = 0; o < oct; o++, amp *= gain, fx *= 2, fy *= 2) {
    if (o > 0 && (fx > w * 0.5 || fy > h * 0.5)) break; // 画素より細かい波は足さない
    sum += amp * amp;
    const gx = new Float32Array(fx * fy), gy = new Float32Array(fx * fy);
    for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) {
      const a = hashf(i, j, seed + o * 1013) * TAU;
      gx[j * fx + i] = Math.cos(a); gy[j * fx + i] = Math.sin(a);
    }
    for (let x = 0; x < w; x++) {
      const p = ((x + 0.5) / w) * fx, i = Math.floor(p), f = p - i;
      xi[x] = i % fx; xf[x] = f; xu[x] = f * f * f * (f * (f * 6 - 15) + 10);
    }
    const k = amp * 1.55;
    for (let y = 0; y < h; y++) {
      const p = ((y + 0.5) / h) * fy, j = Math.floor(p), v = p - j, vu = v * v * v * (v * (v * 6 - 15) + 10);
      const r0 = (j % fy) * fx, r1 = ((j + 1) % fy) * fx;
      let q = y * w;
      for (let x = 0; x < w; x++, q++) {
        const i0 = xi[x], i1 = i0 + 1 === fx ? 0 : i0 + 1, u = xf[x], uu = xu[x];
        const a = gx[r0 + i0] * u + gy[r0 + i0] * v;
        const b = gx[r0 + i1] * (u - 1) + gy[r0 + i1] * v;
        const c = gx[r1 + i0] * u + gy[r1 + i0] * (v - 1);
        const d = gx[r1 + i1] * (u - 1) + gy[r1 + i1] * (v - 1);
        const ab = a + (b - a) * uu;
        out[q] += k * (ab + (c + (d - c) * uu - ab) * vu);
      }
    }
  }
  const n = 1 / Math.sqrt(sum);
  for (let i = 0; i < out.length; i++) out[i] *= n;
  return out;
}

/** 画素ごとの白色雑音 -1〜1 */
export function white(w, h, seed) {
  const out = new Float32Array(w * h);
  let a = hash(seed, 3, 9);
  for (let i = 0; i < out.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) | 0; out[i] = ((a >>> 8) / 8388608) - 1; }
  return out;
}

/**
 * 端がつながるボロノイ分割。f1: 一番近い点まで、f2: 二番目まで、id: 点の番号、
 * dx, dy: 点からのずれ（どれもマス目単位）。
 */
export function worley(w, h, seed, cx, cy, jitter = 1, warp = null, warpAmt = 0) {
  const n = w * h;
  const f1 = new Float32Array(n), f2 = new Float32Array(n), id = new Int32Array(n);
  const dx = new Float32Array(n), dy = new Float32Array(n);
  const px = new Float32Array(cx * cy), py = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    px[j * cx + i] = 0.5 + (hashf(i, j, seed) - 0.5) * jitter;
    py[j * cx + i] = 0.5 + (hashf(i, j, seed + 71) - 0.5) * jitter;
  }
  for (let y = 0, q = 0; y < h; y++) {
    const v0 = ((y + 0.5) / h) * cy;
    for (let x = 0; x < w; x++, q++) {
      let u = ((x + 0.5) / w) * cx, v = v0;
      if (warp) { u += warp[q] * warpAmt; v += warp[(q + ((n >> 1) + (w >> 2))) % n] * warpAmt; }
      u = u < 0 ? u + cx : u >= cx ? u - cx : u;
      const iu = Math.floor(u), iv = Math.floor(v);
      let a = 9, b = 9, best = 0, bx = 0, by = 0;
      for (let j = -1; j <= 1; j++) {
        const jj = mod(iv + j, cy) * cx, oy = iv + j - v;
        for (let i = -1; i <= 1; i++) {
          let ii = iu + i; if (ii < 0) ii += cx; else if (ii >= cx) ii -= cx;
          const k = jj + ii, ex = iu + i + px[k] - u, ey = oy + py[k], d = ex * ex + ey * ey;
          if (d < a) { b = a; a = d; best = k; bx = -ex; by = -ey; } else if (d < b) b = d;
        }
      }
      f1[q] = Math.sqrt(a); f2[q] = Math.sqrt(b); id[q] = best; dx[q] = bx; dy[q] = by;
    }
  }
  return { f1, f2, id, dx, dy };
}

/** 箱ぼかしを 3 回。ほぼガウスぼかし。r は画素。wrap なら端をつなぐ */
export function blur(src, w, h, r, wrap = true) {
  r = Math.max(1, Math.round(r));
  const a = Float32Array.from(src), b = new Float32Array(src.length), k = 1 / (2 * r + 1);
  // 端の外を読む番号を先に表にしておく
  const table = (n) => Int32Array.from({ length: n + 2 * r + 2 }, (_, i) => (wrap ? mod(i - r, n) : clamp(i - r, 0, n - 1)));
  const tx = table(w), ty = table(h), s = new Float64Array(w);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w; let t = 0;
      for (let i = 0; i <= 2 * r; i++) t += a[o + tx[i]];
      for (let x = 0; x < w; x++) { b[o + x] = t * k; t += a[o + tx[x + 2 * r + 1]] - a[o + tx[x]]; }
    }
    s.fill(0);
    for (let i = 0; i <= 2 * r; i++) { const o = ty[i] * w; for (let x = 0; x < w; x++) s[x] += b[o + x]; }
    for (let y = 0; y < h; y++) {
      const o = y * w, p = ty[y + 2 * r + 1] * w, m = ty[y] * w;
      for (let x = 0; x < w; x++) { a[o + x] = s[x] * k; s[x] += b[p + x] - b[m + x]; }
    }
  }
  return a;
}

/**
 * 種の画素（dist=0）からの距離と、最も近い種の番号を広げる（8 近傍・端つなぎ）。
 * seedId: 種なら 1 以上、それ以外は 0。戻り値の d は画素単位。
 */
export function spread(seedId, w, h) {
  const n = w * h, ox = new Int16Array(n), oy = new Int16Array(n), id = Int32Array.from(seedId);
  const BIG = 16000;
  for (let i = 0; i < n; i++) if (!id[i]) { ox[i] = BIG; oy[i] = BIG; }
  const d2 = (x, y) => x * x + y * y;
  const test = (q, nx, ny, sx, sy) => {
    const r = (ny < 0 ? ny + h : ny >= h ? ny - h : ny) * w + (nx < 0 ? nx + w : nx >= w ? nx - w : nx);
    if (ox[r] === BIG) return;
    const ax = ox[r] + sx, ay = oy[r] + sy;
    if (ox[q] === BIG || d2(ax, ay) < d2(ox[q], oy[q])) { ox[q] = ax; oy[q] = ay; id[q] = id[r]; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) { const q = y * w + x; test(q, x - 1, y, 1, 0); test(q, x, y - 1, 0, 1); test(q, x - 1, y - 1, 1, 1); test(q, x + 1, y - 1, -1, 1); }
      for (let x = w - 1; x >= 0; x--) test(y * w + x, x + 1, y, -1, 0);
    }
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) { const q = y * w + x; test(q, x + 1, y, -1, 0); test(q, x, y + 1, 0, -1); test(q, x - 1, y + 1, 1, -1); test(q, x + 1, y + 1, -1, -1); }
      for (let x = 0; x < w; x++) test(y * w + x, x - 1, y, 1, 0);
    }
  }
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = ox[i] === BIG ? 1e4 : Math.sqrt(d2(ox[i], oy[i]));
  return { d, id };
}

/** 育った結果の入れ物。色は sRGB の 0〜1、高さはタイル幅を 1 とした実寸比 */
export class Maps {
  constructor(w, h) {
    this.w = w; this.h = h;
    const n = w * h;
    this.rgb = new Float32Array(n * 3);
    this.ht = new Float32Array(n);
    this.rough = new Float32Array(n).fill(0.8);
    this.metal = new Float32Array(n);
    this.trans = new Float32Array(n);
  }
  set(i, c, k = 1) { const a = this.rgb, j = i * 3; a[j] = c[0] * k; a[j + 1] = c[1] * k; a[j + 2] = c[2] * k; }
  blend(i, c, t, k = 1) {
    const a = this.rgb, j = i * 3;
    a[j] += (c[0] * k - a[j]) * t; a[j + 1] += (c[1] * k - a[j + 1]) * t; a[j + 2] += (c[2] * k - a[j + 2]) * t;
  }
  mul(i, k) { const a = this.rgb, j = i * 3; a[j] *= k; a[j + 1] *= k; a[j + 2] *= k; }
}

/** 青→緑→黄→赤の段階色。計算の途中を見せるときに使う */
export function heat(t) {
  t = clamp(t);
  const s = [[0.13, 0.17, 0.38], [0.14, 0.46, 0.55], [0.47, 0.72, 0.42], [0.95, 0.80, 0.35], [0.84, 0.29, 0.18]];
  const p = t * 4, i = Math.min(3, Math.floor(p));
  return mix3(s[i], s[i + 1], p - i);
}

/** 矩形範囲を端つなぎで回す。中心 (cx, cy)・半径 r はタイル単位。f(q, dx, dy) */
export function around(w, h, cx, cy, r, f, wrap = true, ry = r) {
  const x0 = Math.floor((cx - r) * w), x1 = Math.ceil((cx + r) * w);
  const y0 = Math.floor((cy - ry) * h), y1 = Math.ceil((cy + ry) * h);
  for (let y = y0; y <= y1; y++) {
    if (!wrap && (y < 0 || y >= h)) continue;
    const row = mod(y, h) * w, dy = (y + 0.5) / h - cy;
    let xx = mod(x0, w);
    for (let x = x0; x <= x1; x++) {
      if (wrap || (x >= 0 && x < w)) f(row + xx, (x + 0.5) / w - cx, dy);
      if (++xx === w) xx = 0;
    }
  }
}

/**
 * 高さから法線と遮蔽を焼く。法線は OpenGL 向き（緑が上）。
 * 遮蔽は「まわりの平均より低いほど空が見えない」を 3 つの広さで足した近似。
 */
export function bake(m, wrap = true) {
  const { w, h, ht } = m, n = w * h;
  const normal = new Uint8Array(n * 4);
  const ix = wrap ? mod : (i, k) => clamp(i, 0, k - 1);
  const wide = [0.004, 0.014, 0.045].map((r) => blur(ht, w, h, r * w, wrap));
  const gain = [70, 34, 13];
  for (let y = 0, q = 0; y < h; y++) {
    const u = ix(y - 1, h) * w, d = ix(y + 1, h) * w, o = y * w;
    for (let x = 0; x < w; x++, q++) {
      const l = x ? x - 1 : wrap ? w - 1 : 0, r = x < w - 1 ? x + 1 : wrap ? 0 : x;
      const nx = (ht[o + l] - ht[o + r]) * w * 0.5, ny = (ht[d + x] - ht[u + x]) * w * 0.5;
      const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      let occ = 0;
      for (let j = 0; j < 3; j++) occ += Math.max(0, wide[j][q] - ht[q]) * gain[j];
      const p = q * 4;
      normal[p] = 127.5 + nx * k; normal[p + 1] = 127.5 + ny * k;
      normal[p + 2] = 255 * Math.exp(-occ); normal[p + 3] = clamp(m.metal[q]) * 255;
    }
  }
  return { normal, wide: wide[2] };
}
