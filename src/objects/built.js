// Objetos construídos ponto a ponto: rede neural, chip, mapa de ideias, computador quântico, agentes, Terra e pagamentos.
import * as THREE from 'three'
import { BLUE, GOLD, ICE, ORANGE, PALE, TAU, Wire, box, circle, clamp, dots, glass, label, load, path, rod, seeded, shape, wire } from './kit.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const group = (...list) => { const g = new THREE.Group(); if (list.length) g.add(...list); return g }
const put = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o }
const move = (points, i, v) => points.geometry.attributes.position.setXYZ(i, v.x, v.y, v.z)
const sent = (points) => (points.geometry.attributes.position.needsUpdate = true)

/** Rede neural: o sinal entra por uma imagem, atravessa as camadas e chega à resposta. */
export function network(u) {
  const rnd = seeded(77), root = new THREE.Group()
  const plan = [[8, 8, 0.4], [6, 6, 0.34], [6, 6, 0.34], [5, 5, 0.3], [4, 4, 0.24], [1, 6, 0.4]], span = 1.12
  const layers = plan.map(([nz, ny, size], i) => {
    const x = (i / (plan.length - 1) - 0.5) * span, g = put(new THREE.Group(), x), nodes = [], cells = []
    for (let a = 0; a < nz; a++) for (let b = 0; b < ny; b++) {
      const z = nz > 1 ? (a / (nz - 1) - 0.5) * size : 0, y = (b / (ny - 1) - 0.5) * size
      nodes.push(V(0, y, z)); const r = 0.36 * (size / Math.max(nz - 1, ny - 1)) * (nz > 1 ? 1 : 0.5)
      cells.push(...path([[0, y - r, z - r], [0, y + r, z - r], [0, y + r, z + r], [0, y - r, z + r], [0, y - r, z - r]]))
    }
    const lights = dots(nodes.flatMap((p) => p.toArray()), u, { tint: i === plan.length - 1 ? GOLD : PALE, size: i ? 10 : 7 }), s = size / 2 + 0.035
    g.add(lights, wire(cells, u, { tint: i ? BLUE : ICE, power: 0.4 }), shape(box(0.012, s * 2, nz > 1 ? s * 2 : 0.08), u, { tint: BLUE, fill: 0.045, rim: 0.12, power: 0.75 }))
    root.add(g)
    return { g, x, nodes, lights, level: nodes.map(() => 0) }
  })
  // Só parte das ligações é desenhada; a força de cada uma é o seu peso.
  const links = layers.slice(1).map((to, i) => {
    const from = layers[i], ends = [], pairs = []
    to.nodes.forEach((q, b) => { const n = Math.min(9, from.nodes.length); for (let k = 0; k < n; k++) { const a = Math.floor(rnd() * from.nodes.length), w = rnd() ** 2.2; pairs.push([a, b, w]); ends.push(from.x, from.nodes[a].y, from.nodes[a].z, 0.08 + w * 0.42, to.x, q.y, q.z, 0.08 + w * 0.42) } })
    const w = new Wire(Float32Array.from(ends), u, { tint: BLUE, width: 0.9, halo: 0.14 }); root.add(w)
    return { w, pairs, from, to }
  })
  const flying = dots(new Array(240 * 3).fill(0), u, { tint: '#fff0d8', size: 6 }), jobs = Array.from({ length: 240 }, (_, i) => { const l = links[i % links.length], p = l.pairs[Math.floor(rnd() * l.pairs.length)]; return { l, p, late: rnd() * 0.5 } })
  root.add(flying); root.position.y = 0.06
  const v = V(), a = V(), b = V()
  let last = -1
  return {
    root, floor: -0.42, ring: 0.5, face: 0.62, high: 0.84,
    names: [{ name: 'Entrada', to: layers[0].g, at: V(0, 0.2, 0), heat: [layers[0].g] }, { name: 'Pesos', to: layers[1].g, at: V(span / 10, 0.08, 0), heat: links.slice(0, 2).map((l) => l.w) }, { name: 'Camadas ocultas', to: layers[2].g, at: V(0, 0, 0), heat: layers.slice(1, 5).map((l) => l.g) }, { name: 'Ativação', to: layers[3].g, at: V(0, -0.075, 0), heat: [flying] }, { name: 'Resposta', to: layers[5].g, at: V(0, -0.2, 0), heat: [layers[5].g] }],
    tick({ t, split }) {
      const beat = (t / 3600) % 1, front = beat * (layers.length + 0.6) - 0.4, turn = Math.floor(t / 3600)
      if (turn !== last) { last = turn; const r = seeded(turn * 97 + 13); layers.forEach((l) => { l.goal = l.nodes.map(() => r() ** 2) }); layers[5].goal = layers[5].goal.map((_, i) => (i === turn % 6 ? 1 : 0.05)) }
      layers.forEach((l, i) => {
        l.g.position.x = l.x * (1 + split * 0.4)
        const lit = clamp((front - i) * 3 + 0.5), s = l.lights.geometry.attributes.s
        for (let k = 0; k < l.nodes.length; k++) s.setX(k, 0.35 + 1.1 * lit * l.goal[k])
        s.needsUpdate = true
      })
      links.forEach(({ w, pairs, from, to }, i) => {
        const e = w.buffer.array, glow = Math.exp(-(((front - i - 0.5) / 0.5) ** 2))
        pairs.forEach(([p, , k], n) => { e[n * 8] = from.g.position.x; e[n * 8 + 4] = to.g.position.x; e[n * 8 + 3] = e[n * 8 + 7] = 0.07 + k * 0.3 + glow * k * from.goal[p] * 1.2 })
        w.refresh()
      })
      jobs.forEach(({ l, p, late }, i) => {
        const n = links.indexOf(l), k = clamp((front - n) * 1.4 - late); a.copy(l.from.nodes[p[0]]).setX(l.from.g.position.x); b.copy(l.to.nodes[p[1]]).setX(l.to.g.position.x)
        move(flying, i, v.lerpVectors(a, b, k)); flying.geometry.attributes.s.setX(i, k > 0 && k < 1 ? 1 : 0)
      })
      sent(flying); flying.geometry.attributes.s.needsUpdate = true
    },
  }
}

