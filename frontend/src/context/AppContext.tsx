import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch, getToken, setToken } from "../api/client";
import type { Book, BookSnapshot, User } from "../types";

const ACTIVE_BOOK_KEY = "hhk_active_book";

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  books: Book[];
  activeBookId: string;
  snapshot: BookSnapshot | null;
  loadingSnapshot: boolean;
  toast: string;
  showToast: (msg: string) => void;
  loginSuccess: (token: string, user: User, defaultBookId?: string) => Promise<void>;
  logout: () => void;
  refreshBooks: () => Promise<Book[]>;
  selectBook: (bookId: string) => Promise<void>;
  refreshSnapshot: (bookId?: string) => Promise<void>;
  toggleBasketDish: (dishId: string) => Promise<boolean>;
  setBasketItems: (items: Record<string, number>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [books, setBooks] = useState<Book[]>([]);
  const [activeBookId, setActiveBookId] = useState<string>(
    () => localStorage.getItem(ACTIVE_BOOK_KEY) || ""
  );
  const [snapshot, setSnapshot] = useState<BookSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const refreshSnapshot = useCallback(
    async (targetBookId?: string) => {
      const id = targetBookId || activeBookId;
      if (!id) return;
      setLoadingSnapshot(true);
      try {
        const data = await apiFetch<BookSnapshot>(`/api/books/${id}/snapshot`);
        setSnapshot(data);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "加载膳谱失败");
      } finally {
        setLoadingSnapshot(false);
      }
    },
    [activeBookId, showToast]
  );

  const refreshBooks = useCallback(async () => {
    const res = await apiFetch<{ books: Book[] }>("/api/books");
    setBooks(res.books);
    return res.books;
  }, []);

  const selectBook = useCallback(
    async (bookId: string) => {
      setActiveBookId(bookId);
      localStorage.setItem(ACTIVE_BOOK_KEY, bookId);
      await refreshSnapshot(bookId);
    },
    [refreshSnapshot]
  );

  const bootstrap = useCallback(async () => {
    if (!getToken()) {
      setAuthLoading(false);
      return;
    }
    try {
      const me = await apiFetch<{ user: User }>("/api/auth/me");
      setUser(me.user);
      const list = await refreshBooks();
      const saved = localStorage.getItem(ACTIVE_BOOK_KEY);
      const chosen = list.find((b) => b.id === saved)?.id || list[0]?.id || "";
      if (chosen) {
        setActiveBookId(chosen);
        localStorage.setItem(ACTIVE_BOOK_KEY, chosen);
        const snap = await apiFetch<BookSnapshot>(`/api/books/${chosen}/snapshot`);
        setSnapshot(snap);
      }
    } catch {
      setToken("");
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshBooks]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const loginSuccess = useCallback(
    async (token: string, nextUser: User, defaultBookId?: string) => {
      setToken(token);
      setUser(nextUser);
      const list = await refreshBooks();
      const chosen = defaultBookId || list[0]?.id || "";
      if (chosen) {
        await selectBook(chosen);
      }
    },
    [refreshBooks, selectBook]
  );

  const logout = useCallback(() => {
    setToken("");
    localStorage.removeItem(ACTIVE_BOOK_KEY);
    setUser(null);
    setBooks([]);
    setActiveBookId("");
    setSnapshot(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await apiFetch<{ user: User }>("/api/auth/me");
    setUser(me.user);
  }, []);

  const setBasketItems = useCallback(
    async (items: Record<string, number>) => {
      if (!activeBookId) return;
      // 乐观更新，确保点击流畅无抖动
      setSnapshot((prev) => (prev ? { ...prev, plan: { ...prev.plan, items } } : prev));
      try {
        const res = await apiFetch<{ plan: BookSnapshot["plan"] }>(
          `/api/books/${activeBookId}/plan/basket`,
          { method: "PUT", body: { items } }
        );
        setSnapshot((prev) => (prev ? { ...prev, plan: res.plan } : prev));
      } catch (err) {
        showToast(err instanceof Error ? err.message : "更新点菜单失败");
        await refreshSnapshot();
      }
    },
    [activeBookId, refreshSnapshot, showToast]
  );

  const toggleBasketDish = useCallback(
    async (dishId: string): Promise<boolean> => {
      const current = snapshot?.plan.items || {};
      const next = { ...current };
      const adding = !next[dishId];
      if (adding) next[dishId] = 1;
      else delete next[dishId];
      await setBasketItems(next);
      return adding;
    },
    [snapshot?.plan.items, setBasketItems]
  );

  const value = useMemo(
    () => ({
      user,
      authLoading,
      books,
      activeBookId,
      snapshot,
      loadingSnapshot,
      toast,
      showToast,
      loginSuccess,
      logout,
      refreshBooks,
      selectBook,
      refreshSnapshot,
      toggleBasketDish,
      setBasketItems,
      refreshUser,
    }),
    [
      user,
      authLoading,
      books,
      activeBookId,
      snapshot,
      loadingSnapshot,
      toast,
      showToast,
      loginSuccess,
      logout,
      refreshBooks,
      selectBook,
      refreshSnapshot,
      toggleBasketDish,
      setBasketItems,
      refreshUser,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {toast ? <div className="toast-pill">{toast}</div> : null}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
