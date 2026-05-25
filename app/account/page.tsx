"use client";

import React, { useEffect, useState } from "react";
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

type PaymentProvider = "alipay" | "epay" | "credit_card" | "smart_contract";

type PayStep = "select" | "pay" | "success";

type OrderInfo = {
  ok?: boolean;
  order_id?: string;
  out_trade_no?: string;
  status?: string;
  amount_cents?: number;
  credits_to_add?: number;
  provider?: string;
  error?: string;
  detail?: string;
};

function toInt(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}

const PRESET_AMOUNTS = [50, 100, 150, 200];

const PROVIDER_META: Record<
  PaymentProvider,
  { label: string; color: string; bg: string; border: string; icon: React.ReactNode }
> = {
  alipay: {
    label: "支付宝",
    color: "#1677ff",
    bg: "rgba(22,119,255,0.08)",
    border: "rgba(22,119,255,0.25)",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M5.5 2h13A2.5 2.5 0 0121 4.5v15a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 19.5v-15A2.5 2.5 0 015.5 2zm0 1.5a1 1 0 00-1 1v15a1 1 0 001 1h13a1 1 0 001-1v-15a1 1 0 00-1-1h-13z" />
        <path d="M12 6.5c-2.5 0-4.5 1.8-4.5 4s2 4 4.5 4 4.5-1.8 4.5-4-2-4-4.5-4zm0 6.5c-1.4 0-2.5-1.1-2.5-2.5S10.6 8 12 8s2.5 1.1 2.5 2.5S13.4 13 12 13z" />
        <circle cx="16" cy="7" r="1" />
      </svg>
    ),
  },
  epay: {
    label: "EPay",
    color: "#3f56ba",
    bg: "rgba(63,86,186,0.08)",
    border: "rgba(63,86,186,0.25)",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
        <path d="M6 15h4" />
      </svg>
    ),
  },
  credit_card: {
    label: "信用卡",
    color: "#d27d22",
    bg: "rgba(210,125,34,0.08)",
    border: "rgba(210,125,34,0.25)",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
        <line x1="1" y1="10" x2="23" y2="10" />
      </svg>
    ),
  },
  smart_contract: {
    label: "智能合约",
    color: "#1f9d66",
    bg: "rgba(31,157,102,0.08)",
    border: "rgba(31,157,102,0.25)",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    ),
  },
};

function BackBar({ onBack, rightText }: { onBack: () => void; rightText?: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "10px 14px",
        borderRadius: 14,
        background: "rgba(234,238,255,0.72)",
        border: "1px solid rgba(185,198,239,0.35)",
        marginBottom: 20,
      }}
    >
      <button
        type="button"
        onClick={onBack}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 14,
          fontWeight: 700,
          color: "var(--primary)",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          padding: "4px 8px",
          borderRadius: 8,
          transition: "background 0.2s ease",
        }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(63,86,186,0.08)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "transparent"; }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        返回充值
      </button>
      {rightText ? (
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>
          {rightText}
        </span>
      ) : null}
    </div>
  );
}

