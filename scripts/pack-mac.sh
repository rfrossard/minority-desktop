#!/bin/bash
# Gera o pacote para Mac que abre sem Node. Uso: scripts/pack-mac.sh saida.zip
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(realpath -m "$1"); TMP=$(mktemp -d); P=$TMP/minority-desktop-mac
rm -rf dist; npm run build >/dev/null
mkdir "$P"; cp -a dist electron NOTICE.md mac/iniciar.sh mac/LEIA-ME.md "$P/"
# acervo/ (conteúdo próprio) e traducao/ (scripts/baixar-traducao.sh) são opcionais e ficam fora do git.
for d in acervo traducao; do if [ -d "$d" ]; then cp -a "$d" "$P/"; fi; done
node -e "const {name,productName,version,main}=JSON.parse(require('fs').readFileSync('package.json'));require('fs').writeFileSync(process.argv[1],JSON.stringify({name,productName,version,main},null,2))" "$P/package.json"
# O reconhecedor de voz para Mac, nos dois processadores. O npm confere a integridade ao baixar.
VOZ=$(node -p "require('./package.json').devDependencies['sherpa-onnx-node']"); mkdir -p "$P/voz/node_modules"
for n in node darwin-arm64 darwin-x64; do
  mkdir "$P/voz/node_modules/sherpa-onnx-$n"
  tar -xzf "$TMP/$(cd "$TMP" && npm pack --silent "sherpa-onnx-$n@$VOZ")" -C "$P/voz/node_modules/sherpa-onnx-$n" --strip-components=1
done
rm -f "$OUT"; (cd "$TMP" && zip -qr "$OUT" minority-desktop-mac); rm -r "$TMP"
