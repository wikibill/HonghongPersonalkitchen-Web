import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";

export function CategoriesPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [newName, setNewName] = useState("");
  const categories = snapshot?.categories || [];

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name || !activeBookId) return;
    try {
      await apiFetch(`/api/books/${activeBookId}/categories`, { method: "POST", body: { name } });
      setNewName("");
      await refreshSnapshot();
      showToast(`已新增分类「${name}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "新增失败");
    }
  };

  const handleRename = async (id: string, oldName: string) => {
    const next = window.prompt("修改分类名称：", oldName);
    if (!next || next.trim() === oldName || !activeBookId) return;
    await apiFetch(`/api/books/${activeBookId}/categories/${id}`, {
      method: "PATCH",
      body: { name: next.trim() },
    });
    await refreshSnapshot();
    showToast("分类已重命名");
  };

  const handleDelete = async (id: string, name: string) => {
    if (!activeBookId || !window.confirm(`删除分类「${name}」？（该分类下的菜品会保留并归入未分类）`)) return;
    await apiFetch(`/api/books/${activeBookId}/categories/${id}`, { method: "DELETE" });
    await refreshSnapshot();
    showToast("已删除分类");
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">分类管理</span>
        <span style={{ width: 42 }} />
      </div>

      <div className="card">
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="input"
            placeholder="新增分类名称（如：川菜、西餐、汤羹）"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleAdd()}
          />
          <button className="btn-ink" style={{ height: 40, flexShrink: 0 }} onClick={handleAdd}>
            新增
          </button>
        </div>
      </div>

      <div className="card">
        {categories.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--ink-2)" }}>暂无分类</div>
        ) : (
          categories.map((c) => {
            const count = (snapshot?.dishes || []).filter((d) => d.categoryId === c.id).length;
            return (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 0",
                  borderBottom: "1px solid var(--divider)",
                }}
              >
                <div>
                  <span className="serif" style={{ fontSize: 15 }}>
                    {c.name}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 8 }}>{count} 道</span>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button style={{ fontSize: 12, color: "var(--ink-2)" }} onClick={() => void handleRename(c.id, c.name)}>
                    改名
                  </button>
                  <button style={{ fontSize: 12, color: "var(--cinnabar)" }} onClick={() => void handleDelete(c.id, c.name)}>
                    删除
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
