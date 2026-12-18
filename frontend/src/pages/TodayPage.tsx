import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { formatDotDate } from "../utils/format";
import { buildShoppingList } from "../utils/shopping";

export function TodayPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [extraName, setExtraName] = useState("");
  const [serveOpen, setServeOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [serveNote, setServeNote] = useState("");
  const [busy, setBusy] = useState(false);

  const plan = snapshot?.plan;
  const order = plan?.order;
  const basket = plan?.items || {};

  const planned = useMemo(() => {
    const map = new Map((snapshot?.dishes || []).map((d) => [d.id, d]));
    return Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ dish: map.get(id), qty }))
      .filter((x): x is { dish: NonNullable<typeof x.dish>; qty: number } => Boolean(x.dish));
  }, [snapshot?.dishes, basket]);

  const shopping = useMemo(
    () =>
      buildShoppingList(
        planned,
        plan?.checked || {},
        plan?.extras || {},
        snapshot?.pantry || {},
        plan?.shoppingOverrides || {}
      ),
    [planned, plan?.checked, plan?.extras, snapshot?.pantry, plan?.shoppingOverrides]
  );

  const updateShopping = async (patch: Record<string, unknown>) => {
    if (!activeBookId) return;
    await apiFetch(`/api/books/${activeBookId}/plan/shopping`, {
      method: "PATCH",
      body: patch,
    });
    await refreshSnapshot();
  };

  const toggleCheck = async (key: string) => {
    const next = { ...(plan?.checked || {}) };
    if (next[key]) delete next[key];
    else next[key] = true;
    await updateShopping({ checked: next });
  };

  const markStocked = async (key: string, name: string) => {
    if (!activeBookId) return;
    const next = { ...(snapshot?.pantry || {}), [key]: { name, inStock: true, updatedAt: Date.now() } };
    await apiFetch(`/api/books/${activeBookId}/pantry`, { method: "PUT", body: { items: next } });
    await refreshSnapshot();
    showToast(`已记入家中常备：${name}`);
  };

  const addExtra = async () => {
    const name = extraName.trim();
    if (!name) return;
    const key = `ex_${Date.now()}`;
    const next = { ...(plan?.extras || {}), [key]: { name, createdAt: Date.now() } };
    setExtraName("");
    await updateShopping({ extras: next });
  };

  const copyShoppingList = async () => {
    const lines = shopping.buy
      .filter((r) => !r.checked)
      .map((r) => `· ${r.name}${r.amountText ? ` ${r.amountText}` : ""}`);
    if (!lines.length) return showToast("要买的食材都齐了");
    try {
      await navigator.clipboard.writeText(`【鸿鸿小私厨 · 买菜清单】\n${lines.join("\n")}`);
      showToast("已复制待买清单");
    } catch {
      showToast("复制失败，请手动查看清单");
    }
  };

  const handleServeMeal = async () => {
    if (!activeBookId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/books/${activeBookId}/plan/serve`, {
        method: "POST",
        body: { rating, note: serveNote },
      });
      await refreshSnapshot();
      setServeOpen(false);
      setServeNote("");
      showToast("开饭啦！已自动归档至食记");
      navigate("/logs");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "记录失败");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeBookId || !window.confirm("撤回当前点菜笺？（已选菜品仍会保留在菜篮里）")) return;
    await apiFetch(`/api/books/${activeBookId}/plan/order`, { method: "DELETE" });
    await refreshSnapshot();
    showToast("已撤回点菜笺");
  };

  return (
    <div className="page-scroll">
      <div className="top-nav">
        <span className="top-nav-title">今日点笺</span>
        {planned.length > 0 ? (
          <button style={{ fontSize: 13, color: "var(--cinnabar)" }} onClick={() => navigate("/cook")}>
            进灶做菜 ›
          </button>
        ) : (
          <span />
        )}
      </div>

      {planned.length === 0 ? (
        <div className="empty-box">
          <div className="empty-title">今日尚未开单</div>
          <div className="empty-desc">去「膳谱」挑几道想吃的菜，自动为你汇总买菜清单。</div>
          <button className="btn-primary" style={{ marginTop: 22 }} onClick={() => navigate("/")}>
            去膳谱点菜
          </button>
        </div>
      ) : (
        <>
          {/* 当前菜单 / 点菜笺卡片 */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div>
                <div className="serif" style={{ fontSize: 16, fontWeight: 600 }}>
                  {order ? `第 ${order.no} 顿 · ${order.meal}` : "已挑好的菜"}
                </div>
                {order ? (
                  <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2 }}>
                    {formatDotDate(order.date)}
                    {order.orderedBy ? ` · 点菜：${order.orderedBy}` : ""}
                    {order.cook ? ` · 掌勺：${order.cook}` : ""}
                  </div>
                ) : null}
              </div>
              {order ? <span className="stamp">已落单</span> : <span className="tag">待下单</span>}
            </div>

            {planned.map(({ dish }) => (
              <div
                key={dish.id}
                onClick={() => navigate(`/dish/${dish.id}`)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "9px 0",
                  borderBottom: "1px dashed var(--divider)",
                  cursor: "pointer",
                }}
              >
                <span className="serif" style={{ fontSize: 15 }}>
                  {dish.name}
                </span>
                <span style={{ fontSize: 12, color: "var(--ink-2)" }}>
                  {dish.duration ? `${dish.duration} 分钟` : "查看做法 ›"}
                </span>
              </div>
            ))}

            {order && (order.flavors.length > 0 || order.note) ? (
              <div style={{ marginTop: 10, fontSize: 12, color: "var(--ink-2)" }}>
                备注：{[...order.flavors, order.note].filter(Boolean).join(" / ")}
              </div>
            ) : null}

            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
              {order ? (
                <>
                  <button className="btn-ink" style={{ flex: 1, height: 38 }} onClick={() => navigate("/order-note")}>
                    查看点菜笺
                  </button>
                  <button className="btn-primary" style={{ flex: 1, height: 38 }} onClick={() => setServeOpen(true)}>
                    开饭记一顿
                  </button>
                </>
              ) : (
                <button className="btn-primary" style={{ flex: 1, height: 38 }} onClick={() => navigate("/checkout")}>
                  确认下单 · 生成点菜笺
                </button>
              )}
            </div>

            {order ? (
              <div style={{ marginTop: 10, textAlign: "right" }}>
                <button style={{ fontSize: 12, color: "var(--ink-3)" }} onClick={handleCancelOrder}>
                  撤回点菜笺
                </button>
              </div>
            ) : null}
          </div>

          {/* 智能买菜清单 */}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                买菜清单（{shopping.buy.filter((r) => !r.checked).length} 项待买）
              </h2>
              <button className="btn-ghost" onClick={copyShoppingList}>
                复制清单
              </button>
            </div>

            {shopping.buy.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--ink-2)", padding: "8px 0" }}>
                食材已全部备齐。
              </div>
            ) : (
              shopping.buy.map((row) => (
                <div
                  key={row.key}
                  onClick={() => void toggleCheck(row.key)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 0",
                    borderBottom: "1px solid var(--divider)",
                    cursor: "pointer",
                    opacity: row.checked ? 0.45 : 1,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        border: `1.5px solid ${row.checked ? "var(--sage)" : "var(--ink-3)"}`,
                        background: row.checked ? "var(--sage)" : "transparent",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                        fontSize: 11,
                      }}
                    >
                      {row.checked ? "✓" : ""}
                    </span>
                    <div>
                      <div style={{ textDecoration: row.checked ? "line-through" : "none", fontSize: 14 }}>
                        {row.name}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{row.dishesText}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: 13, color: "var(--ink-2)" }}>{row.amountText}</span>
                </div>
              ))
            )}

            {/* 临时加买一项 */}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <input
                className="input"
                placeholder="顺手再买点什么（如：水果、牛奶）"
                value={extraName}
                onChange={(e) => setExtraName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void addExtra()}
                style={{ padding: "8px 10px", fontSize: 13 }}
              />
              <button className="btn-ghost" onClick={() => void addExtra()}>
                添加
              </button>
            </div>
          </div>

          {shopping.unknown.length > 0 ? (
            <div className="card">
              <h2 className="card-title">常备调料核对</h2>
              {shopping.unknown.map((row) => (
                <div
                  key={row.key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    borderBottom: "1px solid var(--divider)",
                  }}
                >
                  <div>
                    <span style={{ fontSize: 14 }}>{row.name}</span>
                    {row.amountText ? (
                      <span style={{ fontSize: 12, color: "var(--ink-2)", marginLeft: 8 }}>{row.amountText}</span>
                    ) : null}
                  </div>
                  <button className="btn-ghost" onClick={() => void markStocked(row.key, row.name)}>
                    家里有
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {shopping.stocked.length > 0 ? (
            <div className="card">
              <h2 className="card-title">家里已有（{shopping.stocked.length} 样）</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {shopping.stocked.map((r) => (
                  <span key={r.key} className="tag">
                    {r.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* 开饭记一顿弹窗 */}
      {serveOpen ? (
        <div className="sheet-mask" onClick={() => setServeOpen(false)}>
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
