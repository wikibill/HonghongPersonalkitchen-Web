import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { getDb, newId, parseJson, withTransaction } from "../db.js";
import { AppError } from "../middleware/auth.js";

const APP_ID = "nashoucai-xiaobenben";
const FORMAT_VERSION = 1;
const UNCATEGORIZED = "未分类";

const STATUS_NAMES = { 拿手菜: "mastered", 练习中: "learning", 想学: "wish" };
const INGREDIENT_KEYS = [
  ["主料", "main"],
  ["辅料", "side"],
  ["调料", "seasoning"],
];
const NUMBER = "(\\d+\\/\\d+|\\d+(?:\\.\\d+)?)";
const WORD_AMOUNT = /^(.+?)\s*(适量|少许|少量|若干|一点|一把|一小把|半个|半根|一个|一根)$/;

function parseDurationSeconds(v) {
  if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.round(v));
  const s = String(v || "").trim();
  if (!s) return 0;
  let total = 0;
  const h = /(\d+(?:\.\d+)?)\s*(?:小时|时|h)/i.exec(s);
  const m = /(\d+(?:\.\d+)?)\s*(?:分钟|分|min|m(?!s))/i.exec(s);
  const sec = /(\d+(?:\.\d+)?)\s*(?:秒|s)/i.exec(s);
  if (h) total += parseFloat(h[1]) * 3600;
  if (m) total += parseFloat(m[1]) * 60;
  if (sec) total += parseFloat(sec[1]);
  if (total > 0) return Math.round(total);
  const num = parseFloat(s);
  return Number.isFinite(num) ? Math.round(num * 60) : 0;
}

function parseIngredient(text, type) {
  let s = String(text || "").trim();
  const note = /\s*([（(][^（）()]*[）)])$/.exec(s);
  if (note) s = s.slice(0, note.index).trim();
  const tail = note ? note[1] : "";
  let m = new RegExp(`^(.+?)\\s*${NUMBER}\\s*([^\\d\\s]*)$`).exec(s);
  if (m) return { name: m[1].trim() + tail, amount: m[2], unit: m[3], type };
  m = WORD_AMOUNT.exec(s) || /^(.+)\s+(\S+)$/.exec(s);
  if (m) return { name: m[1].trim() + tail, amount: m[2], unit: "", type };
  return { name: s + tail, amount: "", unit: "", type };
}

function fromChineseTemplate(raw) {
  const categories = [];
  const catMap = new Map();
  const dishes = raw["菜谱"]
    .filter((d) => d && String(d["菜名"] || "").trim())
    .map((d, i) => {
      const cat = String(d["分类"] || "").trim() || UNCATEGORIZED;
      if (!catMap.has(cat)) {
        const cid = `tpl_cat_${categories.length + 1}`;
        catMap.set(cat, cid);
        categories.push({ _id: cid, name: cat, sort: categories.length + 1 });
      }
      const ingredients = [];
      for (const [key, type] of INGREDIENT_KEYS) {
        const list = Array.isArray(d[key]) ? d[key] : [];
        for (const t of list) {
          const item = parseIngredient(t, type);
          if (item.name) ingredients.push(item);
        }
      }
      const steps = (Array.isArray(d["做法"]) ? d["做法"] : [])
        .map((st) => {
          if (st && typeof st === "object") {
            return {
              text: String(st["步骤"] || st.text || "").trim(),
              image: String(st["图片"] || st.image || "").trim(),
              timer: parseDurationSeconds(st["计时"] ?? st.timer),
            };
          }
          return { text: String(st || "").trim(), image: "", timer: 0 };
        })
        .filter((st) => st.text);

      return {
        _id: `tpl_dish_${i + 1}`,
        name: String(d["菜名"]).trim(),
        categoryId: catMap.get(cat),
        status: STATUS_NAMES[String(d["熟练度"] || "").trim()] || "mastered",
        difficulty: parseInt(d["难度"], 10) || 0,
        duration: Math.round(parseDurationSeconds(d["用时"]) / 60),
        servings: parseInt(d["几人份"], 10) || 0,
        tags: (Array.isArray(d["标签"]) ? d["标签"] : []).map((t) => String(t).trim()).filter(Boolean),
        ingredients,
        steps,
        tips: String(d["小贴士"] || "").trim(),
        cover: String(d["封面"] || d["图片"] || d.cover || "").trim(),
      };
    });

  return {
    app: APP_ID,
    format: FORMAT_VERSION,
    categories,
    dishes,
    logs: [],
    meals: [],
    photos: {},
  };
}

