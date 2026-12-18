import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { todayIso } from "../utils/format";

const MEALS = ["早膳", "午膳", "晚膳", "夜宵"];
const FLAVORS = ["微辣", "清淡", "免葱", "免蒜", "少油", "少盐", "加辣"];

export function CheckoutPage() {
  const navigate = useNavigate();
  const { snapshot, user, activeBookId, setBasketItems, refreshSnapshot, showToast } = useApp();
  const basket = snapshot?.plan.items || {};
  const existingOrder = snapshot?.plan.order;

  const [date, setDate] = useState(existingOrder?.date || todayIso());
  const [meal, setMeal] = useState(existingOrder?.meal || "晚膳");
  const [flavors, setFlavors] = useState<string[]>(existingOrder?.flavors || []);
  const [note, setNote] = useState(existingOrder?.note || "");
  const [orderedBy, setOrderedBy] = useState(existingOrder?.orderedBy || user?.nickname || "");
  const [cook, setCook] = useState(existingOrder?.cook || "大厨");
  const [submitting, setSubmitting] = useState(false);

  const pickedDishes = useMemo(() => {
    const map = new Map((snapshot?.dishes || []).map((d) => [d.id, d]));
    return Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .map(([dishId, qty]) => ({ dish: map.get(dishId), dishId, qty }))
      .filter((row) => Boolean(row.dish));
  }, [snapshot?.dishes, basket]);

  const toggleFlavor = (f: string) => {
    setFlavors((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  };

  const removeDish = async (dishId: string) => {
    const next = { ...basket };
    delete next[dishId];
    await setBasketItems(next);
  };

  const handlePlaceOrder = async () => {
    if (!pickedDishes.length) return showToast("尚未点菜");
    setSubmitting(true);
    try {
      await apiFetch(`/api/books/${activeBookId}/plan/order`, {
        method: "POST",
        body: { date, meal, flavors, note, orderedBy, cook, items: basket },
      });
      await refreshSnapshot();
      navigate("/order-note", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "下单失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="subpage-scroll" style={{ paddingBottom: 92 }}>
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">确认点菜单</span>
        <span style={{ width: 42 }} />
      </div>

      {pickedDishes.length === 0 ? (
        <div className="empty-box">
          <div className="empty-title">菜篮为空</div>
          <div className="empty-desc">先回膳谱挑几道今日想吃的菜。</div>
          <button className="btn-primary" style={{ marginTop: 20 }} onClick={() => navigate("/")}>
            返回膳谱
          </button>
        </div>
      ) : (
        <>
          <div className="card">
            <h2 className="card-title">已选菜品（{pickedDishes.length} 道）</h2>
            {pickedDishes.map(({ dish, dishId }) => (
              <div
                key={dishId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 0",
                  borderBottom: "1px dashed var(--divider)",
                }}
              >
                <span className="serif" style={{ fontSize: 15 }}>
                  {dish!.name}
                </span>
                <button
                  style={{ fontSize: 12, color: "var(--ink-2)" }}
                  onClick={() => void removeDish(dishId)}
                >
                  移除
                </button>
              </div>
            ))}
          </div>

          <div className="card">
            <h2 className="card-title">席位与餐别</h2>
            <div className="field">
              <label className="field-label">日期</label>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>

            <div className="field">
              <label className="field-label">餐别</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {MEALS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${meal === m ? "on" : ""}`}
                    onClick={() => setMeal(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label">口味偏好</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {FLAVORS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`chip ${flavors.includes(f) ? "on" : ""}`}
                    onClick={() => toggleFlavor(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="field">
                <label className="field-label">点菜人</label>
                <input className="input" value={orderedBy} onChange={(e) => setOrderedBy(e.target.value)} />
              </div>
              <div className="field">
                <label className="field-label">掌勺大厨</label>
                <input className="input" value={cook} onChange={(e) => setCook(e.target.value)} />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">补充嘱咐</label>
              <input
                className="input"
                placeholder="例如：汤里多放紫菜、少放辣椒"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={60}
              />
            </div>
          </div>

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
            <button className="btn-outline" style={{ flex: 1 }} onClick={() => navigate("/")}>
              再挑几道
            </button>
            <button
              className="btn-primary"
              style={{ flex: 1.4 }}
              disabled={submitting}
              onClick={handlePlaceOrder}
            >
              {submitting ? "落单中…" : "确认下单 · 生成点菜笺"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
