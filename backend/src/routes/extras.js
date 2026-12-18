import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { Router } from "express";
import { config } from "../config.js";
import { getDb, newId } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";
import { executeImport, exportBookBackup, previewImport } from "../services/importExport.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

const ALLOWED_EXT = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination(req, _file, cb) {
      const dir = path.join(config.uploadsDir, req.book.id);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(_req, file, cb) {
      const ext = ALLOWED_EXT.get(file.mimetype) || ".jpg";
      cb(null, `${newId("img")}${ext}`);
    },
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_EXT.has(file.mimetype)) {
      return cb(new AppError(400, "BAD_FILE", "仅支持 JPG / PNG / WebP / GIF 格式图片"));
    }
    cb(null, true);
  },
});

router.put("/pantry", (req, res, next) => {
  try {
    const items = req.body?.items && typeof req.body.items === "object" ? req.body.items : {};
    const db = getDb();
    db.prepare(
      `INSERT INTO plans (book_id, kind, data_json, updated_at)
       VALUES (?, 'pantry', ?, ?)
       ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
    ).run(req.book.id, JSON.stringify({ items }), Date.now());
    ok(res, { pantry: items });
  } catch (err) {
    next(err);
  }
});

router.put("/wishes", (req, res, next) => {
  try {
    const raw = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = raw
      .map((w) => ({
        id: String(w?.id || newId("wish")),
        name: String(w?.name || "").trim().slice(0, 40),
        note: String(w?.note || "").trim().slice(0, 120),
        photo: String(w?.photo || "").trim(),
        createdAt: Number(w?.createdAt) || Date.now(),
      }))
      .filter((w) => w.name);

    const db = getDb();
    db.prepare(
      `INSERT INTO plans (book_id, kind, data_json, updated_at)
       VALUES (?, 'wishes', ?, ?)
       ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
    ).run(req.book.id, JSON.stringify({ items }), Date.now());
    ok(res, { wishes: items });
  } catch (err) {
    next(err);
  }
});

router.post("/photos", upload.single("file"), (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, "NO_FILE", "请选择要上传的图片");
    const url = `/uploads/${req.book.id}/${req.file.filename}`;
    ok(res, { url, size: req.file.size }, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/backup/preview", (req, res, next) => {
  try {
    const summary = previewImport(req.book.id, req.body);
    ok(res, { summary });
  } catch (err) {
    next(err);
  }
});

router.post("/backup/import", (req, res, next) => {
  try {
    const result = executeImport(req.book.id, req.body);
    ok(res, { result });
  } catch (err) {
    next(err);
  }
});

router.get("/backup/export", (req, res, next) => {
  try {
    const includePhotos = req.query.includePhotos === "1" || req.query.includePhotos === "true";
    const payload = exportBookBackup(req.book.id, { includePhotos });
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="honghong-kitchen-backup-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    next(err);
  }
});

export default router;
