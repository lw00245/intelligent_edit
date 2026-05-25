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

export function IconProject({ size = 48 }: { size?: number }) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="fe-icon-svg fe-project-svg">
      <defs>
        <linearGradient id={`fe-solution-shell-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f6f8ff" />
          <stop offset="100%" stopColor="#dfe7ff" />
        </linearGradient>
        <linearGradient id={`fe-solution-panel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6678ee" />
          <stop offset="100%" stopColor="#31489d" />
        </linearGradient>
        <linearGradient id={`fe-solution-node-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8be4c1" />
          <stop offset="100%" stopColor="#1f9d66" />
        </linearGradient>
      </defs>
      <rect x="7" y="8" width="34" height="34" rx="9" fill={`url(#fe-solution-shell-${uid})`} stroke="rgba(63,86,186,0.34)" strokeWidth="1.4" />
      <rect x="12" y="13" width="24" height="22" rx="5" fill={`url(#fe-solution-panel-${uid})`} />
      <path d="M17 20h8M17 25h14M17 30h7" stroke="rgba(255,255,255,0.82)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M31.2 18.2l3.6 3.6l-3.6 3.6" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="14" cy="36" r="4.4" fill={`url(#fe-solution-node-${uid})`} stroke="white" strokeWidth="1.5" />
      <circle cx="34" cy="36" r="4.4" fill={`url(#fe-solution-node-${uid})`} stroke="white" strokeWidth="1.5" />
      <circle cx="24" cy="8.5" r="4.4" fill={`url(#fe-solution-node-${uid})`} stroke="white" strokeWidth="1.5" />
      <path d="M17.8 34.2l4-4.2M30.2 34.2l-4-4.2M24 13v-2.2" stroke="rgba(49,72,157,0.62)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M22 8.5h4M24 6.5v4" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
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

export function IconActionNewFolder() {
  return navIcon(
    <>
      <path d="M3 7.5h6l1.8 2H21v8.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5z" />
      <path d="M14 5v6" />
      <path d="M11 8h6" />
    </>
  );
}

export function IconActionNewProject() {
  return navIcon(
    <>
      <path d="M4 7.5h5.8l1.8 2H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4z" />
      <path d="M16 4v6" />
      <path d="M13 7h6" />
      <path d="M8 14h5" />
      <path d="M8 17h8" />
    </>
  );
}

export function IconActionDelete() {
  return navIcon(
    <>
      <path d="M4 7h16" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M6 7l1 14h10l1-14" />
      <path d="M9 7V4h6v3" />
    </>
  );
}

export function IconActionUploadFolder() {
  return navIcon(
    <>
      <path d="M14 3H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7l-4-4z" />
      <path d="M14 3v4h4" />
      <path d="M12 17V10" />
      <path d="M9 13l3-3 3 3" />
    </>
  );
}

export function IconFile({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="fe-icon-svg">
      <path d="M14 6h14l8 8v28H14z" fill="rgba(71, 85, 105, 0.12)" stroke="rgba(71, 85, 105, 0.42)" strokeWidth="1.5" />
      <path d="M28 6v9h8" fill="none" stroke="rgba(71, 85, 105, 0.42)" strokeWidth="1.5" />
      <path d="M19 24h14M19 30h14M19 36h9" fill="none" stroke="rgba(71, 85, 105, 0.5)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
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
