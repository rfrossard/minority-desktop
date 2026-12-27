#!/bin/bash
# Abre o Minority Desktop no Mac sem Node. Na primeira vez, baixa o Electron oficial para esta pasta
# (cerca de 125 MB) e confere a integridade do arquivo. Nada é instalado fora daqui.
set -euo pipefail
cd "$(dirname "$0")"
VERSAO=45.8.2
SHA_arm64=4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e
SHA_x64=5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f

MACOS=$(sw_vers -productVersion)
if [ "${MACOS%%.*}" -lt 13 ]; then
  echo "Este Mac usa o macOS $MACOS, e o app precisa do macOS 13 ou mais novo."
  exit 1
fi

# O Terminal pode estar em modo Intel em um Mac com chip Apple: vale o chip.
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then ARCO=arm64; SHA=$SHA_arm64; else ARCO=x64; SHA=$SHA_x64; fi

APP=runtime/Electron.app
# Quem já usava o Maestro não baixa o Electron outra vez.
if [ ! -d runtime ] && [ -f "../maestro-mac/runtime/pronto-$VERSAO-$ARCO" ]; then cp -Rc ../maestro-mac/runtime runtime 2>/dev/null || { rm -rf ./runtime; cp -R ../maestro-mac/runtime runtime; }; fi
if [ ! -f "runtime/pronto-$VERSAO-$ARCO" ]; then
  echo "Baixando o Electron $VERSAO ($ARCO). Só acontece na primeira vez."
  mkdir -p runtime
  curl -fL --progress-bar -o runtime/electron.zip \
    "https://github.com/electron/electron/releases/download/v$VERSAO/electron-v$VERSAO-darwin-$ARCO.zip"
  echo "$SHA  runtime/electron.zip" | shasum -a 256 -c - >/dev/null || { echo "O arquivo baixado não confere. Rode de novo."; exit 1; }
  unzip -qo runtime/electron.zip -d runtime
  touch "runtime/pronto-$VERSAO-$ARCO"
fi

echo "Abrindo o Minority Desktop. O macOS vai pedir a câmera em nome de \"Electron\" e, se você ligar a voz, o microfone."
open -n "$APP" --args "$PWD" "$@"
