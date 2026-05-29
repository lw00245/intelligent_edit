"use client";

import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";

type SectionKey = "platform" | "payment" | "pricing";

const sections: { key: SectionKey; title: string; icon: React.ReactNode }[] = [
  {
    key: "platform",
    title: "平台操作指南",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M4 10h16M10 4v16" />
      </svg>
    ),
  },
  {
    key: "payment",
    title: "支付管理",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
        <path d="M6 15h4" />
      </svg>
    ),
  },
  {
    key: "pricing",
    title: "付费说明",
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="help-section-title">{children}</h3>;
}

function StepNumber({ n }: { n: number }) {
  return <span className="help-step-num">{n}</span>;
}

export default function HelpPage() {
  const [activeSection, setActiveSection] = useState<SectionKey>("platform");

  return (
    <DashboardShell active="help" title="帮助中心" subtitle="平台使用指南、支付管理与付费说明">
      <div className="help-layout">
        <aside className="help-sidebar">
          {sections.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`help-nav-item ${activeSection === s.key ? "is-active" : ""}`}
              onClick={() => setActiveSection(s.key)}
            >
              <span className="help-nav-icon">{s.icon}</span>
              {s.title}
            </button>
          ))}
        </aside>

        <main className="help-content">
          {activeSection === "platform" && (
            <div className="help-panel">
              <SectionTitle>插帧任务操作流程</SectionTitle>
              <div className="help-steps">
                <div className="help-step">
                  <StepNumber n={1} />
                  <div>
                    <strong>进入插帧工作区</strong>
                    <p>点击左侧导航「插帧任务」→「打开控制面板」，进入工作区管理页面。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={2} />
                  <div>
                    <strong>新建插帧项目</strong>
                    <p>在工作区中点击「新建插帧项目」，输入项目名称后创建。项目会自动建立 original_images 目录用于存放素材。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={3} />
                  <div>
                    <strong>导入素材</strong>
                    <p>进入项目后点击「导入文件夹」，选择本地包含图片的文件夹上传。支持 PNG、JPG、JPEG、BMP、WebP、TGA 格式。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={4} />
                  <div>
                    <strong>配置训练参数</strong>
                    <p>上传完成后自动进入训练配置页，填写任务名称、选择角色模型、设置分镜信息（集/场/镜/层），确认后提交任务。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={5} />
                  <div>
                    <strong>查看结果</strong>
                    <p>任务提交后可在「插帧任务列表」查看进度。训练完成后点击「预览」查看插帧结果。</p>
                  </div>
                </div>
              </div>

              <SectionTitle>搜索与项目管理</SectionTitle>
              <div className="help-steps">
                <div className="help-step">
                  <StepNumber n={1} />
                  <div>
                    <strong>全局搜索</strong>
                    <p>在工作区工具栏的搜索框输入关键词，可跨所有目录搜索项目、文件夹和文件，快速定位资源。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={2} />
                  <div>
                    <strong>项目回填</strong>
                    <p>在历史任务列表中点击任意任务，可自动回填该任务的所有配置参数，方便复用或微调。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === "payment" && (
            <div className="help-panel">
              <SectionTitle>账户充值</SectionTitle>
              <div className="help-steps">
                <div className="help-step">
                  <StepNumber n={1} />
                  <div>
                    <strong>进入账户管理</strong>
                    <p>点击左侧导航「账户管理」，进入个人账户与钱包页面。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={2} />
                  <div>
                    <strong>选择充值方式</strong>
                    <p>当前支持支付宝、EPay、信用卡、智能合约四种支付方式。选择适合的方式后输入充值金额。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={3} />
                  <div>
                    <strong>完成支付</strong>
                    <p>根据所选支付渠道的流程完成付款。充值成功后积分会立即到账。</p>
                  </div>
                </div>
              </div>

              <SectionTitle>消费记录与余额</SectionTitle>
              <div className="help-steps">
                <div className="help-step">
                  <StepNumber n={1} />
                  <div>
                    <strong>查看余额</strong>
                    <p>账户管理页顶部显示当前可用积分余额，以及累计充值和累计消费的总额。</p>
                  </div>
                </div>
                <div className="help-step">
                  <StepNumber n={2} />
                  <div>
                    <strong>消费明细</strong>
                    <p>页面下方展示每笔消费记录，包括消费时间、消费积分数和用途（如插帧任务扣费）。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === "pricing" && (
            <div className="help-panel">
              <SectionTitle>计费方式</SectionTitle>
              <p className="help-paragraph">
                平台采用<strong>积分制</strong>计费。用户先充值积分到账户，系统在执行任务时按实际消耗扣除对应积分。
              </p>

              <SectionTitle>插帧任务定价</SectionTitle>
              <div className="help-pricing-grid">
                <div className="help-pricing-card">
                  <strong>按任务扣费</strong>
                  <span>每个插帧任务根据素材数量、模型复杂度等因素综合计算所需积分，提交时从账户余额扣除。</span>
                </div>
                <div className="help-pricing-card">
                  <strong>余额不足</strong>
                  <span>如果账户积分不足以支付当前任务，系统会提示充值，任务不会进入队列。</span>
                </div>
                <div className="help-pricing-card">
                  <strong>失败不扣费</strong>
                  <span>任务执行失败或中断时，已扣除的积分会自动退还到账户余额。</span>
                </div>
              </div>

              <SectionTitle>注意事项</SectionTitle>
              <ul className="help-list">
                <li>积分仅限当前账户使用，不可转让或提现。</li>
                <li>充值后积分永久有效，不设有效期。</li>
                <li>如对扣费有疑问，可通过消费明细核对每笔记录。</li>
                <li>平台保留根据运营成本调整定价策略的权利，调整前会提前公告。</li>
              </ul>
            </div>
          )}
        </main>
      </div>
    </DashboardShell>
  );
}
