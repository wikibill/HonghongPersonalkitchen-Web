import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { BookSheet } from "../components/BookSheet";
import { DishCard } from "../components/DishCard";
import { useApp } from "../context/AppContext";
import type { Dish } from "../types";

interface FlyingCard {
  id: number;
  name: string;
  cover: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  active: boolean;
}

export function MenuPage() {
  const navigate = useNavigate();
  const { snapshot, activeBookId, toggleBasketDish, refreshSnapshot, showToast } = useApp();
  const [selectedCat, setSelectedCat] = useState<string>("");
  const [flipDir, setFlipDir] = useState<"next" | "prev">("next");
  const [flipKey, setFlipKey] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [flyers, setFlyers] = useState<FlyingCard[]>([]);
  const [seeding, setSeeding] = useState(false);
  const doneBtnRef = useRef<HTMLButtonElement | null>(null);

  const dishes = snapshot?.dishes || [];
  const categories = snapshot?.categories || [];
  const basket = snapshot?.plan.items || {};
  const pickedCount = Object.values(basket).reduce((a, b) => a + b, 0);

  // 仅保留有菜品的分类；若存在未分类菜品则补「未分类」
  const visibleCategories = useMemo(() => {
    const countByCat = new Map<string, number>();
    for (const d of dishes) {
      const cid = d.categoryId || "__none__";
      countByCat.set(cid, (countByCat.get(cid) || 0) + 1);
    }
    const list = categories
      .filter((c) => (countByCat.get(c.id) || 0) > 0)
      .map((c) => ({ id: c.id, name: c.name, count: countByCat.get(c.id) || 0 }));
    const uncat = countByCat.get("__none__") || 0;
    if (uncat > 0) list.push({ id: "__none__", name: "未分类", count: uncat });
    return list;
  }, [categories, dishes]);

  const activeCatId = useMemo(() => {
    if (visibleCategories.some((c) => c.id === selectedCat)) return selectedCat;
    return visibleCategories[0]?.id || "";
  }, [visibleCategories, selectedCat]);

  const displayedDishes = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (q) {
      return dishes.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q)) ||
          d.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    }
    if (!activeCatId) return dishes;
    return dishes.filter((d) => (d.categoryId || "__none__") === activeCatId);
  }, [dishes, activeCatId, keyword]);

  const handleSelectCat = (catId: string) => {
    if (catId === activeCatId) return;
    const oldIdx = visibleCategories.findIndex((c) => c.id === activeCatId);
    const newIdx = visibleCategories.findIndex((c) => c.id === catId);
    setFlipDir(newIdx >= oldIdx ? "next" : "prev");
    setFlipKey((k) => k + 1);
    setSelectedCat(catId);
  };

  const triggerFly = (dish: Dish, e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const targetRect = doneBtnRef.current?.getBoundingClientRect();
    const targetX = targetRect ? targetRect.left + targetRect.width / 2 : window.innerWidth - 72;
    const targetY = targetRect ? targetRect.top + targetRect.height / 2 : window.innerHeight - 92;
    const id = Date.now() + Math.random();
    const flyer: FlyingCard = {
      id,
      name: dish.name,
      cover: dish.cover,
      x: rect.left - 44,
      y: rect.top - 24,
      dx: targetX - (rect.left - 12),
      dy: targetY - (rect.top - 12),
      active: false,
    };
    setFlyers((prev) => [...prev, flyer]);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setFlyers((prev) => prev.map((f) => (f.id === id ? { ...f, active: true } : f)));
      });
    });
    window.setTimeout(() => {
      setFlyers((prev) => prev.filter((f) => f.id !== id));
    }, 460);
  };

  const handleTogglePick = async (dish: Dish, e: React.MouseEvent<HTMLButtonElement>) => {
    const willAdd = !basket[dish.id];
    if (willAdd) triggerFly(dish, e);
    await toggleBasketDish(dish.id);
  };

  const handleSeedSamples = async () => {
    if (!activeBookId) return;
    setSeeding(true);
    try {
      await apiFetch(`/api/books/${activeBookId}/dishes/samples`, { method: "POST" });
      await refreshSnapshot();
      showToast("已为你备好 5 道经典示例菜");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "放入示例菜失败");
    } finally {
      setSeeding(false);
    }
  };

  const activeCategoryName = visibleCategories.find((c) => c.id === activeCatId)?.name || "全部膳谱";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "var(--paper)" }}>
      {/* 顶部极简画册抬头 */}
      <header
        style={{
          flexShrink: 0,
          padding: "14px 16px 12px",
          background: "var(--paper)",
          borderBottom: "1px solid var(--divider)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <button
            type="button"
            onClick={() => setBookSheetOpen(true)}
            style={{ textAlign: "left", minWidth: 0, flex: 1 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                className="serif"
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: 2,
                  color: "var(--ink)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                鸿鸿小私厨
              </span>
              <span style={{ fontSize: 11, color: "var(--ink-2)" }}>
                · {snapshot?.book.name || "大厨"} ▾
              </span>
            </div>
            <div style={{ fontSize: 11, letterSpacing: 2, color: "var(--ink-2)", marginTop: 2 }}>
              今日时令 · 现点现做
            </div>
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              aria-label="搜索菜品"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setKeyword("");
              }}
              style={{
                width: 34,
                height: 34,
                borderRadius: "50%",
                border: "1px solid var(--divider-strong)",
                background: "var(--surface)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.7" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.8-3.8" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="添一道新菜"
              onClick={() => navigate("/dish/new")}
              style={{
                height: 34,
                padding: "0 12px",
                borderRadius: 999,
                border: "1px solid var(--divider-strong)",
                background: "var(--surface)",
                fontSize: 12,
                color: "var(--ink)",
                letterSpacing: 1,
              }}
            >
              + 录新菜
            </button>
          </div>
        </div>

        {searchOpen ? (
          <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
            <input
              className="input"
              autoFocus
              placeholder="搜菜名、食材或标签…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ padding: "8px 12px", fontSize: 13 }}
            />
            {keyword ? (
              <button className="btn-ghost" onClick={() => setKeyword("")}>
                清空
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* 主体：左侧撑满分类栏 + 右侧 3D 翻页画册列表 */}
      {dishes.length === 0 ? (
        <div className="empty-box" style={{ flex: 1 }}>
          <div className="empty-title">膳谱尚未开卷</div>
          <div className="empty-desc">可以先放几道经典示例菜感受点菜体验，或在「私厨」导入微信小程序备份。</div>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 22 }}>
            <button className="btn-primary" disabled={seeding} onClick={handleSeedSamples}>
              {seeding ? "准备中…" : "放几道示例菜"}
            </button>
            <button className="btn-outline" onClick={() => navigate("/backup")}>
              导入小程序备份
            </button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
          {/* 左侧极简分类栏（撑满边栏高度） */}
          {!keyword.trim() ? (
            <aside
              style={{
                width: 84,
                flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                borderRight: "1px solid var(--divider)",
                background: "var(--paper)",
                overflowY: "auto",
                paddingBottom: "calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 64px)",
              }}
            >
              {visibleCategories.map((c) => {
                const active = c.id === activeCatId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCat(c.id)}
                    style={{
                      position: "relative",
                      flex: visibleCategories.length <= 10 ? 1 : "0 0 auto",
                      minHeight: 46,
                      padding: "10px 8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      textAlign: "center",
                      fontFamily: active ? "var(--font-serif)" : "var(--font-sans)",
                      fontSize: 13,
                      fontWeight: active ? 600 : 400,
                      color: active ? "var(--ink)" : "var(--ink-2)",
                      background: active ? "var(--surface)" : "transparent",
                    }}
                  >
                    {active ? (
                      <span
                        style={{
                          position: "absolute",
                          left: 0,
                          top: "50%",
                          transform: "translateY(-50%)",
                          width: 3,
                          height: 18,
                          borderRadius: 2,
                          background: "var(--cinnabar)",
                        }}
                      />
                    ) : null}
                    <span style={{ lineHeight: 1.3 }}>{c.name}</span>
                  </button>
                );
              })}
            </aside>
          ) : null}

          {/* 右侧菜品画册区 */}
          <main
            className="page-flip-stage"
            style={{
              flex: 1,
              minWidth: 0,
              overflowY: "auto",
              padding: "12px 12px calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 84px)",
            }}
          >
            <div
              key={`${activeCatId}-${flipKey}`}
              className={flipDir === "next" ? "page-flip-next" : "page-flip-prev"}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  padding: "2px 4px 10px",
                }}
              >
                <span className="serif" style={{ fontSize: 15, fontWeight: 600, letterSpacing: 1.5 }}>
                  {keyword.trim() ? `检索「${keyword.trim()}」` : activeCategoryName}
                </span>
                <span style={{ fontSize: 11, color: "var(--ink-3)" }}>{displayedDishes.length} 道</span>
              </div>

              {displayedDishes.length === 0 ? (
                <div className="empty-box" style={{ padding: "48px 16px" }}>
                  <div className="empty-title">暂无匹配菜品</div>
                  <div className="empty-desc">换个关键词，或点击右上角「录新菜」收录。</div>
                </div>
              ) : (
                displayedDishes.map((dish) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    picked={Boolean(basket[dish.id])}
                    onOpen={() => navigate(`/dish/${dish.id}`)}
                    onTogglePick={(e) => void handleTogglePick(dish, e)}
                  />
                ))
              )}
            </div>
          </main>
        </div>
      )}

      {/* 底部点菜栏：未点菜时显示「尚未点菜」胶囊栏；已点菜时隐藏并在右下角显示「点好了」 */}
      {pickedCount === 0 ? (
        <div
          style={{
            position: "fixed",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: "calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 12px)",
            width: "calc(100% - 32px)",
            maxWidth: "calc(var(--max-app-width) - 32px)",
            height: 44,
            borderRadius: 999,
            background: "rgba(36, 33, 30, 0.88)",
            color: "rgba(252, 251, 248, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            letterSpacing: 2,
            boxShadow: "var(--shadow-float)",
            zIndex: 40,
            pointerEvents: "none",
          }}
        >
          尚未点菜
        </div>
      ) : (
        <div
          style={{
            position: "fixed",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: "calc(var(--tabbar-height) + env(safe-area-inset-bottom) + 14px)",
            width: "100%",
            maxWidth: "var(--max-app-width)",
            padding: "0 16px",
            display: "flex",
            justifyContent: "flex-end",
            pointerEvents: "none",
            zIndex: 40,
          }}
        >
          <button
            ref={doneBtnRef}
            type="button"
            onClick={() => navigate("/checkout")}
            style={{
              pointerEvents: "auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              height: 46,
              padding: "0 20px",
              borderRadius: 999,
              background: "var(--cinnabar)",
              color: "#fff",
              fontSize: 14,
              fontWeight: 500,
              letterSpacing: 1.5,
              boxShadow: "0 8px 24px rgba(168, 56, 43, 0.34)",
            }}
          >
            <span className="serif">点好了</span>
            <span
              style={{
                minWidth: 20,
                height: 20,
                padding: "0 6px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.22)",
                fontSize: 12,
                lineHeight: "20px",
                textAlign: "center",
              }}
            >
              {pickedCount}
            </span>
          </button>
        </div>
      )}

      {/* 菜品卡片缩小飞入右下角「点好了」的动效分身 */}
      {flyers.map((f) => (
        <div
          key={f.id}
          style={{
            position: "fixed",
            left: f.x,
            top: f.y,
            width: 56,
            height: 56,
            borderRadius: 10,
            background: "var(--surface-pure)",
            border: "1px solid var(--cinnabar)",
            boxShadow: "0 6px 18px rgba(36, 33, 30, 0.16)",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 120,
            pointerEvents: "none",
            transform: f.active
              ? `translate3d(${f.dx}px, ${f.dy}px, 0) scale(0.24)`
              : "translate3d(0, 0, 0) scale(1)",
            opacity: f.active ? 0.15 : 1,
            transition: "transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.42s ease-out",
          }}
        >
          {f.cover ? (
            <img src={f.cover} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <span className="serif" style={{ fontSize: 20, color: "var(--cinnabar)" }}>
              {f.name.slice(0, 1)}
            </span>
          )}
        </div>
      ))}

      <BookSheet open={bookSheetOpen} onClose={() => setBookSheetOpen(false)} />
    </div>
  );
}