/** Trilhas de circuito: andam em linha reta e dobram a 45 graus. */
function traces(rnd, n, w, d, y, step) {
  const p = []
  for (let i = 0; i < n; i++) {
    let x = (rnd() - 0.5) * w, z = (rnd() - 0.5) * d, a = Math.floor(rnd() * 4) * 2
    for (let k = 0; k < 5; k++) {
      const l = step * (1 + Math.floor(rnd() * 5)), dx = Math.round(Math.cos((a * TAU) / 8) * 1.4) * l, dz = Math.round(Math.sin((a * TAU) / 8) * 1.4) * l
      if (Math.abs(x + dx) > w / 2 || Math.abs(z + dz) > d / 2) break
      p.push(x, y, z, x + dx, y, z + dz); x += dx; z += dz; a += rnd() < 0.5 ? 1 : -1
    }
  }
  return p
}
/** Chip de IA: abre em camadas, da tampa aos contatos. */
export function chip(u) {
  const rnd = seeded(9), root = new THREE.Group(), stack = []
  const layer = (y, up, ...m) => { const g = put(group(...m), 0, y); root.add(g); stack.push({ g, y, up }); return g }
  const balls = [], pads = []
  for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { const x = ((i + 0.5) / 26 - 0.5) * 0.92, z = ((j + 0.5) / 26 - 0.5) * 0.92; balls.push(x, 0, z); pads.push(...circle(0.011, 0, 6).map((v, k) => v + (k % 3 === 0 ? x : k % 3 === 2 ? z : 0))) }
  const contacts = layer(-0.075, -0.3, dots(balls, u, { tint: GOLD, size: 5 }), wire(pads, u, { tint: GOLD, power: 0.3, every: 3 }))
  const small = []
  for (let i = 0; i < 56; i++) { const s = i % 4, k = ((Math.floor(i / 4) + 0.5) / 14 - 0.5) * 0.86, e = 0.44; const b = box(s < 2 ? 0.022 : 0.036, 0.016, s < 2 ? 0.036 : 0.022, s < 2 ? (s ? e : -e) : k, 0.026, s < 2 ? k : (s === 2 ? e : -e)); small.push(...new THREE.EdgesGeometry(b).attributes.position.array) }
  const board = layer(-0.045, -0.16, shape(box(0.98, 0.034, 0.98), u, { tint: BLUE, fill: 0.05, power: 0.9 }), wire(traces(rnd, 260, 0.94, 0.94, 0.018, 0.017), u, { tint: BLUE, power: 0.5, width: 0.9 }), wire(small, u, { tint: ICE, power: 0.55 }))
  const vias = []
  for (let i = 0; i < 30; i++) for (let j = 0; j < 24; j++) { const x = ((i + 0.5) / 30 - 0.5) * 0.7, z = ((j + 0.5) / 24 - 0.5) * 0.58; vias.push(x, -0.008, z, x, 0.008, z) }
  const bridge = layer(-0.012, -0.03, shape(box(0.74, 0.014, 0.62), u, { tint: ICE, fill: 0.05, power: 0.8 }), wire(vias, u, { tint: ICE, power: 0.35, every: 2 }), wire(traces(rnd, 180, 0.7, 0.58, 0.008, 0.01), u, { tint: ORANGE, power: 0.2, width: 0.8 }))
  // Oito pilhas de memória, de oito andares cada.
  const memory = [], memoryGroup = layer(0.004, 0.1)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) { const m = put(shape(box(0.105, 0.006, 0.13), u, { tint: k === 7 ? ICE : BLUE, fill: 0.012, rim: 0.06, power: k === 7 ? 0.7 : 0.22 }), s * 0.3, k * 0.0085, (i - 1.5) * 0.148); memoryGroup.add(m); memory.push({ m, k }) }
  // O processador: grade de núcleos, com unidades menores dentro de cada um.
  const cores = [], units = [], grid = []
  const die = layer(0.006, 0.2, shape(box(0.44, 0.016, 0.56), u, { tint: ICE, fill: 0.03, rim: 0.12, power: 0.8 }))
  for (let i = 0; i < 8; i++) for (let j = 0; j < 10; j++) {
    const x = ((i + 0.5) / 8 - 0.5) * 0.42, z = ((j + 0.5) / 10 - 0.5) * 0.54, a = 0.022, b = 0.0225
    units.push(...path([[x - a, 0.01, z - b], [x + a, 0.01, z - b], [x + a, 0.01, z + b], [x - a, 0.01, z + b], [x - a, 0.01, z - b]]))
    for (let k = 1; k < 5; k++) grid.push(x - a, 0.01, z - b + (2 * b * k) / 5, x + a * 0.4, 0.01, z - b + (2 * b * k) / 5)
    grid.push(x + a * 0.4, 0.01, z - b, x + a * 0.4, 0.01, z + b)
    const g = new THREE.PlaneGeometry(a * 2, b * 2).rotateX(-Math.PI / 2).translate(x, 0.0105, z), m = glass(g, u, { tint: GOLD, fill: 0.1, rim: 0 }); die.add(m); cores.push(m.material.uniforms.fill)
  }
  die.add(wire(units, u, { tint: ICE, power: 0.42 }), wire(grid, u, { tint: BLUE, power: 0.24, width: 0.8, every: 2 }))
  const cap = new THREE.Shape([[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)))
  const lid = layer(0.1, 0.36, shape(new THREE.ExtrudeGeometry(cap, { depth: 0.022, bevelSize: 0.03, bevelThickness: 0.016, bevelSegments: 2 }).rotateX(-Math.PI / 2), u, { tint: BLUE, fill: 0.03, rim: 0.35, power: 0.8 }), wire([...circle(0.13, 0.04, 60), ...circle(0.15, 0.04, 60), ...circle(0.2, 0.04, 80, 0.3, 2.4), ...circle(0.2, 0.04, 80, 3.4, 5.5)], u, { tint: ORANGE, power: 0.8 }))
  root.position.y = -0.02
  return {
    root, floor: -0.36, ring: 0.62, face: 0.72, tilt: 0.3, high: 0.86,
    names: [{ name: 'Tampa', to: lid, at: V(-0.42, 0.03, 0.3), heat: [lid] }, { name: 'Núcleos de cálculo', to: die, at: V(-0.1, 0.01, 0.1), heat: [die] }, { name: 'Memória rápida', to: memoryGroup, at: V(-0.3, 0.06, 0.22), heat: [memoryGroup] }, { name: 'Ponte de ligações', to: bridge, at: V(-0.36, 0, 0.3), heat: [bridge] }, { name: 'Placa', to: board, at: V(-0.48, 0, 0.36), heat: [board] }, { name: 'Contatos', to: contacts, at: V(-0.45, 0, 0.45), heat: [contacts] }],
    tick({ t, split }) {
      const s = split * 0.82
      for (const { g, y, up } of stack) g.position.y = y + up * s
      for (const { m, k } of memory) m.position.y = k * (0.0085 + 0.012 * s)
      cores.forEach((f, i) => (f.value = 0.03 + 0.5 * Math.max(0, Math.sin(t / 420 + Math.sin(i * 12.9) * 9 + (i % 10) * 0.5)) ** 6))
    },
  }
}

