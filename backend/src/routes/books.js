import { Router } from "express";
import { getDb, newId, parseJson, randomCode, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, requireBookMember } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

function formatBook(row) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    family: row.type === "family",
    ownerId: row.owner_id,
    inviteCode: row.invite_code || "",
    role: row.member_role || row.role || "member",
    memberCount: Number(row.member_count || 1),
    dishCount: Number(row.dish_count || 0),
    createdAt: row.created_at,
  };
}

router.get("/", (req, res, next) => {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT b.*, bm.role AS member_role,
           (SELECT COUNT(*) FROM book_members m WHERE m.book_id = b.id) AS member_count,
           (SELECT COUNT(*) FROM dishes d WHERE d.book_id = b.id) AS dish_count
         FROM books b
         JOIN book_members bm ON bm.book_id = b.id
         WHERE bm.user_id = ?
         ORDER BY CASE WHEN b.type = 'personal' THEN 0 ELSE 1 END, b.created_at ASC`
      )
      .all(req.user.id);

    ok(res, { books: rows.map(formatBook) });
  } catch (err) {
    next(err);
  }
});

router.post("/", (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 20);
    if (!name) throw new AppError(400, "BAD_INPUT", "请给家庭膳谱起个名字");

    const now = Date.now();
    const bookId = newId("book");
    const inviteCode = randomCode(6);

    withTransaction((db) => {
      db.prepare(
        `INSERT INTO books (id, name, type, owner_id, invite_code, created_at, updated_at)
         VALUES (?, ?, 'family', ?, ?, ?, ?)`
      ).run(bookId, name, req.user.id, inviteCode, now, now);

      db.prepare(
        "INSERT INTO book_members (book_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)"
      ).run(bookId, req.user.id, now);
    });

    ok(
      res,
      {
        book: {
          id: bookId,
          name,
          type: "family",
          family: true,
          ownerId: req.user.id,
          inviteCode,
          role: "owner",
          memberCount: 1,
          dishCount: 0,
          createdAt: now,
        },
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

router.post("/join", (req, res, next) => {
  try {
    const code = String(req.body?.inviteCode || "").trim().toUpperCase();
    if (!code) throw new AppError(400, "BAD_INPUT", "请输入家庭邀请码");

    const db = getDb();
    const book = db
      .prepare("SELECT * FROM books WHERE type = 'family' AND UPPER(invite_code) = ?")
      .get(code);
    if (!book) throw new AppError(404, "NOT_FOUND", "没有找到对应邀请码的家庭膳谱");

    const exists = db
      .prepare("SELECT 1 FROM book_members WHERE book_id = ? AND user_id = ?")
      .get(book.id, req.user.id);

    if (!exists) {
      db.prepare(
        "INSERT INTO book_members (book_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)"
      ).run(book.id, req.user.id, Date.now());
    }

    ok(res, { bookId: book.id, name: book.name, alreadyMember: Boolean(exists) });
  } catch (err) {
    next(err);
  }
});

router.patch("/:bookId", requireBookMember, (req, res, next) => {
  try {
    if (req.bookRole !== "owner") {
      throw new AppError(403, "FORBIDDEN", "只有膳谱主人可以修改设置");
    }
    const db = getDb();
    const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 20) : null;
    const refreshCode = Boolean(req.body?.refreshInviteCode);
    const now = Date.now();

    if (name !== null) {
      if (!name) throw new AppError(400, "BAD_INPUT", "膳谱名称不能为空");
      db.prepare("UPDATE books SET name = ?, updated_at = ? WHERE id = ?").run(name, now, req.book.id);
    }
    if (refreshCode && req.book.type === "family") {
      const code = randomCode(6);
      db.prepare("UPDATE books SET invite_code = ?, updated_at = ? WHERE id = ?").run(code, now, req.book.id);
    }

    const updated = db.prepare("SELECT * FROM books WHERE id = ?").get(req.book.id);
    ok(res, { book: formatBook(Object.assign(updated, { member_role: req.bookRole })) });
  } catch (err) {
    next(err);
  }
});

router.delete("/:bookId", requireBookMember, (req, res, next) => {
  try {
    if (req.book.type === "personal") {
      throw new AppError(400, "CANNOT_DELETE", "私人膳谱不可删除");
    }
    const db = getDb();
    if (req.bookRole === "owner") {
      db.prepare("DELETE FROM books WHERE id = ?").run(req.book.id);
      ok(res, { deleted: true });
    } else {
      db.prepare("DELETE FROM book_members WHERE book_id = ? AND user_id = ?").run(req.book.id, req.user.id);
      ok(res, { left: true });
    }
  } catch (err) {
    next(err);
  }
});

/**
 * 一次性拉取当前菜谱本的完整快照，极大降低首屏往返延迟
 */
router.get("/:bookId/snapshot", requireBookMember, (req, res, next) => {
  try {
    const db = getDb();
    const bookId = req.book.id;

    const members = db
      .prepare(
        `SELECT u.id, u.username, u.nickname, bm.role, bm.joined_at
         FROM book_members bm
         JOIN users u ON u.id = bm.user_id
         WHERE bm.book_id = ?
         ORDER BY CASE WHEN bm.role = 'owner' THEN 0 ELSE 1 END, bm.joined_at ASC`
      )
      .all(bookId);

    const categories = db
      .prepare("SELECT id, name, sort, created_at FROM categories WHERE book_id = ? ORDER BY sort ASC, created_at ASC")
      .all(bookId);

    const dishes = db
      .prepare("SELECT * FROM dishes WHERE book_id = ? ORDER BY created_at DESC")
      .all(bookId)
      .map((d) => ({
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
      }));

    const plans = db.prepare("SELECT kind, data_json, updated_at FROM plans WHERE book_id = ?").all(bookId);
    const planMap = new Map(plans.map((p) => [p.kind, parseJson(p.data_json, {})]));

    const rawCurrent = Object.assign(
      { items: {}, orders: [], order: null, checked: {}, extras: {}, shoppingOverrides: {}, lastMealNo: 0 },
      planMap.get("current") || {}
    );
    if (!Array.isArray(rawCurrent.orders)) {
      rawCurrent.orders = rawCurrent.order ? [rawCurrent.order] : [];
      if (rawCurrent.order) rawCurrent.items = {};
    }
    rawCurrent.order = rawCurrent.orders.length ? rawCurrent.orders[rawCurrent.orders.length - 1] : null;
    const currentPlan = rawCurrent;
    const pantry = (planMap.get("pantry") || { items: {} }).items || {};
    const wishes = (planMap.get("wishes") || { items: [] }).items || [];

    const meals = db
      .prepare("SELECT * FROM meals WHERE book_id = ? ORDER BY date DESC, created_at DESC LIMIT 200")
      .all(bookId)
      .map((m) => ({
        id: m.id,
        no: m.no,
        date: m.date,
        meal: m.meal,
        flavors: parseJson(m.flavors_json, []),
        note: m.note,
        orderedBy: m.ordered_by,
        cook: m.cook,
        photo: m.photo,
        items: parseJson(m.items_json, []),
        createdAt: m.created_at,
      }));

    const logs = db
      .prepare("SELECT * FROM cook_logs WHERE book_id = ? ORDER BY date DESC, created_at DESC LIMIT 500")
      .all(bookId)
      .map((l) => ({
        id: l.id,
        dishId: l.dish_id,
        dishName: l.dish_name,
        mealId: l.meal_id,
        date: l.date,
        rating: l.rating,
        note: l.note,
        photo: l.photo,
        cook: l.cook,
        createdAt: l.created_at,
      }));

    ok(res, {
      book: formatBook(Object.assign({}, req.book, { member_role: req.bookRole, member_count: members.length, dish_count: dishes.length })),
      members,
      categories,
      dishes,
      plan: currentPlan,
      pantry,
      wishes,
      meals,
      logs,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
