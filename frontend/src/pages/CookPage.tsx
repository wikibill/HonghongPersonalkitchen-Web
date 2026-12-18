import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { formatSeconds } from "../utils/format";

interface RunningTimer {
  key: string;
  label: string;
  remaining: number;
  running: boolean;
}

export function CookPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { snapshot, showToast } = useApp();
  const [dishIdx, setDishIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [timers, setTimers] = useState<RunningTimer[]>([]);

  const orderId = searchParams.get("orderId") || "";

  const plannedDishes = useMemo(() => {
    const plan = snapshot?.plan;
    const orders = plan?.orders || (plan?.order ? [plan.order] : []);
    const targetOrder = (orderId && orders.find((o) => o.id === orderId)) || orders[orders.length - 1] || null;
    const sourceItems = targetOrder ? targetOrder.items : plan?.items || {};
    const map = new Map((snapshot?.dishes || []).map((d) => [d.id, d]));
    return Object.keys(sourceItems)
      .map((id) => map.get(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d));
  }, [snapshot, orderId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running || t.remaining <= 0) return t;
          const next = t.remaining - 1;
          if (next === 0) {
            showToast(`计时到点：${t.label}`);
          }
          return { ...t, remaining: next, running: next > 0 };
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [showToast]);

  const dish = plannedDishes[dishIdx];
  const steps = dish?.steps || [];
  const step = steps[stepIdx];

  const startTimer = (seconds: number, label: string) => {
    const key = `${dish.id}-${stepIdx}`;
    setTimers((prev) => {
      const exists = prev.find((t) => t.key === key);
      if (exists) {
        return prev.map((t) => (t.key === key ? { ...t, remaining: seconds, running: true } : t));
      }
      return [...prev, { key, label, remaining: seconds, running: true }];
    });
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">分步做菜</span>
        <span style={{ width: 42 }} />
      </div>

      {plannedDishes.length === 0 ? (
        <div className="empty-box">
          <div className="empty-title">暂无待做菜品</div>
          <button className="btn-primary" style={{ marginTop: 18 }} onClick={() => navigate("/")}>
            返回膳谱
          </button>
        </div>
      ) : (
        <>
          {/* 顶部菜品切换条 */}
          <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "12px 16px 4px" }}>
            {plannedDishes.map((d, idx) => (
              <button
                key={d.id}
                className={`chip ${idx === dishIdx ? "on" : ""}`}
                onClick={() => {
                  setDishIdx(idx);
                  setStepIdx(0);
                }}
              >
                {d.name}
              </button>
            ))}
          </div>

          {/* 进行中的倒计时条 */}
          {timers.length > 0 ? (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {timers.map((t) => (
                <div key={t.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13 }}>{t.label}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className="serif" style={{ fontSize: 18, fontWeight: 700, color: t.remaining === 0 ? "var(--cinnabar)" : "var(--ink)" }}>
                      {t.remaining === 0 ? "时间到" : formatSeconds(t.remaining)}
                    </span>
                    <button
                      className="btn-ghost"
                      onClick={() => setTimers((prev) => prev.filter((x) => x.key !== t.key))}
                    >
                      清除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* 大字步骤卡 */}
          <div className="card" style={{ minHeight: 280, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            {steps.length === 0 ? (
              <div className="empty-box" style={{ padding: "40px 12px" }}>
                <div className="empty-title">这道菜尚未录入详细步骤</div>
                <div className="empty-desc">{dish.tips || "凭大厨手感自由发挥。"}</div>
              </div>
            ) : (
              <>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--ink-2)", fontSize: 12 }}>
                    <span className="serif">{dish.name}</span>
                    <span>
                      第 {stepIdx + 1} / {steps.length} 步
                    </span>
                  </div>
                  <div
                    className="serif"
                    style={{
                      marginTop: 22,
                      fontSize: 20,
                      lineHeight: 1.75,
                      color: "var(--ink)",
                    }}
                  >
                    {step.text}
                  </div>
                  {step.timer > 0 ? (
                    <button
                      className="btn-outline"
                      style={{ marginTop: 20, height: 38 }}
                      onClick={() => startTimer(step.timer, `${dish.name} · 第${stepIdx + 1}步`)}
                    >
                      开启本步计时（{formatSeconds(step.timer)}）
                    </button>
                  ) : null}
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 28 }}>
                  <button
                    className="btn-outline"
                    style={{ flex: 1 }}
                    disabled={stepIdx === 0}
                    onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  >
                    上一步
                  </button>
                  <button
                    className="btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => {
                      if (stepIdx < steps.length - 1) setStepIdx((i) => i + 1);
                      else if (dishIdx < plannedDishes.length - 1) {
                        setDishIdx((d) => d + 1);
                        setStepIdx(0);
                      } else {
                        showToast("所有菜品步骤已完成，准备开饭！");
                        navigate("/today");
                      }
                    }}
                  >
                    {stepIdx < steps.length - 1
                      ? "下一步"
                      : dishIdx < plannedDishes.length - 1
                      ? "下一道菜"
                      : "完成做菜"}
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
