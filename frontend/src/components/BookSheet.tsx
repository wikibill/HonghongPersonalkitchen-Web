import { useState } from "react";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import type { Book } from "../types";

export function BookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { books, activeBookId, selectBook, refreshBooks, showToast } = useApp();
  const [mode, setMode] = useState<"list" | "create" | "join">("list");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleCreate = async () => {
    if (!name.trim()) return showToast("请输入家庭膳谱名称");
    setBusy(true);
    try {
      const res = await apiFetch<{ book: Book }>("/api/books", {
        method: "POST",
        body: { name: name.trim() },
      });
      await refreshBooks();
      await selectBook(res.book.id);
      setName("");
      setMode("list");
      showToast(`已新建家庭膳谱，邀请码：${res.book.inviteCode}`);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "新建失败");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!code.trim()) return showToast("请输入 6 位家庭码");
    setBusy(true);
    try {
      const res = await apiFetch<{ bookId: string; name: string }>("/api/books/join", {
        method: "POST",
        body: { inviteCode: code.trim() },
      });
      await refreshBooks();
      await selectBook(res.bookId);
      setCode("");
      setMode("list");
      showToast(`已加入「${res.name}」`);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "加入失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sheet-mask" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <span className="serif" style={{ fontSize: 16, fontWeight: 600, letterSpacing: 1.5 }}>
            {mode === "list" ? "切换膳谱" : mode === "create" ? "新建家庭共享膳谱" : "凭家庭码加入"}
          </span>
          <button
            onClick={() => (mode === "list" ? onClose() : setMode("list"))}
            style={{ fontSize: 13, color: "var(--ink-2)" }}
          >
            {mode === "list" ? "关闭" : "返回"}
          </button>
        </div>

        {mode === "list" ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {books.map((b) => {
                const active = b.id === activeBookId;
                return (
                  <button
                    key={b.id}
                    onClick={async () => {
                      await selectBook(b.id);
                      onClose();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: `1px solid ${active ? "var(--ink)" : "var(--divider)"}`,
                      background: active ? "var(--surface-pure)" : "var(--paper)",
                      textAlign: "left",
                    }}
                  >
                    <div>
                      <div className="serif" style={{ fontSize: 15, fontWeight: 600 }}>
                        {b.name}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2 }}>
                        {b.family ? `家庭共享 · ${b.memberCount} 人` : "私人膳谱"} · {b.dishCount} 道菜
                        {b.inviteCode ? ` · 家庭码 ${b.inviteCode}` : ""}
                      </div>
                    </div>
                    {active ? <span className="stamp">当前</span> : null}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button className="btn-ink" style={{ flex: 1 }} onClick={() => setMode("create")}>
                新建家庭膳谱
              </button>
              <button className="btn-outline" style={{ flex: 1 }} onClick={() => setMode("join")}>
                家庭码加入
              </button>
            </div>
          </>
        ) : mode === "create" ? (
          <div>
            <div className="field">
              <label className="field-label">家庭膳谱名称</label>
              <input
                className="input"
                placeholder="例如：鸿鸿家的小餐桌"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
              />
            </div>
            <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleCreate}>
              {busy ? "创建中…" : "确认创建并生成家庭码"}
            </button>
          </div>
        ) : (
          <div>
            <div className="field">
              <label className="field-label">6 位家庭邀请码</label>
              <input
                className="input"
                placeholder="输入家人分享的 6 位邀请码"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={8}
              />
            </div>
            <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleJoin}>
              {busy ? "加入中…" : "加入家庭膳谱"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