const TOPICS = [
  ['Agentes', '#6aa8ff', ['ferramentas', 'planejamento', 'memória', 'equipes', 'navegador', 'supervisão']],
  ['Modelos de linguagem', '#8f8bff', ['atenção', 'contexto longo', 'raciocínio', 'ajuste fino', 'especialistas', 'compressão']],
  ['Imagem e vídeo', '#59d0ff', ['difusão', 'segmentação', '3D', 'legendas', 'estilo', 'cenas']],
  ['Robótica', '#ffb060', ['mãos', 'equilíbrio', 'simulação', 'imitação', 'sensores', 'frotas']],
  ['Ciência', '#7fe0c8', ['proteínas', 'clima', 'materiais', 'provas', 'remédios', 'cérebro']],
  ['Segurança', '#ff8f70', ['avaliação', 'transparência', 'privacidade', 'testes', 'regras', 'auditoria']],
  ['Dados', '#b9c8ff', ['busca', 'sintéticos', 'qualidade', 'grafos', 'fontes', 'medidas']],
  ['Bancos e negócios', '#ffd27a', ['pagamentos', 'fraude', 'crédito', 'atendimento', 'custos', 'produtos']],
]
/** Mapa de ideias: assuntos parecidos ficam perto, e as ligações mostram o que se cruza. */
export function ideas(u) {
  const rnd = seeded(404), root = new THREE.Group(), gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5
  const topics = TOPICS.map(([name, tint, words], i) => {
    const y = 1 - (2 * (i + 0.5)) / TOPICS.length, a = i * 2.39996 + 0.4, r = Math.sqrt(1 - y * y), home = V(Math.cos(a) * r * 0.46, y * 0.36, Math.sin(a) * r * 0.46), g = put(new THREE.Group(), home.x, home.y, home.z)
    const points = [V()], sizes = [3.2]
    words.forEach((_, k) => { const b = (k / words.length) * TAU + i, h = gauss() * 0.07; points.push(V(Math.cos(b) * 0.105, h, Math.sin(b) * 0.105)); sizes.push(1.7) })
    for (let k = 0; k < 74; k++) { points.push(V(gauss(), gauss(), gauss()).multiplyScalar(0.17)); sizes.push(0.45 + rnd() * 0.5) }
    const near = []
    points.forEach((p, k) => { if (!k) return; const close = points.map((q, n) => [p.distanceToSquared(q), n]).filter(([, n]) => n !== k).sort((x, z) => x[0] - z[0]).slice(0, 2); for (const [, n] of close) near.push(...p, ...points[n]); if (k <= words.length) near.push(...p, 0, 0, 0) })
    const halo = wire([...circle(0.03, 0, 40), ...circle(0.036, 0, 40, 0.5, 2.6)], u, { tint, power: 0.9 })
    g.add(dots(points.flatMap((p) => p.toArray()), u, { tint, size: 5.2, sizes }), wire(near, u, { tint, power: 0.34, width: 0.9, halo: 0.12, every: 2 }), halo)
    const tags = words.map((w, k) => { const s = label(w, { color: tint, height: 0.0135, side: 0 }); s.position.copy(points[k + 1]).add(V(0.012, 0.012, 0)); s.dim = 0.4; s.of = i; g.add(s); return s })
    root.add(g)
    return { g, home, name, points, halo, tags }
  })
  const near = (i, j) => topics[i].home.distanceTo(topics[j].home), bridges = []
  for (let i = 0; i < topics.length; i++) for (let j = i + 1; j < topics.length; j++) { const n = near(i, j) < 0.5 ? 5 : 1; for (let k = 0; k < n; k++) bridges.push([i, 1 + Math.floor(rnd() * 6), j, 1 + Math.floor(rnd() * 6)]) }
  const web = new Wire(new Float32Array(bridges.length * 8 * 10), u, { tint: BLUE, width: 0.9, halo: 0.16 }), sparks = dots(new Array(bridges.length * 3).fill(0), u, { size: 5, tint: '#ffffff' })
  root.add(web, sparks); root.position.y = 0.06
  const a = V(), b = V(), m = V(), p = V(), q = V(), bow = (k, o) => o.set(0, 0, 0).addScaledVector(a, (1 - k) ** 2).addScaledVector(m, 2 * k * (1 - k)).addScaledVector(b, k * k)
  let was = -1
  return {
    root, floor: -0.44, ring: 0.56, face: 0.3,
    names: topics.map((q) => ({ name: q.name, to: q.g, heat: [q.g] })),
    tick({ t, split }) {
      topics.forEach((o, i) => { o.g.position.copy(o.home).multiplyScalar(1 + split * 0.24); o.g.scale.setScalar(1 + split * 0.2); o.halo.rotation.set(Math.sin(t / 1900 + i) * 0.8, t / 1500 + i, 0) })
      const moved = Math.abs(split - was) > 0.002
      bridges.forEach(([i, x, j, y], n) => {
        const A = topics[i], B = topics[j]
        a.copy(A.points[x]).multiplyScalar(A.g.scale.x).add(A.g.position); b.copy(B.points[y]).multiplyScalar(B.g.scale.x).add(B.g.position); m.lerpVectors(a, b, 0.5).multiplyScalar(0.55)
        if (moved) for (let k = 0; k < 10; k++) { bow(k / 10, p); bow((k + 1) / 10, q); web.buffer.array.set([p.x, p.y, p.z, 0.3, q.x, q.y, q.z, 0.3], (n * 10 + k) * 8) }
        move(sparks, n, bow((t / 5200 + n * 0.37) % 1, p))
      })
      if (moved) { web.refresh(); was = split }
      sent(sparks)
    },
  }
}

