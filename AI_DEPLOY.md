# AI Agent 一键部署指南（Linux 服务器 · AI_DEPLOY.md）

本文档专为 AI 编程/运维助手（Claude Code、Cursor、Codex、Antigravity、OpenClaw 等）编写。当用户要求你将「鸿鸿小私厨自托管版」部署到其个人 Linux 服务器时，请严格按以下阶段顺序执行，并遵守安全边界。

---

## 0. 核心铁律（MUST FOLLOW）

1. **严禁明文泄露或提交密钥**：`.env`、`JWT_SECRET`、`FAMILY_INVITE_CODE`、SSL 私钥与 `data/` 目录绝对不要提交到 Git 仓库，也不要在公开日志中打印完整密钥。
2. **严禁不设访问保护直接公网裸奔**：部署前必须询问或为用户生成一个 `FAMILY_INVITE_CODE`（家庭注册邀请码）写入 `.env`，避免陌生人注册。
3. **严禁覆盖或清空已有 `data/` 目录**：如服务器已存在 `data/kitchen.sqlite` 或 `data/uploads/`，升级部署时必须保留原目录并先做快照备份。
4. **遇到需用户决定的项要简明确认**：在开始前仅确认 2 件事（若用户已在指令中给出则无需再问）：
   * 部署目录（推荐 `/opt/HonghongPersonalkitchen-Web`）与是否绑定域名（如有域名则自动配 HTTPS，否则先用 `http://<IP>:3000`）。
   * 家庭注册邀请码 `FAMILY_INVITE_CODE`（可由 Agent 随机生成并在交付时告知用户）。

---

## 1. 服务器前置检查（Preflight）

在目标 Linux 服务器上执行以下只读探针，根据结果决定走 **路线 A（Docker Compose，优先）** 还是 **路线 B（裸机 Node.js 22 + systemd）**：

```bash
uname -a
cat /etc/os-release | head -n 4
free -h && df -h /
command -v git || echo "NO_GIT"
command -v docker && docker compose version || echo "NO_DOCKER"
command -v node && node -v || echo "NO_NODE"
command -v caddy || command -v nginx || echo "NO_PROXY"
```

决策规则：
* 若已安装 `docker` 且 `docker compose version` 正常 → **直接走路线 A**。
* 若未安装 Docker 但已安装 **Node.js >= v22.5** → **走路线 B**（或询问是否安装 Docker）。
* 若两者均未安装 → 优先安装 Docker（官方脚本 `curl -fsSL https://get.docker.com | sh`）走路线 A；若服务器内存 < 512MB 或为 LXC 无 Docker 权限，则安装 Node.js 22 LTS 走路线 B。

---

## 2. 拉取代码并生成安全配置

```bash
APP_DIR="/opt/HonghongPersonalkitchen-Web"
sudo mkdir -p "$APP_DIR" && sudo chown -R "$(whoami)":"$(whoami)" "$APP_DIR"

if [ ! -d "$APP_DIR/.git" ]; then
  git clone https://github.com/wikibill/HonghongPersonalkitchen-Web.git "$APP_DIR"
else
  git -C "$APP_DIR" pull --ff-only
fi

cd "$APP_DIR"
mkdir -p data/uploads
```

生成 `.env`（如不存在）：
```bash
if [ ! -f .env ]; then
  cp .env.example .env
  JWT_SECRET="$(openssl rand -hex 32)"
  # 若用户未指定邀请码，则自动生成 8 位字母数字邀请码并记下交付给用户
  INVITE_CODE="${FAMILY_INVITE_CODE:-$(openssl rand -hex 4 | tr 'a-f' 'A-F')}"
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=${JWT_SECRET}|" .env
  sed -i "s|^FAMILY_INVITE_CODE=.*|FAMILY_INVITE_CODE=${INVITE_CODE}|" .env
  chmod 600 .env
  echo "GENERATED_FAMILY_INVITE_CODE=${INVITE_CODE}"
fi
```

---

## 3. 执行部署（二选一）

### 路线 A：Docker Compose 一键部署（推荐）

```bash
cd /opt/HonghongPersonalkitchen-Web
docker compose up -d --build
```

> 若服务器后续启用了宿主机 Caddy / Nginx 反向代理，建议修改 `docker-compose.yml` 的 `ports` 为 `"127.0.0.1:3000:3000"` 后执行 `docker compose up -d`，避免 3000 端口绕过 HTTPS 暴露。

### 路线 B：裸机 Node.js 22+ + systemd 部署

