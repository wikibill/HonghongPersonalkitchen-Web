import { createApp } from "./app.js";
import { config } from "./config.js";
import { closeDb, getDb } from "./db.js";

getDb();
const app = createApp();

const server = app.listen(config.port, config.host, () => {
  console.log(
    `[鸿鸿小私厨] 服务已启动: http://${config.host}:${config.port} (DATA_DIR=${config.dataDir})`
  );
});

function shutdown(signal) {
  console.log(`[鸿鸿小私厨] 收到 ${signal}，正在安全关闭...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
