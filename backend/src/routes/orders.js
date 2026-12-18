import { Router } from "express";
import { getDb, newId, parseJson, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

const MEAL_SLOTS = ["早饭", "午饭", "晚饭", "夜宵", "早膳", "午膳", "晚膳"];

function loadCurrentPlan(db, bookId) {
  const row = db
    .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'current'")
    .get(bookId);
  return Object.assign(
    { items: {}, order: null, checked: {}, extras: {}, shoppingOverrides: {}, lastMealNo: 0 },
    parseJson(row?.data_json, {})
  );
}

function saveCurrentPlan(db, bookId, plan) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO plans (book_id, kind, data_json, updated_at)
     VALUES (?, 'current', ?, ?)
     ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(bookId, JSON.stringify(plan), now);
  return plan;
}

function sanitizeItems(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    const qty = Number(v);
    if (k && Number.isSafeInteger(qty) && qty > 0) out[k] = qty;
  }
  return out;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseOrderFields(body, fallbackNickname) {
  const date = typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : todayIso();
  const meal = MEAL_SLOTS.includes(body?.meal) ? body.meal : "晚膳";
  const flavors = (Array.isArray(body?.flavors) ? body.flavors : [])
    .map((f) => String(f).trim().slice(0, 12))
    .filter(Boolean)
    .slice(0, 8);
  const note = String(body?.note || "").trim().slice(0, 80);
  const orderedBy = String(body?.orderedBy || fallbackNickname || "").trim().slice(0, 16);
  const cook = String(body?.cook || "").trim().slice(0, 16);
  return { date, meal, flavors, note, orderedBy, cook };
}

router.put("/basket", (req, res, next) => {
  try {
    const items = sanitizeItems(req.body?.items);
    const plan = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      current.items = items;
      if (!Object.keys(items).length) {
        current.order = null;
        current.checked = {};
        current.extras = {};
        current.shoppingOverrides = {};
      } else if (current.order) {
        current.order = Object.assign({}, current.order, { items });
      }
      return saveCurrentPlan(db, req.book.id, current);
    });
    ok(res, { plan });
  } catch (err) {
    next(err);
  }
});

router.post("/order", (req, res, next) => {
  try {
    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const items = sanitizeItems(req.body?.items || current.items);
      if (!Object.keys(items).length) {
        throw new AppError(400, "EMPTY_BASKET", "尚未点菜，请先挑选菜品");
      }
      current.items = items;
      const maxNoRow = db
        .prepare("SELECT COALESCE(MAX(no), 0) AS max_no FROM meals WHERE book_id = ?")
        .get(req.book.id);
      const nextNo = Math.max(Number(maxNoRow?.max_no || 0), Number(current.lastMealNo || 0)) + 1;
      const orderFields = parseOrderFields(req.body, req.user.nickname);
      const order = Object.assign({}, orderFields, {
        id: newId("ord"),
        revision: 1,
        no: nextNo,
        items,
        orderedAt: Date.now(),
      });
      current.order = order;
      saveCurrentPlan(db, req.book.id, current);
      return { plan: current, order };
    });
    ok(res, result, 201);
  } catch (err) {
    next(err);
  }
});

router.patch("/order", (req, res, next) => {
  try {
    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      if (!current.order) throw new AppError(404, "NO_ORDER", "当前没有进行中的点菜笺");
      const orderFields = parseOrderFields(req.body, current.order.orderedBy);
      current.order = Object.assign({}, current.order, orderFields, {
        revision: (current.order.revision || 1) + 1,
      });
      saveCurrentPlan(db, req.book.id, current);
      return { plan: current, order: current.order };
    });
    ok(res, result);
  } catch (err) {
    next(err);
  }
});

router.delete("/order", (req, res, next) => {
  try {
    const plan = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      current.order = null;
      return saveCurrentPlan(db, req.book.id, current);
    });
    ok(res, { plan });
  } catch (err) {
    next(err);
  }
});

