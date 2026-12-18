import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import { buildShoppingList, type ShoppingRow } from "../utils/shopping";

type GroupKind = "buy" | "unknown" | "extras";
interface SelectedEntry {
  key: string;
  name: string;
  group: GroupKind;
}

export function ShoppingPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const [onlyUnbought, setOnlyUnbought] = useState(false);
  const [showStocked, setShowStocked] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedEntry>>({});
  const [addingExtra, setAddingExtra] = useState(false);
  const [extraName, setExtraName] = useState("");
  const [stockTarget, setStockTarget] = useState<{ key: string; name: string } | null>(null);

  const plan = snapshot?.plan;
  const orders = plan?.orders || (plan?.order ? [plan.order] : []);

  const planned = useMemo(() => {
    const merged: Record<string, number> = {};
    if (orders.length > 0) {
      for (const o of orders) {
        for (const [id, qty] of Object.entries(o.items || {})) {
          if (qty > 0) merged[id] = (merged[id] || 0) + qty;
        }
      }
    } else {
      for (const [id, qty] of Object.entries(plan?.items || {})) {
        if (qty > 0) merged[id] = qty;
      }
    }
    const map = new Map((snapshot?.dishes || []).map((d) => [d.id, d]));
    return Object.entries(merged)
      .map(([id, qty]) => ({ dish: map.get(id), qty }))
      .filter((x): x is { dish: NonNullable<typeof x.dish>; qty: number } => Boolean(x.dish));
  }, [orders, plan?.items, snapshot?.dishes]);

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

  const regularBuy = useMemo(() => shopping.buy.filter((r) => !r.isExtra), [shopping.buy]);
  const extraRows = useMemo(() => shopping.buy.filter((r) => r.isExtra), [shopping.buy]);

  const totalCount = regularBuy.length + shopping.unknown.length + extraRows.length;
  const doneCount =
    regularBuy.filter((r) => r.checked).length +
    shopping.unknown.filter((r) => r.checked).length +
    extraRows.filter((r) => r.checked).length;
  const remainingCount = Math.max(0, totalCount - doneCount);
  const hasContent = planned.length > 0 || extraRows.length > 0;

  const selectedEntries = Object.values(selectedMap);
  const selectedCount = selectedEntries.length;
  const canMarkStock = selectedEntries.some((e) => e.group === "buy" || e.group === "unknown");
  const canRemoveExtra = selectedCount > 0 && selectedEntries.every((e) => e.group === "extras");

  const patchShopping = async (patch: Record<string, unknown>) => {
    if (!activeBookId) return;
    await apiFetch(`/api/books/${activeBookId}/plan/shopping`, { method: "PATCH", body: patch });
    await refreshSnapshot();
  };

  const handleTapRow = async (row: ShoppingRow, group: GroupKind) => {
    if (row.checked) {
      const next = { ...(plan?.checked || {}) };
      delete next[row.key];
      await patchShopping({ checked: next });
      return;
    }
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[row.key]) delete next[row.key];
      else next[row.key] = { key: row.key, name: row.name, group };
      return next;
    });
  };

  const handleBatchBought = async () => {
    const nextChecked = { ...(plan?.checked || {}) };
    for (const key of Object.keys(selectedMap)) nextChecked[key] = true;
    setSelectedMap({});
    await patchShopping({ checked: nextChecked });
  };

  const handleBatchStock = async () => {
    if (!activeBookId) return;
    const targets = selectedEntries.filter((e) => e.group === "buy" || e.group === "unknown");
    if (!targets.length) return;
    const nextPantry = { ...(snapshot?.pantry || {}) };
    for (const t of targets) {
      nextPantry[t.key] = { name: t.name, inStock: true, updatedAt: Date.now() };
    }
    setSelectedMap({});
    await apiFetch(`/api/books/${activeBookId}/pantry`, { method: "PUT", body: { items: nextPantry } });
    await refreshSnapshot();
    showToast(`已记入常备 ${targets.length} 样`);
  };

  const handleBatchRemove = async () => {
    const nextExtras = { ...(plan?.extras || {}) };
    const nextChecked = { ...(plan?.checked || {}) };
    for (const e of selectedEntries) {
      if (e.group === "extras") {
        delete nextExtras[e.key];
        delete nextChecked[e.key];
      }
    }
    setSelectedMap({});
    await patchShopping({ extras: nextExtras, checked: nextChecked });
  };

  const handleHaveAllSeasonings = async () => {
    if (!activeBookId || !shopping.unknown.length) return;
    const nextPantry = { ...(snapshot?.pantry || {}) };
    for (const row of shopping.unknown) {
      nextPantry[row.key] = { name: row.name, inStock: true, updatedAt: Date.now() };
    }
    await apiFetch(`/api/books/${activeBookId}/pantry`, { method: "PUT", body: { items: nextPantry } });
    await refreshSnapshot();
    showToast(`已将 ${shopping.unknown.length} 样调料归入常备`);
  };

  const handleAddExtra = async () => {
    const clean = extraName.trim();
    if (!clean) return;
    const key = `ex_${Date.now()}`;
    const nextExtras = { ...(plan?.extras || {}), [key]: { name: clean, createdAt: Date.now() } };
    setExtraName("");
    setAddingExtra(false);
    await patchShopping({ extras: nextExtras });
  };

  const handleCopyList = async () => {
    const fmt = (r: ShoppingRow) => `· ${r.name}${r.amountText ? ` ${r.amountText}` : ""}`;
    const groups: [string, ShoppingRow[]][] = [
      ["待买", regularBuy.filter((r) => !r.checked)],
      ["调料", shopping.unknown.filter((r) => !r.checked)],
      ["另购", extraRows.filter((r) => !r.checked)],
    ];
    const active = groups.filter(([, list]) => list.length > 0);
    if (!active.length) return showToast("已全部备齐");
    const head = planned.length ? `采买单（${planned.map((p) => p.dish.name).join("、")}）` : "采买单";
    const body = active.map(([t, list]) => `${t}：\n${list.map(fmt).join("\n")}`).join("\n\n");
    try {
      await navigator.clipboard.writeText(`${head}\n${body}`);
      showToast("已复制采买单");
    } catch {
      showToast("复制失败，请手动查看");
    }
  };

  const renderRow = (row: ShoppingRow, group: GroupKind) => {
    if (onlyUnbought && row.checked) return null;
    const isSelected = Boolean(selectedMap[row.key]);
    return (
      <div
        key={row.key}
        onClick={() => void handleTapRow(row, group)}
        style={{
          display: "flex",
          alignItems: "center",
          minHeight: 48,
          padding: "10px 0",
          borderBottom: "1px solid rgba(234, 228, 216, 0.7)",
          cursor: "pointer",
        }}
      >
        <span
          style={{
            width: 20,
            height: 20,
            marginRight: 12,
            borderRadius: "50%",
            flexShrink: 0,
            border: isSelected
              ? "1px solid #3F3229"
              : row.checked
              ? "1px solid var(--sage)"
              : "1.5px solid #C8C0B4",
            background: isSelected
              ? "linear-gradient(135deg, #3F3229 0%, #241D18 100%)"
              : row.checked
              ? "var(--sage)"
              : "transparent",
            color: isSelected ? "#F7F2E8" : "#FFFFFF",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
          }}
        >
          {isSelected || row.checked ? "✓" : ""}
        </span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              fontSize: 15,
              color: row.checked ? "var(--ink-3)" : "var(--ink)",
              textDecoration: row.checked ? "line-through" : "none",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}
          >
            {row.name}
          </span>
          {row.outOfStock ? <span className="stamp">缺</span> : null}
          {row.buyAnyway ? <span className="tag">复购</span> : null}
        </div>
        {row.amountText ? (
          <span
            style={{
              marginLeft: 10,
              fontSize: 13,
              color: row.checked ? "var(--ink-3)" : "var(--ink-2)",
              textDecoration: row.checked ? "line-through" : "none",
              flexShrink: 0,
            }}
          >
            {row.amountText}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div
      className="page-scroll"
      style={{
        padding: `14px 16px calc(var(--tabbar-height) + env(safe-area-inset-bottom) + ${selectedCount ? 96 : 32}px)`,
      }}
    >
      {!hasContent ? (
        <div className="empty-box" style={{ paddingTop: 96 }}>
          <div
            className="serif"
            style={{
              width: 52,
              height: 52,
              margin: "0 auto 14px",
              border: "1px solid var(--divider-strong)",
              borderRadius: 6,
              background: "var(--surface)",
              color: "var(--ink-2)",
              fontSize: 17,
              fontWeight: 600,
              letterSpacing: 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            采买
          </div>
          <div className="empty-title">暂无待买食材</div>
          <div className="empty-desc">在膳谱下单后，所需食材会自动汇总于此</div>
          <div style={{ marginTop: 22, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <button className="btn-primary" onClick={() => navigate("/")}>
              前往膳谱
            </button>
            <button style={{ fontSize: 13, color: "var(--ink-2)" }} onClick={() => setAddingExtra(true)}>
              ＋ 顺手记一样
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 顶部画册抬头 */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              padding: "4px 2px 16px",
              borderBottom: "1px solid var(--divider)",
            }}
          >
            <div>
              <div className="serif" style={{ fontSize: 21, fontWeight: 600, letterSpacing: 3 }}>
                采买单
              </div>
              <div style={{ marginTop: 4, fontSize: 12, color: "var(--ink-2)" }}>
                {remainingCount > 0 ? (
                  <>
                    待买 <strong className="serif" style={{ fontSize: 15, color: "var(--cinnabar)" }}>{remainingCount}</strong> 项
                  </>
                ) : (
                  <span style={{ color: "var(--sage)" }}>已全部备齐</span>
                )}
                {doneCount > 0 ? <span style={{ marginLeft: 8, color: "var(--ink-3)" }}>· 已买 {doneCount}</span> : null}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => setOnlyUnbought((v) => !v)}
                style={{
                  height: 30,
                  padding: "0 12px",
                  borderRadius: 999,
                  border: `1px solid ${onlyUnbought ? "#3F3229" : "var(--divider-strong)"}`,
                  background: onlyUnbought ? "linear-gradient(135deg, #3F3229 0%, #241D18 100%)" : "var(--surface)",
                  color: onlyUnbought ? "#F7F2E8" : "var(--ink-2)",
                  fontSize: 12,
                }}
              >
                只看未买
              </button>
              <button className="btn-ghost" style={{ height: 30, fontSize: 12 }} onClick={handleCopyList}>
                复制
              </button>
            </div>
          </div>

          {onlyUnbought && remainingCount === 0 ? (
            <div className="card" style={{ margin: "14px 0 0", textAlign: "center", padding: "32px 16px" }}>
              <div className="serif" style={{ fontSize: 16, fontWeight: 600, letterSpacing: 3 }}>
                采买已毕
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 6 }}>清单内食材均已备齐</div>
            </div>
          ) : null}

          {/* 分组 1：待买 */}
          {(onlyUnbought ? regularBuy.some((r) => !r.checked) : regularBuy.length > 0) ? (
            <div className="card" style={{ margin: "14px 0 0", padding: "14px 16px 6px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: 10,
                  borderBottom: "1px solid var(--divider)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--cinnabar)" }} />
                  <span className="serif" style={{ fontSize: 13, fontWeight: 600, letterSpacing: 3 }}>
                    待 买
                  </span>
                </div>
                <span className="serif" style={{ fontSize: 12, color: "var(--ink-3)" }}>
                  {regularBuy.filter((r) => !r.checked).length}
                </span>
              </div>
              {regularBuy.map((r) => renderRow(r, "buy"))}
            </div>
          ) : null}

          {/* 分组 2：调料 */}
          {(onlyUnbought ? shopping.unknown.some((r) => !r.checked) : shopping.unknown.length > 0) ? (
            <div className="card" style={{ margin: "14px 0 0", padding: "14px 16px 6px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: 10,
                  borderBottom: "1px solid var(--divider)",
                }}
              >
                <span className="serif" style={{ fontSize: 13, fontWeight: 600, letterSpacing: 3 }}>
                  调 料
                </span>
                <button style={{ fontSize: 12, color: "var(--ink-2)" }} onClick={handleHaveAllSeasonings}>
                  全在库存
                </button>
              </div>
              {shopping.unknown.map((r) => renderRow(r, "unknown"))}
            </div>
          ) : null}

          {/* 分组 3：另购 */}
          <div className="card" style={{ margin: "14px 0 0", padding: "14px 16px 10px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 10,
                borderBottom: "1px solid var(--divider)",
              }}
            >
              <span className="serif" style={{ fontSize: 13, fontWeight: 600, letterSpacing: 3 }}>
                另 购
              </span>
              <button style={{ fontSize: 12, color: "var(--ink-2)" }} onClick={() => setAddingExtra(true)}>
                ＋ 添一项
              </button>
            </div>
            {extraRows.map((r) => renderRow(r, "extras"))}
            {extraRows.length === 0 ? (
              <div
                onClick={() => setAddingExtra(true)}
                style={{ padding: "14px 0 6px", fontSize: 12, color: "var(--ink-3)", cursor: "pointer" }}
              >
                顺手记下水果、牛奶等日用
              </div>
            ) : null}
          </div>

          {/* 分组 4：家中常备（静默收起） */}
          <div
            style={{
              marginTop: 14,
              padding: "14px 16px",
              borderRadius: 12,
              border: "1px solid var(--divider)",
              background: "var(--surface)",
            }}
          >
            <div
              onClick={() => setShowStocked((v) => !v)}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
            >
              <span className="serif" style={{ fontSize: 13, letterSpacing: 2, color: "var(--ink-2)" }}>
                家中常备
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12 }}>
                <span style={{ color: "var(--ink-3)" }}>{shopping.stocked.length} 样</span>
                <button
                  style={{ borderLeft: "1px solid var(--divider)", paddingLeft: 12, color: "var(--ink)" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate("/pantry");
                  }}
                >
                  管理
                </button>
              </div>
            </div>
            {showStocked && shopping.stocked.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: "1px solid var(--divider)",
                }}
              >
                {shopping.stocked.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="chip"
                    style={{ fontSize: 12, padding: "4px 12px" }}
                    onClick={() => setStockTarget({ key: item.key, name: item.name })}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      )}

      {/* 选中条目后浮出的高级黑棕色操作条 */}
      {selectedCount > 0 ? (
        <div
          style={{
            position: "fixed",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: "calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 12px)",
            width: "calc(100% - 32px)",
            maxWidth: "calc(var(--max-app-width) - 32px)",
            height: 52,
            padding: "0 12px 0 18px",
            borderRadius: 999,
            border: "1px solid #5E4C40",
            background: "linear-gradient(135deg, #3F3229 0%, #241D18 100%)",
            boxShadow: "0 8px 24px rgba(36, 29, 24, 0.28)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            zIndex: 60,
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedMap({})}
            style={{ display: "flex", alignItems: "baseline", gap: 10 }}
          >
            <span className="serif" style={{ fontSize: 14, fontWeight: 600, color: "#F7F2E8" }}>
              已选 {selectedCount}
            </span>
            <span style={{ fontSize: 12, color: "rgba(247, 242, 232, 0.6)" }}>取消</span>
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            {canMarkStock ? (
              <button
                type="button"
                onClick={handleBatchStock}
                style={{
                  height: 34,
                  padding: "0 14px",
                  borderRadius: 999,
                  border: "1px solid rgba(247, 242, 232, 0.45)",
                  color: "#F7F2E8",
                  fontSize: 13,
                }}
              >
                家里有
              </button>
            ) : null}
            {canRemoveExtra ? (
              <button
                type="button"
                onClick={handleBatchRemove}
                style={{
                  height: 34,
                  padding: "0 14px",
                  borderRadius: 999,
                  border: "1px solid rgba(247, 242, 232, 0.45)",
                  color: "#F7F2E8",
                  fontSize: 13,
                }}
              >
                删除
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleBatchBought}
              style={{
                height: 34,
                padding: "0 16px",
                borderRadius: 999,
                background: "var(--cinnabar)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              已买
            </button>
          </div>
        </div>
      ) : null}

      {/* 另购一项输入弹窗 */}
      {addingExtra ? (
        <div className="sheet-mask" onClick={() => setAddingExtra(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="serif" style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>
              另购一项
            </div>
            <input
              className="input"
              autoFocus
              placeholder="例如：水果、牛奶、纸巾"
              value={extraName}
              onChange={(e) => setExtraName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void handleAddExtra()}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button className="btn-outline" style={{ flex: 1 }} onClick={() => setAddingExtra(false)}>
                取消
              </button>
              <button className="btn-primary" style={{ flex: 1 }} onClick={handleAddExtra}>
                添加
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 常备食材操作弹窗 */}
      {stockTarget ? (
        <div className="sheet-mask" onClick={() => setStockTarget(null)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="serif" style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>
              {stockTarget.name}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                className="btn-ink"
                onClick={async () => {
                  const next = { ...(plan?.shoppingOverrides || {}), [stockTarget.key]: true };
                  setStockTarget(null);
                  await patchShopping({ shoppingOverrides: next });
                }}
              >
                这次也要买
              </button>
              <button
                className="btn-outline"
                onClick={async () => {
                  if (!activeBookId) return;
                  const nextPantry = {
                    ...(snapshot?.pantry || {}),
                    [stockTarget.key]: { name: stockTarget.name, inStock: false, updatedAt: Date.now() },
                  };
                  setStockTarget(null);
                  await apiFetch(`/api/books/${activeBookId}/pantry`, { method: "PUT", body: { items: nextPantry } });
                  await refreshSnapshot();
                }}
              >
                标为已用完
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
