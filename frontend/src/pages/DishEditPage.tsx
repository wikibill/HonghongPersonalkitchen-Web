import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch, uploadPhoto } from "../api/client";
import { useApp } from "../context/AppContext";
import type { DishStep, Ingredient } from "../types";

export function DishEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { snapshot, activeBookId, refreshSnapshot, showToast } = useApp();
  const existing = id ? snapshot?.dishes.find((d) => d.id === id) : undefined;
  const categories = snapshot?.categories || [];

  const [name, setName] = useState(existing?.name || "");
  const [categoryId, setCategoryId] = useState(existing?.categoryId || categories[0]?.id || "");
  const [status, setStatus] = useState<"mastered" | "learning" | "wish">(existing?.status || "mastered");
  const [duration, setDuration] = useState(existing?.duration ? String(existing.duration) : "");
  const [servings, setServings] = useState(existing?.servings ? String(existing.servings) : "");
  const [tagsText, setTagsText] = useState((existing?.tags || []).join(" "));
  const [cover, setCover] = useState(existing?.cover || "");
  const [ingredients, setIngredients] = useState<Ingredient[]>(
    existing?.ingredients?.length
      ? existing.ingredients
      : [{ name: "", amount: "", unit: "", type: "main" }]
  );
  const [steps, setSteps] = useState<DishStep[]>(
    existing?.steps?.length ? existing.steps : [{ text: "", image: "", timer: 0 }]
  );
  const [tips, setTips] = useState(existing?.tips || "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBookId) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(activeBookId, file);
      setCover(url);
      showToast("封面已上传");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return showToast("请填写菜名");
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        categoryId,
        status,
        duration: Number(duration) || 0,
        servings: Number(servings) || 0,
        tags: tagsText
          .split(/[\s,，、]+/)
          .map((t) => t.trim())
          .filter(Boolean),
        cover: cover.trim(),
        ingredients: ingredients.filter((i) => i.name.trim()),
        steps: steps.filter((s) => s.text.trim()),
        tips: tips.trim(),
      };
      if (existing) {
        await apiFetch(`/api/books/${activeBookId}/dishes/${existing.id}`, {
          method: "PATCH",
          body: payload,
        });
      } else {
        await apiFetch(`/api/books/${activeBookId}/dishes`, {
          method: "POST",
          body: payload,
        });
      }
      await refreshSnapshot();
      showToast(existing ? "菜谱已更新" : "新菜已收录");
      navigate(-1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">{existing ? "编辑菜谱" : "收录新菜"}</span>
        <span style={{ width: 42 }} />
      </div>

      <form onSubmit={handleSave}>
        <div className="card">
          <div className="field">
            <label className="field-label">菜名</label>
            <input className="input" placeholder="例如：清蒸鲈鱼" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="field">
            <label className="field-label">分类</label>
            <select className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">未分类</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label">封面图</label>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {cover ? (
                <img
                  src={cover}
                  alt=""
                  style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover", border: "1px solid var(--divider)" }}
                />
              ) : null}
              <label className="btn-ghost" style={{ cursor: "pointer" }}>
                {uploading ? "上传中…" : "上传照片"}
                <input type="file" accept="image/*" hidden onChange={handleUploadCover} />
              </label>
              <input
                className="input"
                placeholder="或粘贴图片链接"
                value={cover}
                onChange={(e) => setCover(e.target.value)}
                style={{ flex: 1 }}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <div className="field">
              <label className="field-label">熟练度</label>
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value as "mastered" | "learning" | "wish")}>
                <option value="mastered">招牌</option>
                <option value="learning">研习</option>
                <option value="wish">待试</option>
              </select>
            </div>
            <div className="field">
              <label className="field-label">用时（分）</label>
              <input className="input" type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">几人份</label>
              <input className="input" type="number" min={0} value={servings} onChange={(e) => setServings(e.target.value)} />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="field-label">标签（空格分隔）</label>
            <input className="input" placeholder="例如：招牌 下饭 微辣" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
          </div>
        </div>

        {/* 原料编辑 */}
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              用 料
            </h2>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setIngredients((prev) => [...prev, { name: "", amount: "", unit: "", type: "main" }])}
            >
              + 加一行
            </button>
          </div>
          {ingredients.map((ing, idx) => (
            <div key={idx} style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 0.6fr 0.8fr auto", gap: 6, marginBottom: 8 }}>
              <input
                className="input"
                placeholder="食材"
                value={ing.name}
                onChange={(e) =>
                  setIngredients((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                }
              />
              <input
                className="input"
                placeholder="量"
                value={ing.amount}
                onChange={(e) =>
                  setIngredients((prev) => prev.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it)))
                }
              />
              <input
                className="input"
                placeholder="单位"
                value={ing.unit}
                onChange={(e) =>
                  setIngredients((prev) => prev.map((it, i) => (i === idx ? { ...it, unit: e.target.value } : it)))
                }
              />
              <select
                className="select"
                value={ing.type}
                onChange={(e) =>
                  setIngredients((prev) =>
                    prev.map((it, i) => (i === idx ? { ...it, type: e.target.value as Ingredient["type"] } : it))
                  )
                }
              >
                <option value="main">主料</option>
                <option value="side">辅料</option>
                <option value="seasoning">调料</option>
              </select>
              <button
                type="button"
                onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                style={{ color: "var(--ink-3)", padding: "0 4px" }}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        {/* 做法步骤 */}
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              做 法
            </h2>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSteps((prev) => [...prev, { text: "", image: "", timer: 0 }])}
            >
              + 加一步
            </button>
          </div>
          {steps.map((st, idx) => (
            <div key={idx} style={{ marginBottom: 12, paddingBottom: 12, borderBottom: "1px dashed var(--divider)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: "var(--ink-2)" }}>第 {idx + 1} 步</span>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ fontSize: 12, color: "var(--cinnabar)" }}
                >
                  移除
                </button>
              </div>
              <textarea
                className="textarea"
                placeholder="描述这一步做法…"
                value={st.text}
                onChange={(e) =>
                  setSteps((prev) => prev.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it)))
                }
              />
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                <span style={{ fontSize: 12, color: "var(--ink-2)" }}>计时（秒，可选）：</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  style={{ width: 96, padding: "6px 8px" }}
                  value={st.timer || ""}
                  onChange={(e) =>
                    setSteps((prev) =>
                      prev.map((it, i) => (i === idx ? { ...it, timer: Number(e.target.value) || 0 } : it))
                    )
                  }
                />
              </div>
            </div>
          ))}

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="field-label">灶边贴士</label>
            <textarea className="textarea" placeholder="火候、调味或提前备菜提醒…" value={tips} onChange={(e) => setTips(e.target.value)} />
          </div>
        </div>

        <div style={{ padding: "16px" }}>
          <button className="btn-primary" type="submit" disabled={saving} style={{ width: "100%" }}>
            {saving ? "保存中…" : "保存菜谱"}
          </button>
        </div>
      </form>
    </div>
  );
}
