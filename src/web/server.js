// Pedidos ao servidor do site.
export class Denied extends Error { constructor(m, status) { super(m); this.status = status } }
export async function ask(name, body) {
  const r = await fetch(`/api/${name}`, body === undefined ? { headers: { accept: 'application/json' } } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Denied('Sem ligação com o site. Confira a internet.', 0) })
  const v = await r.json().catch(() => ({ error: 'O site não conseguiu responder agora. Tente de novo em alguns minutos.' }))
  if (!r.ok || v.error) throw new Denied(v.error ?? 'O site não conseguiu responder agora. Tente de novo em alguns minutos.', r.status)
  return v
}
/** Um arquivo sobe direto para a guarda privada. `onStep` recebe de 0 a 1. */
export async function upload(file, nome, onStep) {
  const spot = await ask('enviar', { nome, tamanho: file.size, data: file.lastModified })
  try {
    if (spot.local) { const r = await fetch(`/api/receber?id=${spot.id}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: file }); if (!r.ok) throw new Error('local') } else {
      const { uploadPresigned } = await import('@vercel/blob/client')
      await uploadPresigned(spot.caminho, file, { access: 'private', handleUploadUrl: '/api/autorizar', contentType: spot.tipo, onUploadProgress: ({ percentage }) => onStep(percentage / 100) })
    }
  } catch (e) {
    console.error('Envio:', e.message)
    await ask('apagar', { id: spot.id }).catch(() => {})
    throw new Denied('O envio não terminou. Tente de novo.', 0)
  }
  return (await ask('chegou', { id: spot.id })).arquivo
}
