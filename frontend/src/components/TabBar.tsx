import { NavLink } from "react-router-dom";
import { useApp } from "../context/AppContext";

function MenuIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2v-13Z" />
      <path d="M8.5 9h6.5M8.5 13h5" />
      {active ? <circle cx="17.5" cy="6.5" r="2.1" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function TodayIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="4" width="14" height="16" rx="1.8" />
      <path d="M8.5 9h7M8.5 12.8h7M8.5 16.5h4.2" />
      {active ? <circle cx="16.5" cy="16.5" r="2.1" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function LogsIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M8 3.5v3.5M16 3.5v3.5M4 10h16" />
      {active ? <circle cx="12" cy="14.5" r="2.2" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

function MineIcon({ active }: { active: boolean }) {
  const color = active ? "#24211E" : "#8C857B";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
      <path d="M9.5 10.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5S13.4 13 12 13s-2.5-1.1-2.5-2.5Z" />
      <path d="M8 17c.8-1.6 2.2-2.4 4-2.4s3.2.8 4 2.4" />
      {active ? <circle cx="17.5" cy="6.5" r="2.1" fill="#A8382B" stroke="none" /> : null}
    </svg>
  );
}

export function TabBar() {
  const { snapshot } = useApp();
  const pickedCount = Object.values(snapshot?.plan.items || {}).reduce((a, b) => a + b, 0);

  const tabs = [
    { to: "/", label: "膳谱", Icon: MenuIcon, badge: 0 },
    { to: "/today", label: "点笺", Icon: TodayIcon, badge: pickedCount },
    { to: "/logs", label: "食记", Icon: LogsIcon, badge: 0 },
    { to: "/mine", label: "私厨", Icon: MineIcon, badge: 0 },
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
        gridTemplateColumns: "repeat(4, 1fr)",
        zIndex: 50,
      }}
    >
      {tabs.map(({ to, label, Icon, badge }) => (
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
            letterSpacing: "1px",
            position: "relative",
          })}
        >
          {({ isActive }) => (
            <>
              <div style={{ position: "relative" }}>
                <Icon active={isActive} />
                {badge > 0 ? (
                  <span
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -10,
                      minWidth: 16,
                      height: 16,
                      padding: "0 4px",
                      borderRadius: 999,
                      background: "var(--cinnabar)",
                      color: "#fff",
                      fontSize: 10,
                      fontFamily: "var(--font-sans)",
                      lineHeight: "16px",
                      textAlign: "center",
                    }}
                  >
                    {badge}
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
