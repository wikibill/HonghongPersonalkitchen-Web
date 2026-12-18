import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { TabBar } from "./components/TabBar";
import { AppProvider, useApp } from "./context/AppContext";
import { AuthPage } from "./pages/AuthPage";
import { BackupPage } from "./pages/BackupPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { CookPage } from "./pages/CookPage";
import { DishDetailPage } from "./pages/DishDetailPage";
import { DishEditPage } from "./pages/DishEditPage";
import { LogsPage } from "./pages/LogsPage";
import { MenuPage } from "./pages/MenuPage";
import { MinePage } from "./pages/MinePage";
import { OrderNotePage } from "./pages/OrderNotePage";
import { PantryPage } from "./pages/PantryPage";
import { ShoppingPage } from "./pages/ShoppingPage";
import { StatsPage } from "./pages/StatsPage";
import { TodayPage } from "./pages/TodayPage";
import { WishesPage } from "./pages/WishesPage";

const TAB_PATHS = new Set(["/", "/today", "/shopping", "/logs", "/mine"]);

function AppRoutes() {
  const { user, authLoading } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="app-shell" style={{ justifyContent: "center", alignItems: "center" }}>
        <div className="serif" style={{ fontSize: 16, letterSpacing: 4, color: "var(--ink-2)" }}>
          鸿鸿小私厨 · 启卷中…
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-shell">
        <AuthPage />
      </div>
    );
  }

  const showTabBar = TAB_PATHS.has(location.pathname);

  return (
    <div className="app-shell">
      <Routes>
        <Route path="/" element={<MenuPage />} />
        <Route path="/dish/new" element={<DishEditPage />} />
        <Route path="/dish/:id" element={<DishDetailPage />} />
        <Route path="/dish/:id/edit" element={<DishEditPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order-note" element={<OrderNotePage />} />
        <Route path="/today" element={<TodayPage />} />
        <Route path="/shopping" element={<ShoppingPage />} />
        <Route path="/cook" element={<CookPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/mine" element={<MinePage />} />
        <Route path="/categories" element={<CategoriesPage />} />
        <Route path="/pantry" element={<PantryPage />} />
        <Route path="/wishes" element={<WishesPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {showTabBar ? <TabBar /> : null}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </BrowserRouter>
  );
}
