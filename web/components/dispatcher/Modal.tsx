"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

export default function Modal({ title, onClose, children, testId }: {
  title: string; onClose: () => void; children: React.ReactNode; testId?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-ds-ink/40 p-[1rem]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        className="w-[26rem] max-w-full rounded-ds-card bg-white shadow-ds-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-ds-divider px-[0.9rem] py-[0.6rem]">
          <h3 className="text-[0.85rem] font-bold text-ds-ink">{title}</h3>
          <button type="button" onClick={onClose} className="text-ds-muted hover:text-ds-ink" aria-label="×">
            <X className="h-[1rem] w-[1rem]" />
          </button>
        </div>
        <div className="px-[0.9rem] py-[0.75rem] text-[0.72rem] text-ds-body">{children}</div>
      </div>
    </div>
  );
}
