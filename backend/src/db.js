import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";

let dbInstance = null;

export function getDb() {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(config.dbPath);
    dbInstance.exec("PRAGMA journal_mode = WAL;");
    dbInstance.exec("PRAGMA foreign_keys = ON;");
    dbInstance.exec("PRAGMA busy_timeout = 5000;");
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function newId(prefix = "id") {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function randomCode(len = 6) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      nickname TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'personal', -- 'personal' | 'family'
      owner_id TEXT NOT NULL,
      invite_code TEXT UNIQUE,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS book_members (
      book_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member', -- 'owner' | 'member'
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (book_id, user_id),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      name TEXT NOT NULL,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_categories_book ON categories(book_id, sort);

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      category_id TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      cover TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'mastered', -- 'mastered' | 'learning' | 'wish'
      difficulty INTEGER NOT NULL DEFAULT 0,
      duration INTEGER NOT NULL DEFAULT 0,
      servings INTEGER NOT NULL DEFAULT 0,
      tags_json TEXT NOT NULL DEFAULT '[]',
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      steps_json TEXT NOT NULL DEFAULT '[]',
      tips TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      cooked_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_dishes_book ON dishes(book_id, category_id, created_at);

    CREATE TABLE IF NOT EXISTS plans (
      book_id TEXT NOT NULL,
      kind TEXT NOT NULL, -- 'current' | 'pantry' | 'wishes'
      data_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (book_id, kind),
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS meals (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      no INTEGER NOT NULL DEFAULT 1,
      date TEXT NOT NULL,
      meal TEXT NOT NULL DEFAULT '晚饭',
      flavors_json TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      ordered_by TEXT NOT NULL DEFAULT '',
      cook TEXT NOT NULL DEFAULT '',
      photo TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_meals_book_date ON meals(book_id, date DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS cook_logs (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      dish_id TEXT NOT NULL DEFAULT '',
      dish_name TEXT NOT NULL DEFAULT '',
      meal_id TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      photo TEXT NOT NULL DEFAULT '',
      cook TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_cook_logs_book_date ON cook_logs(book_id, date DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cook_logs_dish ON cook_logs(book_id, dish_id);
  `);
}

export function withTransaction(fn) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const res = fn(db);
    db.exec("COMMIT");
    return res;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function parseJson(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}
