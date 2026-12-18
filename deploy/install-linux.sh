#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# 鸿鸿小私厨自托管版 · Linux 一键部署脚本
# 用法：
#   bash deploy/install-linux.sh                        # 默认使用 Docker Compose 部署
#   bash deploy/install-linux.sh --mode systemd         # 裸机 Node.js 22+ + systemd 部署
#   FAMILY_INVITE_CODE=myhome88 bash deploy/install-linux.sh
# ==============================================================================

MODE="docker"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-docker}"
      shift 2
      ;;
    *)
      shift
      ;;
  esac
done

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "==> [1/4] 检查并初始化 .env 与持久化目录..."
mkdir -p "$PROJECT_DIR/data/uploads"

if [[ ! -f "$PROJECT_DIR/.env" ]]; then
  cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
  RANDOM_SECRET="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  sed -i.bak "s|^JWT_SECRET=.*|JWT_SECRET=${RANDOM_SECRET}|" "$PROJECT_DIR/.env" && rm -f "$PROJECT_DIR/.env.bak"

  if [[ -n "${FAMILY_INVITE_CODE:-}" ]]; then
    sed -i.bak "s|^FAMILY_INVITE_CODE=.*|FAMILY_INVITE_CODE=${FAMILY_INVITE_CODE}|" "$PROJECT_DIR/.env" && rm -f "$PROJECT_DIR/.env.bak"
  fi
  chmod 600 "$PROJECT_DIR/.env"
  echo "    已自动生成 .env（JWT_SECRET 已随机化）"
else
  echo "    检测到已有 .env，保留现有配置"
fi

if [[ "$MODE" == "docker" ]]; then
  echo "==> [2/4] 检查 Docker 与 Docker Compose..."
  if ! command -v docker >/dev/null 2>&1; then
    echo "错误：未检测到 docker，请先安装 Docker（https://docs.docker.com/engine/install/）或改用 --mode systemd"
    exit 1
  fi

  echo "==> [3/4] 构建并启动容器..."
  docker compose up -d --build

  echo "==> [4/4] 等待服务就绪并验证健康检查..."
  PORT_NUM="$(grep -E '^PORT=' .env | cut -d= -f2 || true)"
  PORT_NUM="${PORT_NUM:-3000}"
  for i in $(seq 1 20); do
    if curl -fsS "http://127.0.0.1:${PORT_NUM}/api/health" >/dev/null 2>&1; then
      echo ""
      echo "部署成功！服务已就绪："
      curl -fsS "http://127.0.0.1:${PORT_NUM}/api/health"
      echo ""
      echo "访问地址：http://<你的服务器IP>:${PORT_NUM}"
      echo "强烈建议：参考 deploy/Caddyfile.example 或 deploy/nginx.conf.example 配置域名与 HTTPS。"
      exit 0
    fi
    sleep 1
  done
  echo "警告：服务在 20 秒内未通过健康检查，请执行 'docker compose logs -f' 查看日志。"
  exit 1
elif [[ "$MODE" == "systemd" ]]; then
  echo "==> [2/4] 检查 Node.js 版本（要求 >= 22.5）..."
  if ! command -v node >/dev/null 2>&1; then
    echo "错误：未检测到 node，请先安装 Node.js 22 LTS"
    exit 1
  fi
  NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  if [[ "$NODE_MAJOR" -lt 22 ]]; then
    echo "错误：当前 Node.js 版本 $(node -v) 过低，需要 >= v22.5（内置 node:sqlite）"
    exit 1
  fi

  echo "==> [3/4] 安装依赖并构建前端..."
  npm --prefix "$PROJECT_DIR/backend" ci --omit=dev
  npm --prefix "$PROJECT_DIR/frontend" ci
  npm --prefix "$PROJECT_DIR/frontend" run build

  echo "==> [4/4] 写入并启动 systemd 服务（需要 sudo 权限）..."
  SERVICE_FILE="/etc/systemd/system/honghong-kitchen.service"
  RUN_USER="${SUDO_USER:-$(whoami)}"
  sed \
    -e "s|__WORKDIR__|${PROJECT_DIR}|g" \
    -e "s|__USER__|${RUN_USER}|g" \
    -e "s|__NODE_BIN__|$(command -v node)|g" \
    "$PROJECT_DIR/deploy/honghong-kitchen.service" | sudo tee "$SERVICE_FILE" >/dev/null

  sudo systemctl daemon-reload
  sudo systemctl enable --now honghong-kitchen.service
  sleep 2
  sudo systemctl status honghong-kitchen.service --no-pager
else
  echo "错误：不支持的 --mode=${MODE}，可选值：docker | systemd"
  exit 1
fi
