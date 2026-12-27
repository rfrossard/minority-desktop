// Prepara o contorno dos continentes e das fronteiras: public/objetos/terra.bin, no mesmo formato de preparar.py.
// Uso: node terra.mjs PASTA_DO_world-atlas CAMINHO_DO_topojson-client.js
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const [atlas, client] = process.argv.slice(2), topojson = createRequire(import.meta.url)(client)
const read = (n) => JSON.parse(readFileSync(`${atlas}/${n}.json`))
const land = read('land-50m'), rough = read('land-110m'), nations = read('countries-110m')
const Q = 32000, RAD = Math.PI / 180
const at = (lo, la) => [Math.cos(la * RAD) * Math.cos(lo * RAD), Math.sin(la * RAD), -Math.cos(la * RAD) * Math.sin(lo * RAD)]
const segments = (mesh, power, least) => {
  const out = []
  for (const line of mesh.coordinates) {
    let a = line[0]
    line.forEach(([lo, la], i) => {
      if (!i || (Math.hypot((lo - a[0]) * Math.cos(la * RAD), la - a[1]) < least && i < line.length - 1)) return
      // A linha que fecha o mapa nos 180 graus e no polo não é costa.
      if (!(Math.abs(lo) > 179.9 && Math.abs(a[0]) > 179.9) && !(la < -89 || a[1] < -89)) out.push(...at(...a).map((v) => v * Q), power * Q, ...at(lo, la).map((v) => v * Q), power * Q)
      a = [lo, la]
    })
  }
  return Int16Array.from(out)
}
const rings = topojson.feature(rough, rough.objects.land).features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
const inside = (lo, la) => rings.some((p) => p.reduce((s, r) => s ^ r.reduce((c, [x, y], i) => { const [u, v] = r[(i || r.length) - 1]; return c ^ ((y > la) !== (v > la) && lo < ((u - x) * (la - y)) / (v - y) + x) }, 0), 0))
const dots = []
for (let i = 0, n = 9000; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, la = Math.asin(y) / RAD, lo = (((i * 137.50776) % 360) + 360) % 360 - 180; if (inside(lo, la)) dots.push(...at(lo, la).map((v) => Math.round(v * Q)), Q) }
const parts = [{ n: 'costa', ends: segments(topojson.mesh(land, land.objects.land), 0.85, 0.45) }, { n: 'fronteiras', ends: segments(topojson.mesh(nations, nations.objects.countries, (a, b) => a !== b), 0.35, 0.3) }, { n: 'terra', points: Int16Array.from(dots), ends: new Int16Array() }]
let head = JSON.stringify({ parts: parts.map(({ n, points, ends }) => ({ n, v: (points?.length ?? 0) / 4, f: 0, e: ends.length / 8, big: 0 })) })
head += ' '.repeat((4 - ((head.length + 4) % 4)) % 4)
const size = Buffer.alloc(4); size.writeUInt32LE(head.length)
const file = Buffer.concat([size, Buffer.from(head), ...parts.flatMap(({ points, ends }) => [points, ends].filter(Boolean).map((a) => Buffer.from(a.buffer)))])
writeFileSync(new URL('../../public/objetos/terra.bin', import.meta.url), file)
console.log(parts.map((p) => [p.n, p.points?.length / 4, p.ends.length / 8].join(' ')).join(', '), (file.length / 1e6).toFixed(2), 'MB')
