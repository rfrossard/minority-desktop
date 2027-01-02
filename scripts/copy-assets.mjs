// Copia os arquivos wasm do MediaPipe para o app: nada é baixado em tempo de uso.
import { cpSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
mkdirSync(root + 'public/wasm', { recursive: true })
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'])
  cpSync(root + 'node_modules/@mediapipe/tasks-vision/wasm/' + f, root + 'public/wasm/' + f)
// O tradutor roda em um worker clássico, fora do empacotador. O site não o leva.
if (!process.argv.includes('web')) {
  mkdirSync(root + 'public/traducao/motor', { recursive: true })
  for (const f of ['translator-worker.js', 'bergamot-translator-worker.js', 'bergamot-translator-worker.wasm'])
    cpSync(root + 'node_modules/@browsermt/bergamot-translator/worker/' + f, root + 'public/traducao/motor/' + f)
}
