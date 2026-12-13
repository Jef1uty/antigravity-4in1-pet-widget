#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "===================================================="
echo "  Antigravity 四合一桌宠挂件 安装"
echo "===================================================="
echo "请先完全退出 Antigravity，然后按回车继续..."
read -r
node "$SCRIPT_DIR/setup.cjs"
echo "[完成] 安装成功！请重新启动 Antigravity。"
