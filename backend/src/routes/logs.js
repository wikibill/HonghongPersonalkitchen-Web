import { Router } from "express";
import { getDb, newId, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

router.post("/logs", (req, res, next) => {
  try {
    const dishId = String(req.body?.dishId || "").trim();
    const dishName = String(req.body?.dishName || "").trim().slice(0, 40);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ""))
      ? String(req.body.date)
      : new Date().toISOString().slice(0, 10);
    const rating = Math.max(0, Math.min(5, Number(req.body?.rating) || 0));
    const note = String(req.body?.note || "").trim().slice(0, 300);
    const photo = String(req.body?.photo || "").trim();
    const cook = String(req.body?.cook || req.user.nickname).trim().slice(0, 16);

    if (!dishName) throw new AppError(400, "BAD_INPUT", "请填写菜名");

    const id = newId("log");
    const now = Date.now();
    withTransaction((db) => {
      db.prepare(
        `INSERT INTO cook_logs (
          id, book_id, dish_id, dish_name, meal_id, date, rating, note, photo, cook, created_at
        ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?)`
      ).run(id, req.book.id, dishId, dishName, date, rating, note, photo, cook, now);

      if (dishId) {
        db.prepare(
          "UPDATE dishes SET cooked_count = cooked_count + 1, updated_at = ? WHERE id = ? AND book_id = ?"
        ).run(now, dishId, req.book.id);
      }
    });

    ok(
      res,
      { log: { id, dishId, dishName, mealId: "", date, rating, note, photo, cook, createdAt: now } },
      201
    );
  } catch (err) {
    next(err);
  }
});

router.delete("/logs/:id", (req, res, next) => {
  try {
    const db = getDb();
    const info = db
      .prepare("DELETE FROM cook_logs WHERE id = ? AND book_id = ?")
      .run(req.params.id, req.book.id);
    if (!info.changes) throw new AppError(404, "NOT_FOUND", "记录不存在");
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/meals/:id", (req, res, next) => {
  try {
    withTransaction((db) => {
      db.prepare("DELETE FROM cook_logs WHERE meal_id = ? AND book_id = ?").run(req.params.id, req.book.id);
      const info = db
        .prepare("DELETE FROM meals WHERE id = ? AND book_id = ?")
        .run(req.params.id, req.book.id);
      if (!info.changes) throw new AppError(404, "NOT_FOUND", "该顿记录不存在");
    });
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
