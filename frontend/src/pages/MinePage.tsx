import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { BookSheet } from "../components/BookSheet";
import { useApp } from "../context/AppContext";

export function MinePage() {
  const navigate = useNavigate();
  const { user, snapshot, activeBookId, refreshSnapshot, logout, showToast } = useApp();
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [healthInfo, setHealthInfo] = useState<string>("");

  const book = snapshot?.book;
  const dishes = snapshot?.dishes || [];
  const masteredCount = dishes.filter((d) => d.status === "mastered").length;
  const sampleCount = dishes.filter((d) => d.isSample).length;
  const wishCount = (snapshot?.wishes || []).length;
  const pantryEntries = Object.values(snapshot?.pantry || {});
  const outCount = pantryEntries.filter((p) => !p.inStock).length;
  const stockCount = pantryEntries.filter((p) => p.inStock).length;

  const handleCheckHealth = async () => {
    try {
      const res = await apiFetch<{
        status: string;
        nodeVersion: string;
        database: string;
        tables: Record<string, number>;
      }>("/api/health", { auth: false });
      setHealthInfo(
        `状态正常（${res.database} · ${res.nodeVersion} · 菜品 ${res.tables.dishes} / 分类 ${res.tables.categories} / 食记 ${res.tables.meals}）`
      );
      showToast("服务器与 SQLite 数据库连接正常");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "自检失败");
    }
  };

  const handleClearSamples = async () => {
    if (!activeBookId || !window.confirm("确定清理所有内置示例菜吗？")) return;
    await apiFetch(`/api/books/${activeBookId}/dishes/samples`, { method: "DELETE" });
    await refreshSnapshot();
    showToast("已清理示例菜");
  };

  const copyInviteCode = async () => {
    if (!book?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(book.inviteCode);
      showToast(`已复制家庭码：${book.inviteCode}`);
    } catch {
      showToast(`家庭码：${book.inviteCode}`);
    }
  };

  return (
    <div className="page-scroll" style={{ paddingTop: 14 }}>
      {/* 区块 1：私厨名帖（画册扉页感） */}
      <div className="card" style={{ marginTop: 4, padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <button
            type="button"
            onClick={() => setBookSheetOpen(true)}
            style={{ display: "flex", alignItems: "center", gap: 14, textAlign: "left", flex: 1 }}
          >
            <div
              className="serif"
              style={{
                width: 48,
                height: 48,
                borderRadius: 10,
                border: `1.5px solid ${book?.family ? "var(--ink)" : "var(--cinnabar)"}`,
                background: book?.family ? "var(--ink)" : "var(--surface)",
                color: book?.family ? "var(--surface)" : "var(--cinnabar)",
                fontSize: 22,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              厨
            </div>
            <div>
              <div className="serif" style={{ fontSize: 18, fontWeight: 600, letterSpacing: 1.5 }}>
                {book?.name || "大厨"} ▾
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 3 }}>
                {book?.family ? `家庭共享 · ${book.memberCount} 人` : "私人膳谱"} · 登录：{user?.nickname}
              </div>
            </div>
          </button>

          <button className="btn-ghost" onClick={() => setBookSheetOpen(true)}>
            切换
          </button>
        </div>

        {book?.family && book.inviteCode ? (
          <div
            style={{
              marginTop: 14,
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--paper)",
              border: "1px solid var(--divider)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: 12, color: "var(--ink-2)" }}>
              家庭邀请码：<strong style={{ color: "var(--ink)", letterSpacing: 2 }}>{book.inviteCode}</strong>
            </span>
            <button className="btn-ghost" style={{ height: 28, fontSize: 12 }} onClick={copyInviteCode}>
              复制
            </button>
          </div>
        ) : null}

        <div style={{ borderTop: "1px solid var(--divider)", margin: "18px 0 16px" }} />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1px 1fr 1px 1fr", alignItems: "center", textAlign: "center" }}>
          <button onClick={() => navigate("/")}>
            <div className="serif" style={{ fontSize: 20, fontWeight: 600 }}>
              {dishes.length}
            </div>
            <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 2 }}>膳谱收录</div>
          </button>
          <div style={{ height: 24, background: "var(--divider)" }} />
          <button onClick={() => navigate("/")}>
            <div className="serif" style={{ fontSize: 20, fontWeight: 600 }}>
              {masteredCount}
            </div>
            <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 2 }}>拿手招牌</div>
          </button>
          <div style={{ height: 24, background: "var(--divider)" }} />
          <button onClick={() => navigate("/logs")}>
            <div className="serif" style={{ fontSize: 20, fontWeight: 600 }}>
              {(snapshot?.meals || []).length}
            </div>
            <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 2 }}>下厨食记</div>
          </button>
        </div>
      </div>

      {/* 区块 2：私厨常备（舒展独立双卡） */}
      <div style={{ marginTop: 24, padding: "0 16px" }}>
        <div style={{ fontSize: 11, letterSpacing: 3, color: "var(--ink-2)", marginBottom: 10 }}>私 厨 常 备</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <button
            onClick={() => navigate("/wishes")}
            style={{
              padding: 16,
              borderRadius: 12,
              background: "var(--surface-pure)",
              border: "1px solid var(--divider)",
              textAlign: "left",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span className="serif" style={{ fontSize: 15, fontWeight: 600 }}>
                想吃清单
              </span>
              <span className="serif" style={{ fontSize: 18, fontWeight: 600 }}>
                {wishCount}
              </span>
            </div>
            <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 6 }}>
              {wishCount ? `${wishCount} 道待试做` : "记下日后想学的菜"}
            </div>
          </button>

          <button
            onClick={() => navigate("/pantry")}
            style={{
              padding: 16,
              borderRadius: 12,
              background: "var(--surface-pure)",
              border: "1px solid var(--divider)",
              textAlign: "left",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span className="serif" style={{ fontSize: 15, fontWeight: 600 }}>
                家中库存
              </span>
              <span
                className="serif"
                style={{ fontSize: 18, fontWeight: 600, color: outCount ? "var(--cinnabar)" : "var(--ink)" }}
              >
                {outCount ? `${outCount} 缺` : stockCount}
              </span>
            </div>
            <div style={{ fontSize: 12, color: outCount ? "var(--cinnabar)" : "var(--ink-2)", marginTop: 6 }}>
              {outCount ? `${outCount} 样常备已用完` : stockCount ? `常备 ${stockCount} 样` : "记下家里常备调料"}
            </div>
          </button>
        </div>
      </div>

      {/* 区块 3：厨务整理 */}
      <div style={{ marginTop: 24, padding: "0 16px" }}>
        <div style={{ fontSize: 11, letterSpacing: 3, color: "var(--ink-2)", marginBottom: 10 }}>厨 务 整 理</div>
        <div
          style={{
            background: "var(--surface-pure)",
            border: "1px solid var(--divider)",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {[
            { label: "食记总结", desc: "月度与年度", to: "/stats" },
            { label: "分类管理", desc: "整理膳谱类目", to: "/categories" },
            { label: "备份与导入", desc: "兼容微信小程序 JSON 迁移", to: "/backup" },
          ].map((row, idx) => (
            <button
              key={row.to}
              onClick={() => navigate(row.to)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "15px 16px",
                borderTop: idx > 0 ? "1px solid var(--divider)" : "none",
                textAlign: "left",
              }}
            >
              <span className="serif" style={{ fontSize: 15 }}>
                {row.label}
              </span>
              <span style={{ fontSize: 12, color: "var(--ink-2)" }}>{row.desc} ›</span>
            </button>
          ))}
        </div>
      </div>

      {sampleCount > 0 ? (
        <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 13, color: "var(--ink-2)" }}>当前还有 {sampleCount} 道示例菜</span>
          <button className="btn-ghost warn" onClick={handleClearSamples}>
            删除示例菜
          </button>
        </div>
      ) : null}

      {/* 底部自检与退出 */}
      <div style={{ marginTop: 28, padding: "0 16px 12px", textAlign: "center" }}>
        <div style={{ fontSize: 12, color: "var(--ink-3)" }}>鸿鸿小私厨 · Linux 自托管版（SQLite 私有持久化）</div>
        {healthInfo ? (
          <div style={{ marginTop: 6, fontSize: 12, color: "var(--sage)" }}>{healthInfo}</div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "center", gap: 18, marginTop: 12 }}>
          <button style={{ fontSize: 12, color: "var(--ink-2)", textDecoration: "underline" }} onClick={handleCheckHealth}>
            检查服务状态
          </button>
          <button
            style={{ fontSize: 12, color: "var(--cinnabar)" }}
            onClick={() => {
              if (window.confirm("确定退出当前账号吗？")) logout();
            }}
          >
            退出登录
          </button>
        </div>
      </div>

      <BookSheet open={bookSheetOpen} onClose={() => setBookSheetOpen(false)} />
    </div>
  );
}
