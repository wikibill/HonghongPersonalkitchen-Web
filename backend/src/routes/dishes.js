import { Router } from "express";
import { getDb, newId, parseJson } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";
import { clearSampleDishes, seedSampleDishes } from "../services/demo.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

function formatDish(d) {
  return {
    id: d.id,
    categoryId: d.category_id,
    name: d.name,
    cover: d.cover,
    status: d.status,
    difficulty: d.difficulty,
    duration: d.duration,
    servings: d.servings,
    tags: parseJson(d.tags_json, []),
    ingredients: parseJson(d.ingredients_json, []),
    steps: parseJson(d.steps_json, []),
    tips: d.tips,
    isSample: Boolean(d.is_sample),
    cookedCount: d.cooked_count,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function normalizeDishInput(body) {
  const name = String(body?.name || "").trim().slice(0, 40);
  if (!name) throw new AppError(400, "BAD_INPUT", "请填写菜名");

  const status = ["mastered", "learning", "wish"].includes(body?.status) ? body.status : "mastered";
  const categoryId = String(body?.categoryId || "").trim();
  const cover = String(body?.cover || "").trim();
  const difficulty = Math.max(0, Math.min(5, Number(body?.difficulty) || 0));
  const duration = Math.max(0, Math.min(1440, Number(body?.duration) || 0));
  const servings = Math.max(0, Math.min(50, Number(body?.servings) || 0));
  const tags = (Array.isArray(body?.tags) ? body.tags : [])
    .map((t) => String(t).trim().slice(0, 12))
    .filter(Boolean)
    .slice(0, 8);
  const ingredients = (Array.isArray(body?.ingredients) ? body.ingredients : [])
    .map((ing) => ({
      name: String(ing?.name || "").trim().slice(0, 30),
      amount: String(ing?.amount || "").trim().slice(0, 16),
      unit: String(ing?.unit || "").trim().slice(0, 10),
      type: ["main", "side", "seasoning"].includes(ing?.type) ? ing.type : "main",
    }))
    .filter((ing) => ing.name);
  const steps = (Array.isArray(body?.steps) ? body.steps : [])
    .map((st) => ({
      text: String(st?.text || "").trim().slice(0, 500),
      image: String(st?.image || "").trim(),
      timer: Math.max(0, Math.round(Number(st?.timer) || 0)),
    }))
    .filter((st) => st.text);
  const tips = String(body?.tips || "").trim().slice(0, 500);

  return {
    name,
    categoryId,
    cover,
    status,
    difficulty,
    duration,
    servings,
    tags,
    ingredients,
    steps,
    tips,
  };
}

router.post("/", (req, res, next) => {
  try {
    const input = normalizeDishInput(req.body);
    const db = getDb();
    const id = newId("dish");
    const now = Date.now();

    db.prepare(
      `INSERT INTO dishes (
        id, book_id, category_id, name, cover, status, difficulty, duration, servings,
        tags_json, ingredients_json, steps_json, tips, is_sample, cooked_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      id,
      req.book.id,
      input.categoryId,
      input.name,
      input.cover,
      input.status,
      input.difficulty,
      input.duration,
      input.servings,
      JSON.stringify(input.tags),
      JSON.stringify(input.ingredients),
      JSON.stringify(input.steps),
      input.tips,
      now,
      now
    );

    const row = db.prepare("SELECT * FROM dishes WHERE id = ?").get(id);
    ok(res, { dish: formatDish(row) }, 201);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", (req, res, next) => {
  try {
    const input = normalizeDishInput(req.body);
    const db = getDb();
    const now = Date.now();
    const info = db
      .prepare(
        `UPDATE dishes
         SET category_id = ?, name = ?, cover = ?, status = ?, difficulty = ?, duration = ?, servings = ?,
             tags_json = ?, ingredients_json = ?, steps_json = ?, tips = ?, is_sample = 0, updated_at = ?
         WHERE id = ? AND book_id = ?`
      )
      .run(
        input.categoryId,
        input.name,
        input.cover,
        input.status,
        input.difficulty,
        input.duration,
        input.servings,
        JSON.stringify(input.tags),
        JSON.stringify(input.ingredients),
        JSON.stringify(input.steps),
        input.tips,
        now,
        req.params.id,
        req.book.id
      );
    if (!info.changes) throw new AppError(404, "NOT_FOUND", "菜品不存在");

    const row = db.prepare("SELECT * FROM dishes WHERE id = ?").get(req.params.id);
    ok(res, { dish: formatDish(row) });
  } catch (err) {
    next(err);
  }
});

router.delete("/samples", (req, res, next) => {
  try {
    ok(res, clearSampleDishes(req.book.id));
  } catch (err) {
    next(err);
  }
});

router.post("/samples", (req, res, next) => {
  try {
    ok(res, seedSampleDishes(req.book.id), 201);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", (req, res, next) => {
  try {
    const db = getDb();
    const info = db
      .prepare("DELETE FROM dishes WHERE id = ? AND book_id = ?")
      .run(req.params.id, req.book.id);
    if (!info.changes) throw new AppError(404, "NOT_FOUND", "菜品不存在");
    ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
