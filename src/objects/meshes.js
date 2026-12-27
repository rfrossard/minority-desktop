// Objetos feitos de malhas abertas: carro, robô, mão e cérebro. Autores e licenças no NOTICE.md.
import * as THREE from 'three'
import { BLUE, GOLD, ICE, ORANGE, TAU, box, circle, clamp, dots, load, mesh, path, rod, seeded, shape, smooth, wire } from './kit.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const group = (...list) => { const g = new THREE.Group(); if (list.length) g.add(...list); return g }

/** Carro elétrico em raio-x: a carroceria se abre e mostra bateria, motores e cabos. */
export async function car(u) {
  const { parts } = await load('carro'), S = 1.12, M = S / 4.36 // metros para o tamanho do objeto
  const root = new THREE.Group(), P = {}
  const look = { bancos: { tint: '#5a78d8', gain: 0.4, fill: 0.012, rim: 0.2 }, cabine: { tint: '#5a78d8', gain: 0.3, fill: 0.008, rim: 0.14 }, painel: { tint: ICE, gain: 0.55, fill: 0.012, rim: 0.2 }, volante: { tint: ICE, gain: 0.6, fill: 0.01, rim: 0.2 }, chassi: { gain: 0.35, fill: 0.01, rim: 0.15 }, vidro: { tint: ICE, gain: 0.8, fill: 0.012, rim: 0.3 } }
  for (const p of parts) {
    const wheel = /^(roda|freio)/.test(p.n)
    const m = mesh(p, u, { size: S, tint: BLUE, fill: 0.03, rim: 0.5, gain: 0.85, ...(wheel ? { gain: 0.34, rim: 0.3, width: 0.9, halo: 0.08 } : look[p.n]) })
    const c = p.box.getCenter(V())
    if (wheel) { m.position.copy(c).negate(); P[p.n] = group(m); P[p.n].position.copy(c); P[p.n].inner = m } else P[p.n] = group(m)
    P[p.n].box = p.box; root.add(P[p.n])
  }
  // A malha não traz a parte elétrica: bateria no assoalho, um motor por eixo, inversor e cabos.
  const front = P.rodaFrontL.position, rear = P.rodaRearL.position, dir = Math.sign(front.z - rear.z), mid = (front.z + rear.z) / 2, long = Math.abs(front.z - rear.z)
  const pack = new THREE.Group(), cells = []
  pack.add(shape(box(1.3 * M, 0.12 * M, long * 0.7), u, { tint: ORANGE, fill: 0.05, rim: 0.3, power: 0.9 }))
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    const w = 0.58 * M, d = (long * 0.7) / 8 - 0.02 * M, x = s * 0.31 * M, z = ((i - 3.5) / 8) * long * 0.7
    pack.add(shape(box(w, 0.09 * M, d, x, 0, z), u, { tint: GOLD, body: false, power: 0.5 }))
    for (let k = 1; k < 9; k++) cells.push(x - w / 2 + (w * k) / 9, 0.045 * M, z - d / 2, x - w / 2 + (w * k) / 9, 0.045 * M, z + d / 2)
  }
  pack.add(wire(cells, u, { tint: GOLD, power: 0.3 }))
  pack.position.set(0, 0.2 * M, mid)
  const motor = (z) => {
    const g = new THREE.Group(), fins = []
    for (let i = 0; i < 15; i++) fins.push(...circle(0.155 * M, 0, 40).map((v, k) => (k % 3 === 1 ? (i - 7) * 0.024 * M : v)))
    const wind = []
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; wind.push(Math.cos(a) * 0.1 * M, -0.2 * M, Math.sin(a) * 0.1 * M, Math.cos(a + 0.4) * 0.1 * M, 0.2 * M, Math.sin(a + 0.4) * 0.1 * M) }
    const turn = group(wire(wind, u, { tint: ORANGE, power: 0.8 }), shape(rod(0.035 * M, 1.1 * M, 12), u, { tint: ICE, power: 0.5 }))
    g.add(shape(rod(0.15 * M, 0.4 * M, 40), u, { tint: ICE, fill: 0.05, rim: 0.6 }), wire(fins, u, { tint: ICE, power: 0.6 }), turn, shape(box(0.2 * M, 0.16 * M, 0.24 * M, 0.17 * M, 0.02 * M, 0), u, { tint: ICE, power: 0.6 }))
    g.rotation.z = Math.PI / 2; g.position.set(0, front.y, z); g.turn = turn
    return g
  }
  const motors = [motor(front.z), motor(rear.z)]
  const inverter = shape(box(0.46 * M, 0.13 * M, 0.3 * M), u, { tint: ICE, fill: 0.05, power: 0.9 }); inverter.position.set(0, front.y + 0.27 * M, front.z - dir * 0.1 * M)
  const run = (a, b, c) => path(new THREE.CatmullRomCurve3([a, b, c]).getPoints(16).map((p) => p.toArray()))
  const cable = []
  for (const x of [-0.06, 0, 0.06]) cable.push(...run(V(x * M, front.y + 0.2 * M, front.z), V(x * M, 0.32 * M, front.z - dir * 0.35 * M), V(x * M, 0.26 * M, mid + dir * long * 0.33)), ...run(V(x * M, rear.y + 0.1 * M, rear.z), V(x * M, 0.32 * M, rear.z + dir * 0.3 * M), V(x * M, 0.26 * M, mid - dir * long * 0.33)))
  const cables = wire(cable, u, { tint: ORANGE, power: 1, width: 1.6 })
  root.add(pack, ...motors, inverter, cables)
  root.position.y = -0.17
  const apart = [
    [P.capo, V(0, 0.2, dir * 0.12)], [P.teto, V(0, 0.27, 0)], [P.portaL, V(Math.sign(P.portaL.box.max.x + P.portaL.box.min.x) * 0.26, 0.02, 0)], [P.portaR, V(Math.sign(P.portaR.box.max.x + P.portaR.box.min.x) * 0.26, 0.02, 0)],
    [P.traseira, V(0, 0.12, -dir * 0.2)], [P.vidro, V(0, 0.24, dir * 0.03)], [P.carroceria, V(0, 0.13, 0)], [P.bancos, V(0, 0.05, 0)], [P.cabine, V(0, 0.05, 0)], [P.painel, V(0, 0.06, 0)], [P.volante, V(0, 0.08, 0)], [pack, V(0, -0.09, 0)], [inverter, V(0, 0.09, dir * 0.05)],
    ...['FrontL', 'FrontR', 'RearL', 'RearR'].flatMap((w) => { const s = Math.sign(P[`roda${w}`].position.x); return [[P[`roda${w}`], V(s * 0.2, 0, 0)], [P[`freio${w}`], V(s * 0.09, 0, 0)]] }),
  ].filter(([o]) => o)
  const wheel = P[front.x * dir > 0 ? 'freioFrontL' : 'freioFrontR']
  return {
    root, apart, floor: -0.17, ring: 0.62, face: dir > 0 ? 0.62 : 0.62 + Math.PI,
    names: [{ name: 'Motor elétrico', to: motors[0], heat: motors }, { name: 'Direção', to: P.volante, at: P.volante.box.getCenter(V()), heat: [P.volante] }, { name: 'Freios', to: wheel, heat: ['FrontL', 'FrontR', 'RearL', 'RearR'].map((w) => P[`freio${w}`]) }, { name: 'Bateria', to: pack, heat: [pack] }, { name: 'Painel e telemetria', to: P.painel, at: P.painel.box.getCenter(V()), heat: [P.painel] }],
    tick({ dt }) { for (const w of ['FrontL', 'FrontR', 'RearL', 'RearR']) P[`roda${w}`].rotation.x += dt * dir * 1.6; for (const m of motors) m.turn.rotation.y += dt * 5 },
  }
}

