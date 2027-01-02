// Partes do Node que só o app do Mac usa. No site elas existem para a montagem, e nunca são chamadas.
const no = () => { throw new Error('Isso só existe no app do Mac.') }
export const Readable = { toWeb: no }, execFile = no, createHash = no, tmpdir = () => '/tmp'
export default { Readable, execFile, createHash, tmpdir }
