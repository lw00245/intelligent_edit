"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";

type DashboardShellProps = {
  active: "role" | "frame" | "account" | "help";
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  showSearch?: boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  /** 子内容纵向铺满主区域（工作区等全屏操作页） */
  fillHeight?: boolean;
  /** 不渲染顶栏，由子页面自包含标题与操作 */
  contentOnly?: boolean;
  children: ReactNode;
};

const navItems = [
  {
    key: "role",
    href: "/role-list",
    title: "角色训练",
    caption: "训练角色模型",
    icon: "role",
    optional: true,
  },
  {
    key: "frame",
    href: "/frame-list",
    title: "插帧任务",
    caption: "插帧任务列表与结果查看",
    icon: "frame",
    optional: false,
  },
] as const;

function SidebarIcon({ kind }: { kind: "role" | "frame" | "account" | "help" }) {
  if (kind === "role") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.75a4.25 4.25 0 1 0 0 8.5a4.25 4.25 0 0 0 0-8.5ZM5.5 19a6.5 6.5 0 0 1 13 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "frame") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="6" width="16" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 10.5h8M8 13.5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === "help") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="12" y1="17" x2="12.01" y2="17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6.5 19a5.5 5.5 0 0 1 11 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function DashboardShell({
  active,
  title,
  subtitle,
  action,
  showSearch = false,
  searchValue = "",
  onSearchChange,
  fillHeight = false,
  contentOnly = false,
  children,
}: DashboardShellProps) {
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { username?: string }) => {
        if (d.username) setUsername(d.username);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="page-shell dashboard">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">IE</div>
          <div className="sidebar-brand-copy" style={{ textAlign: "center" }}>
            <p className="eyebrow">Intelligent&nbsp;Edit</p>
            <strong className="sidebar-brand-title">智能编辑平台</strong>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`nav-link ${active === item.key ? "active" : ""} ${item.optional && active !== item.key ? "nav-link-optional" : ""}`}
            >
              <span className="nav-link-row">
                <span className="nav-icon" aria-hidden="true">
                  <SidebarIcon kind={item.icon} />
                </span>
                <span>
                  <span className="nav-title">
                    {item.title}
                    {item.optional && (
                      <span className="nav-optional-tag">可选</span>
                    )}
                  </span>
                  <span className="nav-caption">{item.caption}</span>
                </span>
              </span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-utility-nav">
            <Link href="/account" className={`nav-link utility-link ${active === "account" ? "active" : ""}`}>
              <span className="nav-link-row">
                <span className="nav-icon" aria-hidden="true">
                  <SidebarIcon kind="account" />
                </span>
                <span>
                  <span className="nav-title">
                    账户管理
                    {username && <span className="nav-user-tag">{username}</span>}
                  </span>
                  <span className="nav-caption">账号信息与偏好设置</span>
                </span>
              </span>
            </Link>
            <Link href="/help" className={`nav-link utility-link ${active === "help" ? "active" : ""}`}>
              <span className="nav-link-row">
                <span className="nav-icon" aria-hidden="true">
                  <SidebarIcon kind="help" />
                </span>
                <span>
                  <span className="nav-title">帮助中心</span>
                  <span className="nav-caption">使用指南与付费说明</span>
                </span>
              </span>
            </Link>
            <LogoutButton />
          </div>
        </div>
      </aside>

      <main
        className={[
          "workspace",
          fillHeight ? "workspace--fill" : "",
          contentOnly ? "workspace--content-only" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {!contentOnly && (
          <div className="topbar">
            {showSearch ? (
              <div className="searchbar-wrap">
                <span className="searchbar-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
                    <path d="M20 20l-4.2-4.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  className="searchbar"
                  placeholder="搜索任务 / 角色 / 项目"
                  value={searchValue}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                />
              </div>
            ) : (
              <div className="page-heading">
                <h1 className="page-heading-title">{title}</h1>
                {subtitle ? <p className="page-heading-sub">{subtitle}</p> : null}
              </div>
            )}
            {action ?? <div />}
          </div>
        )}

        {fillHeight ? <div className="workspace-fill-main">{children}</div> : children}
      </main>
    </div>
  );
}
