// 絨毯・天井画で使う図形。距離の式で判定し、点ごとに塗る関数へ渡す。
import { TAU, clamp } from '../core.js';

/** 線分 a→b（太さ ra→rb）の近くの点を回す。f(x, y, e, s) e: 中心 0〜ふち 1、s: 0〜1 */
export function capsule(ax, ay, ra, bx, by, rb, f, grow = 0) {
  const R = Math.max(ra, rb) + grow, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
  for (let y = Math.floor(Math.min(ay, by) - R); y <= Math.ceil(Math.max(ay, by) + R); y++)
    for (let x = Math.floor(Math.min(ax, bx) - R); x <= Math.ceil(Math.max(ax, bx) + R); x++) {
      const s = clamp(((x - ax) * dx + (y - ay) * dy) / L2), r = ra + (rb - ra) * s, d = Math.hypot(x - ax - dx * s, y - ay - dy * s);
      if (d <= r + grow) f(x, y, d / r, s, d - r);
    }
}
export function disc(cx, cy, r, f) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const d = Math.hypot(x - cx, y - cy); if (d <= r) f(x, y, d / r, Math.atan2(y - cy, x - cx));
  }
}
/** 花びら n 枚の輪郭。r の割合を返す */
export const petal = (a, n, deep = 0.3, sharp = 0.6) => 1 - deep + deep * Math.pow(Math.abs(Math.cos((a * n) / 2)), sharp);
export const spiral = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
export { TAU };
