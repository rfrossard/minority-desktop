// O mesmo app, montado para o navegador: a parte do Electron que lê fontes e pastas roda dentro da página.
import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { WEB_TEXTS } from './scripts/textos-web.mjs'

const { productName } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))
const at = (f) => fileURLToPath(new URL(f, import.meta.url)), none = at('./src/web/none.js')
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:",
  // Blob da Vercel: por aí sobem os arquivos da conta. i.ytimg.com: capas dos vídeos.
  "connect-src 'self' https://vercel.com https://*.vercel-storage.com https://i.ytimg.com", "worker-src 'self'", 'frame-src https://www.youtube-nocookie.com https://www.instagram.com', "object-src 'none'", "base-uri 'none'", "form-action 'self'",
].join('; ')

// O que a entrada baixa antes, com o tamanho de cada um para a barra do andamento.
const HEAVY = ['wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm', 'models/hand_landmarker.task', 'models/face_landmarker.task', ...['carro', 'robo', 'mao', 'cerebro', 'terra'].map((n) => `objetos/${n}.bin`)].map((f) => [f, statSync(at(`./public/${f}`)).size])

export default defineConfig({
  define: { __HEAVY__: JSON.stringify(HEAVY), __WEB__: 'true', 'process.pid': '1' },
  resolve: { alias: { 'node:fs': at('./src/web/fs.js'), 'node:path': at('./src/web/path.js'), 'node:stream': none, 'node:os': none, 'node:crypto': none, 'node:child_process': none } },
  plugins: [{
    name: 'site', enforce: 'pre',
    transform(code, id) {
      if (!/\/(src|electron)\/[^?]*\.c?js$/.test(id) || /node_modules|\/src\/en\.js$/.test(id)) return
      return { code: WEB_TEXTS.reduce((s, [mac, web]) => s.replaceAll(mac, web), code), map: null }
    },
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%APP_NAME%', productName)
      .replace(/(Content-Security-Policy" content=")[^"]*/, `$1${CSP}`)
      .replace('<body>', '<body class="outside">')
      .replace('src="/src/main.js"', 'src="/src/web/main.js"')
      .replace('</title>', '</title>\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <meta name="description" content="A glass wall you control with your hands, through your webcam. Uma parede de vidro comandada com as mãos, pela câmera." />') },
  }],
  worker: { format: 'es' },
  build: { outDir: 'dist-web', target: ['chrome120', 'edge120', 'safari17.4', 'firefox125'], assetsInlineLimit: 0 },
})
