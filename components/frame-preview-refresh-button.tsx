"use client";

export function FramePreviewRefreshButton() {
  return (
    <button
      className="secondary-button"
      type="button"
      aria-label="刷新进度"
      onClick={() => {
        window.dispatchEvent(new CustomEvent("frame-preview-refresh"));
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 4v6h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
