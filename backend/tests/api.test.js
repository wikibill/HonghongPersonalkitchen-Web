import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "honghong-kitchen-test-"));
process.env.DATA_DIR = tempDir;
process.env.FAMILY_INVITE_CODE = "FAMILY88";

const { createApp } = await import("../src/app.js");
const { closeDb } = await import("../src/db.js");

let server;
let baseUrl;
let token;
let bookId;
let dishId;

async function req(urlPath, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("鸿鸿小私厨自托管后端端到端测试", () => {
  it("健康检查返回 SQLite 7 张表状态", async () => {
    const { status, json } = await req("/api/health", { auth: false });
    assert.equal(status, 200);
    assert.equal(json.ok, true);
    assert.equal(json.data.status, "healthy");
    assert.equal(json.data.tables.dishes, 0);
  });

  it("家庭邀请码拦截非法注册并允许正确注册创建「大厨」个人本", async () => {
    const bad = await req("/api/auth/register", {
      method: "POST",
      auth: false,
      body: { username: "chef1", password: "password123", inviteCode: "WRONG" },
    });
    assert.equal(bad.status, 403);

    const okRes = await req("/api/auth/register", {
      method: "POST",
      auth: false,
      body: { username: "chef1", password: "password123", nickname: "鸿鸿", inviteCode: "FAMILY88" },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.json.ok, true);
    token = okRes.json.data.token;
    bookId = okRes.json.data.defaultBookId;
    assert.ok(token);
    assert.ok(bookId);

    const books = await req("/api/books");
    assert.equal(books.json.data.books.length, 1);
    assert.equal(books.json.data.books[0].name, "大厨");
  });

  it("支持多份独立点笺（下单后清空草稿车可点第二份、单独取消点单与开饭记一顿）", async () => {
    const seeded = await req(`/api/books/${bookId}/dishes/samples`, { method: "POST" });
    assert.equal(seeded.status, 201);
    assert.equal(seeded.json.data.added, 5);

    const snap = await req(`/api/books/${bookId}/snapshot`);
    assert.equal(snap.json.data.dishes.length, 5);
    dishId = snap.json.data.dishes[0].id;
    const dishId2 = snap.json.data.dishes[1].id;

    // 第 1 份点笺
    const basket1 = await req(`/api/books/${bookId}/plan/basket`, {
      method: "PUT",
      body: { items: { [dishId]: 1 } },
    });
    assert.equal(basket1.json.data.plan.items[dishId], 1);

    const order1 = await req(`/api/books/${bookId}/plan/order`, {
      method: "POST",
      body: { date: "2026-12-18", meal: "午膳", flavors: ["微辣"], note: "免葱", orderedBy: "鸿鸿", cook: "大厨" },
    });
    assert.equal(order1.status, 201);
    assert.equal(order1.json.data.order.no, 1);
    assert.deepEqual(order1.json.data.plan.items, {}); // 下单后菜单草稿车立即清空
    assert.equal(order1.json.data.plan.orders.length, 1);

    // 按初始流程继续点第 2 份点笺（之前点过的菜可以再点）
    await req(`/api/books/${bookId}/plan/basket`, {
      method: "PUT",
      body: { items: { [dishId]: 1, [dishId2]: 1 } },
    });
    const order2 = await req(`/api/books/${bookId}/plan/order`, {
      method: "POST",
      body: { date: "2026-12-18", meal: "晚膳", flavors: [], note: "", orderedBy: "鸿鸿", cook: "大厨" },
    });
    assert.equal(order2.status, 201);
    assert.equal(order2.json.data.order.no, 2);
    assert.equal(order2.json.data.plan.orders.length, 2);
    assert.deepEqual(order2.json.data.plan.items, {});

    // 取消第 2 份点单，第 1 份稳稳保留
    const cancelled = await req(`/api/books/${bookId}/plan/order/${order2.json.data.order.id}`, {
      method: "DELETE",
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.data.plan.orders.length, 1);
    assert.equal(cancelled.json.data.plan.orders[0].id, order1.json.data.order.id);

    // 对第 1 份开饭记一顿
    const served = await req(`/api/books/${bookId}/plan/serve`, {
      method: "POST",
      body: { orderId: order1.json.data.order.id, rating: 5, note: "非常下饭" },
    });
    assert.equal(served.status, 201);
    assert.equal(served.json.data.meal.items.length, 1);
    assert.equal(served.json.data.plan.orders.length, 0);

    const afterSnap = await req(`/api/books/${bookId}/snapshot`);
    assert.equal(afterSnap.json.data.meals.length, 1);
    assert.equal(afterSnap.json.data.logs.length, 1);
  });

  it("100% 兼容微信小程序备份 JSON（含 base64 照片）导入与导出", async () => {
    // 1x1 PNG pixel in base64
    const tinyPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const wxBackup = {
      app: "nashoucai-xiaobenben",
      format: 1,
      categories: [{ _id: "c1", name: "西餐", sort: 10 }],
      dishes: [
        {
          _id: "d1",
          name: "黑椒牛排",
          categoryId: "c1",
          cover: "cloud://test-env/covers/steak.png",
          status: "mastered",
          duration: 15,
          tags: ["招牌"],
          ingredients: [{ name: "西冷牛排", amount: "250", unit: "g", type: "main" }],
          steps: [{ text: "大火双面各煎 90 秒后醒肉 5 分钟", image: "", timer: 90 }],
          tips: "醒肉锁汁很关键",
        },
      ],
      logs: [],
      meals: [],
      photos: {
        "cloud://test-env/covers/steak.png": tinyPng,
      },
    };

    const preview = await req(`/api/books/${bookId}/backup/preview`, { method: "POST", body: wxBackup });
    assert.equal(preview.status, 200);
    assert.equal(preview.json.data.summary.newDishes, 1);
    assert.equal(preview.json.data.summary.photoCount, 1);

    const imported = await req(`/api/books/${bookId}/backup/import`, { method: "POST", body: wxBackup });
    assert.equal(imported.status, 200);
    assert.equal(imported.json.data.result.importedDishes, 1);
    assert.equal(imported.json.data.result.restoredPhotos, 1);

    const exported = await req(`/api/books/${bookId}/backup/export?includePhotos=1`);
    assert.equal(exported.status, 200);
    assert.equal(exported.json.app, "nashoucai-xiaobenben");
    assert.ok(Object.keys(exported.json.photos).length >= 1);
  });

  it("支持创建家庭共享本并用 6 位家庭码邀请第二位家人加入", async () => {
    const created = await req("/api/books", { method: "POST", body: { name: "我们家私厨" } });
    assert.equal(created.status, 201);
    const code = created.json.data.book.inviteCode;
    assert.equal(code.length, 6);

    const reg2 = await req("/api/auth/register", {
      method: "POST",
      auth: false,
      body: { username: "family2", password: "password123", nickname: "家人", inviteCode: "FAMILY88" },
    });
    assert.equal(reg2.status, 201);
    const token2 = reg2.json.data.token;

    const joinRes = await fetch(`${baseUrl}/api/books/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token2}` },
      body: JSON.stringify({ inviteCode: code }),
    });
    const joinJson = await joinRes.json();
    assert.equal(joinRes.status, 200);
    assert.equal(joinJson.data.name, "我们家私厨");
  });
});