export default function AccountPage() {
  const [balance, setBalance] = useState(0);
  const [consumeHistory, setConsumeHistory] = useState<ConsumeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("准备就绪");

  const [amount, setAmount] = useState(100);
  const [custom, setCustom] = useState("");
  const [step, setStep] = useState<PayStep>("select");
  const [provider, setProvider] = useState<PaymentProvider | null>(null);
  const [processing, setProcessing] = useState(false);
  const [orderInfo, setOrderInfo] = useState<OrderInfo | null>(null);

  // credit card
  const [ccName, setCcName] = useState("");
  const [ccNumber, setCcNumber] = useState("");
  const [ccExpiry, setCcExpiry] = useState("");
  const [ccCvv, setCcCvv] = useState("");

  // smart contract
  const [scChain, setScChain] = useState<"ethereum" | "bsc" | "polygon">("ethereum");
  const [scAddress, setScAddress] = useState("");
  const [scTxHash, setScTxHash] = useState("");

  const finalAmount = custom ? toInt(custom, 0) : amount;

  async function loadSummary() {
    setLoading(true);
    try {
      const resp = await fetch("/api/wallet/summary", { cache: "no-store" });
      const data = (await resp.json()) as SummaryResp;
      if (!resp.ok || data.error) throw new Error(data.detail || data.error || "查询失败");
      setBalance(toInt(data.balance_credits, 0));
      setConsumeHistory(Array.isArray(data.consume_history) ? data.consume_history : []);
      setMessage("准备就绪");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setStep("select");
    setProvider(null);
    setProcessing(false);
    setOrderInfo(null);
    setCcName("");
    setCcNumber("");
    setCcExpiry("");
    setCcCvv("");
    setScAddress("");
    setScTxHash("");
    setScChain("ethereum");
  }

  function handleProvider(p: PaymentProvider) {
    if (finalAmount <= 0) {
      setMessage("请选择充值金额");
      return;
    }
    setProvider(p);
    setMessage("准备就绪");
    setStep("pay");
  }

  // Create payment order first
  async function createOrder() {
    try {
      const resp = await fetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount_cents: finalAmount,
          credits_to_add: finalAmount,
          provider: provider ?? "mock",
        }),
      });
      const data = (await resp.json()) as OrderInfo;
      if (!resp.ok || data.error) {
        throw new Error(data.detail || data.error || "创建订单失败");
      }
      setOrderInfo(data);
      return data;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  // Confirm payment -> write to database / wallet
  async function confirmPayment() {
    if (!orderInfo?.order_id) {
      setMessage("订单信息缺失，请重试");
      return;
    }
    setProcessing(true);
    try {
      const resp = await fetch("/api/payment/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderInfo.order_id }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
        added_credits?: number;
        balance_credits?: number;
      };
      if (!resp.ok || data.error) {
        throw new Error(data.detail || data.error || "确认支付失败");
      }
      setBalance(data.balance_credits ?? balance);
      setStep("success");
      setMessage("支付成功");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setProcessing(false);
    }
  }

  // Alipay / EPay: show QR code immediately
  async function startQrPay() {
    const order = await createOrder();
    if (!order) return;
    // QR code is already shown, wait for user to click "simulate pay success"
  }

  // Credit card: validate form then confirm
  async function submitCreditCard() {
    if (!ccName.trim()) { setMessage("请输入持卡人姓名"); return; }
    if (ccNumber.replace(/\s/g, "").length < 13) { setMessage("请输入有效卡号"); return; }
    if (!/^\d{2}\/\d{2}$/.test(ccExpiry)) { setMessage("请输入有效过期日期 MM/YY"); return; }
    if (ccCvv.length < 3) { setMessage("请输入有效 CVV"); return; }

    if (!orderInfo) {
      const order = await createOrder();
      if (!order) return;
    }
    await confirmPayment();
  }

  // Smart contract: validate then confirm
  async function submitSmartContract() {
    if (!scAddress.trim() || scAddress.length < 20) { setMessage("请输入有效钱包地址"); return; }
    if (!scTxHash.trim() || scTxHash.length < 10) { setMessage("请输入交易哈希"); return; }

    if (!orderInfo) {
      const order = await createOrder();
      if (!order) return;
    }
    await confirmPayment();
  }

  function formatCc(value: string) {
    const v = value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
    const parts: string[] = [];
    for (let i = 0; i < v.length; i += 4) parts.push(v.substring(i, i + 4));
    return parts.join(" ").substring(0, 23);
  }

  useEffect(() => {
    void loadSummary();
  }, []);

  useEffect(() => {
    if (step === "pay" && (provider === "alipay" || provider === "epay")) {
      void createOrder();
    }
  }, [step, provider]);

  return (
    <DashboardShell active="account" title="账户管理" subtitle="充值与消费记录">
      {/* 余额 */}
      <section className="panel" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div>
          <p className="eyebrow">Balance</p>
          <h2 className="card-title" style={{ margin: "6px 0 0", fontSize: 22 }}>账户余额</h2>
        </div>
        <div style={{ textAlign: "right" }}>
          <p style={{ margin: 0, fontSize: 36, fontWeight: 800, color: "var(--primary)", lineHeight: 1 }}>
            ${balance}
          </p>
          <p className="supporting-text" style={{ margin: "4px 0 0", fontSize: 12 }}>USD</p>
        </div>
      </section>

      {/* 充值中心 */}
      <section className="panel panel-grid">
        <div>
          <p className="eyebrow">Recharge</p>
          <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 22 }}>充值</h2>
        </div>

        {step === "select" && (
          <>
            {/* 额度选择 */}
            <div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                {PRESET_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={amount === a && !custom ? "primary-button" : "secondary-button"}
                    onClick={() => {
                      setAmount(a);
                      setCustom("");
                    }}
                    style={{ padding: "10px 16px", borderRadius: 12, fontSize: 14 }}
                  >
                    ${a}
                  </button>
                ))}
                <div style={{ position: "relative" }}>
                  <input
                    className="input"
                    placeholder="自定义"
                    value={custom}
                    onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ""))}
                    style={{ width: 110, padding: "10px 24px 10px 12px", borderRadius: 12, fontSize: 14 }}
                  />
                  <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", fontSize: 12 }}>$</span>
                </div>
              </div>
              <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 13 }}>
                充值金额 <strong style={{ color: "var(--primary)", fontSize: 16 }}>${finalAmount}</strong>
                <span style={{ fontSize: 11, marginLeft: 6 }}>到账 ${finalAmount}</span>
              </p>
            </div>

            {/* 支付方式 */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
              {(Object.keys(PROVIDER_META) as PaymentProvider[]).map((key) => {
                const m = PROVIDER_META[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleProvider(key)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: 16,
                      borderRadius: 16,
                      border: `1.5px solid ${m.border}`,
                      background: m.bg,
                      color: m.color,
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)";
                      (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 8px 20px rgba(31,61,130,0.1)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)";
                      (e.currentTarget as HTMLButtonElement).style.boxShadow = "none";
                    }}
                  >
                    <div style={{ flexShrink: 0 }}>{m.icon}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 15, color: "var(--text)" }}>{m.label}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>${finalAmount}</div>
                    </div>
                    <svg style={{ marginLeft: "auto", flexShrink: 0, color: "var(--muted)", opacity: 0.5 }} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                );
              })}
            </div>

            <p className="supporting-text" style={{ fontSize: 12 }}>{loading ? "加载中..." : message}</p>
          </>
        )}

        {/* 支付界面 */}
        {step === "pay" && provider && (
          <div style={{ padding: 4 }}>
            <BackBar onBack={reset} rightText={`充值 $${finalAmount}`} />

            {/* 支付宝 / EPay 二维码 */}
            {(provider === "alipay" || provider === "epay") && (
              <div style={{ textAlign: "center", padding: "8px 8px 16px" }}>
                <div
                  style={{
                    width: 200,
                    height: 200,
                    margin: "0 auto 18px",
                    borderRadius: 16,
                    background: "#fff",
                    border: "1px solid var(--line)",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <svg viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--muted)" }}>
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                    <path d="M10 7h4M7 10v4M17 10v4M10 17h4" />
                  </svg>
                </div>
                <p style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>请使用{PROVIDER_META[provider].label}扫码支付</p>
                <p className="supporting-text" style={{ marginTop: 6, fontSize: 14 }}>
                  ${finalAmount}
                </p>
                <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center" }}>
                  <button className="primary-button" type="button" onClick={confirmPayment} disabled={processing}>
                    {processing ? "确认中..." : "模拟支付成功"}
                  </button>
                </div>
              </div>
            )}

            {/* 信用卡表单 */}
            {provider === "credit_card" && (
              <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 8px 8px" }}>
                <div className="inline-note" style={{ padding: 12, borderRadius: 12, marginBottom: 16 }}>
                  <p style={{ margin: 0, fontSize: 14 }}>
                    支付金额 <strong>${finalAmount}</strong>
                  </p>
                </div>
                <div style={{ display: "grid", gap: 12 }}>
                  <div className="field">
                    <label>持卡人姓名</label>
                    <input className="input" placeholder="ZHANG SAN" value={ccName} onChange={(e) => setCcName(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>卡号</label>
                    <input className="input" placeholder="0000 0000 0000 0000" value={ccNumber} onChange={(e) => setCcNumber(formatCc(e.target.value))} maxLength={23} />
                  </div>
                  <div className="fields-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
                    <div className="field">
                      <label>过期日期 (MM/YY)</label>
                      <input className="input" placeholder="12/28" value={ccExpiry} onChange={(e) => {
                        let v = e.target.value.replace(/[^0-9/]/g, "");
                        if (v.length === 2 && !v.includes("/") && ccExpiry.length === 1) v += "/";
                        setCcExpiry(v.substring(0, 5));
                      }} maxLength={5} />
                    </div>
                    <div className="field">
                      <label>CVV</label>
                      <input className="input" placeholder="123" value={ccCvv} onChange={(e) => setCcCvv(e.target.value.replace(/[^0-9]/g, "").substring(0, 4))} maxLength={4} type="password" />
                    </div>
                  </div>
                  <button className="primary-button" type="button" onClick={submitCreditCard} disabled={processing} style={{ justifySelf: "flex-start", marginTop: 4 }}>
                    {processing ? "处理中..." : `确认支付 $${finalAmount}`}
                  </button>
                </div>
              </div>
            )}

            {/* 智能合约表单 */}
            {provider === "smart_contract" && (
              <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 8px 8px" }}>
                <div className="inline-note" style={{ padding: 12, borderRadius: 12, marginBottom: 16 }}>
                  <p style={{ margin: 0, fontSize: 14 }}>
                    支付金额 <strong>${finalAmount}</strong> · 约 <strong>{(finalAmount * 0.0001).toFixed(6)} ETH</strong>
                  </p>
                </div>
                <div style={{ display: "grid", gap: 12 }}>
                  <div className="field">
                    <label>区块链网络</label>
                    <select className="select" value={scChain} onChange={(e) => setScChain(e.target.value as typeof scChain)}>
                      <option value="ethereum">Ethereum 主网</option>
                      <option value="bsc">BSC 智能链</option>
                      <option value="polygon">Polygon PoS</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>钱包地址</label>
                    <input className="input" placeholder="0x..." value={scAddress} onChange={(e) => setScAddress(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>交易哈希 (Tx Hash)</label>
                    <input className="input" placeholder="0x..." value={scTxHash} onChange={(e) => setScTxHash(e.target.value)} />
                    <p className="supporting-text" style={{ marginTop: 6, fontSize: 12 }}>
                      请先在钱包完成转账，再将交易哈希粘贴至此确认
                    </p>
                  </div>
                  <button className="primary-button" type="button" onClick={submitSmartContract} disabled={processing} style={{ justifySelf: "flex-start", marginTop: 4 }}>
                    {processing ? "确认中..." : "确认链上支付"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 成功 */}
        {step === "success" && (
          <div style={{ textAlign: "center", padding: "12px 8px 20px" }}>
            <BackBar onBack={reset} />
            <div style={{ width: 64, height: 64, margin: "12px auto 14px", borderRadius: "50%", background: "var(--success)", display: "grid", placeItems: "center", color: "#fff" }}>
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <p style={{ margin: 0, fontWeight: 800, fontSize: 18, color: "var(--success)" }}>支付成功</p>
            <p className="supporting-text" style={{ marginTop: 8, fontSize: 14 }}>
              ${finalAmount} 已到账
            </p>
          </div>
        )}
      </section>

      {/* 历史消费记录 */}
      <section className="panel panel-grid">
        <div className="row-between">
          <div>
            <p className="eyebrow">History</p>
            <h2 className="card-title" style={{ margin: "10px 0 0", fontSize: 22 }}>消费记录</h2>
          </div>
          <button className="secondary-button" type="button" onClick={() => void loadSummary()} title="刷新" style={{ width: 40, height: 40, padding: 0, borderRadius: 10 }}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          </button>
        </div>
        <div className="meta-list">
          {consumeHistory.length === 0 ? (
            <div className="meta-item"><span>暂无消费记录</span><strong>-</strong></div>
          ) : (
            consumeHistory.map((item) => (
              <div key={item.id} className="meta-item">
                <span>{new Date(item.created_at).toLocaleString("zh-CN")} · {item.source_type}</span>
                <strong>-${item.consumed_credits}{item.source_id ? ` (${item.source_id})` : ""}</strong>
              </div>
            ))
          )}
        </div>
      </section>
    </DashboardShell>
  );
}