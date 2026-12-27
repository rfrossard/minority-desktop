#!/bin/bash
# Baixa os modelos do tradutor (Mozilla, MPL 2.0) para traducao/, que fica fora do git.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'P' | while read -r url arquivo; do mkdir -p "traducao/$(dirname "$arquivo")"; curl -fsSL "$url" -o "traducao/$arquivo"; case "$arquivo" in *.gz) gunzip -f "traducao/$arquivo";; esac; done
import json, urllib.request
get = lambda u: json.load(urllib.request.urlopen(u))
base = 'https://storage.googleapis.com/'
novo = get(base + 'moz-fx-translations-data--303e-prod-translations-data/db/models.json')
leve = base + 'bergamot-models-sandbox/0.3.3/'
velho = get(leve + 'registry.json')
nomes = {'lexicalShortlist': 'lex', 'model': 'model', 'vocab': 'vocab'}
for par in ['en-pt', 'pt-en']:
    for tipo, f in novo['models'][par][0]['files'].items(): print(f"{novo['baseUrl']}/{f['path']} {par.replace('-', '')}/{nomes[tipo]}.gz")
for par in ['enes', 'esen', 'enfr', 'fren']:
    for tipo in ['model', 'lex', 'vocab']: print(f"{leve}{par}/{velho[par][tipo]['name']} {par}/{tipo}")
P
