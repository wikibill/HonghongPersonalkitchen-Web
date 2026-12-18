import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { ingredientKey } from "../utils/shopping";

export function PantryPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [name, setName] = useState("");
  const pantry = snapshot?.pantry || {};
  const entries = Object.entries(pantry);

  const savePantry = async (next: typeof pantry) => {
    if (!activeBookId) return;
    await apiFetch(`/api/books/${activeBookId}/pantry`, { method: "PUT", body: { items: next } });
    await refreshSnapshot();
  };

  const handleAdd = async () => {
    const clean = name.trim();
    if (!clean) return;
    const key = ingredientKey(clean);
    setName("");
    await savePantry({ ...pantry, [key]: { name: clean, inStock: true, updatedAt: Date.now() } });
    showToast(`已添入家中库存：${clean}`);
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">家中库存</span>
        <span style={{ width: 42 }} />
      </div>

      <div className="card">
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="input"
            placeholder="添加常备调料或食材（如：生抽、蚝油、葱姜）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleAdd()}
          />
          <button className="btn-ink" style={{ height: 40, flexShrink: 0 }} onClick={handleAdd}>
            添加
          </button>
        </div>
      </div>

      <div className="card">
        {entries.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--ink-2)" }}>
            还没有记录家中常备食材；买菜清单会自动避开「有货」的常备项。
          </div>
        ) : (
          entries.map(([key, item]) => (
            <div
              key={key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "11px 0",
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <span style={{ color: item.inStock ? "var(--ink)" : "var(--cinnabar)" }}>{item.name}</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="btn-ghost"
                  onClick={() =>
                    void savePantry({
                      ...pantry,
                      [key]: { ...item, inStock: !item.inStock, updatedAt: Date.now() },
                    })
                  }
                >
                  {item.inStock ? "有货" : "已用完"}
                </button>
                <button
                  className="btn-ghost warn"
                  onClick={() => {
                    const next = { ...pantry };
                    delete next[key];
                    void savePantry(next);
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
