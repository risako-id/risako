"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

export * from "./inventory-ui-base";

export type InvToastMsg = { msg: string; type: "ok" | "err" } | null;

export function useToast() {
  const [toast, setToast] = useState<InvToastMsg>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  return { toast, show: (msg: string, type: "ok" | "err" = "ok") => setToast({ msg, type }) };
}

export function InvToast({ toast }: { toast: InvToastMsg }) {
  return toast ? <div className={`inv-toast ${toast.type}`}>{toast.msg}</div> : null;
}

export function InvModal({ open, onClose, title, subtitle, children, maxWidth = 460 }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string;
  children: ReactNode; maxWidth?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="inv-backdrop" onClick={onClose}>
      <div className="inv-modal" style={{ ["--mw" as any]: `${maxWidth}px` }}
        onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0 }}>{title}</h3>
            {subtitle && <p style={{ margin: "4px 0 0", fontSize: ".8rem", color: "#7a7488" }}>{subtitle}</p>}
          </div>
          <button type="button" className="inv-btn ghost" onClick={onClose} aria-label="Tutup">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
