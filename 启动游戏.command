#!/bin/bash
# 双击启动贪吃蛇：起本地服务器并打开浏览器
# （浏览器禁止 file:// 加载 ES Module，必须走 http://）
cd "$(dirname "$0")"
PORT=8000

# 若端口已被占用（上一次没关），直接打开页面即可
if lsof -i :$PORT -sTCP:LISTEN > /dev/null 2>&1; then
  open "http://localhost:$PORT"
  exit 0
fi

( sleep 1; open "http://localhost:$PORT" ) &
exec python3 -m http.server $PORT
