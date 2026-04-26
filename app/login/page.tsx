"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const resp = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await resp.json() as { ok?: boolean; error?: string };

      if (!resp.ok || !data.ok) {
        setError(data.error ?? "登录失败");
        return;
      }

      router.push("/frame-list");
    } catch {
      setError("网络错误，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark" style={{ margin: "0 auto", display: "flex" }}>IE</div>
        <p className="eyebrow" style={{ marginTop: 18, textAlign: "center" }}>Intelligent&nbsp;Edit</p>
        <h1 className="display-title">动画智能插帧平台</h1>
        <p className="supporting-text">
          登录后进入插帧任务列表。角色训练为可选前置步骤，可在侧边栏随时进入。
        </p>

        {error && (
          <div style={{ color: "#dc2626", fontSize: 14, marginTop: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 8 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="username">用户名</label>
            <input id="username" className="input" placeholder="请输入用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">密码</label>
            <input id="password" className="input" type="password" placeholder="请输入密码" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button type="submit" className="primary-button" disabled={loading}>
            {loading ? "登录中..." : "登录"}
          </button>
        </form>
      </section>
    </main>
  );
}
