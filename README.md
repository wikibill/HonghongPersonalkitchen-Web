# 鸿鸿小私厨 · Linux 自托管 Web / PWA 版

这是微信小程序 **[HonghongPersonalkitchen](https://github.com/wikibill/HonghongPersonalkitchen)** 的**完全独立自托管重构版本**。当微信云开发 6 个月免费体验套餐到期后，你可以将整套私房菜点菜系统无缝迁移到自己的个人 Linux 服务器，**零云开发月费、零第三方平台依赖、数据 100% 掌握在自己硬盘里**。

> **AI Agent 一键部署**：如果你使用 Claude Code、Cursor、Codex、Antigravity 等 AI 编程助手连接 Linux 服务器，直接把 [AI_DEPLOY.md](./AI_DEPLOY.md) 交给它，即可全自动完成部署、HTTPS 反代与连通性验证。

---

## 核心特性

* **原汁原味新中式极简美学**：完整保留宣纸米白 `#F7F4EE`、暖白卡片 `#FCFBF8`、徽墨黑 `#24211E` 与低饱和朱砂印 `#A8382B`；衬线体标题配无衬线体正文，全站零 Emoji 与外卖式杂乱元素。
* **保留所有核心交互仪式感**：
  * **膳谱**：左侧撑满极简分类栏 + **3D 书页翻页切换** + 菜品卡片**单次 `+` 缩小飞入右下角「点好了」** + 未点菜时底部「尚未点菜」胶囊栏。
  * **点菜笺**：下单后呈现中式双线宣纸竖版点菜笺，带延迟落印的朱砂方印「大厨已接」动效，并支持 **Canvas 2D 一键保存高清点菜笺 PNG** 发到微信群。
  * **点笺 & 分步做菜**：自动合并去重买菜清单（联动家中库存），大字一屏一步做菜模式 + 多菜独立倒计时提醒。
  * **食记 & 私厨**：月历开饭记录、高频拿手菜总结、私人「大厨」膳谱与 6 位家庭码多人共享膳谱。
* **极致轻量架构（1C512M / 1C1G 小鸡即可流畅运行）**：
  * **前端**：React 19 + TypeScript + Vite（支持 PWA，手机 Safari / Chrome「添加到主屏幕」后与原生 App / 小程序无异）。
  * **后端**：Node.js 22+ Express + **内置 `node:sqlite`**（WAL 模式，无需安装 MySQL / MongoDB / Redis，零 C++ 编译依赖，单进程内存占用约 40–60 MB）。
* **100% 兼容微信小程序备份无缝迁移**：在小程序导出 `.json` 备份文件后，直接上传至本系统的「私厨 → 备份与迁移导入」，自动还原全部菜品、分类、内嵌照片、食记、库存与想吃清单。

---

## 目录结构

```text
HonghongPersonalkitchen-Web/
├── backend/                 Node.js 22+ Express + 内置 SQLite 后端
│   ├── src/
│   │   ├── config.js        环境变量与持久化 JWT 密钥管理
│   │   ├── db.js            SQLite WAL 建表与事务封装（7 张业务表）
│   │   ├── middleware/      JWT 鉴权与菜谱本成员权限校验
│   │   ├── routes/          auth / books / categories / dishes / orders / logs / extras
│   │   ├── services/        示例菜、微信小程序 JSON 兼容导入导出
│   │   ├── app.js           API 与前端静态 SPA 一体化托管
│   │   └── server.js        HTTP 启动与优雅停机
│   └── tests/api.test.js    端到端自动化测试（Node 内置 test runner）
├── frontend/                React 19 + TypeScript + Vite PWA 前端
│   ├── public/              PWA manifest 与朱砂方印图标
│   └── src/                 新中式 tokens、15 个完整页面、Canvas 点菜笺绘制器
├── deploy/                  Linux 部署脚本、systemd 单元、Caddy / Nginx 反代模板
├── Dockerfile               单镜像多阶段构建（含健康检查）
├── docker-compose.yml       一键启停编排（./data 持久化数据库与照片）
├── .env.example             环境变量配置模板（零隐私）
├── README.md                本文档
└── AI_DEPLOY.md             AI Agent 自动化一键部署指南
```

---

## 快速部署到 Linux 服务器

### 方式一：Docker Compose 一键部署（强烈推荐）

前置条件：Linux 服务器已安装 `docker` 与 `docker compose` 插件。

```bash
# 1. 拉取代码
git clone https://github.com/wikibill/HonghongPersonalkitchen-Web.git
cd HonghongPersonalkitchen-Web

# 2. 一键初始化 .env、构建镜像并启动（强烈建议设置自己的家庭注册邀请码）
FAMILY_INVITE_CODE="替换成你的家庭邀请码" bash deploy/install-linux.sh
```

脚本会自动完成：
1. 从 `.env.example` 生成 `.env` 并写入高强度随机 `JWT_SECRET`；
2. 构建前后端一体化镜像并后台启动容器；
3. 轮询 `http://127.0.0.1:3000/api/health` 验证数据库与接口正常。

常用运维命令：
```bash
docker compose logs -f          # 查看实时日志
docker compose up -d --build    # 拉取新代码后一键更新重建
docker compose down             # 停止服务（./data 数据不会丢失）
```

---

### 方式二：裸机部署（Node.js 22+ + systemd，不用 Docker）

前置条件：Linux 服务器已安装 **Node.js >= 22.5**（内置 `node:sqlite`，可通过 [NodeSource](https://github.com/nodesource/distributions) 或 `nvm` 安装）。

```bash
git clone https://github.com/wikibill/HonghongPersonalkitchen-Web.git
cd HonghongPersonalkitchen-Web

FAMILY_INVITE_CODE="替换成你的家庭邀请码" bash deploy/install-linux.sh --mode systemd
```

查看运行状态与日志：
```bash
sudo systemctl status honghong-kitchen
sudo journalctl -u honghong-kitchen -f
```

---

## 从微信小程序无缝迁移数据（云开发到期前必看）

在微信云开发免费体验套餐到期前，按以下 4 步即可把全部 200+ 道菜与照片完整迁到你的 Linux 服务器：

1. **小程序内导出**：打开微信里的「鸿鸿小私厨」→ 底部 **「私厨」→「备份与导入」→「备份到微信（含照片）」**，将生成的 `.json` 文件发给「文件传输助手」并保存到电脑或手机。
2. **注册自托管主账号**：打开部署好的 Linux 网页版，使用你设置的 `FAMILY_INVITE_CODE` 注册第一位账号（自动成为管理员并拥有私人本「大厨」）。
3. **一键导入还原**：进入网页版 **「私厨」→「备份与导入」**，点击「选择 .json 备份文件」上传刚才导出的小程序备份文件，预览确认菜品与照片数量后点「确认导入」。系统会自动把小程序 `cloud://` 照片从 base64 解码存入服务器的 `data/uploads/` 目录。
4. **家人加入**：如需与家人共用菜单，在「私厨」点击左上角切换 → **「新建家庭膳谱」**，将 6 位家庭码发给家人注册后加入即可（或在导入备份前先切到家庭膳谱再导入）。

---

## 域名、HTTPS 与手机桌面 App（PWA）体验

### 1. 配置 HTTPS（强烈推荐）
浏览器剪贴板复制、PWA 安装到桌面、安全 Cookie/密码管理均依赖 **HTTPS**。

* **最省心方案（Caddy 自动申请/续期 Let's Encrypt 证书）**：参考 [deploy/Caddyfile.example](./deploy/Caddyfile.example)。
* **Nginx + Certbot 方案**：参考 [deploy/nginx.conf.example](./deploy/nginx.conf.example)。

> **重要避坑**：使用 Nginx 反代时**务必设置 `client_max_body_size 64m;`**，否则导入包含多张照片的微信小程序备份 JSON 会触发 `413 Request Entity Too Large` 报错！

### 2. 手机「添加到主屏幕」（像原生 App 一样打开）
* **iPhone (Safari)**：访问你的 HTTPS 域名 → 底部「分享」图标 → **「添加到主屏幕」** → 命名「鸿鸿小私厨」。
* **Android (Chrome / Edge)**：访问域名 → 右上角菜单 → **「安装应用 / 添加到主屏幕」**。

---

## 运维注意事项与安全清单

1. **务必配置 `FAMILY_INVITE_CODE`**：本系统面向个人与家庭自用。如果在公网暴露服务，请在 `.env` 中设置 `FAMILY_INVITE_CODE`，防止陌生人随意注册账号占用磁盘。
2. **端口收口**：配置好 Caddy 或 Nginx 反向代理后，建议将 `docker-compose.yml` 的端口映射改为 `127.0.0.1:3000:3000`，仅对外开放 `80` / `443` 端口。
3. **数据备份极其简单**：整套系统的全部数据（SQLite 数据库 `kitchen.sqlite` + 全部菜谱照片 `uploads/` + `.jwt-secret`）都在 `./data` 目录内。建议在 Linux 服务器配置每日定时备份（使用 SQLite 在线备份命令更安全）：
   ```bash
   # 示例 crontab（每天凌晨 3:30 备份，保留最近 14 天）
   30 3 * * * tar -czf /var/backups/honghong-kitchen-$(date +\%F).tar.gz -C /opt/HonghongPersonalkitchen-Web data && find /var/backups -name 'honghong-kitchen-*.tar.gz' -mtime +14 -delete
   ```
4. **请勿将 `.env` 与 `data/` 提交到 Git**：`.gitignore` 已默认忽略，修改配置时请注意切勿硬编码密钥到源码。

---

## 本地开发与测试

```bash
# 安装依赖
npm --prefix backend install
npm --prefix frontend install

# 运行后端端到端自动化测试
npm --prefix backend test

# 启动开发联调（终端 1 启后端 3000，终端 2 启前端 Vite 5173 自动代理 /api）
npm --prefix backend run dev
npm --prefix frontend run dev

# 生产构建前端
npm --prefix frontend run build
```