export function normalizeBackupPayload(raw) {
  if (!raw || typeof raw !== "object") {
    throw new AppError(400, "BAD_BACKUP", "文件内容不是有效的 JSON 对象");
  }
  let data = raw;
  if (Array.isArray(raw["菜谱"])) {
    data = fromChineseTemplate(raw);
  }
  const acceptedApps = new Set([APP_ID, "honghong-kitchen-web"]);
  if (!acceptedApps.has(data.app) || !Array.isArray(data.dishes)) {
    throw new AppError(
      400,
      "BAD_BACKUP",
      "无法识别该备份格式：支持微信小程序「鸿鸿小私厨」备份 JSON、自托管版备份 JSON 或中文菜谱模板 JSON"
    );
  }
  return data;
}

function detectImageExt(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return ".png";
  if (buf.length >= 4 && buf.toString("ascii", 0, 4) === "RIFF") return ".webp";
  if (buf.length >= 3 && buf.toString("ascii", 0, 3) === "GIF") return ".gif";
  return ".jpg";
}

function saveBase64Photo(bookId, base64Text) {
  if (typeof base64Text !== "string" || !base64Text.trim()) return "";
  const cleaned = base64Text.replace(/^data:image\/[\w.+-]+;base64,/, "").trim();
  const buf = Buffer.from(cleaned, "base64");
  if (!buf.length || buf.length > config.maxUploadMb * 1024 * 1024) return "";
  const ext = detectImageExt(buf);
  const dir = path.join(config.uploadsDir, bookId);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${newId("img")}${ext}`;
  fs.writeFileSync(path.join(dir, filename), buf);
  return `/uploads/${bookId}/${filename}`;
}

export function previewImport(bookId, raw) {
  const data = normalizeBackupPayload(raw);
  const db = getDb();
  const existingNames = new Set(
    db.prepare("SELECT name FROM dishes WHERE book_id = ?").all(bookId).map((d) => d.name)
  );
  const dishes = data.dishes.filter((d) => d && String(d.name || "").trim());
  const skipNames = dishes.filter((d) => existingNames.has(String(d.name).trim())).map((d) => String(d.name).trim());
  const photos = data.photos && typeof data.photos === "object" ? data.photos : {};
  const photoCount = Object.values(photos).filter((v) => typeof v === "string" && v.length > 20).length;

  return {
    sourceApp: data.app,
    totalDishes: dishes.length,
    newDishes: dishes.length - skipNames.length,
    skippedDishes: skipNames.length,
    skipNames: skipNames.slice(0, 20),
    categories: Array.isArray(data.categories) ? data.categories.length : 0,
    logs: Array.isArray(data.logs) ? data.logs.length : 0,
    meals: Array.isArray(data.meals) ? data.meals.length : 0,
    photoCount,
    hasPantry: !!(data.pantry && Object.keys(data.pantry).length),
    hasWishes: Array.isArray(data.wishes) && data.wishes.length > 0,
  };
}

export function executeImport(bookId, raw) {
  const data = normalizeBackupPayload(raw);
  const photos = data.photos && typeof data.photos === "object" ? data.photos : {};

  // 先把附带的 base64 照片解码落地到本地磁盘，并建立原引用的映射表（兼容 cloud:// 与本地路径）
  const photoUrlMap = new Map();
  for (const [ref, b64] of Object.entries(photos)) {
    const saved = saveBase64Photo(bookId, b64);
    if (saved) photoUrlMap.set(ref, saved);
  }

  const mapPhoto = (val) => {
    const s = String(val || "").trim();
    if (!s) return "";
    if (photoUrlMap.has(s)) return photoUrlMap.get(s);
    if (/^https?:\/\//i.test(s) || s.startsWith("/uploads/")) return s;
    return "";
  };

  return withTransaction((db) => {
    const now = Date.now();
    const existingCats = db
      .prepare("SELECT id, name, sort FROM categories WHERE book_id = ?")
      .all(bookId);
    const catByName = new Map(existingCats.map((c) => [c.name, c.id]));
    let maxSort = existingCats.reduce((m, c) => Math.max(m, c.sort || 0), 0);

    const oldCatIdToNew = new Map();
    for (const c of Array.isArray(data.categories) ? data.categories : []) {
      const name = String(c && c.name ? c.name : "").trim();
      if (!name) continue;
      let targetId = catByName.get(name);
      if (!targetId) {
        targetId = newId("cat");
        maxSort += 1;
        db.prepare(
          "INSERT INTO categories (id, book_id, name, sort, created_at) VALUES (?, ?, ?, ?, ?)"
        ).run(targetId, bookId, name, maxSort, now);
        catByName.set(name, targetId);
      }
      if (c._id || c.id) oldCatIdToNew.set(c._id || c.id, targetId);
    }

    const existingDishes = db
      .prepare("SELECT id, name FROM dishes WHERE book_id = ?")
      .all(bookId);
    const dishByName = new Map(existingDishes.map((d) => [d.name, d.id]));
    const oldDishIdToNew = new Map();

    let importedDishes = 0;
    let skippedDishes = 0;

    for (const d of data.dishes) {
      const name = String((d && d.name) || "").trim();
      if (!name) continue;
      const oldId = d._id || d.id;
      if (dishByName.has(name)) {
        if (oldId) oldDishIdToNew.set(oldId, dishByName.get(name));
        skippedDishes += 1;
        continue;
      }

      const categoryId = oldCatIdToNew.get(d.categoryId) || "";
      const ingredients = (Array.isArray(d.ingredients) ? d.ingredients : [])
        .map((ing) => ({
          name: String((ing && ing.name) || "").trim(),
          amount: String((ing && ing.amount) || "").trim(),
          unit: String((ing && ing.unit) || "").trim(),
          type: ["main", "side", "seasoning"].includes(ing && ing.type) ? ing.type : "main",
        }))
        .filter((ing) => ing.name);

      const steps = (Array.isArray(d.steps) ? d.steps : [])
        .map((st) => ({
          text: String((st && st.text) || "").trim(),
          image: mapPhoto(st && st.image),
          timer: Number(st && st.timer) > 0 ? Math.round(Number(st.timer)) : 0,
        }))
        .filter((st) => st.text);

      const newDishId = newId("dish");
      db.prepare(
        `INSERT INTO dishes (
          id, book_id, category_id, name, cover, status, difficulty, duration, servings,
          tags_json, ingredients_json, steps_json, tips, is_sample, cooked_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      ).run(
        newDishId,
        bookId,
        categoryId,
        name,
        mapPhoto(d.cover),
        ["mastered", "learning", "wish"].includes(d.status) ? d.status : "mastered",
        Number(d.difficulty) || 0,
        Number(d.duration) || 0,
        Number(d.servings) || 0,
        JSON.stringify((Array.isArray(d.tags) ? d.tags : []).map((t) => String(t).trim()).filter(Boolean)),
        JSON.stringify(ingredients),
        JSON.stringify(steps),
        String(d.tips || "").trim(),
        Number(d.cookedCount || d.cooked_count) || 0,
        now + importedDishes,
        now + importedDishes
      );

      dishByName.set(name, newDishId);
      if (oldId) oldDishIdToNew.set(oldId, newDishId);
      importedDishes += 1;
    }

    // 导入每顿记录（meals）
    let importedMeals = 0;
    const oldMealIdToNew = new Map();
    const maxNoRow = db
      .prepare("SELECT COALESCE(MAX(no), 0) AS max_no FROM meals WHERE book_id = ?")
      .get(bookId);
    let nextNo = Number(maxNoRow?.max_no || 0);

    for (const m of Array.isArray(data.meals) ? data.meals : []) {
      const date = String(m?.date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      nextNo += 1;
      const newMealId = newId("meal");
      const items = (Array.isArray(m.items) ? m.items : []).map((it) => ({
        dishId: oldDishIdToNew.get(it.dishId) || it.dishId || "",
        name: String(it.name || "").trim(),
        qty: Math.max(1, Number(it.qty) || 1),
      }));
      db.prepare(
        `INSERT INTO meals (
          id, book_id, no, date, meal, flavors_json, note, ordered_by, cook, photo, items_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newMealId,
        bookId,
        nextNo,
        date,
        String(m.meal || "晚饭"),
        JSON.stringify(Array.isArray(m.flavors) ? m.flavors : []),
        String(m.note || ""),
        String(m.orderedBy || ""),
        String(m.cook || ""),
        mapPhoto(m.photo),
        JSON.stringify(items),
        Number(m.createdAt) || now + importedMeals
      );
      if (m._id || m.id) oldMealIdToNew.set(m._id || m.id, newMealId);
      importedMeals += 1;
    }

    // 导入单菜做菜记录（cook_logs）
    let importedLogs = 0;
    for (const l of Array.isArray(data.logs) ? data.logs : []) {
      const date = String(l?.date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      db.prepare(
        `INSERT INTO cook_logs (
          id, book_id, dish_id, dish_name, meal_id, date, rating, note, photo, cook, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId("log"),
        bookId,
        oldDishIdToNew.get(l.dishId) || l.dishId || "",
        String(l.dishName || "").trim(),
        oldMealIdToNew.get(l.mealId) || "",
        date,
        Number(l.rating) || 0,
        String(l.note || ""),
        mapPhoto(l.photo),
        String(l.cook || ""),
        Number(l.createdAt) || now + importedLogs
      );
      importedLogs += 1;
    }

    // 合并库存（pantry）
    if (data.pantry && typeof data.pantry === "object") {
      const row = db
        .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'pantry'")
        .get(bookId);
      const currentPantry = parseJson(row?.data_json, { items: {} });
      const incoming = data.pantry.items && typeof data.pantry.items === "object" ? data.pantry.items : data.pantry;
      const merged = { items: Object.assign({}, currentPantry.items || {}, incoming) };
      db.prepare(
        `INSERT INTO plans (book_id, kind, data_json, updated_at)
         VALUES (?, 'pantry', ?, ?)
         ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      ).run(bookId, JSON.stringify(merged), now);
    }

    // 合并想吃清单（wishes）
    if (Array.isArray(data.wishes) && data.wishes.length) {
      const row = db
        .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'wishes'")
        .get(bookId);
      const current = parseJson(row?.data_json, { items: [] });
      const existingWishNames = new Set((current.items || []).map((w) => w.name));
      const merged = [...(current.items || [])];
      for (const w of data.wishes) {
        const name = String(w?.name || "").trim();
        if (!name || existingWishNames.has(name)) continue;
        merged.push({
          id: newId("wish"),
          name,
          note: String(w.note || "").trim(),
          photo: mapPhoto(w.photo),
          createdAt: Number(w.createdAt) || now,
        });
        existingWishNames.add(name);
      }
      db.prepare(
        `INSERT INTO plans (book_id, kind, data_json, updated_at)
         VALUES (?, 'wishes', ?, ?)
         ON CONFLICT(book_id, kind) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      ).run(bookId, JSON.stringify({ items: merged }), now);
    }

    return {
      importedDishes,
      skippedDishes,
      importedMeals,
      importedLogs,
      restoredPhotos: photoUrlMap.size,
    };
  });
}

