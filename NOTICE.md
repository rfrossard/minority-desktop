# Código e modelos de terceiros

- **gesture-based-hci**, Copyright (c) 2026 Bryce Lewis, licença MIT: cálculo de flexão dos dedos e do plano da palma (`src/geometry.js`), adaptado, e a ideia de só disparar um movimento quando a mão assenta. https://github.com/brycelewiswork/gesture-based-hci
- **MediaPipe Tasks Vision** e os modelos **Hand Landmarker** e **Face Landmarker**, Google, licença Apache 2.0. https://github.com/google-ai-edge/mediapipe
- **Electron**, licença MIT. https://github.com/electron/electron
- **three.js**, Copyright © 2010-2026 three.js authors, licença MIT. https://github.com/mrdoob/three.js
- **Mapa do campus de Stanford** (`src/campus.json`): © colaboradores do OpenStreetMap, licença ODbL 1.0 (https://www.openstreetmap.org/copyright), com alturas de USGS Lidar, Microsoft ML Buildings (ODbL) e Esri Community Maps (CC BY 4.0), pelo Overture Maps, versão 2026-12-16.0. O arquivo derivado segue a ODbL. https://overturemaps.org
- **Objetos 3D** (`public/objetos/`), preparados por `scripts/objetos/`: malhas simplificadas, reduzidas a corpo e arestas, sem as cores, texturas e marcas originais.
  - **Carro**: “Car Concept”, Copyright © 2024 Eric Chadwick, Darmstadt Graphics Group GmbH, licença CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), do acervo glTF Sample Assets, da Khronos. Bateria, motores, inversor e cabos foram acrescentados aqui; o emblema do volante e a placa foram retirados. https://github.com/KhronosGroup/glTF-Sample-Assets
  - **Robô humanoide**: modelo do Unitree G1, Copyright (c) 2016-2023 HangZhou YuShu Technology, licença BSD de 3 cláusulas (`public/objetos/licencas/`). Computador e bateria no tronco são ilustrativos. Este app não tem relação com o fabricante. https://github.com/google-deepmind/mujoco_menagerie
  - **Mão robótica**: modelo da Shadow Hand E3M5, Shadow Robot Company, licença Apache 2.0 (`public/objetos/licencas/`), pelo MuJoCo Menagerie. Os tendões são ilustrativos.
  - **Cérebro**: “Brain for Blender”, Anderson M. Winkler, licença CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). O arquivo derivado `cerebro.bin` segue a mesma licença. Regiões do atlas de Desikan-Killiany (Desikan e outros, 2006). https://brainder.org/research/brain-for-blender/
  - **Continentes e fronteiras**: Natural Earth, domínio público, por world-atlas (Copyright 2013-2019 Michael Bostock, licença ISC). https://github.com/topojson/world-atlas
- **PDF.js** (pdfjs-dist), Copyright Mozilla Foundation, licença Apache 2.0. https://github.com/mozilla/pdf.js
- **JSZip**, licença MIT: lê o arquivo do PowerPoint para achar as animações de clique. https://www.npmjs.com/package/jszip
- **pptx-renderer** (@aiden0z/pptx-renderer), licença Apache 2.0: desenha os slides do PowerPoint. https://www.npmjs.com/package/@aiden0z/pptx-renderer
- **Bergamot Translator** (@browsermt/bergamot-translator), licença MPL 2.0, sem alterações: tradutor que roda no computador. https://github.com/browsermt/bergamot-translator
- **Modelos do Firefox Translations** (inglês com português, espanhol e francês), Mozilla e projeto Bergamot, licença MPL 2.0, sem alterações. https://github.com/mozilla/firefox-translations-models
- **sherpa-onnx** (sherpa-onnx-node 2.0.4, k2-fsa), licença Apache 2.0, sem alterações: reconhece a fala no computador. Inclui o ONNX Runtime, da Microsoft, licença MIT. https://github.com/k2-fsa/sherpa-onnx
- **Silero VAD**, licença MIT, sem alterações: percebe quando alguém fala. Copyright (c) 2020-present Silero Team. https://github.com/snakers4/silero-vad
- **Parakeet TDT 0.6B v3**, NVIDIA, licença CC BY 4.0, convertido para ONNX int8 pelo projeto sherpa-onnx. Não vem no pacote: o app baixa quando a pessoa pede. https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3

## Licença MIT (gesture-based-hci)

Copyright (c) 2026 Bryce Lewis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
