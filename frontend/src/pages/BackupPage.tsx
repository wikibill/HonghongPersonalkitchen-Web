import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch, getToken } from "../api/client";
import { useApp } from "../context/AppContext";

interface PreviewSummary {
  sourceApp: string;
  totalDishes: number;
  newDishes: number;
  skippedDishes: number;
  categories: number;
  logs: number;
  meals: number;
  photoCount: number;
}

export function BackupPage() {
  const navigate = useNavigate();
  const { activeBookId, refreshSnapshot, showToast } = useApp();
  const [rawPayload, setRawPayload] = useState<unknown>(null);
  const [summary, setSummary] = useState<PreviewSummary | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [busy, setBusy] = useState(false);

  const inspectJson = async (text: string) => {
    if (!activeBookId) return;
    try {
      const clean = text.replace(/^\uFEFF/, "").trim();
      const parsed = JSON.parse(clean);
      setBusy(true);
      const res = await apiFetch<{ summary: PreviewSummary }>(
        `/api/books/${activeBookId}/backup/preview`,
        { method: "POST", body: parsed }
      );
      setRawPayload(parsed);
      setSummary(res.summary);
      showToast("文件解析成功，请确认后导入");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "JSON 格式解析失败");
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await inspectJson(text);
  };

  const handleConfirmImport = async () => {
    if (!activeBookId || !rawPayload) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        result: { importedDishes: number; skippedDishes: number; restoredPhotos: number; importedMeals: number };
      }>(`/api/books/${activeBookId}/backup/import`, {
        method: "POST",
        body: rawPayload,
      });
      await refreshSnapshot();
      setRawPayload(null);
      setSummary(null);
      setPasteText("");
      const r = res.result;
      showToast(`导入完成：新增 ${r.importedDishes} 道菜、还原 ${r.restoredPhotos} 张图`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "导入失败");
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (includePhotos: boolean) => {
    if (!activeBookId) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/books/${activeBookId}/backup/export?includePhotos=${includePhotos ? "1" : "0"}`,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      if (!res.ok) throw new Error("导出失败");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `honghong-kitchen-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("备份文件已开始下载");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "导出失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="subpage-scroll">
      <div className="top-nav">
        <button className="nav-back" onClick={() => navigate(-1)}>
          ‹ 返回
        </button>
        <span className="top-nav-title">备份与迁移导入</span>
        <span style={{ width: 42 }} />
      </div>

      {/* 导出 */}
      <div className="card">
        <h2 className="card-title">导出整本膳谱</h2>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--ink-2)", lineHeight: 1.65 }}>
          导出的 JSON 与微信小程序「鸿鸿小私厨」格式完全互通，可直接归档或跨设备恢复。
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn-ink" style={{ flex: 1 }} disabled={busy} onClick={() => void handleExport(true)}>
            导出含图完整备份
          </button>
          <button className="btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => void handleExport(false)}>
            仅导出文字菜谱
          </button>
        </div>
      </div>

      {/* 从微信小程序 / 中文模板导入 */}
      <div className="card">
        <h2 className="card-title">从微信小程序或模板导入</h2>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--ink-2)", lineHeight: 1.65 }}>
          支持微信小程序「私厨 → 备份与导入」导出的 JSON（自动还原内嵌照片、分类、食记与库存），也支持中文菜谱模板 JSON。同名菜品会自动跳过不重复导入。
        </p>

        <label className="btn-primary" style={{ width: "100%", cursor: "pointer" }}>
          选择 .json 备份文件
          <input type="file" accept=".json,application/json" hidden onChange={handleFileChange} />
        </label>

        <div style={{ marginTop: 16 }}>
          <label className="field-label">或直接粘贴 JSON 内容</label>
          <textarea
            className="textarea"
            placeholder='{"app":"nashoucai-xiaobenben", ...} 或 {"菜谱":[...]}'
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <button
            className="btn-outline"
            style={{ width: "100%", marginTop: 8 }}
            disabled={busy || !pasteText.trim()}
            onClick={() => void inspectJson(pasteText)}
          >
            解析粘贴的 JSON
          </button>
        </div>

        {summary ? (
          <div
            style={{
              marginTop: 16,
              padding: 14,
              borderRadius: 10,
              background: "var(--paper)",
              border: "1px solid var(--divider-strong)",
            }}
          >
            <div className="serif" style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>
              导入预览确认
            </div>
            <div style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.8 }}>
              <div>将新增菜品：{summary.newDishes} 道（同名跳过 {summary.skippedDishes} 道）</div>
              <div>包含分类：{summary.categories} 个 · 附带照片：{summary.photoCount} 张</div>
              <div>包含开饭记录：{summary.meals} 顿 · 单菜食记：{summary.logs} 条</div>
            </div>
            <button
              className="btn-primary"
              style={{ width: "100%", marginTop: 12 }}
              disabled={busy}
              onClick={handleConfirmImport}
            >
              {busy ? "正在写入服务器…" : "确认导入到当前膳谱"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
