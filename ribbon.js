/* Ribbon glow background — TEST.
   Original WebGL2 shader written for GROKBOT in the spirit of the reference: many thin layers,
   each warped by two sines and folded through a sheared rotation, each adding an
   inverse-square glow; the pointer twists the field near it and drags it as it moves.
   Rendered at half resolution, tonemapped, vignetted and dithered against banding.
   Off switch: add ?bg=classic to the URL, or set RIBBON.on = false below. */
(() => {
  const RIBBON = {
    on: !/[?&]bg=classic\b/.test(location.search),
    opacity: 0.5,
    layers: 64,
    size: 1.0,          // zoom of the field
    angle: -180,        // degrees
    hover: 0,           // pointer reaction off
    reach: 240,         // px
    speed: 0.5,         // 0 freezes
    color1: '#2FD3F2',
    color2: '#7B61FF',
  };
  if (!RIBBON.on) return;

  const cvs = document.createElement('canvas');
  cvs.className = 'ribbon';
  const gl = cvs.getContext('webgl2', { premultipliedAlpha: false, antialias: false, alpha: false });
  if (!gl) return;                              // no WebGL2: the classic glow stays
  document.querySelector('.bg').prepend(cvs);
  document.body.classList.add('bg-ribbon');
  cvs.style.opacity = RIBBON.opacity;

  const VS = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
  const FS = `#version 300 es
  precision highp float;
  out vec4 o;
  uniform vec2 R; uniform float T; uniform vec2 M; uniform vec2 V; uniform float Pr;
  uniform float Sz, Ang, Hov, Reach; uniform vec3 C1, C2; uniform int N;
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  float ign(vec2 f){ return fract(52.9829189*fract(dot(f,vec2(.06711056,.00583715)))); }
  void main(){
    vec2 f = gl_FragCoord.xy;
    vec2 uv = (f - .5*R) / R.y;
    // pointer: twist the plane around it, and drag it along with its velocity
    vec2 m = (M - .5*R) / R.y;
    float rr = Reach / R.y * 2.;
    float infl = Pr * exp(-dot(uv-m,uv-m) / (rr*rr));
    uv = m + rot(infl * Hov * 1.4) * (uv - m);
    uv -= V * infl * .08;
    uv = rot(radians(Ang)) * uv / Sz;
    float t = T;
    vec3 col = vec3(0.);
    for (int i = 0; i < 128; i++) {
      if (i >= N) break;
      float k = float(i) / float(N);
      vec2 q = uv;
      // two sines warp the plane
      q.y += .30*sin(q.x*1.9 + t*.55 + k*3.1416) + .12*sin(q.x*3.7 - t*.38 + k*7.0);
      // fold: a sheared rotation that drifts with the layer
      q = rot(.35*sin(t*.11 + k*3.1) + k*.5) * q;
      q.x += q.y * .45 * sin(t*.07 + k*2.0);
      float d = q.y - (k - .5) * .55;
      float g = 7e-4 / (d*d + 7e-4);          // inverse-square glow
      g *= exp(-q.x*q.x*.55);                       // ribbons fade softly at their ends (no straight cut)
      float w = pow(sin(3.14159 * k), 1.6);         // outer layers fade: the sheet has no hard edge
      col += mix(C1, C2, k) * g * w;
    }
    col *= 6.0 / float(N);
    col = aces(col);
    col = pow(col, vec3(.92, .95, .9));             // per-channel gamma
    float vg = mix(.55, 1., smoothstep(1.4, .2, length((f - .5*R) / R.y)));
    col *= vg;
    col += (ign(f) - .5) / 255.;                    // dither against banding
    o = vec4(col, 1.);
  }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; };
  let pr;
  try {
    pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw gl.getProgramInfoLog(pr);
  } catch (e) { console.warn('ribbon shader', e); cvs.remove(); document.body.classList.remove('bg-ribbon'); return; }
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n);
  const u = { R: U('R'), T: U('T'), M: U('M'), V: U('V'), Pr: U('Pr'), Sz: U('Sz'), Ang: U('Ang'), Hov: U('Hov'), Reach: U('Reach'), C1: U('C1'), C2: U('C2'), N: U('N') };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(u.C1, rgb(RIBBON.color1)); gl.uniform3fv(u.C2, rgb(RIBBON.color2));
  gl.uniform1f(u.Sz, RIBBON.size); gl.uniform1f(u.Ang, RIBBON.angle); gl.uniform1f(u.Hov, RIBBON.hover); gl.uniform1i(u.N, RIBBON.layers);

  const SCALE = 0.5;                                // half resolution, the browser upsamples
  let W = 0, H = 0;
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2) * SCALE;
    W = Math.max(1, Math.round(innerWidth * d)); H = Math.max(1, Math.round(innerHeight * d));
    cvs.width = W; cvs.height = H; gl.viewport(0, 0, W, H);
    gl.uniform2f(u.R, W, H); gl.uniform1f(u.Reach, RIBBON.reach * d);
  }
  size(); addEventListener('resize', size);

  // pointer on window, so it still reacts with content layered above
  const ptr = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, sx: 0, sy: 0, on: 0, pres: 0, lx: 0, ly: 0 };

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = 0, last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!document.hidden) {
      t += dt * RIBBON.speed * (still ? 0 : 1);
      ptr.pres += ((ptr.on ? 1 : 0) - ptr.pres) * Math.min(1, dt * 3);       // presence eases in and out
      const vx = (ptr.x - ptr.lx) / Math.max(dt, 1e-3), vy = (ptr.y - ptr.ly) / Math.max(dt, 1e-3);
      ptr.lx = ptr.x; ptr.ly = ptr.y;
      ptr.sx += (vx - ptr.sx) * Math.min(1, dt * 4); ptr.sy += (vy - ptr.sy) * Math.min(1, dt * 4);   // smoothed velocity
      const d = W / innerWidth;
      gl.uniform1f(u.T, t);
      gl.uniform2f(u.M, ptr.x * d, (innerHeight - ptr.y) * d);
      gl.uniform2f(u.V, ptr.sx / innerHeight, -ptr.sy / innerHeight);
      gl.uniform1f(u.Pr, ptr.pres);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.RIBBON = RIBBON;
})();
