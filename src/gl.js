// 平らな 1 枚の板に、焼いた画像から光を計算して描く。3D モデルもカメラもない。
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D uC, uN, uH, uT;     // 色+粗さ / 法線xy+遮蔽+金属 / 高さ+ならした高さ / 透過
uniform vec2 uRes, uCenter, uAspect, uSize, uSun; // uSun: 光源の位置（画面の中心から、短い辺の半分を 1）
uniform float uZoom, uDpr, uTime, uWet, uLevel, uRain, uRelief;
uniform int uMode, uLamp, uTile, uGlow, uSteps;
uniform vec2 uRange;
out vec4 o;
const float PI = 3.14159265;
vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 空と地平の色。金と水たまりはこれを映す
vec3 sky(vec3 d, float rough){
  float up = d.y * .5 + .5, s = mix(.10, .55, rough);
  vec3 c = mix(vec3(.30,.24,.18), vec3(.46,.60,.82), smoothstep(.5 - s, .5 + s, up));
  c += vec3(1.,.86,.66) * smoothstep(.45 + s, 0., abs(d.x * .8 + d.y - .15)) * .75;
  return uLamp == 1 ? c * vec3(.10,.13,.22) : c;
}
float ggx(float nh, float a){ float d = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * d * d); }
// 水面に映る雲。ゆっくり流れる
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float cloud(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .28 + vn(p * 4.3 + 3.) * .17; }
// 雨粒が作る波紋
vec2 ripple(vec2 uv, float t){
  vec2 r = vec2(0.);
  for (int k = 0; k < 3; k++) {
    float fk = float(k); vec2 g = uv * (13. + fk * 5.) + fk * 7.3, id = floor(g), f = fract(g) - .5;
    float h = hash(id + fk), T = t * 1.3 + h * 7., age = fract(T); vec2 c = (vec2(hash(id + floor(T)), hash(id + 9. + floor(T))) - .5) * .5;
    vec2 d = f - c; float l = length(d), w = sin((l - age * .45) * 70.) * smoothstep(.07, 0., abs(l - age * .45)) * (1. - age);
    r += d / max(l, .01) * w;
  }
  return r;
}
// 高さの画像の上を光源へ向かって歩き、途中で遮られるかを見る
float shadow(vec2 uv, float h, vec3 L, float jit, float maxd){
  float s = 1.; vec2 dir = L.xy * vec2(1., -1.) / max(length(L.xy), 1e-4); float slope = L.z / max(length(L.xy), 1e-4);
  float top = uRange.y * uRelief, reach = min((top - h) / max(slope, .02), maxd); if (reach <= 0.) return 1.;
  for (int i = 0; i < 40; i++) {
    if (i >= uSteps) break;
    float k = (float(i) + jit) / float(uSteps); k = k * k * .85 + k * .15; float d = reach * k + 1. / uSize.x;
    vec2 q = uv + dir * d * vec2(1., uSize.x / uSize.y);
    if (uTile == 0 && (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.)) break;
    float over = texture(uH, q).r * uRelief - (h + slope * d);
    s = min(s, 1. - clamp(over / (.0009 + d * .10), 0., 1.));
  }
  return s;
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 ramp(float t){ vec3 a = vec3(.10,.14,.30), b = vec3(.20,.52,.55), c = vec3(.93,.82,.50), d = vec3(1.,.97,.92); return t < .4 ? mix(a, b, t / .4) : t < .75 ? mix(b, c, (t - .4) / .35) : mix(c, d, (t - .75) / .25); }

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 pos = (px - .5 * uRes) / uZoom + uCenter;   // タイル幅を 1 とした平面の座標
  vec2 uv = pos / vec2(1., uAspect.y / uAspect.x);
  vec2 scr = (px - .5 * uRes) / (.5 * min(uRes.x, uRes.y));
  int mode = uMode;
  if (mode == 6) { // 斜めの帯で、材料になる画像を並べて見せる
    float s = px.x / uRes.x + (px.y / uRes.y - .5) * .16, k = floor(s * 6.);
    mode = int(clamp(k, 0., 5.)); mode = mode == 0 ? 1 : mode == 1 ? 2 : mode == 2 ? 3 : mode == 3 ? 4 : mode == 4 ? 5 : 0;
  }
  bool outside = uTile == 0 && (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.);
  if (outside) {
    vec2 q = abs(uv - .5) - .5; float d = length(max(q, 0.) * vec2(1., uAspect.y / uAspect.x));
    vec3 c = uGlow == 1 ? vec3(.030,.030,.034) : vec3(.105,.102,.098); c *= .35 + .65 * smoothstep(0., .05, d); c *= 1. + .05 * (hash(px) - .5);
    o = vec4(pow(c, vec3(1. / 2.2)), 1.); return;
  }
  vec4 C = texture(uC, uv), Nm = texture(uN, uv); vec2 Hh = texture(uH, uv).rg; float T = texture(uT, uv).r;
  vec2 nxy = Nm.xy * 2. - 1.; float ao = Nm.b, metal = Nm.a, rough = max(C.a, .04);
  vec3 N = normalize(vec3(nxy * uRelief, sqrt(max(1. - dot(nxy, nxy), .02))));
  if (mode == 1) { o = vec4(C.rgb, 1.); return; }
  if (mode == 2) { o = vec4(ramp(clamp((Hh.r - uRange.x) / max(uRange.y - uRange.x, 1e-5), 0., 1.)), 1.); return; }
  if (mode == 3) { o = vec4(N * .5 + .5, 1.); return; }
  if (mode == 4) { o = vec4(vec3(C.a), 1.); return; }
  if (mode == 5) { o = vec4(vec3(ao), 1.); return; }

  vec3 alb = lin(C.rgb); float h = Hh.r * uRelief;
  // ぬれ：しみ込んだ水で暗く、つやが出る。低い所には水面ができる
  float porous = (1. - metal) * smoothstep(.25, .8, rough) * step(T, .1);
  alb = mix(alb, alb * alb * 1.15 + alb * .28, uWet * porous * .85); rough = mix(rough, rough * .42, uWet * porous);
  float depth = uLevel - Hh.g, pool = smoothstep(0., .0022, depth) * step(T, .1), damp = smoothstep(-.004, 0., depth) * step(T, .1);
  alb *= mix(1., .62, damp * (1. - pool)); vec2 rp = uRain > .01 ? ripple(pos, uTime) * uRain : vec2(0.);
  if (pool > 0.) { alb = mix(alb, mix(alb * .7, vec3(.030,.027,.020), clamp(depth * 48., 0., .72)), pool); N = normalize(mix(N, vec3(rp * .8 + .012 * vec2(sin(pos.x * 60. + uTime), cos(pos.y * 50. - uTime * .8)), 1.), pool)); rough = mix(rough, .045, pool); ao = mix(ao, 1., pool); metal *= 1. - pool; h = mix(h, uLevel, pool); }

  vec3 L, Lc; float maxd = .3;
  if (uLamp == 1) { // 手元のランプ
    vec2 lp = uSun * .5 * min(uRes.x, uRes.y) / uZoom, me = pos - uCenter; float hgt = .16 * min(uRes.x, uRes.y) / uZoom; vec3 d = vec3((lp - me) * vec2(1., -1.), hgt); float l2 = dot(d, d);
    L = normalize(d); Lc = vec3(1.,.66,.34) * 9.5 * hgt * hgt / (l2 + hgt * hgt * .3) * (1. + .05 * sin(uTime * 9.) * sin(uTime * 5.3)); maxd = sqrt(max(l2 - hgt * hgt, 0.));
  } else { // 太陽：中心から離すほど低くなり、影が伸びて赤くなる
    float r = min(length(uSun), 1.6), el = mix(1.12, .17, smoothstep(0., 1.35, r)); vec2 az = r > 1e-3 ? uSun / length(uSun) : vec2(0.);
    L = vec3(az * vec2(1., -1.) * cos(el), sin(el)); Lc = mix(vec3(1.,.62,.34), vec3(1.,.95,.86), smoothstep(.15, .8, el)) * mix(3.0, 3.6, smoothstep(.2, 1., el));
  }
  if (uGlow == 1) Lc *= .10;
  float nl = max(dot(N, L), 0.), sh = 1.;
  if (nl > 0. && uGlow == 0) sh = shadow(uv, h + .0004, L, .35 + .65 * hash(px), maxd);
  vec3 V = vec3(0., 0., 1.), H = normalize(L + V), R = reflect(-V, N);
  float nh = max(dot(N, H), 0.), a = rough * rough, vh = max(dot(V, H), 0.);
  vec3 F0 = mix(vec3(.04), alb, metal), F = F0 + (1. - F0) * pow(1. - vh, 5.);
  float vis = .25 / max(mix(nl, 1., a * .5) * mix(N.z, 1., a * .5), .06);
  vec3 col = Lc * nl * sh * (alb * (1. - metal) / PI + F * min(ggx(nh, max(a, .012)) * vis, 14.));
  vec3 amb = uLamp == 1 ? vec3(.030,.040,.075) : vec3(.42,.47,.56) * .85; if (uGlow == 1) amb *= .15;
  float up = N.y * .25 + .75; vec3 bounce = alb * (1. - ao) * .35;                // 谷の中の照り返し
  col += amb * (alb + bounce) * (1. - metal) * ao * up;
  float spw = mix(.35, 1., pool), cl = mix(1., smoothstep(.30, .74, cloud(scr * 1.7 + N.xy * 2.6 + uTime * .02)) * 1.9 + .12, pool);
  col += cl * sky(normalize(R + vec3(0., .12, 0.)), rough) * mix(F0, vec3(max(F0.x, .115)), pool) * ao * mix(.5, 1., max(metal, spw)) * (uGlow == 1 ? .15 : 1.) * (1. - .75 * a * (1. - metal));
  if (uGlow == 1) { // 向こうから来る光がガラスの色になる
    vec2 sp = uSun * .5 * min(uRes.x, uRes.y) / uZoom, me = pos - uCenter; float d = length(sp - me);
    vec3 back = mix(vec3(.62,.74,.95), vec3(.92,.90,.86), smoothstep(.6, -.6, uv.y - .5)) * .85 + vec3(1.,.86,.62) * (2.4 * exp(-d * d * 9.) + 7. * exp(-d * d * 90.));
    if (uLamp == 1) back = vec3(.05,.07,.15) + vec3(1.,.55,.22) * (2.6 * exp(-d * d * 14.) + 5. * exp(-d * d * 120.));
    vec3 g = pow(max(C.rgb, 0.), vec3(2.6)); col += g * back * T * T * 1.9 * (1. + N.x * .25 + N.y * .25);
    for (int i = 3; i < 8; i++) { float l = float(i); vec3 b = pow(textureLod(uC, uv, l).rgb, vec3(2.4)) * textureLod(uT, uv, l).r; col += b * back * (.035 + .012 * l) * (1. - T * .55); } // にじみ：縮小画像をぼかし代わりに使う
  }
  if (uRain > .01) { float st = hash(floor(vec2(px.x * .35 / uDpr + px.y * .03, px.y * .012 / uDpr - uTime * 9.))); col += vec3(.55,.62,.7) * smoothstep(.988, 1., st) * .16 * uRain; }
  col *= 1. - .16 * dot(scr, scr) * (uGlow == 1 ? .3 : .45);
  col = pow(aces(col * 1.0), vec3(1. / 2.2)); col += (hash(px + fract(uTime)) - .5) * .012;
  o = vec4(col, 1.);
}`;

export class Stage {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2');
    this.gl = gl; this.canvas = canvas;
    const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = (this.pr = gl.createProgram()), vs = mk(gl.VERTEX_SHADER, VS), fs = mk(gl.FRAGMENT_SHADER, FS);
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.u = new Proxy({}, { get: (c, k) => c[k] ?? (c[k] = gl.getUniformLocation(pr, k)) });
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  }
  /** 育った結果を GPU へ送る */
  upload(r, tile, old) {
    const gl = this.gl, wrap = tile ? gl.REPEAT : gl.CLAMP_TO_EDGE, tex = old || [0, 1, 2, 3].map(() => gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    [[gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, r.color, 1], [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, r.normal, 1], [gl.RG16F, gl.RG, gl.FLOAT, r.height, 0], [gl.R8, gl.RED, gl.UNSIGNED_BYTE, r.trans, 1]].forEach(([f, a, b, d, mip], i) => {
      gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, f, r.w, r.h, 0, a, b, d); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    });
    return tex;
  }
  draw(tex, s, w = this.canvas.width, h = this.canvas.height) {
    const gl = this.gl, u = this.u;
    gl.viewport(0, 0, w, h); // 小さく描くときは左下を使う
    gl.useProgram(this.pr);
    ['uC', 'uN', 'uH', 'uT'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.uniform1i(u[n], i); });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uCenter, ...s.center); gl.uniform2f(u.uAspect, ...s.aspect); gl.uniform2f(u.uSize, ...s.size); gl.uniform2f(u.uSun, ...s.sun); gl.uniform2f(u.uRange, ...s.range);
    for (const k of ['uZoom', 'uDpr', 'uTime', 'uWet', 'uLevel', 'uRain', 'uRelief']) gl.uniform1f(u[k], s[k]);
    for (const k of ['uMode', 'uLamp', 'uTile', 'uGlow', 'uSteps']) gl.uniform1i(u[k], s[k]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
