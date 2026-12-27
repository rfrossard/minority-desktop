// Duas camadas em WebGL: a câmera vista por vidro fosco, atrás dos painéis,
// e o raio-x sobre a mão real, na frente deles.
import { BONES, buildBones } from './skeleton.js'
import { toScreen } from './lens.js'

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`

const COMMON = `#version 300 es
precision highp float;
uniform sampler2D cam; uniform vec2 res; uniform vec4 zone; uniform float time, hasCam;
out vec4 o;
vec2 camUv(vec2 px){ vec2 k = px / res; vec2 q = mix(zone.xy, zone.zw, k); return vec2(1. - q.x, q.y); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
`

const BACK = `${COMMON}
uniform float armed;
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 k = px / res; vec2 uv = camUv(px);
  vec3 c = vec3(0.);
  // Vidro fosco: amostras largas nos níveis pequenos da imagem.
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996; float r = sqrt((float(i) + .5) / 12.) * .045;
    c += textureLod(cam, uv + vec2(cos(a), sin(a)) * r, 4.).rgb;
  }
  // A pessoa aparece como reflexo no vidro: reconhecível, sem competir com os painéis.
  vec3 near = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996; float r = sqrt((float(i) + .5) / 8.) * .006;
    near += textureLod(cam, uv + vec2(cos(a), sin(a) * 1.7) * r, 1.6).rgb;
  }
  const vec3 LUM = vec3(.3, .55, .15);
  float frost = dot(c / 12., LUM), seen = dot(near / 8., LUM);
  float l = clamp(mix(frost, seen, .62) + (seen - frost) * .45, 0., 1.);
  float dim = mix(.16 + .1 * sin(k.x * 3. + time * .08) * sin(k.y * 2. + 1.), l, hasCam);
  // Comprime claros e escuros: funciona com janela atrás ou quarto escuro.
  dim = dim / (dim + .55);
  vec3 g = mix(vec3(.016, .062, .092), vec3(.42, .68, .78), dim * .85);
  // Luz de vidro branco por trás da parede, mais clara nas bordas de baixo.
  g += vec3(.07, .17, .22) * smoothstep(.6, 0., abs(k.y - .55)) * (1. - .6 * abs(k.x - .5)) * (.5 + .5 * armed);
  float shaft = smoothstep(.35, 0., abs(k.x - .5 - (k.y - .2) * .22 + .1 * sin(time * .05)));
  g += vec3(.09, .16, .19) * shaft * (1. - k.y) * (.5 + .5 * armed);
  g *= 1. - .55 * dot(k - .5, k - .5) * 2.;
  g *= mix(.62, .8, armed);
  o = vec4(g + (hash(px + fract(time)) - .5) * .022, 1.);
}`

const HAND = `${COMMON}
#define N ${BONES}
uniform vec4 seg[N]; uniform vec4 par[N]; // par: raio, afinamento, carne, destaque
uniform float size, reveal, power, hot, dpr, scanning; uniform vec2 wrist, axis;
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  float flesh = 1e5, bone = 0., heat = 0., shade = 0.;
  for (int i = 0; i < N; i++) {
    vec2 a = seg[i].xy, ba = seg[i].zw - a, pa = px - a;
    float L2 = max(dot(ba, ba), 1.); float t = clamp(dot(pa, ba) / L2, 0., 1.);
    float d = length(pa - ba * t);
    flesh = smin(flesh, d - par[i].z, size * .09);
    float e = abs(2. * t - 1.);
    float R = par[i].x * mix(1., par[i].y, t) * mix(.58, 1., smoothstep(.35, 1., e));
    // Ossos do carpo são irregulares, não discos.
    if (i >= 19 && i < 27) R *= 1. + .13 * sin(atan(pa.y, pa.x) * 3. + float(i) * 1.9);
    if (d < R + 1.5) {
      // Espessura atravessada pelo raio: tubo de osso denso com miolo leve.
      float q = clamp(d / R, 0., 1.);
      float outer = sqrt(1. - q * q);
      float ri = mix(.66, .86, smoothstep(.5, 1., e)); float qi = clamp(q / ri, 0., 1.);
      float core = sqrt(1. - qi * qi) * ri;
      float side = dot(pa, vec2(-ba.y, ba.x)) / sqrt(L2);
      float grain = noise(vec2(t * sqrt(L2), side * 1.7) * 26. / size + float(i) * 7.);
      float th = outer - core * mix(.8, .42 + .3 * grain, smoothstep(.45, .95, e));
      float fade = i >= N - 2 ? 1. - smoothstep(.25, .95, t) : 1.;
      th *= smoothstep(R + 1., R - 1., d) * fade;
      bone += th; heat += th * par[i].w;
      shade = max(shade, smoothstep(R + 1., R - 1., d) * fade);
    }
  }
  float along = dot(px - wrist, axis) / size;             // 0 no pulso, 2 na ponta dos dedos
  float arm = smoothstep(-1., -.3, along);
  float inside = smoothstep(1.2 * dpr, -1.2 * dpr, flesh) * arm;
  float deep = clamp(-flesh / (size * .13), 0., 1.);
  float rim = exp(-abs(flesh) / (2.2 * dpr)) * arm;
  float front = mix(-1.2, 2.4, reveal);
  float lit = smoothstep(front + .04, front - .04, along) * power;
  float scan = exp(-abs(along - front) * 22.) * scanning;
  // Discreto: a mão real continua visível, com os ossos como uma sombra de luz por dentro.
  float b = 1. - exp(-bone * 1.5);
  vec3 col = mix(vec3(.5, .82, .94), vec3(1., .78, .5), clamp(heat * 1.4, 0., 1.) * hot);
  lit *= smoothstep(-.75, .15, along);                        // o antebraço some primeiro
  float core = b * lit * .13;
  vec3 light = col * (core + rim * .05 * lit + scan * (inside * .28 + rim * .4)) + col * sqrt(deep) * inside * .035 * lit;
  o = vec4(light, core * .35 + shade * inside * .05 * lit);
}`

class Layer {
  constructor(canvas, frag, alpha) {
    this.canvas = canvas
    const gl = (this.gl = canvas.getContext('webgl2', { alpha, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }))
    if (!gl) throw new Error('WebGL 2 indisponível')
    const prog = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    const names = new Map()
    this.u = (n) => names.get(n) ?? (names.set(n, gl.getUniformLocation(prog, n)), names.get(n))
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 52, 58, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    this.hasCam = 0
  }
  image(source, mips) {
    const { gl } = this
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
    this.hasCam = 1
  }
  begin(scale, zone, time) {
    const { gl, canvas, u } = this
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    gl.uniform2f(u('res'), w, h)
    gl.uniform4f(u('zone'), zone.x0, zone.y0, zone.x1, zone.y1)
    gl.uniform1f(u('time'), (time / 1000) % 1000)
    gl.uniform1f(u('hasCam'), this.hasCam)
  }
}

export class XRay {
  constructor(back, front) {
    this.back = new Layer(back, BACK, false)
    this.front = new Layer(front, HAND, true)
    this.armed = 0
    this.show = new Map()
    this.quality = 1
    this.power = 1 // sobe durante o ritual
  }

  /** Recebe o mesmo quadro que gerou os pontos: o osso não atrasa em relação à mão. */
  frame(bitmap) {
    this.back.image(bitmap, true)
    this.front.image(bitmap, false)
  }

  draw(view, zone, time, dt) {
    this.armed += ((view.armed ? 1 : 0) - this.armed) * Math.min(1, dt * 5)
    const { gl, u } = this.back
    this.back.begin(0.5, zone, time)
    gl.uniform1f(u('armed'), this.armed)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.#hands(view, zone, time, dt)
  }

  #hands(view, zone, time, dt) {
    const { gl, u } = this.front
    const scale = Math.min(devicePixelRatio, 1.5) * this.quality
    this.front.begin(scale, zone, time)
    const { width: w, height: h } = gl.canvas
    gl.disable(gl.SCISSOR_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.SCISSOR_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    for (const id of this.show.keys()) if (!view.hands.some((x) => x.id === id)) this.show.delete(id)
    for (const hand of view.hands) {
      const st = this.show.get(hand.id) ?? { reveal: 0, hot: 0 }
      this.show.set(hand.id, st)
      const to = hand.active ? 1 : hand.arming
      st.reveal += (to - st.reveal) * Math.min(1, dt * (hand.active ? 9 : 14))
      st.hot += ((hand.pinching ? 1 : 0) - st.hot) * Math.min(1, dt * 18)

      const pts = hand.landmarks.map((p) => toScreen(p, zone, w, h))
      const { bones, size } = buildBones(pts)
      const seg = new Float32Array(BONES * 4), par = new Float32Array(BONES * 4)
      let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]
      bones.forEach((b, i) => {
        seg.set([...b.a, ...b.b], i * 4)
        par.set([b.r, b.taper, b.flesh, b.hot], i * 4)
        x0 = Math.min(x0, b.a[0], b.b[0]); x1 = Math.max(x1, b.a[0], b.b[0])
        y0 = Math.min(y0, b.a[1], b.b[1]); y1 = Math.max(y1, b.a[1], b.b[1])
      })
      const m = size * 0.5
      const sx = Math.max(0, Math.floor(x0 - m)), sw = Math.min(w, x1 + m) - sx
      const sy = Math.max(0, Math.floor(h - y1 - m)), sh = Math.min(h, h - y0 + m) - sy
      if (sw <= 0 || sh <= 0) continue
      gl.scissor(sx, sy, Math.ceil(sw), Math.ceil(sh))
      const ax = [pts[9][0] - pts[0][0], pts[9][1] - pts[0][1]], al = Math.hypot(...ax) || 1
      gl.uniform4fv(u('seg'), seg)
      gl.uniform4fv(u('par'), par)
      gl.uniform1f(u('size'), size)
      gl.uniform1f(u('dpr'), scale)
      gl.uniform2f(u('wrist'), ...pts[0])
      gl.uniform2f(u('axis'), ax[0] / al, ax[1] / al)
      gl.uniform1f(u('reveal'), st.reveal > 0.985 ? 1 : st.reveal)
      gl.uniform1f(u('power'), hand.power ?? this.power)
      gl.uniform1f(u('scanning'), st.reveal > 0.02 && st.reveal < 0.985 ? 1 : 0)
      gl.uniform1f(u('hot'), st.hot)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}
