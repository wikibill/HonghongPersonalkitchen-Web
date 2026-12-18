import React from "react";
import type { Dish } from "../types";
import { dishSummary } from "../utils/format";

interface DishCardProps {
  dish: Dish;
  picked: boolean;
  onOpen: () => void;
  onTogglePick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

export function DishCard({ dish, picked, onOpen, onTogglePick }: DishCardProps) {
  const firstTag = dish.tags?.[0] || (dish.status === "mastered" ? "招牌" : "");

  return (
    <div
      onClick={onOpen}
      style={{
        display: "flex",
        alignItems: "stretch",
        gap: 12,
        padding: 12,
        marginBottom: 10,
        borderRadius: 12,
        background: picked ? "var(--surface)" : "var(--surface-pure)",
        border: `1px solid ${picked ? "rgba(168, 56, 43, 0.45)" : "var(--divider)"}`,
        boxShadow: "var(--shadow-card)",
        cursor: "pointer",
        overflow: "hidden",
      }}
    >
      {dish.cover ? (
        <img
          src={dish.cover}
          alt={dish.name}
          loading="lazy"
          style={{
            width: 76,
            height: 76,
            borderRadius: 10,
            objectFit: "cover",
            flexShrink: 0,
            background: "var(--sand)",
          }}
        />
      ) : (
        <div
          className="serif"
          style={{
            width: 76,
            height: 76,
            borderRadius: 10,
            flexShrink: 0,
            background: "var(--sand)",
            border: "1px solid var(--divider)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 26,
            color: "var(--ink-2)",
          }}
        >
          {dish.name.slice(0, 1)}
        </div>
      )}

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span
              className="serif"
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: "var(--ink)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                letterSpacing: "0.5px",
              }}
            >
              {dish.name}
            </span>
            {firstTag ? <span className="stamp">{firstTag}</span> : null}
          </div>
          <div
            style={{
              marginTop: 4,
              fontSize: 12,
              color: "var(--ink-2)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {dishSummary(dish)}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
          <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
            {dish.duration ? `${dish.duration} 分钟` : "家常风味"}
          </span>
          <button
            type="button"
            aria-label={picked ? "取消点选" : "加入点菜"}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePick(e);
            }}
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              border: `1px solid ${picked ? "var(--cinnabar)" : "var(--ink)"}`,
              background: picked ? "var(--cinnabar)" : "transparent",
              color: picked ? "#fff" : "var(--ink)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              lineHeight: 1,
              flexShrink: 0,
              transition: "background 0.15s, color 0.15s, border-color 0.15s",
            }}
          >
            {picked ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.2 8.4L6.5 11.6L12.8 4.8" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M8 3.2v9.6M3.2 8h9.6" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