/** Computador quântico: o lustre dourado que gela em etapas, com o processador na ponta. */
export function quantum(u) {
  const root = new THREE.Group(), rnd = seeded(12)
  const PLATES = [[0.42, 0.335], [0.25, 0.3], [0.09, 0.262], [-0.045, 0.228], [-0.17, 0.2], [-0.285, 0.172]], steps = []
  const plate = (r, n) => {
    const g = shape(rod(r, 0.014, 72), u, { tint: GOLD, fill: 0.08, rim: 0.35, power: 0.95, width: 1.3 }), holes = []
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = r * (i % 2 ? 0.62 : 0.82); holes.push(...circle(r * 0.055, 0.0075, 12).map((v, k) => v + (k % 3 === 0 ? Math.cos(a) * q : k % 3 === 2 ? Math.sin(a) * q : 0))) }
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; holes.push(Math.cos(a) * r * 0.94, 0.0075, Math.sin(a) * r * 0.94, Math.cos(a) * r * 0.97, 0.0075, Math.sin(a) * r * 0.97) }
    g.add(wire([...holes, ...circle(r * 0.92, 0.0075, 72), ...circle(r * 0.34, 0.0075, 48)], u, { tint: GOLD, power: 0.5, every: 2 }))
    return g
  }
  PLATES.forEach(([y, r], i) => {
    const g = put(group(plate(r, 24 - i * 2)), 0, y); root.add(g)
    const s = { g, y, up: (2.5 - i) * 0.085, below: [] }; steps.push(s)
    const next = PLATES[i + 1]
    if (!next) return
    const h = y - next[0] - 0.014, low = next[1], hang = new THREE.Group(), rods = [], coax = [], joints = []
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.26; rods.push(new THREE.CylinderGeometry(0.0055, 0.0055, h, 8).translate(Math.cos(a) * low * 0.93, -h / 2 - 0.007, Math.sin(a) * low * 0.93)) }
    // Cabos em U: a volta deixa o metal encolher com o frio sem quebrar.
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * TAU, q = low * (0.52 + 0.2 * (k % 2)), loop = 0.03 + 0.012 * rnd(), x = Math.cos(a), z = Math.sin(a), tx = -z, tz = x, line = []
      for (let j = 0; j <= 18; j++) { const v = j / 18, w = Math.sin(clamp((v - 0.3) / 0.4) * Math.PI), out = w * loop; line.push([x * (q + out) + tx * Math.sin(v * TAU) * 0.006, -0.007 - v * h, z * (q + out) + tz * Math.sin(v * TAU) * 0.006]) }
      coax.push(...path(line)); joints.push(new THREE.CylinderGeometry(0.0062, 0.0062, 0.022, 6).translate(x * q, -0.03, z * q))
    }
    hang.add(...rods.map((r) => shape(r, u, { tint: GOLD, fill: 0.05, rim: 0.3, power: 0.7, angle: 60 })), wire(coax, u, { tint: '#ffb45a', power: 0.62, width: 1.1, every: 2 }), wire(joints.flatMap((j) => Array.from(new THREE.EdgesGeometry(j, 30).attributes.position.array)), u, { tint: PALE, power: 0.45, every: 2 }))
    // No meio, a coluna que faz o frio: serpentinas e câmaras.
    const coil = [], turns = [0, 5, 7, 9, 6][i]
    for (let j = 0; j < turns * 30; j++) { const at = (n) => [Math.cos((n / 30) * TAU) * low * 0.26, -0.012 - (n / (turns * 30)) * (h - 0.01), Math.sin((n / 30) * TAU) * low * 0.26]; coil.push(...at(j), ...at(j + 1)) }
    if (turns) hang.add(wire(coil, u, { tint: ICE, power: 0.55 }))
    hang.add(put(shape(rod(low * 0.13, h * 0.8, 20), u, { tint: ICE, fill: 0.04, rim: 0.4, power: 0.6 }), 0, -h / 2))
    g.add(hang); s.hang = hang; s.h = h
  })
  // O processador, dentro da blindagem.
  const qpu = put(new THREE.Group(), 0, -0.4), cells = [], bits = []
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const x = (i - 3) * 0.019, z = (j - 3) * 0.019; bits.push(x, 0.008, z); if (i < 6) cells.push(x, 0.008, z, x + 0.019, 0.008, z); if (j < 6) cells.push(x, 0.008, z, x, 0.008, z + 0.019) }
  const lights = dots(bits, u, { tint: '#bfe6ff', size: 7 })
  qpu.add(shape(box(0.15, 0.012, 0.15), u, { tint: ICE, fill: 0.1, power: 1 }), wire(cells, u, { tint: ICE, power: 0.7 }), lights, shape(new THREE.CylinderGeometry(0.115, 0.115, 0.17, 48, 1, true).translate(0, 0.01, 0), u, { tint: GOLD, fill: 0.02, rim: 0.3, power: 0.6 }), wire([0, 0.075, 0, 0, 0.11, 0, ...circle(0.075, 0.075, 40)], u, { tint: GOLD }))
  root.add(qpu)
  const top = put(group(wire([...circle(0.36, 0, 90), ...circle(0.2, 0.06, 60)], u, { tint: ICE, power: 0.7 }), ...[0, 1, 2, 3].map((k) => put(shape(rod(0.035, 0.1, 16), u, { tint: ICE, power: 0.5 }), Math.cos(k * 1.571 + 0.4) * 0.19, 0.03, Math.sin(k * 1.571 + 0.4) * 0.19))), 0, 0.45)
  root.add(top)
  return {
    root, floor: -0.53, ring: 0.42, face: 0, high: 0.93,
    names: [{ name: 'Primeira placa: −223 °C', to: steps[0].g, at: V(-0.31, 0, 0.1), heat: [steps[0].g.children[0]] }, { name: 'Hélio líquido: −269 °C', to: steps[1].g, at: V(-0.27, 0, 0.1), heat: [steps[1].g.children[0]] }, { name: 'Cabos de sinal', to: steps[2].g, at: V(-0.15, -0.06, 0.06), heat: steps.slice(0, 5).map((s) => s.hang.children[6]) }, { name: 'Serpentina de frio', to: steps[3].g, at: V(-0.03, -0.06, 0.04), heat: steps.slice(1, 5).map((s) => s.hang.children[8]) }, { name: 'Mais frio: −273,1 °C', to: steps[5].g, at: V(-0.15, 0, 0.05), heat: [steps[5].g.children[0]] }, { name: 'Processador quântico', to: qpu, at: V(-0.05, 0, 0.05), heat: [qpu] }],
    tick({ t, split }) {
      steps.forEach((s, i) => { s.g.position.y = s.y + s.up * split; if (s.hang) s.hang.scale.y = 1 + (0.085 * split) / s.h * (i < 5 ? 1 : 0) })
      top.position.y = 0.45 + 0.3 * split; qpu.position.y = -0.4 - 0.33 * split
      const a = lights.geometry.attributes.s
      for (let i = 0; i < 49; i++) a.setX(i, 0.5 + 0.9 * (0.5 + 0.5 * Math.sin(t / 300 + Math.sin(i * 78.2) * 40)))
      a.needsUpdate = true
    },
  }
}

