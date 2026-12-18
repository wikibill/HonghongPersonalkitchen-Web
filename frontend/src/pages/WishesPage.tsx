import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";

export function WishesPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const wishes = snapshot?.wishes || [];

  const saveWishes = async (next: typeof wishes) => {
    if (!activeBookId) return;
    await apiFetch(`/api/books/${activeBookId}/wishes`, { method: "PUT", body: { items: next } });
    await refreshSnapshot();
  };

  const handleAdd = async () => {
    const clean = name.trim();
    if (!clean) return;
    const item = { id: `w_${Date.now()}`, name: clean, note: note.trim(), photo: "", createdAt: Date.now() };
    setName("");
    setNote("");
    await saveWishes([item, ...wishes]);
    showToast(`已记入想吃清单：${clean}`);
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">想吃清单</span>
        <span style={{ width: 42 }} />
      </div>

      <div className="card">
        <div className="field">
          <label className="field-label">想吃 / 想学的菜名</label>
          <input className="input" placeholder="例如：惠灵顿牛排、蒜蓉粉丝扇贝" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label">备注（可选）</label>
          <input className="input" placeholder="参考做法或想吃的原因…" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button className="btn-ink" style={{ width: "100%" }} onClick={handleAdd}>
          记下这道想吃的菜
        </button>
      </div>

      <div className="card">
        {wishes.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--ink-2)" }}>想吃清单还是空的。</div>
        ) : (
          wishes.map((w) => (
            <div
              key={w.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 0",
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <div>
                <div className="serif" style={{ fontSize: 15 }}>
                  {w.name}
                </div>
                {w.note ? <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2 }}>{w.note}</div> : null}
              </div>
              <button
                className="btn-ghost warn"
                onClick={() => void saveWishes(wishes.filter((x) => x.id !== w.id))}
              >
                移除
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