/** Monta uma árvore de juntas: cada peça gira em torno do próprio eixo, presa à anterior. */
function jointed(head, u, k, look) {
  const list = head.parts.map((p, i) => {
    const o = new THREE.Group(), home = V(...p.o).multiplyScalar(k), q = new THREE.Quaternion(p.q[1], p.q[2], p.q[3], p.q[0])
    o.position.copy(home); o.quaternion.copy(q)
    if (p.f) o.add(mesh(p, u, { size: head.size * k, ...look(p.n, i) }))
    return { p, o, home, q, axis: p.a && V(...p.a), name: p.n, spin: new THREE.Quaternion() }
  })
  const root = new THREE.Group()
  list.forEach((n) => (n.p.p >= 0 ? list[n.p.p].o : root).add(n.o))
  // z para cima vira y para cima; a frente fica virada para quem olha
  root.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  const by = Object.fromEntries(list.map((n) => [n.name, n]))
  return { root, list, by, set(name, a) { const n = by[name], [lo, hi] = n.p.l; n.o.quaternion.copy(n.q).multiply(n.spin.setFromAxisAngle(n.axis, clamp(a, lo, hi))) } }
}

/** Robô humanoide que anda no lugar e acena quando é aberto. */
export async function robot(u) {
  const head = await load('robo'), k = 1.06 / (head.hi[2] - head.lo[2])
  const J = jointed(head, u, k, (n) => (/hip|ankle|shoulder|elbow|wrist|waist/.test(n) ? { tint: ICE, gain: 0.62, rim: 0.45, fill: 0.02 } : { tint: BLUE, gain: /hand/.test(n) ? 0.5 : 0.72, rim: 0.5, fill: 0.03 }))
  const holder = group(J.root), at = -0.53 - head.lo[2] * k
  J.root.position.y = at
  // O que há dentro do tronco: computador e bateria.
  const torso = J.by.torso_link.o, core = group(shape(box(0.07, 0.09, 0.05), u, { tint: ORANGE, fill: 0.08, rim: 0.4, power: 0.9 }), shape(box(0.05, 0.06, 0.056), u, { tint: GOLD, body: false })), pack = group(...[0, 1, 2, 3].map((i) => shape(box(0.05, 0.075, 0.016, 0, 0, (i - 1.5) * 0.019), u, { tint: GOLD, fill: 0.04, power: 0.7 })))
  core.position.set(0.0, 0, 0.2); pack.position.set(-0.01, 0, 0.09); torso.add(core, pack)
  const eye = V(0.05, 0, 0.36)
  const moves = J.list.filter((n) => n.p.p >= 0)
  let hello = 0
  return {
    root: holder, floor: -0.53, ring: 0.36, high: 0.93, face: -0.45, joints: J,
    names: [{ name: 'Câmeras e sensores', to: torso, at: eye, heat: [] }, { name: 'Computador', to: core, heat: [core] }, { name: 'Bateria', to: pack, heat: [pack] }, { name: 'Mão', to: J.by.left_wrist_yaw_link.o, at: V(0.08, 0, 0), heat: [J.by.left_wrist_yaw_link.o] }, { name: 'Motor do joelho', to: J.by.left_knee_link.o, heat: [J.by.left_knee_link.o.children[0]] }, { name: 'Equilíbrio', to: J.by.left_ankle_roll_link.o, heat: [J.by.left_ankle_roll_link.o] }],
    tick({ t, dt, split, open }) {
      const s = Math.sin(t / 620), c = Math.cos(t / 620), still = 1 - split
      hello += ((open > 0.6 && split < 0.2 && (t / 1000) % 14 < 4 ? 1 : 0) - hello) * Math.min(1, dt * 3)
      for (const [side, d, m] of [['left', s, 1], ['right', -s, -1]]) {
        const lift = Math.max(0, m * c)
        J.set(`${side}_hip_pitch_link`, (-0.32 * d - 0.25 * lift - 0.12) * still); J.set(`${side}_knee_link`, (0.28 + 0.75 * lift) * still); J.set(`${side}_ankle_pitch_link`, (-0.16 + 0.3 * d - 0.35 * lift) * still)
        const wave = side === 'right' ? hello : 0
        J.set(`${side}_shoulder_pitch_link`, (0.42 * d + 0.1) * still * (1 - wave) - 1.1 * wave); J.set(`${side}_shoulder_roll_link`, m * (0.18 + 0.35 * split) * (1 - wave) - 0.95 * wave)
        J.set(`${side}_shoulder_yaw_link`, wave * 0.5 * Math.sin(t / 160)); J.set(`${side}_elbow_link`, 0.75 * (1 - wave) + -0.6 * wave)
        for (const [n, a] of [['index_0', 0.5], ['index_1', 0.6], ['middle_0', 0.5], ['middle_1', 0.6]]) J.set(`${side}_hand_${n}_link`, -m * a * (1 - wave) * (0.8 + 0.2 * Math.sin(t / 900)))
      }
      J.set('waist_yaw_link', 0.12 * s * still)
      holder.position.y = Math.abs(c) * 0.008 * still + split * 0.13
      for (const n of moves) n.o.position.copy(n.home).multiplyScalar(1 + split * (/thumb|index|middle/.test(n.name) ? 0.4 : 0.42))
      core.position.x = split * 0.16; pack.position.x = -0.01 - split * 0.17
    },
  }
}

