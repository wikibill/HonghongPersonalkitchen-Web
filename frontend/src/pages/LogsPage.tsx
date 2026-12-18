import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatDotDate } from "../utils/format";

export function LogsPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<string>("");

  const meals = snapshot?.meals || [];
  const logs = snapshot?.logs || [];

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const activeDates = useMemo(() => {
    const set = new Set<string>();
    for (const m of meals) if (m.date.startsWith(monthPrefix)) set.add(m.date);
    for (const l of logs) if (l.date.startsWith(monthPrefix)) set.add(l.date);
    return set;
  }, [meals, logs, monthPrefix]);

  const calendarCells = useMemo(() => {
    const first = new Date(year, month - 1, 1);
    const startWeekday = first.getDay();
    const totalDays = new Date(year, month, 0).getDate();
    const cells: { iso: string; day: number }[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ iso: "", day: 0 });
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [year, month, monthPrefix]);

  const filteredMeals = useMemo(() => {
    if (selectedDay) return meals.filter((m) => m.date === selectedDay);
    return meals.filter((m) => m.date.startsWith(monthPrefix));
  }, [meals, monthPrefix, selectedDay]);

  const stepMonth = (delta: number) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    setYear(nextY);
    setMonth(nextM);
    setSelectedDay("");
  };

  const handleDeleteMeal = async (mealId: string) => {
    if (!activeBookId || !window.confirm("删除这顿开饭记录吗？")) return;
    await apiFetch(`/api/books/${activeBookId}/meals/${mealId}`, { method: "DELETE" });
    await refreshSnapshot();
    showToast("已删除该顿记录");
  };

  return (
    <div className="page-scroll">
      <div className="top-nav">
        <span className="top-nav-title">下厨食记</span>
        <button style={{ fontSize: 13, color: "var(--ink-2)" }} onClick={() => navigate("/stats")}>
          食记总结 ›
        </button>
      </div>

      {/* 极简月历卡 */}
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <button className="btn-ghost" onClick={() => stepMonth(-1)}>
            ‹ 上月
          </button>
          <span className="serif" style={{ fontSize: 16, fontWeight: 600, letterSpacing: 2 }}>
            {year} 年 {month} 月
          </span>
          <button className="btn-ghost" onClick={() => stepMonth(1)}>
            下月 ›
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", textAlign: "center", gap: 4 }}>
          {["日", "一", "二", "三", "四", "五", "六"].map((w) => (
            <div key={w} style={{ fontSize: 11, color: "var(--ink-3)", paddingBottom: 6 }}>
              {w}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell.day) return <div key={`empty-${idx}`} />;
            const marked = activeDates.has(cell.iso);
            const chosen = selectedDay === cell.iso;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDay(chosen ? "" : cell.iso)}
                style={{
                  height: 38,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 13,
                    fontWeight: marked || chosen ? 600 : 400,
                    border: chosen
                      ? "1.5px solid var(--cinnabar)"
                      : marked
                      ? "1px solid #5E4C40"
                      : "1px solid transparent",
                    background: marked
                      ? "linear-gradient(135deg, #3F3229 0%, #241D18 100%)"
                      : chosen
                      ? "var(--ink)"
                      : "transparent",
                    color: marked || chosen ? "#F7F2E8" : "var(--ink)",
                    boxShadow: chosen
                      ? "0 0 0 3px rgba(168, 56, 43, 0.22)"
                      : marked
                      ? "0 3px 8px rgba(36, 29, 24, 0.22)"
                      : "none",
                  }}
                >
                  {cell.day}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 当月 / 当日按顿记录 */}
      <div style={{ padding: "14px 16px 4px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="serif" style={{ fontSize: 14, color: "var(--ink-2)", letterSpacing: 1.5 }}>
          {selectedDay ? `${formatDotDate(selectedDay)} 食记` : `${month} 月开饭（${filteredMeals.length} 顿）`}
        </span>
        {selectedDay ? (
          <button style={{ fontSize: 12, color: "var(--ink-2)" }} onClick={() => setSelectedDay("")}>
            查看全月
          </button>
        ) : null}
      </div>

      {filteredMeals.length === 0 ? (
        <div className="empty-box" style={{ padding: "44px 20px" }}>
          <div className="empty-title">暂无食记</div>
          <div className="empty-desc">在「点笺」点击「开饭记一顿」，烟火日常会自动留存这里。</div>
        </div>
      ) : (
        filteredMeals.map((m) => (
          <div key={m.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <div>
                <span className="serif" style={{ fontSize: 16, fontWeight: 600 }}>
                  {formatDotDate(m.date)} · {m.meal}
                </span>
                <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 8 }}>第 {m.no} 顿</span>
              </div>
              <button style={{ fontSize: 12, color: "var(--ink-3)" }} onClick={() => void handleDeleteMeal(m.id)}>
                删除
              </button>
            </div>

            {m.orderedBy || m.cook ? (
              <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 4 }}>
                {m.orderedBy ? `点菜：${m.orderedBy}` : ""}
                {m.orderedBy && m.cook ? " · " : ""}
                {m.cook ? `掌勺：${m.cook}` : ""}
              </div>
            ) : null}

            <div style={{ marginTop: 10 }}>
              {m.items.map((it, idx) => (
                <div
                  key={`${it.dishId}-${idx}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "6px 0",
                    borderBottom: "1px dashed var(--divider)",
                    fontSize: 14,
                  }}
                >
                  <span className="serif">{it.name}</span>
                  <span style={{ fontSize: 12, color: "var(--ink-2)" }}>× {it.qty}</span>
                </div>
              ))}
            </div>

            {m.note ? (
              <div style={{ marginTop: 10, fontSize: 13, color: "var(--ink-2)", lineHeight: 1.6 }}>{m.note}</div>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
}
