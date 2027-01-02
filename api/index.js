// A única função do site na Vercel. Os endereços /api/... chegam aqui pelo vercel.json.
import { createServer } from '../server/app.js'
import { blobStore } from '../server/guarda.js'

const handle = createServer({ store: blobStore(), adminHash: process.env.ADMIN_CODIGO_SHA256 })
export const GET = handle
export const POST = handle
