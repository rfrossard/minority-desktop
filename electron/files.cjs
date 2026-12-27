// A pasta própria do app: tudo o que aparece na parede é um arquivo comum, aqui ou nas pastas que a pessoa escolheu.
const fs = require('node:fs')
const path = require('node:path')

const TYPES = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf' }
const { isDeck, HTML } = require('./decks.cjs')
const typeOf = (file) => TYPES[path.extname(file).toLowerCase()]
const VIDEOS = 'Vídeos', DECKS = 'Apresentações'
const SUBS = /\.(srt|vtt)$/i
const inside = (file, dir) => { const r = path.relative(dir, file); return !!r && !r.startsWith('..') && !path.isAbsolute(r) }

/** `box` é a pasta própria; `pack`, a pasta com o acervo que vem no app; `trash` manda para o Lixo. */
function createBox({ box, pack, trash }) {
  const list = () => { try { return JSON.parse(fs.readFileSync(path.join(pack, 'acervo.json'), 'utf8')) } catch { return [] } }
  const ready = () => { for (const d of [VIDEOS, DECKS]) fs.mkdirSync(path.join(box, d), { recursive: true }) }

  /** Copia sem nunca escrever por cima. No disco do Mac a cópia é um clone: não ocupa espaço de novo. */
  async function put(from, name = path.basename(from)) {
    const ext = path.extname(name), base = path.basename(name, ext), dir = path.join(box, typeOf(name) === TYPES['.pdf'] || isDeck(name) ? DECKS : VIDEOS)
    const { size, mtime } = await fs.promises.stat(from)
    fs.mkdirSync(dir, { recursive: true })
    for (let n = 1; ; n++) {
      const to = path.join(dir, `${base}${n > 1 ? ` ${n}` : ''}${ext}`), old = fs.statSync(to, { throwIfNoEntry: false })
      // O mesmo arquivo, incluído de novo, não vira duas peças.
      if (old && old.size === size && Math.abs(old.mtimeMs - mtime.getTime()) < 2000) return { file: to, old: true }
      if (old) continue
      const part = path.join(dir, `.${base}.${process.pid}.parte`)
      try {
        await fs.promises.copyFile(from, part, fs.constants.COPYFILE_FICLONE)
        await fs.promises.utimes(part, mtime, mtime)
        await fs.promises.rename(part, to)
      } catch (e) { await fs.promises.rm(part, { force: true }); throw e }
      // A legenda acompanha o vídeo, com o nome que ele ganhou.
      const stem = path.basename(from, path.extname(from))
      if (!SUBS.test(from)) for (const f of await fs.promises.readdir(path.dirname(from)).catch(() => [])) if (SUBS.test(f) && f.startsWith(`${stem}.`)) await fs.promises.copyFile(path.join(path.dirname(from), f), path.join(dir, path.basename(to, ext) + f.slice(stem.length))).catch(() => {})
      // Uma página salva pelo navegador traz as imagens em uma pasta com o mesmo nome.
      if (HTML.test(from)) for (const end of ['_files', '_arquivos']) if (fs.existsSync(path.join(path.dirname(from), stem + end))) await fs.promises.cp(path.join(path.dirname(from), stem + end), path.join(dir, stem + end), { recursive: true, force: false }).catch(() => {})
      return { file: to }
    }
  }
  /** Uma pasta com index.html é uma apresentação só: vai inteira. */
  async function putFolder(from) {
    for (let n = 1; ; n++) {
      const to = path.join(box, DECKS, `${path.basename(from)}${n > 1 ? ` ${n}` : ''}`)
      if (fs.existsSync(to)) continue
      const part = path.join(box, DECKS, `.${path.basename(from)}.${process.pid}.parte`)
      try { await fs.promises.cp(from, part, { recursive: true, mode: fs.constants.COPYFILE_FICLONE, filter: (f) => !/^(node_modules|\.git)$/.test(path.basename(f)) }); await fs.promises.rename(part, to) } catch (e) { await fs.promises.rm(part, { recursive: true, force: true }); throw e }
      return to
    }
  }
  /** Leva o acervo do app para a pasta. Cada item vai uma vez: o que a pessoa apagou não volta sozinho. */
  async function install(done) {
    ready()
    for (const e of list()) {
      if (done.includes(e.id)) continue
      await put(path.join(pack, e.file), `${e.name}${path.extname(e.file)}`)
      done.push(e.id)
    }
    return done
  }
  return {
    box, ready, put, putFolder, install, inside: (file) => inside(file, box),
    async remove(file) { if (!inside(file, box) || !fs.existsSync(file)) throw new Error('Esse arquivo não está mais na pasta.'); await trash(file) },
  }
}
module.exports = { createBox, SUBS, TYPES, typeOf, inside }
