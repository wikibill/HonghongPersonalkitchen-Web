import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { formatDotDate, toChineseCount, todayIso } from "../utils/format";
import { renderOrderNotePng } from "../utils/noteCanvas";

export function OrderNotePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { snapshot, showToast } = useApp();
  const [stamped, setStamped] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setStamped(true), 300);
    return () => window.clearTimeout(t);
  }, []);

  const orderId = searchParams.get("orderId") || "";
  const orders = snapshot?.plan.orders || (snapshot?.plan.order ? [snapshot.plan.order] : []);
  const order = (orderId && orders.find((o) => o.id === orderId)) || orders[orders.length - 1] || null;
  const basket = order?.items || {};

  const items = useMemo(() => {
    const map = new Map((snapshot?.dishes || []).map((d) => [d.id, d]));
    return Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .map(([dishId, qty]) => ({
        id: dishId,
        name: map.get(dishId)?.name || "私房菜",
        qty,
      }));
  }, [snapshot?.dishes, basket]);

  const totalCount = items.reduce((sum, it) => sum + it.qty, 0);
  const countBig = `${toChineseCount(totalCount)}道`;
  const kitchenName = "鸿鸿小私厨";
  const dateStr = order?.date || todayIso();
  const mealStr = order?.meal || "晚膳";
  const metaLine = `${formatDotDate(dateStr)} · ${mealStr}${
    order?.orderedBy ? ` · 点菜：${order.orderedBy}` : " · 席位：家里餐桌"
  }`;
  const orderRemark = [
    ...(order?.flavors || []),
    order?.note || "",
  ]
    .filter(Boolean)
    .join(" / ");
  const etaText = "洗完手就开饭";

  const handleSavePng = () => {
    setSaving(true);
    try {
      const dataUrl = renderOrderNotePng({
        kitchenName,
        date: dateStr,
        meal: mealStr,
        orderedBy: order?.orderedBy || "",
        items,
        orderRemark,
        etaText,
      });
      if (!dataUrl) throw new Error("画布绘制失败");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `鸿鸿小私厨-点菜笺-${dateStr}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("点菜笺已保存，可直接发给家人");
    } catch {
      showToast("保存失败，请直接截图留存");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "var(--paper)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 20px calc(28px + env(safe-area-inset-bottom))",
      }}
    >
      {/* 点菜笺主体：约占屏幕 66% 高度 + 外细内极细中式双线边框 */}
      <div
        style={{
          width: "100%",
          maxWidth: 356,
          minHeight: "66dvh",
          background: "var(--surface)",
          border: "1px solid var(--divider-strong)",
          padding: 5,
          boxShadow: "0 10px 34px rgba(36, 33, 30, 0.06)",
          display: "flex",
          flexDirection: "column",
          animation: stamped ? "note-paper-shake 0.16s ease-out 0.32s 1" : "none",
        }}
      >
        <div
          style={{
            position: "relative",
            flex: 1,
            border: "1px solid var(--divider)",
            padding: "28px 22px 24px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* 笺头 */}
          <div style={{ textAlign: "center" }}>
            <div className="serif" style={{ fontSize: 22, fontWeight: 600, letterSpacing: 6, color: "var(--ink)" }}>
              {kitchenName}
            </div>
            <div className="serif" style={{ marginTop: 6, fontSize: 11, letterSpacing: 6, color: "var(--ink-2)" }}>
              今 日 膳 单
            </div>
            <div style={{ marginTop: 10, fontSize: 11, color: "var(--ink-2)", letterSpacing: 0.5 }}>
              {metaLine}
            </div>
          </div>

          <div style={{ borderTop: "1px dashed var(--divider)", margin: "18px 0" }} />

          {/* 菜品清单区（自动撑开留白呼吸感） */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
            {items.map((it) => (
              <div key={it.id} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                <span className="serif" style={{ fontSize: 16, fontWeight: 500, color: "var(--ink)", flexShrink: 0 }}>
                  {it.name}
                </span>
                <span style={{ flex: 1, borderBottom: "1px dotted #DDD6C8", transform: "translateY(-4px)" }} />
                <span className="serif" style={{ fontSize: 13, color: "var(--ink-2)", flexShrink: 0 }}>
                  {toChineseCount(it.qty)}份
                </span>
              </div>
            ))}

            {orderRemark ? (
              <div style={{ marginTop: 4, fontSize: 12, color: "var(--ink-2)" }}>
                口味备注：{orderRemark}
              </div>
            ) : null}
          </div>

          <div style={{ borderTop: "1px solid var(--divider)", margin: "22px 0 18px" }} />

          {/* 笺尾与温情彩蛋：全宋体舒展排版，突出「X道」 */}
          <div className="serif" style={{ display: "flex", flexDirection: "column", gap: 12, paddingRight: 80 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 13, color: "var(--ink-2)", width: 62 }}>菜品总计</span>
              <span style={{ display: "inline-flex", alignItems: "baseline", gap: 5, color: "var(--ink)" }}>
                <span style={{ fontSize: 13 }}>共计</span>
                <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: 1 }}>{countBig}</span>
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 13, color: "var(--ink-2)", width: 62 }}>合　　计</span>
              <span style={{ fontSize: 14, color: "var(--ink)" }}>爱意结算</span>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontSize: 13, color: "var(--ink-2)", width: 62 }}>预计出餐</span>
              <span style={{ fontSize: 14, color: "var(--ink)" }}>{etaText}</span>
            </div>
            <div style={{ marginTop: 10, fontSize: 12, color: "var(--ink-2)", letterSpacing: 2 }}>
              灶火已起，静候佳肴
            </div>
          </div>

          {/* 放大版朱砂方印「大厨已接」（延迟 300ms 干脆落印） */}
          {stamped ? (
            <div
              className="serif"
              style={{
                position: "absolute",
                right: 18,
                bottom: 26,
                width: 76,
                height: 76,
                border: "2.5px solid var(--cinnabar)",
                padding: 3,
                color: "var(--cinnabar)",
                animation: "chef-seal-stamp 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  border: "1px solid var(--cinnabar)",
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  alignItems: "center",
                  justifyItems: "center",
                  fontSize: 21,
                  fontWeight: 700,
                  lineHeight: 1.05,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <span>已</span>
                  <span>接</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <span>大</span>
                  <span>厨</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* 底部极简操作区：返回菜单 + 买菜 + 保存点菜笺（取消「再加一道」） */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: 356, marginTop: 22 }}>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn-outline" style={{ flex: 1 }} onClick={() => navigate("/")}>
            返回菜单
          </button>
          <button className="btn-primary" style={{ flex: 1 }} onClick={() => navigate("/shopping")}>
            买菜
          </button>
        </div>
        <button className="btn-ink" style={{ width: "100%" }} disabled={saving} onClick={handleSavePng}>
          {saving ? "绘笺中…" : "保存点菜笺"}
        </button>
      </div>
    </div>
  );
}
