#!/usr/bin/env bash
set -euo pipefail
# Existing generated playground stays self-contained; only Pages gets icon metadata.
mkdir -p dist-pages
cp dist/rubyflam-check.html dist-pages/index.html
cp tools/page-assets/* dist-pages/
node -e 'const fs=require("node:fs");const p="dist-pages/index.html";const s=fs.readFileSync(p,"utf8");if(s.split("</head>").length!==2)throw Error("expected one head");fs.writeFileSync(p,s.replace("</head>","\n<!-- kinotch-app-icons -->\n</head>"));'
cli=$(mktemp --suffix=.mjs)
trap 'rm -f "$cli"' EXIT
curl -fsSL https://raw.githubusercontent.com/kinoko34077/kinotch-site-kit/8222343c0c218e30f9be0f2c8addd98edef324e8/packages/features/app-icons.mjs -o "$cli"
node "$cli" apply dist-pages .devflow/app-icons.json
node "$cli" verify dist-pages .devflow/app-icons.json
sha256sum dist-pages/index.html
