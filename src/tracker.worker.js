// Rastreamento em processo separado, para o vidro e as animações não o atrasarem.
import { FaceLandmarker, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

let landmarker, files
let face = null // rastreador do rosto: só existe depois que a pessoa liga os olhos
let last = 0, tries = 0

async function start({ wasm, model, cpu }) {
  files = await FilesetResolver.forVisionTasks(wasm, true)
  const create = (delegate) =>
    HandLandmarker.createFromOptions(tries++ ? { ...files, wasmLoaderPath: `${files.wasmLoaderPath}?mao=${tries}` } : files, {
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    })
  let delegate = cpu ? 'CPU' : 'GPU'
  try {
    landmarker = await create(delegate)
  } catch {
    landmarker = await create((delegate = 'CPU'))
  }
  postMessage({ type: 'ready', delegate })
}

const hyp = (p, a, b, w, h) => Math.hypot((p[a].x - p[b].x) * w, (p[a].y - p[b].y) * h)
/** Só o que as piscadas precisam: nada do rosto sai daqui além da abertura, da posição dos olhos e do giro da cabeça. */
function eyes(frame, t) {
  const r = face.detectForVideo(frame, t), p = r.faceLandmarks[0]
  if (!p) return null
  const w = frame.width, h = frame.height, m = r.facialTransformationMatrixes[0].data
  const score = (name) => r.faceBlendshapes[0].categories.find((c) => c.categoryName === name)?.score ?? 0
  // Abertura: a altura entre as pálpebras em relação à largura do olho. A imagem não é espelhada.
  const gap = (a, b, ...lids) => lids.reduce((s, [u, d]) => s + hyp(p, u, d, w, h), 0) / lids.length / (hyp(p, a, b, w, h) || 1)
  // Onde cada olho está na imagem e, dentro dele, para que lado está a íris.
  const eye = (a, b, iris) => { const x = (p[a].x + p[b].x) / 2, y = (p[a].y + p[b].y) / 2, W = hyp(p, a, b, w, h) || 1; return [[x, y], [((p[iris].x - x) * w) / W, ((p[iris].y - y) * h) / W]] }
  const both = [eye(33, 133, 468), eye(263, 362, 473)], at = both.map((v) => v[0]), iris = both.map((v) => v[1])
  return { blink: [score('eyeBlinkRight'), score('eyeBlinkLeft')], gap: [gap(33, 133, [160, 144], [159, 145], [158, 153]), gap(263, 362, [387, 373], [386, 374], [385, 380])], at, iris, yaw: (Math.atan2(m[8], m[10]) * 180) / Math.PI }
}
async function openEyes({ model, delegate }) {
  if (face) return
  // O carregador do MediaPipe serve uma vez só: um endereço diferente faz o navegador rodá-lo de novo.
  const again = () => ({ ...files, wasmLoaderPath: `${files.wasmLoaderPath}?olhos=${++tries}` })
  const create = (d) => FaceLandmarker.createFromOptions(again(), { baseOptions: { modelAssetPath: model, delegate: d }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4, minTrackingConfidence: 0.4, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true })
  face = await create(delegate).catch(() => create('CPU'))
}

onmessage = async ({ data }) => {
  if (data.type === 'start') {
    try {
      await start(data)
    } catch (e) {
      postMessage({ type: 'error', message: String(e?.message ?? e) })
    }
    return
  }
  if (data.type === 'eyes') {
    await openEyes(data).then(() => postMessage({ type: 'eyes' }), (e) => postMessage({ type: 'eyes', message: String(e?.message ?? e) }))
    return
  }
  const { frame, t } = data
  const began = performance.now()
  try {
    last = Math.max(last + 1, t)
    const r = landmarker.detectForVideo(frame, last)
    const hands = r.landmarks.map((image, i) => ({ image, world: r.worldLandmarks[i], side: (r.handedness ?? r.handednesses)?.[i]?.[0]?.categoryName }))
    const look = data.eyes && face ? eyes(frame, last) : undefined
    // O quadro volta junto: a tela mostra exatamente a imagem que gerou os pontos.
    postMessage({ type: 'hands', hands, look, t, ms: performance.now() - began, frame }, [frame])
  } catch (e) {
    postMessage({ type: 'hands', hands: [], t, ms: 0, message: String(e?.message ?? e) })
    frame.close()
  }
}
