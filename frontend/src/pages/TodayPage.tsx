import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import type { ActiveOrder } from "../types";
import { formatDotDate } from "../utils/format";

export function TodayPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [serveOrderId, setServeOrderId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [serveNote, setServeNote] = useState("");
  const [busy, setBusy] = useState(false);

  const plan = snapshot?.plan;
  const orders = plan?.orders || (plan?.order ? [plan.order] : []);
  const draftBasket = plan?.items || {};

  const dishMap = useMemo(() => new Map((snapshot?.dishes || []).map((d) => [d.id, d])), [snapshot?.dishes]);

  const draftDishes = useMemo(
    () =>
      Object.entries(draftBasket)
        .filter(([, qty]) => qty > 0)
        .map(([id, qty]) => ({ dish: dishMap.get(id), qty }))
        .filter((x): x is { dish: NonNullable<typeof x.dish>; qty: number } => Boolean(x.dish)),
    [draftBasket, dishMap]
  );

  const handleCancelOrder = async (order: ActiveOrder) => {
    if (!activeBookId) return;
    const isLast = orders.length <= 1;
    const msg = isLast
      ? "取消后将移除本份点笺，并清空买菜角标，确定吗？"
      : "取消后仅移除这份点笺，其他点笺不受影响，确定吗？";
    if (!window.confirm(msg)) return;
    await apiFetch(`/api/books/${activeBookId}/plan/order/${encodeURIComponent(order.id)}`, {
      method: "DELETE",
    });
    await refreshSnapshot();
    showToast("已取消点单");
  };

  const handleServeMeal = async () => {
    if (!activeBookId || !serveOrderId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/books/${activeBookId}/plan/serve`, {
        method: "POST",
        body: { orderId: serveOrderId, rating, note: serveNote },
      });
      await refreshSnapshot();
      setServeOrderId(null);
      setServeNote("");
      showToast("开饭啦！已归档至食记");
      navigate("/logs");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "记录失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-scroll">
      <div className="top-nav">
        <span className="top-nav-title">
          {orders.length ? `进行中的点笺（${orders.length} 份）` : "今日点笺"}
        </span>
        {orders.length > 0 ? (
          <button style={{ fontSize: 13, color: "var(--ink-2)" }} onClick={() => navigate("/shopping")}>
            去买菜 ›
          </button>
        ) : (
          <span />
        )}
      </div>

      {orders.length === 0 && draftDishes.length === 0 ? (
        <div className="empty-box">
          <div className="empty-title">今日尚未开单</div>
          <div className="empty-desc">去「膳谱」挑几道想吃的菜，确认下单后即可生成点菜笺。</div>
          <button className="btn-primary" style={{ marginTop: 22 }} onClick={() => navigate("/")}>
            去膳谱点菜
          </button>
        </div>
      ) : (
        <>
          {/* 多份独立点笺列表 */}
          {orders.map((order, idx) => {
            const list = Object.entries(order.items || {})
              .filter(([, qty]) => qty > 0)
              .map(([id, qty]) => ({ dish: dishMap.get(id), id, qty }));
            return (
              <div key={order.id} className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div>
                    <div className="serif" style={{ fontSize: 16, fontWeight: 600 }}>
                      {orders.length > 1 ? `第 ${idx + 1} 份 · ` : ""}第 {order.no} 顿 · {order.meal}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2 }}>
                      {formatDotDate(order.date)}
                      {order.orderedBy ? ` · 点菜：${order.orderedBy}` : ""}
                      {order.cook ? ` · 掌勺：${order.cook}` : ""}
                    </div>
                  </div>
                  <span className="stamp">已下单</span>
                </div>

                {list.map(({ dish, id, qty }) => (
                  <div
                    key={id}
                    onClick={() => dish && navigate(`/dish/${dish.id}`)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "9px 0",
                      borderBottom: "1px dashed var(--divider)",
                      cursor: dish ? "pointer" : "default",
                    }}
                  >
                    <span className="serif" style={{ fontSize: 15 }}>
                      {dish?.name || "私房菜"}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--ink-2)" }}>× {qty}</span>
                  </div>
                ))}

                {order.flavors.length > 0 || order.note ? (
                  <div style={{ marginTop: 10, fontSize: 12, color: "var(--ink-2)" }}>
                    备注：{[...order.flavors, order.note].filter(Boolean).join(" / ")}
                  </div>
                ) : null}

                <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                  <button
                    className="btn-ghost"
                    style={{ flex: 1 }}
                    onClick={() => navigate(`/order-note?orderId=${encodeURIComponent(order.id)}`)}
                  >
                    看点菜笺
                  </button>
                  <button className="btn-ghost" style={{ flex: 1 }} onClick={() => navigate("/shopping")}>
                    买菜
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ flex: 1 }}
                    onClick={() => navigate(`/cook?orderId=${encodeURIComponent(order.id)}`)}
                  >
                    开始做菜
                  </button>
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                  <button
                    className="btn-ghost warn"
                    style={{ flex: 1, height: 38 }}
                    onClick={() => void handleCancelOrder(order)}
                  >
                    取消点单
                  </button>
                  <button
                    className="btn-primary"
                    style={{ flex: 1.4, height: 38 }}
                    onClick={() => setServeOrderId(order.id)}
                  >
                    做好了，开饭
                  </button>
                </div>
              </div>
            );
          })}

          {/* 菜单页尚未下单的新一份草稿 */}
          {draftDishes.length > 0 ? (
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <span className="serif" style={{ fontSize: 15, fontWeight: 600 }}>
                  {orders.length ? `待下单新点笺（${draftDishes.length} 道）` : `已选菜品（${draftDishes.length} 道）`}
                </span>
                <button style={{ fontSize: 12, color: "var(--ink-2)" }} onClick={() => navigate("/")}>
                  回菜单改
                </button>
              </div>
              {draftDishes.map(({ dish }) => (
                <div
                  key={dish.id}
                  style={{
                    padding: "8px 0",
                    borderBottom: "1px dashed var(--divider)",
                    fontSize: 14,
                  }}
                >
                  <span className="serif">{dish.name}</span>
                </div>
              ))}
              <button
                className="btn-ink"
                style={{ width: "100%", height: 40, marginTop: 14 }}
                onClick={() => navigate("/checkout")}
              >
                确认下单{orders.length ? "（生成下一份点笺）" : ""}
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* 开饭记一顿弹窗 */}
      {serveOrderId ? (
        <div className="sheet-mask" onClick={() => setServeOrderId(null)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="serif" style={{ fontSize: 17, fontWeight: 600, marginBottom: 14 }}>
              开饭记一顿
            </div>
            <div className="field">
              <label className="field-label">今日口味评分（1-5 分）</label>
              <div style={{ display: "flex", gap: 8 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`chip ${rating === n ? "on" : ""}`}
                    onClick={() => setRating(n)}
                  >
                    {n} 分
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label className="field-label">食记心得（可选）</label>
              <textarea
                className="textarea"
                placeholder="记下今天的火候、味道或家人的评价…"
                value={serveNote}
                onChange={(e) => setServeNote(e.target.value)}
              />
            </div>
            <button className="btn-primary" style={{ width: "100%" }} disabled={busy} onClick={handleServeMeal}>
              {busy ? "归档中…" : "确认开饭并记入食记"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
