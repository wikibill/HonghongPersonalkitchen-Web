import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatSeconds } from "../utils/format";

export function DishDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { snapshot, activeBookId, toggleBasketDish, refreshSnapshot, showToast } = useApp();
  const [deleting, setDeleting] = useState(false);

  const dish = snapshot?.dishes.find((d) => d.id === id);
  const categoryName = useMemo(
    () => snapshot?.categories.find((c) => c.id === dish?.categoryId)?.name || "未分类",
    [snapshot?.categories, dish?.categoryId]
  );
  const dishLogs = useMemo(
    () => (snapshot?.logs || []).filter((l) => l.dishId === id),
    [snapshot?.logs, id]
  );
  const picked = Boolean(dish && snapshot?.plan.items[dish.id]);

  if (!dish) {
    return (
      <div className="subpage-scroll">
        <div className="top-nav">
          <button className="nav-back" onClick={() => navigate(-1)}>
            ‹ 返回
          </button>
          <span className="top-nav-title">菜品详情</span>
          <span style={{ width: 42 }} />
        </div>
        <div className="empty-box">
          <div className="empty-title">未找到这道菜</div>
        </div>
      </div>
    );
  }

  const groups = [
    { type: "main", label: "主料" },
    { type: "side", label: "辅料" },
    { type: "seasoning", label: "调料" },
  ] as const;

  const handleDelete = async () => {
    if (!window.confirm(`确定要从膳谱中删除「${dish.name}」吗？`)) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/books/${activeBookId}/dishes/${dish.id}`, { method: "DELETE" });
      await refreshSnapshot();
      showToast("已删除菜品");
      navigate("/", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="subpage-scroll detail-book-open" style={{ paddingBottom: 92 }}>
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">{dish.name}</span>
        <button
          style={{ fontSize: 13, color: "var(--ink-2)" }}
          onClick={() => navigate(`/dish/${dish.id}/edit`)}
        >
          编辑
        </button>
      </div>

      {/* 封面画幅 */}
      {dish.cover ? (
        <div style={{ padding: "14px 16px 0" }}>
          <img
            src={dish.cover}
            alt={dish.name}
            style={{
              width: "100%",
              aspectRatio: "4 / 3",
              objectFit: "cover",
              borderRadius: 14,
              border: "1px solid var(--divider)",
              background: "var(--sand)",
            }}
          />
        </div>
      ) : null}

      {/* 菜名与基本信息 */}
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <h1 className="serif" style={{ margin: 0, fontSize: 22, letterSpacing: 1.5 }}>
            {dish.name}
          </h1>
          <span className="stamp">
            {dish.status === "mastered" ? "招牌" : dish.status === "learning" ? "研习" : "待试"}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10, fontSize: 12, color: "var(--ink-2)" }}>
          <span>分类：{categoryName}</span>
          {dish.duration ? <span>用时：{dish.duration} 分钟</span> : null}
          {dish.servings ? <span>份量：{dish.servings} 人份</span> : null}
          {dish.cookedCount ? <span>做过：{dish.cookedCount} 次</span> : null}
        </div>

        {dish.tags.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            {dish.tags.map((t) => (
              <span key={t} className="tag">
                {t}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* 原料清单 */}
      {dish.ingredients.length > 0 ? (
        <div className="card">
          <h2 className="card-title">用 料</h2>
          {groups.map((g) => {
            const list = dish.ingredients.filter((i) => i.type === g.type);
            if (!list.length) return null;
            return (
              <div key={g.type} style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: "var(--ink-3)", letterSpacing: 1.5, marginBottom: 6 }}>
                  {g.label}
                </div>
                {list.map((ing, idx) => (
                  <div
                    key={`${ing.name}-${idx}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "7px 0",
                      borderBottom: "1px dashed var(--divider)",
                      fontSize: 14,
                    }}
                  >
                    <span>{ing.name}</span>
                    <span style={{ color: "var(--ink-2)" }}>
                      {ing.amount}
                      {ing.unit}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* 做法步骤 */}
      {dish.steps.length > 0 ? (
        <div className="card">
          <h2 className="card-title">做 法</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {dish.steps.map((st, idx) => (
              <div key={idx} style={{ display: "flex", gap: 10 }}>
                <span
                  className="serif"
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    border: "1px solid var(--divider-strong)",
                    background: "var(--paper)",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginTop: 2,
                  }}
                >
                  {idx + 1}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, lineHeight: 1.7 }}>{st.text}</div>
                  {st.timer > 0 ? (
                    <span className="tag" style={{ marginTop: 6 }}>
                      计时 {formatSeconds(st.timer)}
                    </span>
                  ) : null}
                  {st.image ? (
                    <img
                      src={st.image}
                      alt=""
                      style={{ marginTop: 8, borderRadius: 10, maxHeight: 220, objectFit: "cover" }}
                    />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {dish.tips ? (
        <div className="card">
          <h2 className="card-title">灶边贴士</h2>
          <div style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.75 }}>{dish.tips}</div>
        </div>
      ) : null}

      {dishLogs.length > 0 ? (
        <div className="card">
          <h2 className="card-title">往日食记</h2>
          {dishLogs.slice(0, 6).map((l) => (
            <div key={l.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--divider)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink-2)" }}>
                <span>
                  {l.date} {l.cook ? `· ${l.cook}` : ""}
                </span>
                {l.rating ? <span style={{ color: "var(--tea)" }}>{l.rating} 分</span> : null}
              </div>
              {l.note ? <div style={{ marginTop: 4, fontSize: 13 }}>{l.note}</div> : null}
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ padding: "18px 16px 0", textAlign: "center" }}>
        <button className="btn-ghost warn" disabled={deleting} onClick={handleDelete}>
          {deleting ? "删除中…" : "删除这道菜"}
        </button>
      </div>

      {/* 底部点选悬浮栏 */}
      <div
        style={{
          position: "fixed",
          left: "50%",
          transform: "translateX(-50%)",
          bottom: 0,
          width: "100%",
          maxWidth: "var(--max-app-width)",
          padding: "12px 16px calc(12px + env(safe-area-inset-bottom))",
          background: "rgba(252, 251, 248, 0.96)",
          borderTop: "1px solid var(--divider)",
          display: "flex",
          gap: 10,
          zIndex: 40,
        }}
      >
        <button className="btn-outline" style={{ flex: 1 }} onClick={() => navigate(`/dish/${dish.id}/edit`)}>
          编辑菜谱
        </button>
        <button
          className={picked ? "btn-ink" : "btn-primary"}
          style={{ flex: 1.4 }}
          onClick={async () => {
            const added = await toggleBasketDish(dish.id);
            showToast(added ? `已点选「${dish.name}」` : `已取消「${dish.name}」`);
          }}
        >
          {picked ? "已入点菜笺（点此取消）" : "加入今日点菜"}
        </button>
      </div>
    </div>
  );
}