const TEAM = [['Coordena', 0], ['Pesquisa', 1], ['Escreve código', 2], ['Revisa', 3], ['Analisa dados', 4], ['Navega na web', 5], ['Responde', 6]]
/** Agentes de IA: quem coordena distribui tarefas, e os outros devolvem prontas ou passam adiante. */
export function agents(u) {
  const root = new THREE.Group(), rnd = seeded(5)
  const nodes = TEAM.map(([name], i) => {
    const a = ((i - 1) / 6) * TAU + 0.3, home = i ? V(Math.cos(a) * 0.47, i % 2 ? 0.02 : -0.05, Math.sin(a) * 0.47) : V(0, 0.09, 0), k = i ? 1 : 1.55, g = put(new THREE.Group(), home.x, home.y, home.z)
    const tint = i ? BLUE : ORANGE, body = new THREE.Group(), gear = []
    // Um corpo de cristal, com um núcleo que pensa, anéis e um visor.
    const core = shape(new THREE.IcosahedronGeometry(0.026 * k, 0), u, { tint: i ? ICE : GOLD, fill: 0.14, rim: 0.5, power: 1, angle: 1 })
    body.add(shape(new THREE.IcosahedronGeometry(0.058 * k, 1), u, { tint, fill: 0.03, rim: 0.5, power: 0.62, angle: 1 }), core)
    for (let j = 0; j < 24; j++) { const b = (j / 24) * TAU, r = 0.083 * k; gear.push(Math.cos(b) * r, 0, Math.sin(b) * r, Math.cos(b) * r * (j % 3 ? 1.06 : 1.13), 0, Math.sin(b) * r * (j % 3 ? 1.06 : 1.13)) }
    const ring = wire([...circle(0.083 * k, 0, 60), ...gear], u, { tint: ICE, power: 0.7 }), orbit = wire(circle(0.1 * k, 0, 60, 0, 4.4), u, { tint, power: 0.8 })
    const foot = [], six = (r, y) => path(Array.from({ length: 7 }, (_, n) => [Math.cos((n / 6) * TAU) * r, y, Math.sin((n / 6) * TAU) * r]))
    foot.push(...six(0.1 * k, 0), ...six(0.085 * k, 0), ...six(0.1 * k, -0.014)); for (let n = 0; n < 6; n++) foot.push(Math.cos((n / 6) * TAU) * 0.1 * k, 0, Math.sin((n / 6) * TAU) * 0.1 * k, Math.cos((n / 6) * TAU) * 0.1 * k, -0.014, Math.sin((n / 6) * TAU) * 0.1 * k)
    const base = put(group(wire(foot, u, { tint, power: 0.75 }), glass(new THREE.CylinderGeometry(0.1 * k, 0.1 * k, 0.014, 6).rotateY(Math.PI / 6), u, { tint, fill: 0.08, rim: 0.2 })), 0, -0.13 * k), beam = glass(new THREE.CylinderGeometry(0.05 * k, 0.08 * k, 0.12 * k, 24, 1, true), u, { tint, fill: 0.04, rim: 0.1 })
    beam.position.y = -0.07 * k
    const bar = wire(circle(0.115 * k, 0, 48), u, { tint: GOLD, power: 1, width: 1.8 }); bar.position.y = -0.122 * k
    g.add(body, ring, orbit, base, beam, bar); root.add(g)
    return { name, g, home, body, core, ring, orbit, bar, k, load: rnd(), busy: 0 }
  })
  const ways = [[0, 1], [1, 4], [4, 2], [2, 3], [3, 0], [0, 5], [5, 1], [0, 2], [3, 6], [0, 6], [4, 0], [6, 0]], N = 26
  const lines = new Wire(new Float32Array(ways.length * N * 8), u, { tint: BLUE, width: 1, halo: 0.2 })
  const parcel = () => group(shape(box(0.026, 0.026, 0.026), u, { tint: GOLD, fill: 0.2, rim: 0.4, power: 1 }), shape(box(0.013, 0.013, 0.013), u, { tint: ORANGE, fill: 0.3 }))
  const tasks = ways.map((_, i) => { const o = parcel(); root.add(o); return { o, at: (i * 0.37) % 1.6, trail: null } }), dust = dots(new Array(ways.length * 8 * 3).fill(0), u, { tint: GOLD, size: 4, sizes: Array.from({ length: ways.length * 8 }, (_, i) => 1 - (i % 8) / 9) })
  root.add(lines, dust); root.position.y = 0.02
  const p = V(), q = V(), m = V(), arc = ([a, b], k, o) => { const A = nodes[a].g.position, B = nodes[b].g.position; m.lerpVectors(A, B, 0.5); m.y += 0.12 + A.distanceTo(B) * 0.2; m.x += (B.z - A.z) * 0.12; m.z -= (B.x - A.x) * 0.12; return o.set(0, 0, 0).addScaledVector(A, (1 - k) ** 2).addScaledVector(m, 2 * k * (1 - k)).addScaledVector(B, k * k) }
  return {
    root, floor: -0.26, ring: 0.47, face: 0.2, tilt: 0.16,
    names: nodes.map((n) => ({ name: n.name, to: n.g, heat: [n.g] })),
    tick({ t, dt, split }) {
      nodes.forEach((n, i) => {
        n.g.position.copy(n.home).multiplyScalar(1 + split * 0.32); n.body.position.y = Math.sin(t / 900 + i) * 0.006 + split * 0.05
        n.body.rotation.y += dt * (0.5 + n.busy); n.core.rotation.x += dt * 1.4; n.core.scale.setScalar(1 + n.busy * 0.5)
        n.ring.rotation.y -= dt * 0.6; n.orbit.rotation.set(0.5 + i, t / 1400 + i, 0); n.busy *= Math.exp(-dt * 1.6)
        n.load = (n.load + dt * 0.16) % 1; n.bar.fat.geometry.instanceCount = Math.max(1, Math.round(48 * n.load)); n.bar.thin.geometry.setDrawRange(0, 2 * Math.round(48 * n.load))
        n.orbit.position.y = n.ring.position.y = n.body.position.y
      })
      ways.forEach((w, i) => {
        for (let k = 0; k < N; k++) { arc(w, k / N, p); arc(w, (k + 1) / N, q); lines.buffer.array.set([p.x, p.y, p.z, 0.42, q.x, q.y, q.z, 0.42], (i * N + k) * 8) }
        const s = tasks[i], was = s.at
        s.at = (s.at + dt * 0.34) % 1.6
        if (was < 1 && s.at >= 1) nodes[w[1]].busy = 1
        const k = clamp(s.at), e = k * k * (3 - 2 * k); arc(w, e, s.o.position); s.o.visible = s.at < 1; s.o.rotation.set(t / 700 + i, t / 500, 0)
        for (let j = 0; j < 8; j++) move(dust, i * 8 + j, arc(w, Math.max(0, e - j * 0.018), p)); for (let j = 0; j < 8; j++) dust.geometry.attributes.s.setX(i * 8 + j, s.at < 1 ? 1 - j / 9 : 0)
      })
      lines.refresh(); sent(dust); dust.geometry.attributes.s.needsUpdate = true
    },
  }
}