确认 `node -v` 满足 `>= v22.5.0`（支持内置 `node:sqlite`）：
```bash
cd /opt/HonghongPersonalkitchen-Web
bash deploy/install-linux.sh --mode systemd
```

---

## 4. 反向代理与自动 HTTPS（当用户提供域名时）

### 优先方案：Caddy（自动签发并续期 Let's Encrypt 证书）

1. 确认域名 A 记录已解析到当前服务器公网 IP，且云防火墙放行 `80/tcp` 与 `443/tcp`。
2. 写入 `/etc/caddy/Caddyfile`（将 `<DOMAIN>` 替换为用户域名）：
```caddyfile
<DOMAIN> {
    encode gzip zstd
    reverse_proxy 127.0.0.1:3000
}
```
3. 重载：`sudo systemctl reload caddy`。

### 备选方案：Nginx + Certbot

1. 复制 `deploy/nginx.conf.example` 到 `/etc/nginx/sites-available/honghong-kitchen`，将 `kitchen.example.com` 替换为 `<DOMAIN>`。
2. **关键校验**：确认配置中包含 `client_max_body_size 64m;`（否则导入含照片的微信小程序备份 JSON 会报 413）。
3. 启用并签发证书：
```bash
sudo ln -sf /etc/nginx/sites-available/honghong-kitchen /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d <DOMAIN> --non-interactive --agree-tos -m <USER_EMAIL>
```

---

## 5. 防火墙与自动备份（可选加固）

1. **防火墙放行**（以 `ufw` 为例，切勿关闭 SSH 22 端口）：
   * 配了域名 HTTPS：`sudo ufw allow 80/tcp && sudo ufw allow 443/tcp`
   * 仅 IP 临时访问：`sudo ufw allow 3000/tcp`
2. **每日自动备份 `./data`**（建议写入 root/用户 crontab，保留 14 天）：
```bash
sudo mkdir -p /var/backups/honghong-kitchen
(crontab -l 2>/dev/null | grep -v honghong-kitchen; echo '30 3 * * * tar -czf /var/backups/honghong-kitchen/data-$(date +\%F).tar.gz -C /opt/HonghongPersonalkitchen-Web data && find /var/backups/honghong-kitchen -name "data-*.tar.gz" -mtime +14 -delete') | crontab -
```

---

## 6. 端到端连通性验收（MUST VERIFY）

部署完成后必须执行以下全部校验，并向用户汇报结果：

```bash
# 1. 检查后端健康接口与 SQLite 7 张表状态
curl -fsS http://127.0.0.1:3000/api/health

# 2. 检查前端 SPA 首页可正常返回 HTML
curl -fsS -I http://127.0.0.1:3000/ | head -n 5

# 3. 检查注册配置是否开启家庭邀请码保护（期望 inviteRequired: true）
curl -fsS http://127.0.0.1:3000/api/auth/config

# 4. 如已绑定域名，校验 HTTPS 端到端可用
# curl -fsS https://<DOMAIN>/api/health
```

---

## 7. 常见故障自愈速查表

| 现象 | 根因 | 处理方式 |
| :--- | :--- | :--- |
| `Cannot find package 'node:sqlite'` | Node.js 版本低于 22.5 | 升级至 Node.js 22 LTS 或改用 Docker 部署 |
| 上传微信小程序备份 JSON 返回 `413` | Nginx 默认限制请求体 1MB | 在 Nginx `server` 块加 `client_max_body_size 64m;` 并 reload |
| 容器启动报 `EACCES: permission denied` 写 `/app/data` | 宿主机 `./data` 目录属主为 root | 执行 `sudo chown -R 1000:1000 /opt/HonghongPersonalkitchen-Web/data` |
| 手机端无法复制买菜清单或无法安装 PWA | 使用了纯 HTTP 而非 HTTPS | 按第 4 节绑定域名并通过 Caddy/Certbot 启用 HTTPS |

---

## 8. 最终交付给用户的信息清单

完成验收后，只向用户输出清晰精简的交付卡片：
1. **访问地址**（`https://<DOMAIN>` 或 `http://<IP>:3000`）
2. **家庭注册邀请码**（`FAMILY_INVITE_CODE`）
3. **微信小程序迁移指引**：在小程序「私厨 → 备份与导入 → 备份到微信（含照片）」导出 `.json` 后，登录网页版进入「私厨 → 备份与导入」上传即可一键还原全部菜谱与照片。
4. **数据备份路径**：`/opt/HonghongPersonalkitchen-Web/data`（及已配置的定时备份路径）。
