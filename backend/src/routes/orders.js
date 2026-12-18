import { Router } from "express";
import { getDb, newId, parseJson, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth, requireBookMember);

const MEAL_SLOTS = ["早饭", "午饭", "晚饭", "夜宵", "早膳", "午膳", "晚膳"];

function normalizePlan(raw) {
  const p = Object.assign(
    { items: {}, orders: [], order: null, checked: {}, extras: {}, shoppingOverrides: {}, lastMealNo: 0 },
    raw || {}
  );
  if (Array.isArray(p.orders)) {
    p.orders = p.orders.filter((o) => o && o.id);
  } else if (p.order && p.order.id) {
    p.orders = [p.order];
    p.items = {};
  } else {
    p.orders = [];
  }
  p.order = p.orders.length ? p.orders[p.orders.length - 1] : null;
  return p;
}

function loadCurrentPlan(db, bookId) {
  const row = db
    .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'current'")
    .get(bookId);
  return normalizePlan(parseJson(row?.data_json, {}));
}

function saveCurrentPlan(db, bookId, plan) {
  const normalized = normalizePlan(plan);
  const now = Date.now();
  db.prepare(
    `INSERT INTO plans (book_id, kind, data_json, updated_at)
     VALUES (?, 'current', ?, ?)
     ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(bookId, JSON.stringify(normalized), now);
  return normalized;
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

// 仅更新菜单页当前的待下单草稿车，不影响已锁定的历史点笺
router.put("/basket", (req, res, next) => {
  try {
    const items = sanitizeItems(req.body?.items);
    const plan = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      current.items = items;
      return saveCurrentPlan(db, req.book.id, current);
    });
    ok(res, { plan });
  } catch (err) {
    next(err);
  }
});

// 确认下单：把当前草稿车封装为一份新的独立点笺追加到 orders，同时彻底清空草稿车 items，方便立刻再点第二份
router.post("/order", (req, res, next) => {
  try {
    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const items = sanitizeItems(req.body?.items || current.items);
      if (!Object.keys(items).length) {
        throw new AppError(400, "EMPTY_BASKET", "尚未点菜，请先挑选菜品");
      }
      const maxNoRow = db
        .prepare("SELECT COALESCE(MAX(no), 0) AS max_no FROM meals WHERE book_id = ?")
        .get(req.book.id);
      const maxOrderNo = current.orders.reduce((m, o) => Math.max(m, Number(o.no) || 0), 0);
      const nextNo = Math.max(Number(maxNoRow?.max_no || 0), Number(current.lastMealNo || 0), maxOrderNo) + 1;
      const orderFields = parseOrderFields(req.body, req.user.nickname);
      const order = Object.assign({}, orderFields, {
        id: newId("ord"),
        revision: 1,
        no: nextNo,
        items,
        orderedAt: Date.now(),
      });
      current.orders = current.orders.concat(order);
      current.order = order;
      current.items = {};
      const saved = saveCurrentPlan(db, req.book.id, current);
      return { plan: saved, order };
    });
    ok(res, result, 201);
  } catch (err) {
    next(err);
  }
});

function handleUpdateOrder(req, res, next) {
  try {
    const targetId = req.params.orderId || req.body?.orderId || "";
    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const idx = targetId
        ? current.orders.findIndex((o) => o.id === targetId)
        : current.orders.length - 1;
      if (idx < 0) throw new AppError(404, "NO_ORDER", "未找到对应点菜笺");
      const existing = current.orders[idx];
      const orderFields = parseOrderFields(req.body, existing.orderedBy);
      const updated = Object.assign({}, existing, orderFields, {
        revision: (existing.revision || 1) + 1,
      });
      current.orders[idx] = updated;
      const saved = saveCurrentPlan(db, req.book.id, current);
      return { plan: saved, order: updated };
    });
    ok(res, result);
  } catch (err) {
    next(err);
  }
}

router.patch("/order", handleUpdateOrder);
router.patch("/order/:orderId", handleUpdateOrder);

function handleCancelOrder(req, res, next) {
  try {
    const targetId = req.params.orderId || req.query?.orderId || "";
    const plan = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const idx = targetId
        ? current.orders.findIndex((o) => o.id === targetId)
        : current.orders.length - 1;
      if (idx < 0) throw new AppError(404, "NO_ORDER", "未找到要取消的点菜笺");
      current.orders = current.orders.filter((_, i) => i !== idx);
      // 全部点笺取消后，一并清掉采购勾选与临时项，让买菜角标立即归零
      if (!current.orders.length && !Object.keys(current.items || {}).length) {
        current.checked = {};
        current.extras = {};
        current.shoppingOverrides = {};
      }
      return saveCurrentPlan(db, req.book.id, current);
    });
    ok(res, { plan });
  } catch (err) {
    next(err);
  }
}

router.delete("/order", handleCancelOrder);
router.delete("/order/:orderId", handleCancelOrder);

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
 * 开饭记一顿：按指定 orderId（默认最新一份）归档进 meals 与 cook_logs，并仅移除该份点笺
 */
router.post("/serve", (req, res, next) => {
  try {
    const rating = Math.max(0, Math.min(5, Number(req.body?.rating) || 0));
    const note = String(req.body?.note || "").trim().slice(0, 300);
    const photo = String(req.body?.photo || "").trim();
    const targetOrderId = String(req.body?.orderId || "").trim();

    const result = withTransaction((db) => {
      const current = loadCurrentPlan(db, req.book.id);
      const idx = targetOrderId
        ? current.orders.findIndex((o) => o.id === targetOrderId)
        : current.orders.length - 1;
      const order = idx >= 0 ? current.orders[idx] : null;
      const itemsMap = sanitizeItems(order ? order.items : current.items);
      const dishIds = Object.keys(itemsMap);
      if (!dishIds.length) {
        throw new AppError(400, "EMPTY_BASKET", "当前没有可开饭的菜品");
      }

      const dishRows = db
        .prepare("SELECT id, name FROM dishes WHERE book_id = ?")
        .all(req.book.id);
      const dishNameById = new Map(dishRows.map((d) => [d.id, d.name]));

      const meta = order || parseOrderFields(req.body, req.user.nickname);
      const maxNoRow = db
        .prepare("SELECT COALESCE(MAX(no), 0) AS max_no FROM meals WHERE book_id = ?")
        .get(req.book.id);
      const mealNo = meta.no || Math.max(Number(maxNoRow?.max_no || 0), Number(current.lastMealNo || 0)) + 1;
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
        meta.date || todayIso(),
        meta.meal || "晚膳",
        JSON.stringify(meta.flavors || []),
        note || meta.note || "",
        meta.orderedBy || req.user.nickname,
        meta.cook || req.user.nickname,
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
          meta.date || todayIso(),
          rating,
          note,
          photo,
          meta.cook || req.user.nickname,
          now
        );
        incCooked.run(now, it.dishId, req.book.id);
      }

      if (idx >= 0) {
        current.orders = current.orders.filter((_, i) => i !== idx);
      } else {
        current.items = {};
      }
      current.lastMealNo = Math.max(Number(current.lastMealNo || 0), mealNo);
      if (!current.orders.length && !Object.keys(current.items || {}).length) {
        current.checked = {};
        current.extras = {};
        current.shoppingOverrides = {};
      }
      const saved = saveCurrentPlan(db, req.book.id, current);

      return {
        plan: saved,
        meal: {
          id: mealId,
          no: mealNo,
          date: meta.date || todayIso(),
          meal: meta.meal || "晚膳",
          flavors: meta.flavors || [],
          note: note || meta.note || "",
          orderedBy: meta.orderedBy || req.user.nickname,
          cook: meta.cook || req.user.nickname,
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
