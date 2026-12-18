import bcrypt from "bcryptjs";
import { Router } from "express";
import { config } from "../config.js";
import { getDb, newId, withTransaction } from "../db.js";
import { AppError, ok, requireAuth, signToken } from "../middleware/auth.js";

const router = Router();

router.get("/config", (_req, res) => {
  ok(res, {
    inviteRequired: Boolean(config.familyInviteCode),
    appName: "鸿鸿小私厨",
  });
});

router.post("/register", async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const nickname = String(req.body?.nickname || username).trim().slice(0, 16);
    const inviteCode = String(req.body?.inviteCode || "").trim();

    if (!/^[a-zA-Z0-9_\u4e00-\u9fa5-]{2,24}$/.test(username)) {
      throw new AppError(400, "BAD_INPUT", "用户名需为 2-24 位中英文、数字或下划线");
    }
    if (password.length < 6) {
      throw new AppError(400, "BAD_INPUT", "密码至少需要 6 位");
    }
    if (config.familyInviteCode && inviteCode !== config.familyInviteCode) {
      throw new AppError(403, "BAD_INVITE", "家庭注册邀请码不正确");
    }

    const db = getDb();
    const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
    if (exists) {
      throw new AppError(409, "USER_EXISTS", "该用户名已被注册");
    }

    const userCount = Number(db.prepare("SELECT COUNT(*) AS cnt FROM users").get().cnt || 0);
    const role = userCount === 0 ? "admin" : "member";
    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();
    const userId = newId("usr");
    const bookId = newId("book");

    withTransaction((tx) => {
      tx.prepare(
        "INSERT INTO users (id, username, nickname, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).run(userId, username, nickname || username, passwordHash, role, now);

      // 每位成员默认拥有一本私人膳谱「大厨」
      tx.prepare(
        "INSERT INTO books (id, name, type, owner_id, invite_code, created_at, updated_at) VALUES (?, '大厨', 'personal', ?, NULL, ?, ?)"
      ).run(bookId, userId, now, now);

      tx.prepare(
        "INSERT INTO book_members (book_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)"
      ).run(bookId, userId, now);
    });

    const user = { id: userId, username, nickname: nickname || username, role };
    const token = signToken(user);
    ok(res, { token, user, defaultBookId: bookId }, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      throw new AppError(400, "BAD_INPUT", "请输入用户名和密码");
    }

    const db = getDb();
    const row = db
      .prepare("SELECT id, username, nickname, password_hash, role FROM users WHERE username = ?")
      .get(username);

    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      throw new AppError(401, "BAD_CREDENTIALS", "用户名或密码不正确");
    }

    const user = { id: row.id, username: row.username, nickname: row.nickname, role: row.role };
    const token = signToken(user);
    ok(res, { token, user });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  ok(res, { user: req.user });
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const nickname = req.body?.nickname !== undefined ? String(req.body.nickname).trim().slice(0, 16) : null;
    const oldPassword = req.body?.oldPassword ? String(req.body.oldPassword) : "";
    const newPassword = req.body?.newPassword ? String(req.body.newPassword) : "";

    if (nickname !== null) {
      if (!nickname) throw new AppError(400, "BAD_INPUT", "昵称不能为空");
      db.prepare("UPDATE users SET nickname = ? WHERE id = ?").run(nickname, req.user.id);
    }

    if (newPassword) {
      if (newPassword.length < 6) throw new AppError(400, "BAD_INPUT", "新密码至少 6 位");
      const current = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user.id);
      if (!oldPassword || !(await bcrypt.compare(oldPassword, current.password_hash))) {
        throw new AppError(400, "BAD_CREDENTIALS", "原密码不正确");
      }
      const nextHash = await bcrypt.hash(newPassword, 10);
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(nextHash, req.user.id);
    }

    const updated = db
      .prepare("SELECT id, username, nickname, role, created_at FROM users WHERE id = ?")
      .get(req.user.id);
    ok(res, { user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
