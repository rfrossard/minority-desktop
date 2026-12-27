// Leva a mensagem para a aba do WhatsApp Web que já está aberta; se não achar, abre uma.
// O texto chega escrito na conversa: escolher o contato e enviar é sempre da pessoa.
const { execFile } = require('node:child_process')
const run = (cmd, args, ms) => new Promise((ok) => execFile(cmd, args, { timeout: ms }, (e, out) => ok(e ? null : out.trim())))

const chrome = (app) => `on run argv
tell application "${app}"
repeat with w in windows
set i to 0
repeat with t in tabs of w
set i to i + 1
if URL of t starts with "https://web.whatsapp.com" then
set URL of t to item 1 of argv
set active tab index of w to i
set index of w to 1
activate
return "aba"
end if
end repeat
end repeat
end tell
end run`
const safari = `on run argv
tell application "Safari"
repeat with w in windows
repeat with t in tabs of w
if URL of t starts with "https://web.whatsapp.com" then
set URL of t to item 1 of argv
set current tab of w to t
set index of w to 1
activate
return "aba"
end if
end repeat
end repeat
end tell
end run`
const BROWSERS = [...['Google Chrome', 'Microsoft Edge', 'Brave Browser'].map((a) => [a, chrome(a)]), ['Safari', safari]]

/** phone: só números, com o código do país. Com ele, a conversa certa já abre. */
async function share(text, openExternal, phone = '', platform = process.platform, exec = run) {
  const url = `https://web.whatsapp.com/send?${phone ? `phone=${phone}&` : ''}text=${encodeURIComponent(String(text).slice(0, 1500))}`
  // Só pergunta a navegadores que estão abertos, para não abrir nenhum.
  if (platform === 'darwin') for (const [app, script] of BROWSERS) if (await exec('/usr/bin/pgrep', ['-x', app], 2000)) if ((await exec('/usr/bin/osascript', ['-e', script, url], 20000)) === 'aba') return 'aba'
  await openExternal(url)
  return 'nova'
}
module.exports = { share }
