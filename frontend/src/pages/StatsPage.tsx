import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";

export function StatsPage() {
  const navigate = useNavigate();
  const { snapshot } = useApp();
  const meals = snapshot?.meals || [];
  const logs = snapshot?.logs || [];

  const summary = useMemo(() => {
    const dishCounts = new Map<string, number>();
    const cookCounts = new Map<string, number>();
    for (const m of meals) {
      if (m.cook) cookCounts.set(m.cook, (cookCounts.get(m.cook) || 0) + 1);
      for (const it of m.items) {
        dishCounts.set(it.name, (dishCounts.get(it.name) || 0) + it.qty);
      }
    }
    const topDishes = Array.from(dishCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const cooks = Array.from(cookCounts.entries()).sort((a, b) => b[1] - a[1]);
    return { topDishes, cooks };
  }, [meals]);

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">食记总结</span>
        <span style={{ width: 42 }} />
      </div>

      <div className="card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", textAlign: "center", gap: 8 }}>
        <div>
          <div className="serif" style={{ fontSize: 24, fontWeight: 600 }}>
            {meals.length}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)" }}>开饭顿数</div>
        </div>
        <div>
          <div className="serif" style={{ fontSize: 24, fontWeight: 600 }}>
            {logs.length}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)" }}>上桌菜次</div>
        </div>
        <div>
          <div className="serif" style={{ fontSize: 24, fontWeight: 600 }}>
            {snapshot?.dishes.length || 0}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-2)" }}>膳谱收录</div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">高频拿手菜</h2>
        {summary.topDishes.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--ink-2)" }}>暂无做菜统计</div>
        ) : (
          summary.topDishes.map(([name, count], idx) => (
            <div
              key={name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "9px 0",
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <span className="serif">
                {idx + 1}. {name}
              </span>
              <span style={{ fontSize: 13, color: "var(--ink-2)" }}>{count} 次</span>
            </div>
          ))
        )}
      </div>

      {summary.cooks.length > 0 ? (
        <div className="card">
          <h2 className="card-title">掌勺榜单</h2>
          {summary.cooks.map(([cook, count]) => (
            <div
              key={cook}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "8px 0",
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <span>{cook}</span>
              <span style={{ color: "var(--ink-2)" }}>{count} 顿</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