router.patch("/shopping", (req, res, next) => {
  try {
    const plan = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      if (req.body?.checked && typeof req.body.checked === "object") {
        current.checked = req.body.checked;
      }
      if (req.body?.extras && typeof req.body.extras === "object") {
        current.extras = req.body.extras;
      }
      if (req.body?.shoppingOverrides && typeof req.body.shoppingOverrides === "object") {
        current.shoppingOverrides = req.body.shoppingOverrides;
      }
      return saveCurrentPlan(db, req.book.id, current);
    });
    ok(res, { plan });
  } catch (err) {
    next(err);
  }
});

/**
 * 开饭记一顿：将当前点菜笺 / 菜篮原子写入 meals 与 cook_logs，更新每道菜做过次数，并清空菜篮
 */
router.post("/serve", (req, res, next) => {
  try {
    const rating = Math.max(0, Math.min(5, Number(req.body?.rating) || 0));
    const note = String(req.body?.note || "").trim().slice(0, 300);
    const photo = String(req.body?.photo || "").trim();

    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const itemsMap = sanitizeItems(current.items);
      const dishIds = Object.keys(itemsMap);
      if (!dishIds.length) {
        throw new AppError(400, "EMPTY_BASKET", "当前没有已选菜品");
      }

      const dishRows = db
        .prepare("SELECT id, name FROM dishes WHERE book_id = ?")
        .all(req.book.id);
      const dishNameById = new Map(dishRows.map((d) => [d.id, d.name]));

      const order = current.order || parseOrderFields(req.body, req.user.nickname);
      const maxNoRow = db
        .prepare("SELECT COALESCE(MAX(no), 0) AS max_no FROM meals WHERE book_id = ?")
        .get(req.book.id);
      const mealNo = order.no || Math.max(Number(maxNoRow?.max_no || 0), Number(current.lastMealNo || 0)) + 1;
      const now = Date.now();
      const mealId = newId("meal");

      const mealItems = dishIds.map((dishId) => ({
        dishId,
        name: dishNameById.get(dishId) || "私房菜",
        qty: itemsMap[dishId],
      }));

      db.prepare(
        `INSERT INTO meals (
          id, book_id, no, date, meal, flavors_json, note, ordered_by, cook, photo, items_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        mealId,
        req.book.id,
        mealNo,
        order.date || todayIso(),
        order.meal || "晚膳",
        JSON.stringify(order.flavors || []),
        note || order.note || "",
        order.orderedBy || req.user.nickname,
        order.cook || req.user.nickname,
        photo,
        JSON.stringify(mealItems),
        now
      );

      const insertLog = db.prepare(
        `INSERT INTO cook_logs (
          id, book_id, dish_id, dish_name, meal_id, date, rating, note, photo, cook, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const incCooked = db.prepare(
        "UPDATE dishes SET cooked_count = cooked_count + 1, updated_at = ? WHERE id = ? AND book_id = ?"
      );

      for (const it of mealItems) {
        insertLog.run(
          newId("log"),
          req.book.id,
          it.dishId,
          it.name,
          mealId,
          order.date || todayIso(),
          rating,
          note,
          photo,
          order.cook || req.user.nickname,
          now
        );
        incCooked.run(now, it.dishId, req.book.id);
      }

      const cleared = {
        items: {},
        order: null,
        checked: {},
        extras: {},
        shoppingOverrides: {},
        lastMealNo: mealNo,
      };
      saveCurrentPlan(db, req.book.id, cleared);

      return {
        plan: cleared,
        meal: {
          id: mealId,
          no: mealNo,
          date: order.date || todayIso(),
          meal: order.meal || "晚膳",
          flavors: order.flavors || [],
          note: note || order.note || "",
          orderedBy: order.orderedBy || req.user.nickname,
          cook: order.cook || req.user.nickname,
          photo,
          items: mealItems,
          createdAt: now,
        },
      };
    });

    ok(res, result, 201);
  } catch (err) {
    next(err);
  }
});

export default router;