const bend = (p, a, b, c) => { const u = V(p[b].x - p[a].x, p[b].y - p[a].y, p[b].z - p[a].z), v = V(p[c].x - p[b].x, p[c].y - p[b].y, p[c].z - p[b].z); return u.angleTo(v) }
/** Ângulos das juntas da mão da pessoa: [abertura, junta 1, junta 2, junta 3] por dedo, e o polegar. */
export function fingers(world) {
  const palm = V(world[9].x - world[0].x, world[9].y - world[0].y, world[9].z - world[0].z)
  const across = V(world[17].x - world[5].x, world[17].y - world[5].y, world[17].z - world[5].z).normalize()
  const four = [5, 9, 13, 17].map((m) => {
    const d = V(world[m + 1].x - world[m].x, world[m + 1].y - world[m].y, world[m + 1].z - world[m].z).normalize()
    // Aberto para o lado só conta com o dedo esticado.
    const straight = clamp(d.dot(palm.clone().normalize()))
    return [d.dot(across) * straight, bend(world, 0, m, m + 1), bend(world, m, m + 1, m + 2), bend(world, m + 1, m + 2, m + 3)]
  })
  const reach = Math.hypot(world[4].x - world[17].x, world[4].y - world[17].y, world[4].z - world[17].z) / palm.length()
  // Ponta com ponta: a pinça da pessoa precisa fechar também na mão robótica, que tem outras medidas.
  const pinch = 1 - smooth(0.2, 0.7, Math.hypot(world[4].x - world[8].x, world[4].y - world[8].y, world[4].z - world[8].z) / palm.length())
  return { four, pinch: pinch * (1 - smooth(1.8, 2.6, four[1][1] + four[1][2])), thumb: [bend(world, 1, 2, 3), bend(world, 2, 3, 4), reach] }
}
/** Posição da palma no espaço da tela. A malha é de uma mão direita: a direita, no espelho, aparece virada. */
export function palmTurn(world, right) {
  const at = (i) => V((right ? 1 : -1) * world[i].x, -world[i].y, -world[i].z), up = at(9).sub(at(0)).normalize(), side = at(5).sub(at(17)); side.addScaledVector(up, -side.dot(up)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, V().crossVectors(side, up)))
}

