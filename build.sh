#!/usr/bin/env bash
# 把 src/ 下的数据层与应用层内联进 index.html，产出单文件、可直接部署的页面。
set -euo pipefail
cd "$(dirname "$0")"
python3 - <<'PY'
tpl = open('src/index.template.html', encoding='utf-8').read()
data = open('src/atlas-data.js', encoding='utf-8').read()
app  = open('src/app.js', encoding='utf-8').read()
out = tpl.replace('/*__DATA__*/', data).replace('/*__APP__*/', app)
open('index.html', 'w', encoding='utf-8').write(out)
print('index.html %.0f KB' % (len(out.encode('utf-8'))/1024))
PY
