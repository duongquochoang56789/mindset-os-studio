#!/bin/zsh
set -e
cd "$(dirname "$0")"
PORT="${PORT:-3456}"
URL="http://127.0.0.1:${PORT}"
echo "Đang khởi động Mindset OS Studio tại ${URL} ..."
node server.mjs &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

for i in {1..30}; do
  if curl -fsS "${URL}/api/health" >/dev/null 2>&1; then
    open "${URL}"
    break
  fi
  sleep 0.2
done

wait $SERVER_PID