/** Mão robótica: copia a mão da pessoa. Sem mão à vista, faz uma demonstração. */
export async function hand(u) {
  const head = await load('mao'), k = 1.16 / (head.hi[0] - head.lo[0])
  const J = jointed(head, u, k, (n) => (/forearm/.test(n) ? { tint: BLUE, gain: 0.35, rim: 0.3, fill: 0.012, every: 2 } : /knuckle|middle|wrist/.test(n) ? { tint: ICE, gain: 0.7, rim: 0.5, every: 2 } : { tint: BLUE, gain: 0.8, rim: 0.6, every: 2 }))
  const base = J.by.rh_forearm.o
  // Na malha, o punho gira um quarto de volta em relação ao antebraço: aqui a palma fica alinhada com a base.
  J.by.rh_forearm.q.setFromAxisAngle(V(0, 0, 1), -Math.PI / 2); base.quaternion.copy(J.by.rh_forearm.q); base.position.set(0, 0, 0)
  // No modelo os dedos apontam para z, a palma para -y e o indicador para x.
  J.root.quaternion.setFromAxisAngle(V(1, 0, 0), -Math.PI / 2)
  const turn = group(J.root), root = group(turn), wrist = 0.247 * k
  turn.position.y = 0.02
  J.root.position.y = -wrist
  // Tendões: fios do antebraço até a palma.
  const cords = []
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, r = 0.028 * k; cords.push(...path(Array.from({ length: 9 }, (_, j) => { const s = j / 8, q = r * (1 - 0.55 * s); return [Math.cos(a + s * 0.5) * q, Math.sin(a + s * 0.5) * q * 0.7, (0.04 + s * 0.2) * k] }))) }
  base.add(wire(cords, u, { tint: ORANGE, power: 0.45 }))
  const names = ['ff', 'mf', 'rf', 'lf'], now = names.map(() => [0, 0.2, 0.2, 0.1]), thumb = [0.2, 0.2, 1.1], face = new THREE.Quaternion(), rest = new THREE.Quaternion(), wantTurn = new THREE.Quaternion()
  let mirror = 1, follow = 0, pinch = 0
  const tips = dots(new Array(15).fill(0), u, { tint: '#ffffff', size: 12 }); root.add(tips)
  const ends = ['ff', 'mf', 'rf', 'lf', 'th'].map((n) => J.by[`rh_${n}distal`].o), v = V()
  return {
    root, floor: -0.5, ring: 0.36, face: 0, still: true,
    names: [{ name: 'Pontas sensíveis', to: ends[1], at: V(0, 0, 0.02 * k), heat: ends.slice(0, 4) }, { name: 'Juntas', to: J.by.rh_ffmiddle.o, heat: ['ff', 'mf', 'rf', 'lf'].map((n) => J.by[`rh_${n}middle`].o.children[0]) }, { name: 'Polegar', to: J.by.rh_thmiddle.o, heat: [J.by.rh_thproximal.o] }, { name: 'Palma', to: J.by.rh_palm.o, at: V(0, 0, 0.05 * k), heat: [J.by.rh_palm.o.children[0]] }, { name: 'Tendões', to: base, at: V(0, 0, 0.12 * k), heat: [base.children[1]] }],
    get following() { return follow > 0.5 },
    tick({ t, dt, split, hands = [] }) {
      const h = hands.find((q) => q.world && q.seen !== false), ease = Math.min(1, dt * 14)
      follow += ((h ? 1 : 0) - follow) * Math.min(1, dt * 4)
      if (h) {
        const f = fingers(h.world), right = h.whose !== 'left'
        mirror = right ? -1 : 1
        f.four.forEach((q, i) => q.forEach((x, j) => (now[i][j] += (x - now[i][j]) * ease)))
        pinch += (f.pinch - pinch) * ease
        f.thumb.forEach((x, j) => (thumb[j] += (x - thumb[j]) * ease))
        // A palma da pessoa vira a do robô, com o antebraço quase em pé.
        wantTurn.copy(palmTurn(h.world, right))
      } else {
        // Uma onda que passa pelos dedos, um de cada vez.
        now.forEach((q, i) => { const w = 0.5 - 0.5 * Math.cos(clamp(((t / 1000 + (3 - i) * 0.22) % 4.4) / 2.4) * TAU); [0.05 * (1.5 - i), 0.1 + 1.25 * w, 0.12 + 1.35 * w, 0.08 + 0.8 * w].forEach((x, j) => (q[j] += (x - q[j]) * ease)) })
        pinch += (0 - pinch) * ease
        const w = 0.5 - 0.5 * Math.cos(clamp(((t / 1000 + 4.0) % 4.4) / 2.4) * TAU); [0.15 + 0.3 * w, 0.15 + 0.6 * w, 1.25 - 0.6 * w].forEach((x, j) => (thumb[j] += (x - thumb[j]) * ease))
        wantTurn.setFromAxisAngle(V(0, 1, 0), -0.35 + 0.55 * Math.sin(t / 2600))
      }
      face.slerp(wantTurn, ease); turn.quaternion.copy(face); root.scale.x = mirror
      names.forEach((n, i) => {
        const near = i ? 0 : pinch, [out, a, b, c] = now[i].map((x, j) => x + ([0, 0.72, 0.95, 0.5][j] - x) * near)
        J.set(`rh_${n}knuckle`, (i < 2 ? -1 : 1) * out * 0.8); J.set(`rh_${n}proximal`, a * 1.05); J.set(`rh_${n}middle`, b); J.set(`rh_${n}distal`, c)
      })
      const across = 1 - smooth(0.55, 1.15, thumb[2])
      const lean = (a, b) => a + (b - a) * pinch
      J.set('rh_thbase', lean(0.95 * across, 0.62)); J.set('rh_thproximal', lean(0.25 + 0.9 * across, 1.16)); J.set('rh_thmiddle', lean(0.5 * thumb[0], 0.25)); J.set('rh_thdistal', lean(thumb[1], 0.45))
      for (const n of J.list) if (n.p.p >= 0) n.o.position.copy(n.home).multiplyScalar(1 + split * (n.name === 'rh_wrist' ? 0.04 : n.name === 'rh_palm' ? 0.7 : 0.3))
      turn.position.y = 0.02 - split * 0.16
      const p = tips.geometry.attributes.position
      ends.forEach((e, i) => { e.getWorldPosition(v); root.worldToLocal(v); p.setXYZ(i, v.x, v.y, v.z) }); p.needsUpdate = true
    },
  }
}

