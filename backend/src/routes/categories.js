import { Router } from "express";
import { getDb, newId, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

router.post("/", (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 16);
    if (!name) throw new AppError(400, "BAD_INPUT", "分类名称不能为空");

    const db = getDb();
    const dup = db
      .prepare("SELECT id FROM categories WHERE book_id = ? AND name = ?")
      .get(req.book.id, name);
    if (dup) throw new AppError(409, "DUPLICATE", "已有同名分类");

    const maxSort = Number(
      db.prepare("SELECT COALESCE(MAX(sort), 0) AS m FROM categories WHERE book_id = ?").get(req.book.id).m || 0
    );
    const id = newId("cat");
    const now = Date.now();
    db.prepare(
      "INSERT INTO categories (id, book_id, name, sort, created_at) VALUES (?, ?, ?, ?, ?)"
    ).run(id, req.book.id, name, maxSort + 1, now);

    ok(res, { category: { id, name, sort: maxSort + 1, created_at: now } }, 201);
  } catch (err) {
    next(err);
  }
});

router.patch("/reorder", (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    withTransaction((db) => {
      const stmt = db.prepare("UPDATE categories SET sort = ? WHERE id = ? AND book_id = ?");
      ids.forEach((id, idx) => stmt.run(idx + 1, String(id), req.book.id));
    });
    ok(res, { reordered: true });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 16);
    if (!name) throw new AppError(400, "BAD_INPUT", "分类名称不能为空");

    const db = getDb();
    const info = db
      .prepare("UPDATE categories SET name = ? WHERE id = ? AND book_id = ?")
      .run(name, req.params.id, req.book.id);
    if (!info.changes) throw new AppError(404, "NOT_FOUND", "分类不存在");
    ok(res, { id: req.params.id, name });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    withTransaction((db) => {
      db.prepare("UPDATE dishes SET category_id = '' WHERE book_id = ? AND category_id = ?").run(
        req.book.id,
        req.params.id
      );
      const info = db
        .prepare("DELETE FROM categories WHERE id = ? AND book_id = ?")
        .run(req.params.id, req.book.id);
      if (!info.changes) throw new AppError(404, "NOT_FOUND", "分类不存在");
    });
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
