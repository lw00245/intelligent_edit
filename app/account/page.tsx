"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";

type ConsumeRecord = {
  id: number;
  consumed_credits: number;
  source_type: string;
  source_id: string | null;
  created_at: string;
};

type SummaryResp = {
  user_id?: number;
  balance_credits?: number | string;
  total_recharged_credits?: number | string;
  total_consumed_credits?: number | string;
  consume_history?: ConsumeRecord[];
  error?: string;
  detail?: string;
};

type UserInfo = {
  user_id: number;
  username: string;
  created_at: string | null;
  task_stats: {
    total: number;
    running: number;
    succeeded: number;
    failed: number;
  };
};

function toInt(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}

function formatDate(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export default function AccountPage() {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [balance, setBalance] = useState(0);
  const [totalRecharged, setTotalRecharged] = useState(0);
  const [totalConsumed, setTotalConsumed] = useState(0);
  const [rechargeInput, setRechargeInput] = useState("100");
  const [consumeHistory, setConsumeHistory] = useState<ConsumeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("准备就绪");

  async function loadUserInfo() {
    try {
      const resp = await fetch("/api/auth/me", { cache: "no-store" });
      const data = await resp.json() as UserInfo;
      setUserInfo(data);
    } catch {
      // silent
    }
  }

  async function loadSummary() {
    setLoading(true);
    try {
      const resp = await fetch("/api/wallet/summary", { cache: "no-store" });
      const data = (await resp.json()) as SummaryResp;
      if (!resp.ok || data.error) {
        throw new Error(data.detail || data.error || "查询账户汇总失败");
      }
      setBalance(toInt(data.balance_credits, 0));
      setTotalRecharged(toInt(data.total_recharged_credits, 0));
      setTotalConsumed(toInt(data.total_consumed_credits, 0));
      setConsumeHistory(Array.isArray(data.consume_history) ? data.consume_history : []);
      setMessage("准备就绪");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }

  async function submitRecharge() {
    const credits = toInt(rechargeInput, 0);
    if (credits <= 0) {
      setMessage("充值数量必须大于 0");
      return;
    }
    try {
      const resp = await fetch("/api/wallet/recharge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credits }),
      });
      const data = (await resp.json()) as { error?: string; detail?: string };
      if (!resp.ok || data.error) {
        throw new Error(data.detail || data.error || "充值失败");
      }
      setMessage(`充值成功 +${credits}`);
      await loadSummary();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  useEffect(() => {
    void loadUserInfo();
    void loadSummary();
  }, []);

  const ts = userInfo?.task_stats;

  return (
    <DashboardShell
      active="account"
      title="账户管理"
      subtitle="账户概览、充值与消费记录"
    >
      <section className="panel panel-grid">
        <div>
          <p className="eyebrow">Account Overview</p>
          <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 24 }}>账户核心信息</h2>
        </div>

        <div className="fields-grid">
          <div className="inline-note">
            <p className="eyebrow">用户名</p>
            <p style={{ margin: "12px 0 0", fontSize: 24, fontWeight: 800 }}>{userInfo?.username ?? "..."}</p>
            <p className="supporting-text" style={{ marginTop: 8 }}>注册时间：{userInfo ? formatDate(userInfo.created_at) : "..."}</p>
          </div>
          <div className="inline-note">
            <p className="eyebrow">余额点数</p>
            <p style={{ margin: "12px 0 0", fontSize: 24, fontWeight: 800 }}>{balance}</p>
            <p className="supporting-text" style={{ marginTop: 8 }}>{loading ? "数据加载中..." : message}</p>
          </div>
        </div>

        <div className="fields-grid" style={{ marginTop: 8 }}>
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(99,102,241,0.06)" }}>
            <p className="eyebrow">总任务数</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{ts?.total ?? 0}</p>
          </div>
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(59,130,246,0.06)" }}>
            <p className="eyebrow">运行中</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{ts?.running ?? 0}</p>
          </div>
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(16,185,129,0.06)" }}>
            <p className="eyebrow">已完成</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{ts?.succeeded ?? 0}</p>
          </div>
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(239,68,68,0.06)" }}>
            <p className="eyebrow">失败</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{ts?.failed ?? 0}</p>
          </div>
        </div>
      </section>

      <section className="panel panel-grid">
        <div>
          <p className="eyebrow">Recharge</p>
          <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 24 }}>充值统计</h2>
        </div>

        <div className="fields-grid">
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(16,185,129,0.08)" }}>
            <p className="eyebrow">累计充值数量</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{totalRecharged}</p>
            <p className="supporting-text" style={{ marginTop: 8 }}>历史累计到账点数</p>
          </div>
          <div className="inline-note" style={{ padding: 18, borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(59,130,246,0.08)" }}>
            <p className="eyebrow">累计消费数量</p>
            <p style={{ margin: "12px 0 0", fontSize: 28, fontWeight: 800 }}>{totalConsumed}</p>
            <p className="supporting-text" style={{ marginTop: 8 }}>历史累计消费点数</p>
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 12,
            padding: 16,
            borderRadius: 16,
            border: "1px solid rgba(185,198,239,0.4)",
            background: "rgba(255,255,255,0.72)",
          }}
        >
          <span className="eyebrow">充值数量</span>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <input
              className="input"
              value={rechargeInput}
              onChange={(e) => setRechargeInput(e.target.value)}
              style={{ width: 180 }}
            />
            <button className="primary-button" type="button" onClick={submitRecharge}>立即充值</button>
          </div>
        </div>
      </section>

      <section className="panel panel-grid">
        <div className="row-between">
          <div>
            <p className="eyebrow">History</p>
            <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 24 }}>历史消费记录</h2>
          </div>
          <button
            className="secondary-button"
            type="button"
            onClick={() => void loadSummary()}
            aria-label="刷新记录"
            title="刷新记录"
            style={{ width: 44, height: 44, padding: 0, borderRadius: 12 }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          </button>
        </div>

        <div className="meta-list">
          {consumeHistory.length === 0 ? (
            <div className="meta-item">
              <span>暂无消费记录</span>
              <strong>-</strong>
            </div>
          ) : (
            consumeHistory.map((item) => (
              <div key={item.id} className="meta-item">
                <span>{new Date(item.created_at).toLocaleString("zh-CN")} · {item.source_type}</span>
                <strong>-{item.consumed_credits}{item.source_id ? ` (${item.source_id})` : ""}</strong>
              </div>
            ))
          )}
        </div>
      </section>
    </DashboardShell>
  );
}
