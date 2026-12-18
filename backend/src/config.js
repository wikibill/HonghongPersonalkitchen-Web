import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

/**
 * 读取根目录或 backend 目录下的 .env（零额外依赖实现），
 * 仅补齐 process.env 中未设置的键，保证 Docker / systemd 注入的环境变量优先级最高。
 */
function loadDotEnv() {
  const candidates = [
    path.resolve(rootDir, "../.env"),
    path.resolve(rootDir, ".env"),
  ];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

loadDotEnv();

const dataDir = path.resolve(
  process.env.DATA_DIR || path.resolve(rootDir, "../data")
);
const uploadsDir = path.join(dataDir, "uploads");
const dbPath = path.join(dataDir, "kitchen.sqlite");

fs.mkdirSync(uploadsDir, { recursive: true });

function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  const secretFile = path.join(dataDir, ".jwt-secret");
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, "utf8").trim();
    if (existing.length >= 16) return existing;
  }
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(secretFile, `${generated}\n`, { mode: 0o600 });
  return generated;
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || "0.0.0.0",
  dataDir,
  uploadsDir,
  dbPath,
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "30d",
  familyInviteCode: (process.env.FAMILY_INVITE_CODE || "").trim(),
  maxUploadMb: Math.max(1, Number(process.env.MAX_UPLOAD_MB) || 10),
  corsOrigin: (process.env.CORS_ORIGIN || "").trim(),
  frontendDistDir: path.resolve(
    process.env.FRONTEND_DIST_DIR || path.resolve(rootDir, "../frontend/dist")
  ),
};
