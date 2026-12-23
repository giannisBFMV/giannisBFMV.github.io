// one shared clock: scenes draw only while on screen; paused or reduced motion still follows scroll and mode changes
const MO = {
  still: matchMedia('(prefers-reduced-motion: reduce)').matches,
  t: 0,
  y: scrollY,
  mx: 0,
  my: 0,
  px: 0,
  py: 0,
  touched: false,
  S: [],
  q: 1,
};
MO.clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
MO.ease = (v) => {
  v = MO.clamp(v);
  return v * v * (3 - 2 * v);
};
MO.add = (el, draw) => {
  const s = { draw, on: true, dirty: true };
  new IntersectionObserver(
    (e) => {
      s.on = e[e.length - 1].isIntersecting;
      s.dirty = true;
    },
    { rootMargin: '80px' },
  ).observe(el);
  MO.S.push(s);
};
MO.wake = () => MO.S.forEach((s) => (s.dirty = true));
{
  let last = 0,
    slow = 16;
  const root = document.documentElement;
  const tick = (n) => {
    const raw = n - last,
      dt = Math.min(0.05, raw / 1000 || 0);
    last = n;
    // slow graphics card: draw fewer pixels rather than fewer frames
    if (!MO.still && raw < 250 && n > 4000) {
      slow += (raw - slow) * 0.04;
      if (slow > 27 && MO.q > 0.5) {
        MO.q -= 0.25;
        slow = 16;
      }
    }
    if (!MO.still) MO.t += dt;
    const k = MO.still ? 1 : 1 - Math.exp(-dt * 9),
      d = scrollY - MO.y;
    MO.y += Math.abs(d) < 0.3 ? d : d * k;
    if (Math.abs(d) >= 0.3) MO.wake();
    MO.px += (MO.mx - MO.px) * (1 - Math.exp(-dt * 4));
    MO.py += (MO.my - MO.py) * (1 - Math.exp(-dt * 4));
    for (const s of MO.S)
      if (s.on && (!MO.still || s.dirty)) {
        s.dirty = false;
        s.draw(MO.t, MO.y);
      }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  addEventListener('scroll', MO.wake, { passive: true });
  addEventListener('resize', MO.wake);
  addEventListener(
    'pointermove',
    (e) => {
      if (MO.still || e.pointerType == 'touch') return;
      MO.touched = true;
      MO.mx = (e.clientX / innerWidth) * 2 - 1;
      MO.my = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );
  new MutationObserver(MO.wake).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  const B = document.querySelectorAll('[data-pause]'),
    lab = () => {
      root.classList.toggle('still', MO.still);
      B.forEach((b) => (b.textContent = MO.still ? 'Play motion' : 'Pause motion'));
    };
  B.forEach((b) =>
    b.addEventListener('click', () => {
      MO.still = !MO.still;
      lab();
      MO.wake();
    }),
  );
  lab();
}
// small WebGL helpers
MO.gl = (c, o) => {
  const g = c.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, ...o });
  const off = () => document.documentElement.classList.add('nogl');
  if (!g) off();
  c.addEventListener('webglcontextlost', off);
  return g;
};
MO.prog = (g, v, f) => {
  const p = g.createProgram();
  for (const [t, s] of [
    [g.VERTEX_SHADER, v],
    [g.FRAGMENT_SHADER, f],
  ]) {
    const h = g.createShader(t);
    g.shaderSource(h, '#version 300 es\nprecision highp float;' + s);
    g.compileShader(h);
    if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(h));
    g.attachShader(p, h);
  }
  g.linkProgram(p);
  const u = {};
  for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i--; ) {
    const n = g.getActiveUniform(p, i).name;
    u[n] = g.getUniformLocation(p, n);
  }
  return { p, u };
};
MO.fit = (g, c) => {
  const d = Math.min(devicePixelRatio || 1, 1.75) * MO.q,
    w = Math.round(c.clientWidth * d),
    h = Math.round(c.clientHeight * d);
  if (c.width != w || c.height != h) {
    c.width = w;
    c.height = h;
  }
  return w / Math.max(1, h);
};
MO.mul = (a, b) => {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k];
  return o;
};
MO.persp = (f, a, n, z) => {
  const t = 1 / Math.tan(f / 2);
  return new Float32Array([
    t / a,
    0,
    0,
    0,
    0,
    t,
    0,
    0,
    0,
    0,
    (z + n) / (n - z),
    -1,
    0,
    0,
    (2 * z * n) / (n - z),
    0,
  ]);
};
MO.ortho = (s, n, f) =>
  new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
