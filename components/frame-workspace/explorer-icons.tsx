"use client";

import { useId, type ReactNode } from "react";

/** 与全站主色（--primary）一致的资源管理器图标 */

export function IconFolder({ size = 48 }: { size?: number }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="fe-icon-svg">
      <defs>
        <linearGradient id={`fe-folder-top-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#8fa8ef" />
          <stop offset="100%" stopColor="#5a76d4" />
        </linearGradient>
        <linearGradient id={`fe-folder-body-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#b8c9f5" />
          <stop offset="100%" stopColor="#7b94de" />
        </linearGradient>
      </defs>
      <path
        d="M9 14h13.5l3.5 3.5H39a2.5 2.5 0 0 1 2.5 2.5v19a2.5 2.5 0 0 1-2.5 2.5H11a2.5 2.5 0 0 1-2.5-2.5V14z"
        fill={`url(#fe-folder-top-${uid})`}
        opacity="0.95"
      />
      <path
        d="M9 18.5h32v18.5a2.5 2.5 0 0 1-2.5 2.5H11a2.5 2.5 0 0 1-2.5-2.5V18.5z"
        fill={`url(#fe-folder-body-${uid})`}
      />
    </svg>
  );
}

export function IconZip({ size = 48 }: { size?: number }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="fe-icon-svg">
      <defs>
        <linearGradient id={`fe-zip-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6b7cb8" />
          <stop offset="100%" stopColor="#4a5f9e" />
        </linearGradient>
      </defs>
      <rect x="11" y="7" width="26" height="34" rx="4" fill={`url(#fe-zip-bg-${uid})`} />
      <path d="M23 12v4M23 20v4M23 28v4" stroke="rgba(255,255,255,0.9)" strokeWidth="2" strokeLinecap="round" />
      <path d="M15 35h18" stroke="rgba(255,255,255,0.55)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconChevron({ open }: { open?: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="fe-chevron"
      style={{ transform: open ? "rotate(90deg)" : "none" }}
    >
      <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function navIcon(children: ReactNode) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export function IconNavBack() {
  return navIcon(<path d="M15 6l-6 6 6 6" />);
}

export function IconNavForward() {
  return navIcon(<path d="M9 6l6 6-6 6" />);
}

export function IconNavUp() {
  return navIcon(<path d="M12 19V5M5 12l7-7 7 7" />);
}

export function IconNavRefresh() {
  return navIcon(
    <>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </>
  );
}

export function IconViewGrid() {
  return navIcon(
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  );
}

export function IconViewList() {
  return navIcon(
    <>
      <path d="M8 6h13" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M3 6h.01" />
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
    </>
  );
}

export function IconFolderSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="fe-tree-folder-svg">
      <path
        d="M1.5 4h4.2L6.8 5.5H12.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1V4z"
        fill="rgba(63, 86, 186, 0.22)"
        stroke="var(--primary)"
        strokeWidth="0.8"
      />
    </svg>
  );
}
