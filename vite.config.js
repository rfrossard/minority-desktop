import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// O nome do app vive em um só lugar: productName, no package.json.
const { productName } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))

export default defineConfig({
  base: './',
  plugins: [{ name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', productName) }],
  server: { host: '127.0.0.1', port: 5173 },
  worker: { format: 'es' },
  build: { target: 'chrome130', assetsInlineLimit: 0, rollupOptions: { input: ['index.html', 'slides.html'] } },
})