MO.look = (e, c) => {
  const N = (v) => {
      const l = Math.hypot(...v);
      return v.map((x) => x / l);
    },
    X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    z = N(e.map((v, i) => v - c[i])),
    x = N(X([0, 1, 0], z)),
    y = X(z, x);
  return new Float32Array([
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -D(x, e),
    -D(y, e),
    -D(z, e),
    1,
  ]);
};

// 320 blocks, four structures: a field, content stacks, a page layout, a chart. Scroll position decides the mix.
{
  const c = document.querySelector('#blocks'),
    lost = c.dataset.scene == '404',
    g = MO.gl(c),
    N = 320,
    H = (i) => {
      const s = Math.sin(i * 127.1 + 3.7) * 43758.5453;
      return s - Math.floor(s);
    };
  const FOUR = ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
    ZERO = ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'];
  // each structure places block i: centre x y z, size x y z, tone
  const F = [
    (i, t, o) => {
      const x = i % 20,
        z = (i / 20) | 0,
        X = (x - 9.5) * 0.56,
        Z = (z - 7.5) * 0.56,
        r = Math.hypot(X - 1.2 - MO.px * 2.6, Z + 0.3 - MO.py * 2),
        w = 0.5 + 0.5 * Math.sin(x * 0.42 + t * 0.55) * Math.cos(z * 0.5 - t * 0.4),
        h = 0.14 + 1.5 * w * w + 1.5 * Math.exp(-r * r * 0.5);
      o[0] = X;
      o[1] = h / 2;
      o[2] = Z;
      o[3] = 0.5;
      o[4] = h;
      o[5] = 0.5;
      o[6] = MO.clamp(h / 2.3);
    },
    (i, t, o) => {
      const L = (i / 12) | 0,
        q = i % 12,
        st = L < 11 ? 0 : L < 19 ? 1 : 2,
        l = st == 0 ? L : st == 1 ? L - 11 : L - 19,
        on = L < 26;
      const phase = (t * 0.32 + st * 0.37) % 1,
        top = [10, 7, 6][st],
        sel = (Math.floor(t * 0.32 + st * 0.37) * 3) % (top + 1) == l,
        sl = sel ? Math.sin(Math.PI * phase) ** 2 * 1 : 0;
      o[0] = (st - 1) * 2.35 + ((q % 4) - 1.5) * 0.46;
      o[1] = 0.13 + l * 0.31;
      o[2] = (((q / 4) | 0) - 1) * 0.62 + sl;
      o[3] = on ? 0.46 : 0;
      o[4] = on ? 0.19 : 0;
      o[5] = on ? 0.62 : 0;
      o[6] = sel ? 0.45 + sl * 0.55 : 0.16 + 0.34 * (l / 10);
    },
    (i, t, o) => {
      const x = i % 20,
        y = (i / 20) | 0;
      let d = 0,
        k = 0,
        id = -1;
      if (y == 0) {
        if (x < 4 || x > 13) {
          d = 0.16;
          k = 0.5;
          id = 0;
        }
      } else if (y > 1 && y < 8) {
        if (x < 11) {
          d = 0.42;
          k = 0.72;
          id = 1;
        } else if (x > 11) {
          d = 0.24;
          k = 0.3;
          id = 2;
        }
      } else if (y > 8 && y < 14) {
        if (x % 7 != 6) {
          d = 0.28;
          k = 0.42;
          id = 3 + ((x / 7) | 0);
        }
      } else if (y == 15) {
        d = 0.12;
        k = 0.2;
        id = 6;
      }
      const a = id < 0 ? 0 : Math.max(0, Math.cos(t * 0.75 - id * 0.9)) ** 6;
      d += a * 0.38;
      const s = id < 0 ? 0 : 0.3;
      o[0] = (x - 9.5) * 0.3;
      o[1] = 4.75 - y * 0.3;
      o[2] = d / 2;
      o[3] = s;
      o[4] = s;
      o[5] = id < 0 ? 0 : d;
      o[6] = MO.clamp(k + a * 0.5);
    },
    (i, t, o) => {
      const x = i % 20,
        y = (i / 20) | 0,
        h = 2.2 + x * 0.5 + 2.2 * Math.sin(x * 0.9 + 1) + 1.1 * Math.sin(t * 0.6 + x * 0.7),
        f = MO.clamp(h - y);
      o[0] = (x - 9.5) * 0.34;
      o[1] = 0.02 + (y + f / 2) * 0.29;
      o[2] = 0;
      o[3] = f ? 0.27 : 0;
      o[4] = 0.27 * f;
      o[5] = f ? 0.75 : 0;
      o[6] = 0.12 + 0.88 * MO.clamp(y / 13);
    },
    // the 404 page: the field again, with the digits raised
    (i, t, o) => {
      const x = i % 20,
        z = (i / 20) | 0,
        d = [FOUR, ZERO, FOUR][((x - 1) / 6) | 0],
        on = x > 0 && x < 18 && z > 3 && z < 11 && d[z - 4][(x - 1) % 6] == '#',
        h = on
          ? 1.05 + 0.16 * Math.sin(x * 0.6 + z * 0.4 - t * 1.3)
          : 0.13 + 0.05 * Math.sin(x * 0.5 + t * 0.8) * Math.cos(z * 0.6);
      o[0] = (x - 9) * 0.56;
      o[1] = h / 2;
      o[2] = (z - 7) * 0.56;
      o[3] = 0.5;
      o[4] = h;
      o[5] = 0.5;
      o[6] = on ? 0.72 : 0.04;
    },
  ];
  // camera for each structure: eye, target, distance
  const C = [
    [[5.2, 6.6, 8.6], [0, 0.5, 0], 1.36],
    [[4.6, 4.3, 7.8], [0, 1.45, 0], 1],
    [[-3.4, 3.4, 8.2], [0, 2.5, 0], 1],
    [[3.4, 3, 9], [0, 1.9, 0], 1],
    [[0, 8.4, 6.6], [0, 0, 0.1], 1],
  ];
  if (g) {
    const sh = `in vec3 a,b;in vec3 o,s;in float k;uniform mat4 M,D;`;
    const P = MO.prog(
      g,
      sh +
        `out vec3 n,q,l,z;out float t;out vec4 d;void main(){q=a*s+o;n=b;l=a;z=s;t=k;d=D*vec4(q+b*.02,1.);gl_Position=M*vec4(q,1.);}`,
      `
in vec3 n,q,l,z;in float t;in vec4 d;uniform highp sampler2DShadow Z;uniform vec3 E,B;uniform float L,G;out vec4 o;
void main(){vec3 N=normalize(n),V=normalize(E-q),K=normalize(vec3(-.55,.95,.5));
 vec3 c=d.xyz*.5+.5;float s=0.;for(int i=0;i<16;i++){vec2 e=(vec2(i%4,i/4)-1.5)*1.3/1536.;s+=texture(Z,vec3(c.xy+e,c.z-.0016));}s/=16.;
 if(G>.5){float r=length(q.xz);vec3 f=mix(B,mix(B*1.55,vec3(1.),L*.9),exp(-r*r*.03));f*=mix(mix(.45,.8,L),1.,s);o=vec4(mix(B,f,1.-smoothstep(5.,10.,r)),1.);return;}
 vec3 lo=mix(vec3(.17,.13,.25),vec3(.80,.76,.88),L),md=vec3(.494,.341,.761),hi=mix(vec3(.80,.70,1.),vec3(.36,.22,.62),L);
 vec3 k=t<.55?mix(lo,md,smoothstep(0.,.55,t)):mix(md,hi,smoothstep(.6,1.05,t));
 float df=max(dot(N,K),0.)*s;vec3 e=(.5-abs(l))*z;float w=.011;float ed=0.;
 vec3 an=abs(N);if(an.x<.5)ed=max(ed,1.-smoothstep(0.,w,e.x));if(an.y<.5)ed=max(ed,1.-smoothstep(0.,w,e.y));if(an.z<.5)ed=max(ed,1.-smoothstep(0.,w,e.z));
 vec3 r=reflect(-V,N);float sp=pow(max(dot(r,K),0.),26.)*s;
 k=k*(mix(.36,.55,L)+.08*N.y+df*mix(.95,.6,L))+sp*.22+ed*.07;k*=mix(.72,1.,smoothstep(-.1,.7,q.y+N.y));o=vec4(k,1.);}`,
    );
    const Q = MO.prog(
      g,
      sh + 'void main(){gl_Position=M*vec4(a*s+o,1.);}',
      'out vec4 o;void main(){o=vec4(1.);}',
    );
    const v = [];
    for (const [n, x, y] of [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [-1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
      ],
      [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
      ],
      [
        [0, 0, -1],
        [0, 1, 0],
        [1, 0, 0],
      ],
    ])
      for (const [p, q] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ])
        v.push(...n.map((m, i) => (m + x[i] * p + y[i] * q) / 2), ...n);
    const vb = g.createBuffer(),
      ib = g.createBuffer(),
      D = new Float32Array((N + 1) * 7),
      vao = (pr) => {
        const A = g.createVertexArray();
        g.bindVertexArray(A);
        const at = (n, z, st, of, dv) => {
          const l = g.getAttribLocation(pr.p, n);
          if (l < 0) return;
          g.enableVertexAttribArray(l);
          g.vertexAttribPointer(l, z, g.FLOAT, false, st, of);
          g.vertexAttribDivisor(l, dv);
        };
        g.bindBuffer(g.ARRAY_BUFFER, vb);
        at('a', 3, 24, 0, 0);
        at('b', 3, 24, 12, 0);
        g.bindBuffer(g.ARRAY_BUFFER, ib);
        at('o', 3, 28, 0, 1);
        at('s', 3, 28, 12, 1);
        at('k', 1, 28, 24, 1);
        return A;
      };
    g.bindBuffer(g.ARRAY_BUFFER, vb);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, ib);
    g.bufferData(g.ARRAY_BUFFER, D.byteLength, g.DYNAMIC_DRAW);
    const va = vao(P),
      vq = vao(Q),
      tx = g.createTexture(),
      fb = g.createFramebuffer();
    g.bindTexture(g.TEXTURE_2D, tx);
    g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, 1536, 1536);
    for (const [k, w] of [
      [g.TEXTURE_MIN_FILTER, g.LINEAR],
      [g.TEXTURE_MAG_FILTER, g.LINEAR],
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
      [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE],
      [g.TEXTURE_COMPARE_FUNC, g.LEQUAL],
    ])
      g.texParameteri(g.TEXTURE_2D, k, w);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, tx, 0);
    g.drawBuffers([g.NONE]);
    g.enable(g.DEPTH_TEST);
    g.enable(g.CULL_FACE);
    const sun = MO.mul(MO.ortho(7.5, 1, 30), MO.look([-6.6, 11.4, 6], [0, 1, 0])),
      steps = [...document.querySelectorAll('.step')],
      A = new Float32Array(7),
      B = new Float32Array(7),
      born = performance.now(),
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    MO.add(c, (t, y) => {
      const as = MO.fit(g, c),
        phone = innerWidth <= 900,
        lag = scrollY - y;
      let q = 0;
      steps.forEach((s, i) => {
        if (i) {
          const top = s.getBoundingClientRect().top + lag;
          q += MO.clamp((innerHeight * (phone ? 0.95 : 0.85) - top) / (innerHeight * (phone ? 0.4 : 0.75)));
        }
      });
      const f = lost ? 4 : Math.min(2, Math.floor(q)),
        m = lost ? 0 : q - f,
        n = lost ? 4 : f + 1,
        intro = calm ? 1 : MO.clamp((performance.now() - born) / 1900);
      for (let i = 0; i < N; i++) {
        const p = MO.ease(m * 1.55 - H(i) * 0.55);
        F[f](i, t, A);
        if (p > 0) {
          F[n](i, t, B);
          const up = Math.sin(p * Math.PI) * (0.5 + H(i + 9) * 1.1);
          for (let j = 0; j < 7; j++) A[j] += (B[j] - A[j]) * p;
          A[1] += up;
        }
        if (intro < 1) {
          const e = MO.clamp(intro * 1.7 - H(i) * 0.7),
            k = 1 - (1 - e) ** 4;
          A[4] *= k;
          A[1] *= k;
        }
        D.set(A, i * 7);
      }
      D.set([0, -0.05, 0, 40, 0.1, 40, 0], N * 7);
      g.bindBuffer(g.ARRAY_BUFFER, ib);
      g.bufferSubData(g.ARRAY_BUFFER, 0, D);
      g.bindFramebuffer(g.FRAMEBUFFER, fb);
      g.viewport(0, 0, 1536, 1536);
      g.clear(g.DEPTH_BUFFER_BIT);
      g.useProgram(Q.p);
      g.bindVertexArray(vq);
      g.uniformMatrix4fv(Q.u.M, false, sun);
      g.drawArraysInstanced(g.TRIANGLES, 0, 36, N);
      const e = MO.ease(m),
        mix = (a, b) => a.map((v, i) => v + (b[i] - v) * e),
        E = mix(C[f][0], C[n][0]),
        L = mix(C[f][1], C[n][1]),
        far = C[f][2] + (C[n][2] - C[f][2]) * e,
        sway = lost ? 0.18 : 0.9,
        z = lost
          ? Math.max(1.12, 1.95 / as)
          : phone
            ? Math.max(1.02, 1.25 / as)
            : Math.max(1.34, 2.2 / as) * far;
      E[0] = L[0] + (E[0] - L[0]) * z + MO.px * sway;
      E[1] = L[1] + (E[1] - L[1]) * z - MO.py * 0.4;
      E[2] = L[2] + (E[2] - L[2]) * z;
      const M = MO.mul(MO.persp(0.62, as, 0.5, 60), MO.look(E, L));
      if (!phone && !lost) for (let i = 0; i < 4; i++) M[i * 4] += (0.47 + (far - 1) * 0.2) * M[i * 4 + 3];
      const li = document.documentElement.dataset.theme == 'light',
        bg = li ? [246 / 255, 245 / 255, 248 / 255] : [18 / 255, 16 / 255, 22 / 255];
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.viewport(0, 0, c.width, c.height);
      g.clearColor(...bg, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.useProgram(P.p);
      g.bindVertexArray(va);
      g.uniformMatrix4fv(P.u.M, false, M);
      g.uniformMatrix4fv(P.u.D, false, sun);
      g.uniform3fv(P.u.E, E);
      g.uniform3fv(P.u.B, bg);
      g.uniform1f(P.u.L, li ? 1 : 0);
      g.uniform1f(P.u.G, 0);
      g.drawArraysInstanced(g.TRIANGLES, 0, 36, N);
      // floor: same cube, last instance
      g.uniform1f(P.u.G, 1);
      g.bindBuffer(g.ARRAY_BUFFER, ib);
      for (const [n, w, of] of [
        ['o', 3, 0],
        ['s', 3, 12],
        ['k', 1, 24],
      ]) {
        const l = g.getAttribLocation(P.p, n);
        if (l >= 0) g.vertexAttribPointer(l, w, g.FLOAT, false, 28, N * 28 + of);
      }
      g.drawArraysInstanced(g.TRIANGLES, 0, 36, 1);
      for (const [n, w, of] of [
        ['o', 3, 0],
        ['s', 3, 12],
        ['k', 1, 24],
      ]) {
        const l = g.getAttribLocation(P.p, n);
        if (l >= 0) g.vertexAttribPointer(l, w, g.FLOAT, false, 28, of);
      }
    });
  }
}
