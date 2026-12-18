import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { useApp } from "../context/AppContext";
import type { User } from "../types";

export function AuthPage() {
  const { loginSuccess, showToast } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [inviteRequired, setInviteRequired] = useState(false);
  const [username, setUsername] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ inviteRequired: boolean }>("/api/auth/config", { auth: false })
      .then((res) => setInviteRequired(Boolean(res.inviteRequired)))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return showToast("请填写用户名与密码");
    setBusy(true);
    try {
      if (mode === "login") {
        const res = await apiFetch<{ token: string; user: User }>("/api/auth/login", {
          method: "POST",
          auth: false,
          body: { username: username.trim(), password },
        });
        await loginSuccess(res.token, res.user);
      } else {
        const res = await apiFetch<{ token: string; user: User; defaultBookId: string }>("/api/auth/register", {
          method: "POST",
          auth: false,
          body: {
            username: username.trim(),
            nickname: nickname.trim() || username.trim(),
            password,
            inviteCode: inviteCode.trim(),
          },
        });
        await loginSuccess(res.token, res.user, res.defaultBookId);
        showToast("欢迎入席，已为你备好「大厨」膳谱");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "32px 24px",
        background: "var(--paper)",
      }}
    >
      <div
        style={{
          padding: "32px 24px",
          background: "var(--surface)",
          border: "1px solid var(--divider-strong)",
          borderRadius: 14,
          boxShadow: "0 10px 34px rgba(36, 33, 30, 0.06)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div
            className="serif"
            style={{
              width: 52,
              height: 52,
              margin: "0 auto 14px",
              border: "2px solid var(--cinnabar)",
              borderRadius: 8,
              color: "var(--cinnabar)",
              fontSize: 28,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            厨
          </div>
          <h1 className="serif" style={{ margin: 0, fontSize: 22, letterSpacing: 4, fontWeight: 600 }}>
            鸿鸿小私厨
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--ink-2)", letterSpacing: 2 }}>
            今日时令 · 现点现做 · 家庭自托管版
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            border: "1px solid var(--divider)",
            borderRadius: 999,
            padding: 3,
            marginBottom: 20,
            background: "var(--paper)",
          }}
        >
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                height: 34,
                borderRadius: 999,
                background: mode === m ? "var(--ink)" : "transparent",
                color: mode === m ? "var(--surface)" : "var(--ink-2)",
                fontSize: 13,
                letterSpacing: 1.5,
                transition: "all 0.15s",
              }}
            >
              {m === "login" ? "登 录" : "注 册"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="field-label">用户名</label>
            <input
              className="input"
              autoComplete="username"
              placeholder="2-24 位中英文或数字"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          {mode === "register" ? (
            <div className="field">
              <label className="field-label">称呼（显示在点菜笺上）</label>
              <input
                className="input"
                placeholder="例如：鸿鸿、大厨"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>
          ) : null}

          <div className="field">
            <label className="field-label">密码</label>
            <input
              className="input"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder="至少 6 位"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {mode === "register" && inviteRequired ? (
            <div className="field">
              <label className="field-label">家庭注册邀请码</label>
              <input
                className="input"
                placeholder="向服务器主人获取"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
              />
            </div>
          ) : null}

          <button className="btn-primary" type="submit" disabled={busy} style={{ width: "100%", marginTop: 6 }}>
            {busy ? "请稍候…" : mode === "login" ? "步入厨房" : "创建账号"}
          </button>
        </form>
      </div>
    </div>
  );
}
