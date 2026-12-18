import { useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { buildShoppingList } from "../utils/shopping";

function MenuIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2v-13Z" />
      <path d="M8.5 9h6.5M8.5 13h5" />
      {active ? <rect x="15.2" y="14.5" width="3" height="3" rx="0.6" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function TodayIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="4" width="14" height="16" rx="1.8" />
      <path d="M8.5 9h7M8.5 12.8h7M8.5 16.5h4.2" />
      {active ? <rect x="14" y="14.8" width="3" height="3" rx="0.6" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function ShoppingIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 9.5V8a4 4 0 0 1 8 0v1.5" />
      <path d="M4.5 9.5h15l-1.3 9.7a1.2 1.2 0 0 1-1.2 1.1H7a1.2 1.2 0 0 1-1.2-1.1L4.5 9.5Z" />
      <path d="M9.2 13v4M12 13v4" />
      {active ? <rect x="13.8" y="14.6" width="3" height="3" rx="0.6" fill="#A8382B" stroke="none" /> : <path d="M14.8 13v4" />}
    </svg>
  );
}

function LogsIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M8 3.5v3.5M16 3.5v3.5M4 10h16" />
      {active ? <rect x="10.5" y="13.2" width="3" height="3" rx="0.6" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function MineIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
      <path d="M9.5 10.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5S13.4 13 12 13s-2.5-1.1-2.5-2.5Z" />
      <path d="M8 17c.8-1.6 2.2-2.4 4-2.4s3.2.8 4 2.4" />
      {active ? <rect x="15.2" y="6" width="2.8" height="2.8" rx="0.6" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

export function TabBar() {
  const { snapshot } = useApp();

  const { hasOrders, shoppingCount } = useMemo(() => {
    const plan = snapshot?.plan;
    const orders = plan?.orders || (plan?.order ? [plan.order] : []);
    if (!orders.length || !snapshot) return { hasOrders: false, shoppingCount: 0 };
    const merged: Record<string, number> = {};
    for (const o of orders) {
      for (const [id, qty] of Object.entries(o.items || {})) {
        if (qty > 0) merged[id] = (merged[id] || 0) + qty;
      }
    }
    const dishMap = new Map(snapshot.dishes.map((d) => [d.id, d]));
    const planned = Object.entries(merged)
      .map(([id, qty]) => ({ dish: dishMap.get(id), qty }))
      .filter((x): x is { dish: NonNullable<typeof x.dish>; qty: number } => Boolean(x.dish));
    const list = buildShoppingList(
      planned,
      plan?.checked || {},
      plan?.extras || {},
      snapshot.pantry || {},
      plan?.shoppingOverrides || {}
    );
    const total = list.buy.length + list.unknown.length;
    const done = list.buy.filter((r) => r.checked).length + list.unknown.filter((r) => r.checked).length;
    return { hasOrders: true, shoppingCount: Math.max(0, total - done) };
  }, [snapshot]);

  const tabs = [
    { to: "/", label: "膳谱", Icon: MenuIcon, key: "menu" },
    { to: "/today", label: "点笺", Icon: TodayIcon, key: "today" },
    { to: "/shopping", label: "买菜", Icon: ShoppingIcon, key: "shopping" },
    { to: "/logs", label: "食记", Icon: LogsIcon, key: "logs" },
    { to: "/mine", label: "私厨", Icon: MineIcon, key: "mine" },
  ];

  return (
    <nav
      style={{
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: 0,
        width: "100%",
        maxWidth: "var(--max-app-width)",
        height: "calc(var(--tabbar-height) + env(safe-area-inset-bottom))",
        paddingBottom: "env(safe-area-inset-bottom)",
        background: "rgba(252, 251, 248, 0.96)",
        backdropFilter: "blur(12px)",
        borderTop: "1px solid var(--divider)",
        display: "grid",
        gridTemplateColumns: "repeat(5, 1fr)",
        zIndex: 50,
      }}
    >
      {tabs.map(({ to, label, Icon, key }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          style={({ isActive }) => ({
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            textDecoration: "none",
            color: isActive ? "var(--ink)" : "var(--ink-2)",
            fontFamily: "var(--font-serif)",
            fontSize: 11,
            fontWeight: isActive ? 600 : 400,
            letterSpacing: "1px",
            position: "relative",
          })}
        >
          {({ isActive }) => (
            <>
              <div style={{ position: "relative" }}>
                <Icon active={isActive} />
                {key === "today" && hasOrders ? (
                  <span
                    className="serif"
                    style={{
                      position: "absolute",
                      top: -5,
                      left: 14,
                      height: 16,
                      padding: "0 5px",
                      border: "1px solid #5E4C40",
                      borderRadius: 999,
                      background: "linear-gradient(135deg, #3F3229 0%, #241D18 100%)",
                      color: "#F7F2E8",
                      fontSize: 9,
                      fontWeight: 600,
                      lineHeight: "14px",
                      letterSpacing: "0.5px",
                      whiteSpace: "nowrap",
                      boxShadow: "0 2px 6px rgba(36, 29, 24, 0.22)",
                    }}
                  >
                    已点
                  </span>
                ) : null}
                {key === "shopping" && shoppingCount > 0 ? (
                  <span
                    style={{
                      position: "absolute",
                      top: -5,
                      left: 14,
                      minWidth: 16,
                      height: 16,
                      padding: "0 4px",
                      borderRadius: 999,
                      background: "var(--cinnabar)",
                      color: "#fff",
                      fontSize: 10,
                      fontFamily: "var(--font-sans)",
                      fontWeight: 600,
                      lineHeight: "16px",
                      textAlign: "center",
                      boxShadow: "0 2px 6px rgba(168, 56, 43, 0.28)",
                    }}
                  >
                    {shoppingCount > 99 ? "99+" : shoppingCount}
                  </span>
                ) : null}
              </div>
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
