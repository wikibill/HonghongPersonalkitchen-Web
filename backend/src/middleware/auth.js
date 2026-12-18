import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { getDb } from "../db.js";

export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new AppError(401, "UNAUTHORIZED", "请先登录后再操作");

    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new AppError(401, "TOKEN_EXPIRED", "登录态已过期，请重新登录");
    }

    const db = getDb();
    const user = db
      .prepare("SELECT id, username, nickname, role, created_at FROM users WHERE id = ?")
      .get(payload.sub);
    if (!user) throw new AppError(401, "USER_GONE", "账号不存在，请重新登录");

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * 校验当前登录用户是否为 :bookId 菜谱本成员，并挂载 req.book 与 req.bookRole
 */
export function requireBookMember(req, _res, next) {
  try {
    const bookId = req.params.bookId;
    if (!bookId) throw new AppError(400, "BAD_INPUT", "缺少菜谱本 ID");

    const db = getDb();
    const row = db
      .prepare(
        `SELECT b.*, bm.role AS member_role
         FROM books b
         JOIN book_members bm ON bm.book_id = b.id
         WHERE b.id = ? AND bm.user_id = ?`
      )
      .get(bookId, req.user.id);

    if (!row) throw new AppError(403, "FORBIDDEN", "你不是这本膳谱的成员，无权访问");

    req.book = row;
    req.bookRole = row.member_role;
    next();
  } catch (err) {
    next(err);
  }
}

export function ok(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}