const RAD = Math.PI / 180
export const onGlobe = (la, lo, r = 1) => V(Math.cos(la * RAD) * Math.cos(lo * RAD), Math.sin(la * RAD), -Math.cos(la * RAD) * Math.sin(lo * RAD)).multiplyScalar(r)
/** O globo: continentes em pontos, costas e fronteiras em linhas, meridianos fracos. */
async function globe(all, r) {
  // O lado de trás quase some: sem isso os continentes se misturam.
  const u = { ...all, far: { value: 0.05 }, reach: { value: r * 1.5 } }
  const { parts } = await load('terra'), by = Object.fromEntries(parts.map((p) => [p.n, p])), g = new THREE.Group(), K = (32767 / 32000) * r
  const land = [], net = []
  for (let i = 0; i < by.terra.v; i++) land.push(by.terra.points[i * 4] / 32000 * r, by.terra.points[i * 4 + 1] / 32000 * r, by.terra.points[i * 4 + 2] / 32000 * r)
  for (let la = -60; la <= 60; la += 30) net.push(...circle(Math.cos(la * RAD) * r, Math.sin(la * RAD) * r, 72))
  for (let lo = 0; lo < 180; lo += 30) net.push(...path(Array.from({ length: 73 }, (_, i) => onGlobe(0, 0, 1).set(Math.cos((i / 72) * TAU) * Math.cos(lo * RAD), Math.sin((i / 72) * TAU), Math.cos((i / 72) * TAU) * Math.sin(lo * RAD)).multiplyScalar(r).toArray())))
  const coast = new Wire(by.costa.ends, u, { tint: ICE, width: 1.1, halo: 0.16, every: 2 }), borders = new Wire(by.fronteiras.ends, u, { tint: BLUE, width: 0.8, halo: 0.08, every: 2 })
  coast.scale.setScalar(K); borders.scale.setScalar(K)
  const air = glass(new THREE.SphereGeometry(r * 1.02, 64, 40), u, { tint: BLUE, fill: 0.0, rim: 0.85 }), skin = group(coast, borders, dots(land, u, { tint: '#6fa0ff', size: 3 }), wire(net, u, { tint: BLUE, power: 0.16, width: 0.8, halo: 0.05 }))
  g.add(skin, air)
  return Object.assign(g, { skin, air })
}
const satellite = (u, k, kind) => {
  const g = new THREE.Group(), cells = [], wing = kind === 'station' ? 0.075 : 0.042, deep = kind === 'station' ? 0.02 : 0.014
  g.add(shape(kind === 'station' ? rod(0.007, 0.06, 14).rotateX(Math.PI / 2) : box(0.014, 0.014, 0.02), u, { tint: GOLD, fill: 0.14, rim: 0.4, power: 1 }))
  const panel = (x, z) => { g.add(shape(box(wing * 0.8, 0.001, deep, x, 0, z), u, { tint: ICE, fill: 0.16, rim: 0.1, power: 0.9 })); for (let i = 1; i < 7; i++) cells.push(x - wing * 0.4 + (wing * 0.8 * i) / 7, 0, z - deep / 2, x - wing * 0.4 + (wing * 0.8 * i) / 7, 0, z + deep / 2); cells.push(x - wing * 0.4, 0, z, x + wing * 0.4, 0, z) }
  for (const s of [-1, 1]) if (kind === 'station') { for (const z of [-0.026, 0.026]) panel(s * 0.055, z) } else panel(s * 0.03, 0)
  g.add(wire(cells, u, { tint: BLUE, power: 0.6, width: 0.8 }), wire(kind === 'station' ? [-0.09, 0, 0, 0.09, 0, 0, -0.055, 0, -0.03, -0.055, 0, 0.03, 0.055, 0, -0.03, 0.055, 0, 0.03] : [-0.03, 0, 0, 0.03, 0, 0, 0, -0.007, 0, 0, -0.018, 0], u, { tint: PALE, power: 0.8 }))
  if (kind !== 'station') g.add(shape(new THREE.SphereGeometry(0.01, 14, 6, 0, TAU, 0, 1.1).rotateX(Math.PI).translate(0, -0.012, 0), u, { tint: PALE, fill: 0.06, power: 0.5, angle: 5 }))
  g.scale.setScalar(k)
  return g
}
/** Terra com satélites, em três faixas de altura. As distâncias são simbólicas. */
export async function earth(u) {
  const r = 0.27, ball = await globe(u, r), root = group(ball), movers = [], rings = []
  // Por dentro: manto e núcleo, que aparecem quando o globo se abre.
  const mantle = shape(new THREE.IcosahedronGeometry(r * 0.72, 3), u, { tint: '#ff7a3c', fill: 0.0, rim: 0.22, power: 0.1, angle: 0.5 }), core = shape(new THREE.IcosahedronGeometry(r * 0.4, 2), u, { tint: GOLD, fill: 0.02, rim: 0.3, power: 0.16, angle: 0.5 })
  ball.add(mantle, core)
  const orbit = (radius, tilt, node, pace, phase, kind, k) => { const plane = new THREE.Group(); plane.rotation.set(0, node, tilt, 'YXZ'); const line = wire(circle(radius, 0, 128), u, { tint: kind === 'station' ? ORANGE : BLUE, power: kind === 'station' ? 0.75 : 0.3, width: 0.9 }), arm = new THREE.Group(), craft = satellite(u, k, kind); craft.position.x = radius; craft.rotation.z = -Math.PI / 2; arm.add(craft); plane.add(line, arm); root.add(plane); movers.push({ arm, pace, phase, craft }); rings.push({ plane, radius }); return craft }
  const station = orbit(r * 1.17, 0.9, 0.5, 0.5, 0.6, 'station', 0.85)
  const swarm = [], many = []
  for (let p = 0; p < 12; p++) for (let i = 0; i < 14; i++) many.push({ node: (p / 12) * TAU, phase: (i / 14) * TAU + p * 0.3 })
  const fleet = dots(new Array(many.length * 3).fill(0), u, { tint: PALE, size: 5 }), nav = []
  for (let p = 0; p < 12; p++) { const line = wire(circle(r * 1.3, 0, 90), u, { tint: BLUE, power: 0.13, width: 0.8, halo: 0.05 }); line.rotation.set(0, (p / 12) * TAU, 0.93, 'YXZ'); root.add(line); swarm.push(line) }
  root.add(fleet)
  for (let p = 0; p < 3; p++) for (let i = 0; i < 2; i++) nav.push(orbit(r * 1.62, 0.96, (p / 3) * TAU + 0.4, 0.17, i * Math.PI + p, 'nav', 0.95))
  const high = [0, 1, 2, 3].map((i) => orbit(r * 2.02, 0, 0, 0.08, i * 1.571 + 0.9, 'high', 1.05))
  root.add(wire(circle(r * 2.02, 0, 160), u, { tint: ICE, power: 0.35 }))
  const v = V(), e = new THREE.Euler(0, 0, 0.93, 'YXZ'); root.rotation.z = 0.2; root.position.y = 0.05
  return {
    root, floor: -0.47, ring: 0.5, face: -0.87,
    names: [{ name: 'Estação espacial: 400 km', to: station, heat: [station] }, { name: 'Internet: 550 km', to: root, at: V(-r * 0.9, r * 0.94, 0), heat: [fleet] }, { name: 'GPS: 20.200 km', to: nav[0], heat: nav }, { name: 'TV e clima: 35.786 km', to: high[1], heat: high }, { name: 'Núcleo da Terra', to: core, heat: [core] }],
    tick({ t, dt, split }) {
      ball.rotation.y += dt * 0.05
      ball.skin.scale.setScalar(1 + split * 0.12); ball.air.scale.setScalar(1 + split * 0.12)
      mantle.children[1].uniforms.gain.value = 0.6 + split * 5; core.children[1].uniforms.gain.value = 0.8 + split * 6; core.scale.setScalar(1 + 0.03 * Math.sin(t / 500))
      for (const m of movers) m.arm.rotation.y = t / 1000 * m.pace + m.phase
      const wide = 1 + split * 0.12
      for (const s of swarm) s.scale.setScalar(wide)
      many.forEach((q, i) => { const a = t / 1000 * 0.32 + q.phase; e.y = q.node; move(fleet, i, v.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(r * 1.3 * wide).applyEuler(e)) }); sent(fleet)
    },
  }
}

