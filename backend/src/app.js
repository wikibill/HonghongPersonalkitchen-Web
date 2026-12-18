import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { getDb } from "./db.js";
import { AppError, ok } from "./middleware/auth.js";
import authRoutes from "./routes/auth.js";
import booksRoutes from "./routes/books.js";
import categoriesRoutes from "./routes/categories.js";
import dishesRoutes from "./routes/dishes.js";
import extrasRoutes from "./routes/extras.js";
import logsRoutes from "./routes/logs.js";
import ordersRoutes from "./routes/orders.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  if (config.corsOrigin) {
    app.use(cors({ origin: config.corsOrigin.split(",").map((s) => s.trim()), credentials: true }));
  } else {
    app.use(cors());
  }

  // 允许导入含 base64 照片的微信小程序整本备份 JSON
  app.use(express.json({ limit: "60mb" }));

  // 健康检查与数据库连通性自检
  app.get("/api/health", (_req, res, next) => {
    try {
      const db = getDb();
      const tables = ["users", "books", "categories", "dishes", "plans", "meals", "cook_logs"];
      const counts = {};
      for (const t of tables) {
        counts[t] = Number(db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c || 0);
      }
      ok(res, {
        status: "healthy",
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        database: "sqlite-wal",
        tables: counts,
      });
    } catch (err) {
      next(err);
    }
  });

  // 业务 API
  app.use("/api/auth", authRoutes);
  app.use("/api/books", booksRoutes);
  app.use("/api/books/:bookId/categories", categoriesRoutes);
  app.use("/api/books/:bookId/dishes", dishesRoutes);
  app.use("/api/books/:bookId/plan", ordersRoutes);
  app.use("/api/books/:bookId", logsRoutes);
  app.use("/api/books/:bookId", extrasRoutes);

  // 本地上传照片静态服务（不可变长缓存）
  app.use(
    "/uploads",
    express.static(config.uploadsDir, {
      maxAge: "30d",
      immutable: true,
    })
  );

  // 托管构建后的 React SPA 前端（单容器 / 单进程一体运行）
  if (fs.existsSync(config.frontendDistDir)) {
    app.use(express.static(config.frontendDistDir, { maxAge: "7d" }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) return next();
      res.sendFile(path.join(config.frontendDistDir, "index.html"));
    });
  }

  // 404（仅 API）
  app.use("/api/*", (_req, res) => {
    res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "接口不存在" } });
  });

  // 统一错误处理
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({
        ok: false,
        error: { code: err.code, message: err.message },
      });
    }
    if (err && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        ok: false,
        error: { code: "FILE_TOO_LARGE", message: `图片大小不能超过 ${config.maxUploadMb} MB` },
      });
    }
    console.error("[API ERROR]", err);
    return res.status(500).json({
      ok: false,
      error: { code: "SERVER_ERROR", message: "服务器内部错误，请稍后重试" },
    });
  });

  return app;
}
