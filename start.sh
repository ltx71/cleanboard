#!/usr/bin/env sh
# 净界 CleanBoard · macOS / Linux 启动脚本
set -e
cd "$(dirname "$0")"
PORT="${PORT:-8787}"
export PORT
echo "净界 CleanBoard 启动中… http://localhost:${PORT}"
exec node server/index.js
