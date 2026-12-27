// Conversa com o lado do app que lê pastas e fontes. Fora do Electron, tudo vem vazio.
async function call(name, body) {
  const r = await fetch(`api/${name}`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) })
  const v = await r.json()
  if (v.error) throw new Error(v.error)
  return v
}
export const api = {
  library: () => call('library').catch(() => ({ videos: [], decks: [] })),
  state: () => call('library-state').catch(() => null),
  rev: () => call('library-rev').then((r) => r.rev).catch(() => 0),
  whats: () => call('whats').catch(() => ({ whats: null })),
  voice: () => call('voice').catch(() => ({ ready: false, total: 0, got: 0 })),
  config: () => call('config').catch(() => ({ feeds: [], folders: [], pins: [], people: [], box: { path: '', files: [] } })),
  news: (force) => call(`news${force ? '?force=1' : ''}`).catch(() => ({ items: [], failed: [], offline: true })),
  people: (id) => call(`people${id ? `?id=${encodeURIComponent(id)}` : ''}`).catch(() => ({ items: [], offline: true })),
  newsFrom: (url) => call(`news-from?url=${encodeURIComponent(url)}`).catch(() => ({ items: [] })),
  curate: () => call('curate').catch(() => ({ items: [] })),
  taste: () => call('taste').catch(() => ({})),
  send: (name, body = {}) => call(name, body),
}