export function exportBookBackup(bookId, { includePhotos = false } = {}) {
  const db = getDb();
  const categories = db
    .prepare("SELECT id, name, sort FROM categories WHERE book_id = ? ORDER BY sort ASC, created_at ASC")
    .all(bookId)
    .map((c) => ({ _id: c.id, name: c.name, sort: c.sort }));

  const dishes = db
    .prepare("SELECT * FROM dishes WHERE book_id = ? ORDER BY created_at ASC")
    .all(bookId)
    .map((d) => ({
      _id: d.id,
      name: d.name,
      categoryId: d.category_id,
      cover: d.cover,
      status: d.status,
      difficulty: d.difficulty,
      duration: d.duration,
      servings: d.servings,
      tags: parseJson(d.tags_json, []),
      ingredients: parseJson(d.ingredients_json, []),
      steps: parseJson(d.steps_json, []),
      tips: d.tips,
      cookedCount: d.cooked_count,
    }));

  const meals = db
    .prepare("SELECT * FROM meals WHERE book_id = ? ORDER BY created_at ASC")
    .all(bookId)
    .map((m) => ({
      _id: m.id,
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
    .prepare("SELECT * FROM cook_logs WHERE book_id = ? ORDER BY created_at ASC")
    .all(bookId)
    .map((l) => ({
      _id: l.id,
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

  const pantryRow = db
    .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'pantry'")
    .get(bookId);
  const wishesRow = db
    .prepare("SELECT data_json FROM plans WHERE book_id = ? AND kind = 'wishes'")
    .get(bookId);

  const pantry = parseJson(pantryRow?.data_json, { items: {} });
  const wishes = parseJson(wishesRow?.data_json, { items: [] }).items || [];

  const photos = {};
  if (includePhotos) {
    const refs = new Set();
    for (const d of dishes) {
      if (d.cover?.startsWith("/uploads/")) refs.add(d.cover);
      for (const st of d.steps) if (st.image?.startsWith("/uploads/")) refs.add(st.image);
    }
    for (const m of meals) if (m.photo?.startsWith("/uploads/")) refs.add(m.photo);
    for (const l of logs) if (l.photo?.startsWith("/uploads/")) refs.add(l.photo);
    for (const w of wishes) if (w.photo?.startsWith("/uploads/")) refs.add(w.photo);

    for (const ref of refs) {
      const rel = ref.replace(/^\/uploads\//, "");
      const full = path.resolve(config.uploadsDir, rel);
      if (full.startsWith(config.uploadsDir) && fs.existsSync(full)) {
        photos[ref] = fs.readFileSync(full).toString("base64");
      }
    }
  }

  return {
    app: APP_ID,
    format: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    categories,
    dishes,
    meals,
    logs,
    pantry: pantry.items || {},
    wishes,
    photos,
  };
}