// Só as sete primeiras têm o nome escrito no globo.
const CITIES = [['São Paulo', -23.5, -46.6], ['Nova York', 40.7, -74], ['Londres', 51.5, -0.1], ['Lagos', 6.5, 3.4], ['Mumbai', 19, 72.8], ['Cingapura', 1.3, 103.8], ['Tóquio', 35.7, 139.7], ['', 37.8, -122.4], ['', 19.4, -99.1], ['', 4.7, -74.1], ['', -34.6, -58.4], ['', -33.4, -70.6], ['', 38.7, -9.1], ['', 48.9, 2.3], ['', 50.1, 8.7], ['', -26.2, 28], ['', -1.3, 36.8], ['', 25.2, 55.3], ['', 39.9, 116.4], ['', 31.2, 121.5], ['', 22.3, 114.2], ['', 37.6, 127], ['', -33.9, 151.2], ['', 43.7, -79.4], ['', 25.8, -80.2], ['', -8, -34.9], ['', -15.8, -47.9], ['', 40.4, -3.7], ['', 41, 29], ['', 30, 31.2]]
/** Rede de pagamentos: transações de exemplo entre cidades, em arcos que sobem conforme a distância. */
export async function payments(u) {
  const r = 0.35, ball = await globe(u, r), root = group(ball), rnd = seeded(88), N = 30, spots = CITIES.map(([, la, lo]) => onGlobe(la, lo, r))
  const ways = []
  const join = (a, b, big) => { if (a === b || ways.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return; ways.push({ a, b, big, pace: 0.3 + rnd() * 0.35, at: rnd() * 1.4, high: 0.28 + spots[a].distanceTo(spots[b]) / r * 0.24 }) }
  for (let i = 1; i < 7; i++) join(0, i, true)
  for (const [a, b] of [[1, 2], [2, 14], [2, 17], [17, 4], [4, 5], [5, 20], [20, 6], [6, 7], [7, 1], [1, 24], [24, 9]]) join(a, b, true)
  while (ways.length < 64) join(Math.floor(rnd() * CITIES.length), Math.floor(rnd() * CITIES.length), false)
  const lines = new Wire(new Float32Array(ways.length * N * 8), u, { tint: BLUE, width: 1.1, halo: 0.22, every: 1 }), pulses = dots(new Array(ways.length * 6 * 3).fill(0), u, { tint: '#ffd9a0', size: 6 })
  const towers = [], bases = []
  spots.forEach((p, i) => { const h = i < 7 ? 1.16 : 1.05 + rnd() * 0.05; towers.push(...p, ...p.clone().multiplyScalar(h)); const n = p.clone().normalize(), x = V(0, 1, 0).cross(n).normalize(), y = V().crossVectors(n, x), k = i < 7 ? 0.016 : 0.009; for (const s of [1, 1.6]) for (let j = 0; j < 20; j++) for (const q of [j, j + 1]) { const c = (q / 20) * TAU; bases.push(...p.clone().addScaledVector(x, Math.cos(c) * k * s).addScaledVector(y, Math.sin(c) * k * s)) } })
  const lamps = dots(spots.flatMap((p) => p.toArray()), u, { tint: '#ffe0b0', size: 8, sizes: spots.map((_, i) => (i < 7 ? 1.6 : 0.9)) })
  ball.add(lines, pulses, wire(towers, u, { tint: GOLD, power: 0.8 }), wire(bases, u, { tint: GOLD, power: 0.6, width: 0.9 }), lamps)
  const tags = CITIES.slice(0, 7).map(([name], i) => { const s = label(name, { color: '#ffe2bd', height: 0.0135, side: 0.5 }); s.position.copy(spots[i]).multiplyScalar(1.2); s.dim = 0.9; s.globe = true; ball.add(s); return s })
  const p = V(), q = V(), arc = (w, k, o, lift) => { const A = spots[w.a], B = spots[w.b], ang = A.angleTo(B), s = Math.sin(ang) || 1e-6; o.set(0, 0, 0).addScaledVector(A, Math.sin((1 - k) * ang) / s).addScaledVector(B, Math.sin(k * ang) / s); return o.multiplyScalar(1 + Math.sin(k * Math.PI) * w.high * (0.75 + lift * 0.45)) }
  const top = ways[0], shell = group(...[0.6, 0.2].map((x) => { const w = wire([...circle(r * 1.62, 0, 120), ...circle(r * 1.66, 0, 100, 0.4, 4.6)], u, { tint: ICE, power: 0.3 }); w.rotation.x = x; return w }))
  root.add(shell); root.rotation.z = -0.12; root.position.y = 0.05
  const summit = new THREE.Object3D(), port = new THREE.Object3D(), far = new THREE.Object3D(); ball.add(summit, port, far); port.position.copy(spots[0]); far.position.copy(spots[1])
  let was = -1
  return {
    root, floor: -0.44, ring: 0.52, face: -0.75, cities: tags,
    names: [{ name: 'Quem paga', to: port, heat: [] }, { name: 'Transação', to: summit, heat: [pulses] }, { name: 'Quem recebe', to: far, heat: [] }, { name: 'Conferência em tempo real', to: shell.children[0], at: V(-r * 1.4, 0, r * 0.8), heat: [shell] }, { name: 'Valores de exemplo', to: lamps, at: onGlobe(6.5, 3.4, r), heat: [lamps] }],
    tick({ t, dt, split }) {
      ball.rotation.y = Math.sin(t / 9000) * 0.5; shell.children[0].rotation.y = t / 6000; shell.children[1].rotation.y = -t / 8000
      const moved = Math.abs(split - was) > 0.002, e = lines.buffer.array
      ways.forEach((w, i) => {
        w.at = (w.at + dt * w.pace) % 1.5
        if (moved || w.big) for (let k = 0; k < N; k++) { const s = w.big ? 0.5 + 0.7 * Math.exp(-(((k / N - w.at) / 0.12) ** 2)) : 0.24; if (moved) { arc(w, k / N, p, split); arc(w, (k + 1) / N, q, split); e.set([p.x, p.y, p.z, s, q.x, q.y, q.z, s], (i * N + k) * 8) } else e[(i * N + k) * 8 + 3] = e[(i * N + k) * 8 + 7] = s }
        for (let j = 0; j < 6; j++) { const k = w.at - j * 0.014; move(pulses, i * 6 + j, arc(w, clamp(k), p, split)); pulses.geometry.attributes.s.setX(i * 6 + j, k > 0 && k < 1 ? (w.big ? 1.3 : 0.7) * (1 - j / 7) : 0) }
      })
      was = split; lines.refresh(); sent(pulses); pulses.geometry.attributes.s.needsUpdate = true; arc(top, 0.5, summit.position, split)
    },
  }
}
