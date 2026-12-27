// A página só recebe isto: o caminho de um arquivo que a própria pessoa arrastou para a janela, e a ligação com o reconhecedor de voz.
const { contextBridge, ipcRenderer, webUtils } = require('electron')
contextBridge.exposeInMainWorld('maestro', {
  pathOf: (file) => webUtils.getPathForFile(file),
  hear: (audio) => ipcRenderer.send('voz', audio),
  onVoice: (fn) => ipcRenderer.on('voz', (_e, m) => fn(m)),
})
