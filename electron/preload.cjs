// A página só recebe isto: o caminho de um arquivo que a própria pessoa arrastou para a janela.
const { contextBridge, webUtils } = require('electron')
contextBridge.exposeInMainWorld('maestro', { pathOf: (file) => webUtils.getPathForFile(file) })
