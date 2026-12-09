"use client";

import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

export type Accent = { acc: string; soft: string; ring: string; grad: string };

export const ACCENTS: Record<"produk" | "bahan" | "kemasan", Accent> = {
  produk:  { acc: "#2e7d32", soft: "#e8f5e9", ring: "rgba(46,125,50,.18)",  grad: "linear-gradient(120deg,#2e7d32,#1b5e20)" },
  bahan:   { acc: "#ef6c00", soft: "#fff3e0", ring: "rgba(239,108,0,.18)",  grad: "linear-gradient(120deg,#ef6c00,#e65100)" },
  kemasan: { acc: "#6a1b9a", soft: "#efe7f7", ring: "rgba(106,27,154,.18)", grad: "linear-gradient(120deg,#6a1b9a,#4527a0)" },
};

export function accVars(a: Accent): CSSProperties {
  return {
    ["--acc" as any]: a.acc, ["--soft" as any]: a.soft,
    ["--ring" as any]: a.ring, ["--grad" as any]: a.grad,
  };
}

export const invCss = `
.inv-card{border-top:3px solid var(--acc);}
.inv-toolbar{display:flex;gap:10px;flex-wrap:wrap;padding:14px 16px;background:linear-gradient(90deg,var(--soft),#fff);border-bottom:1px solid #ece8f3;align-items:center;}
.inv-toolbar input,.inv-toolbar select{padding:8px 10px;border:1px solid #d8d5e0;border-radius:6px;font-size:.85rem;background:#fff;color:#241f31;outline:none;}
.inv-toolbar input:focus,.inv-toolbar select:focus,.inv-modal input:focus,.inv-modal select:focus{border-color:var(--acc)!important;box-shadow:0 0 0 3px var(--ring);}
.inv-toolbar input{flex:1;min-width:150px;}
.inv-add{padding:8px 14px;border:none;border-radius:8px;cursor:pointer;color:#fff;font-weight:800;font-size:.82rem;background:var(--grad);box-shadow:0 6px 16px var(--ring);transition:filter .12s,transform .06s;white-space:nowrap;}
.inv-add:hover{filter:brightness(1.1);} .inv-add:active{transform:scale(.97);}
.inv-count{font-size:.78rem;color:var(--acc);font-weight:700;background:var(--soft);padding:4px 10px;border-radius:999px;align-self:center;}
.inv-scroll{overflow-x:auto;}
.inv-scroll::-webkit-scrollbar{height:8px;} .inv-scroll::-webkit-scrollbar-track{background:#f1edf6;}
.inv-scroll::-webkit-scrollbar-thumb{background:#c9c2d6;border-radius:8px;} .inv-scroll::-webkit-scrollbar-thumb:hover{background:var(--acc);}
.inv-table{width:100%;border-collapse:collapse;font-size:.88rem;}
.inv-table th{text-align:left;padding:10px 16px;font-size:.72rem;letter-spacing:.6px;text-transform:uppercase;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3;}
.inv-table td{padding:12px 16px;border-bottom:1px solid #f2eff7;vertical-align:middle;}
.inv-table tbody tr:hover{background:var(--soft);}
.inv-badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.72rem;font-weight:700;background:var(--soft);color:var(--acc);}
.inv-badge.warn{background:#fff3e0;color:#ef6c00;} .inv-badge.bad{background:#ffebee;color:#c62828;} .inv-badge.ok{background:#e8f5e9;color:#2e7d32;}
.inv-btn{padding:6px 12px;font-size:.78rem;font-weight:600;border:none;border-radius:6px;cursor:pointer;color:#fff;transition:filter .12s,transform .06s;}
.inv-btn:hover{filter:brightness(1.12);} .inv-btn:active{transform:scale(.97);} .inv-btn:disabled{opacity:.55;cursor:not-allowed;}
.inv-btn.edit{background:#555;} .inv-btn.del{background:#c62828;} .inv-btn.save{background:var(--acc);}
.inv-btn.ghost{background:#e5e1ea;color:#3a3444;} .inv-btn.hist{background:var(--soft);color:var(--acc);} .inv-btn.warn{background:#f57c00;}
.inv-backdrop{position:fixed;inset:0;background:rgba(20,14,28,.55);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;}
.inv-modal{background:#fff;border-radius:12px;width:100%;max-width:var(--mw,460px);max-height:90vh;overflow-y:auto;padding:24px;border-top:4px solid var(--acc);box-shadow:0 20px 60px rgba(20,14,28,.35);}
.inv-modal::-webkit-scrollbar{width:8px;} .inv-modal::-webkit-scrollbar-thumb{background:#c9c2d6;border-radius:8px;}
.inv-toast{position:fixed;right:16px;bottom:16px;z-index:10000;padding:12px 18px;border-radius:8px;color:#fff;font-weight:600;font-size:.85rem;box-shadow:0 8px 24px rgba(0,0,0,.25);}
.inv-toast.ok{background:#2e7d32;} .inv-toast.err{background:#c62828;}
.inv-err{margin:14px 0 0;padding:10px 12px;background:#ffebee;color:#c62828;border-radius:6px;font-size:.82rem;font-weight:600;}
.inv-field label{display:block;font-size:.78rem;font-weight:600;color:var(--acc);margin-bottom:4px;}
.inv-field input,.inv-field select{width:100%;padding:9px 10px;border:1px solid #d8d5e0;border-radius:6px;font-size:.9rem;outline:none;box-sizing:border-box;background:#fff;color:#241f31;}
.inv-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.inv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px;}
.inv-stat{background:#fff;border:1px solid #ece8f3;border-left:4px solid var(--acc);border-radius:10px;padding:14px 16px;text-decoration:none;color:inherit;display:block;transition:transform .12s,box-shadow .12s;}
.inv-stat:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(20,14,28,.08);}
.inv-stat .v{font-size:1.25rem;font-weight:800;color:#241f31;} .inv-stat .l{font-size:.75rem;color:#7a7488;font-weight:600;margin-top:2px;}
.inv-stat.warn{border-left-color:#ef6c00;} .inv-stat.bad{border-left-color:#c62828;}
.inv-mcards{display:none;padding:12px;}
.inv-mcard{border:1px solid #ece8f3;border-radius:10px;padding:14px;margin-bottom:10px;background:#fff;}
.inv-tl{display:flex;gap:12px;padding:12px;border:1px solid #f0edf5;border-radius:10px;margin-bottom:10px;background:#fff;transition:box-shadow .12s;}
.inv-tl:hover{box-shadow:0 4px 14px rgba(20,14,28,.08);}
.inv-tl-ic{width:42px;height:42px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0;}
.inv-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:.7rem;font-weight:700;background:#f3f0f7;color:#5a5468;}
@media(max-width:640px){
 .inv-tablewrap{display:none;} .inv-mcards{display:block;}
 .inv-toolbar{padding:10px;} .inv-toolbar input{min-width:100%;}
 .inv-backdrop{padding:0;} .inv-modal{max-width:100%;height:100%;max-height:100vh;border-radius:0;}
 .inv-grid{grid-template-columns:1fr;} .inv-stats{grid-template-columns:1fr 1fr;}
}
`;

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

export function InvEmpty({ icon, text, sub }: { icon: string; text: string; sub?: string }) {
  return (
    <div style={{ textAlign: "center", padding: "36px 16px", color: "#8a8496" }}>
      <div style={{ fontSize: "2.4rem", marginBottom: 8 }}>{icon}</div>
      <div style={{ fontWeight: 600 }}>{text}</div>
      {sub && <div style={{ fontSize: ".8rem", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, href, tone }: {
  label: string; value: string; icon: string; href?: string; tone?: "warn" | "bad";
}) {
  const cls = `inv-stat${tone ? " " + tone : ""}`;
  const inner = (
    <>
      <div style={{ fontSize: "1.1rem" }}>{icon}</div>
      <div className="v">{value}</div>
      <div className="l">{label}</div>
    </>
  );
  return href ? <a href={href} className={cls}>{inner}</a> : <div className={cls}>{inner}</div>;
}