const LOBES = { frontal: ['#4a7dff', V(0, 0.05, -0.2)], parietal: ['#5ac8ff', V(0, 0.2, 0.06)], temporal: ['#7a6bff', V(0, -0.07, -0.03)], occipital: ['#46a0ff', V(0, 0.03, 0.22)], cerebelo: ['#9ab8ff', V(0, -0.17, 0.12)] }
/** Cérebro: as regiões se acendem uma de cada vez, com sinais passando entre elas. */
export async function brain(u) {
  const { parts } = await load('cerebro'), S = 0.98, root = new THREE.Group(), P = {}, apart = []
  for (const p of parts) {
    const n = p.n.replace(/[LR]$/, ''), side = p.n.endsWith('L') ? -1 : p.n.endsWith('R') ? 1 : 0, look = LOBES[n]
    const m = mesh(p, u, look ? { size: S, tint: look[0], fill: 0.02, rim: 0.42, gain: 0.5, width: 1, halo: 0.12, every: 5 } : { size: S, tint: GOLD, fill: 0.05, rim: 0.35, gain: 0.45, halo: 0.1 })
    P[p.n] = m; root.add(m)
    if (look) apart.push([m, look[1].clone().add(V(side * 0.17, 0, 0))])
    else if (n === 'tronco') apart.push([m, V(0, -0.12, 0)])
  }
  // Feixes entre regiões, com pulsos que andam por eles.
  const rnd = seeded(31), ways = [], centre = (n) => P[n].children[0].geometry.boundingBox.getCenter(V()).multiplyScalar(S * 1.02), names = Object.keys(P).filter((n) => /frontal|parietal|temporal|occipital|cerebelo/.test(n)), line = []
  for (let i = 0; i < 70; i++) {
    const a = names[Math.floor(rnd() * names.length)], b = names[Math.floor(rnd() * names.length)]
    if (a === b) { i--; continue }
    const j = () => V((rnd() - 0.5) * 0.11, (rnd() - 0.5) * 0.13, (rnd() - 0.5) * 0.2), from = centre(a).add(j()), to = centre(b).add(j()), curve = new THREE.QuadraticBezierCurve3(from, V().lerpVectors(from, to, 0.5).multiplyScalar(0.35), to)
    ways.push({ curve, at: rnd(), pace: 0.25 + rnd() * 0.35 }); line.push(...path(curve.getPoints(14).map((p) => p.toArray())))
  }
  const fibres = wire(line, u, { tint: '#5f8dff', power: 0.22 }), sparks = dots(new Array(ways.length * 3).fill(0), u, { tint: '#fff1d6', size: 6 })
  root.add(fibres, sparks)
  const v = V(), both = (n) => [P[`${n}L`], P[`${n}R`]], pin = (n, x, y, z) => ({ to: P[n], at: P[n].children[0].geometry.boundingBox.getCenter(V()).multiplyScalar(S).add(V(x, y, z)) })
  return {
    root, apart, floor: -0.46, ring: 0.42, face: 0.95,
    names: [{ name: 'Planejar e decidir', ...pin('frontalL', -0.06, 0.05, -0.1), heat: both('frontal') }, { name: 'Tato e espaço', ...pin('parietalL', -0.07, 0.08, 0), heat: both('parietal') }, { name: 'Ouvir e reconhecer', ...pin('temporalL', -0.07, 0, 0), heat: both('temporal') }, { name: 'Ver', ...pin('occipitalL', -0.04, 0.02, 0.05), heat: both('occipital') }, { name: 'Guardar lembranças', ...pin('hipocampoL', 0, 0, 0), heat: [...both('hipocampo')] }, { name: 'Equilíbrio e ritmo', ...pin('cerebeloL', -0.05, 0, 0.03), heat: both('cerebelo') }],
    tick({ dt, split }) {
      const p = sparks.geometry.attributes.position
      ways.forEach((w, i) => { w.at = (w.at + dt * w.pace) % 1; w.curve.getPoint(w.at, v); p.setXYZ(i, v.x, v.y, v.z) }); p.needsUpdate = true
      fibres.uniforms.gain.value = 1 + split * 1.4
    },
  }
}
