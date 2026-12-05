"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TabelKaryawan from "./TabelKaryawan";
import DivisiPanel from "./DivisiPanel";
import FormKaryawan from "./FormKaryawan";

type Division = {
  id: string; key: string; label: string; base_role: string;
  commission_rate: number; commission_unit: string; is_system: boolean;
};
type Row = {
  id: string; name: string; role: string; label: string; base_role: string;
  commission_rate: number; commission_unit: string;
};

const TABS = [
  { id: "karyawan", label: "Karyawan", icon: "👥" },
  { id: "divisi", label: "Divisi & Komisi", icon: "🏷️" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function KaryawanWorkspace({ rows, divisions }: { rows: Row[]; divisions: Division[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("karyawan");
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem("krw-tab") : null;
    if (saved === "karyawan" || saved === "divisi") setTab(saved);
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem("krw-tab", tab);
  }, [tab]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!addOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAddOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addOpen]);

  const idx = TABS.findIndex((t) => t.id === tab);
  const accent = tab === "karyawan" ? "#6a1b9a" : "#00695c";
  const pill = tab === "karyawan"
    ? "linear-gradient(120deg,#6a1b9a,#4527a0 55%,#283593)"
    : "linear-gradient(120deg,#00695c,#00838f 55%,#1565c0)";

  return (
    <div className="krw-wrap">
      <style>{`
        .krw-wrap { --krw-accent:${accent}; }
        .krw-tabbar { position:sticky; top:0; z-index:40; display:grid; grid-template-columns:1fr 1fr; gap:0; padding:6px; border-radius:14px; background:linear-gradient(120deg,#f3eef9,#eef6f5); border:1px solid #e2dcec; box-shadow:0 6px 20px rgba(36,31,49,.08); position:relative; overflow:hidden; }
        .krw-pill { position:absolute; top:6px; bottom:6px; left:6px; width:calc(50% - 6px); border-radius:10px; background:${pill}; box-shadow:0 6px 18px rgba(36,31,49,.28); transition:transform .28s cubic-bezier(.4,0,.2,1), background .28s; transform:translateX(${idx * 100}%); }
        .krw-tab { position:relative; z-index:1; display:flex; align-items:center; justify-content:center; gap:8px; padding:12px 10px; border:none; background:transparent; cursor:pointer; font-size:0.92rem; font-weight:700; color:#6b6478; border-radius:10px; transition:color .2s; }
        .krw-tab:hover { color:#3a3444; }
        .krw-tab[aria-selected="true"] { color:#fff; }
        .krw-tab:focus-visible { outline:2px solid var(--krw-accent); outline-offset:2px; }
        .krw-tab .krw-ico { font-size:1.05rem; }
        .krw-count { font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:rgba(36,31,49,.12); color:inherit; }
        .krw-tab[aria-selected="true"] .krw-count { background:rgba(255,255,255,.22); }
        .krw-panel { margin-top:16px; border-top:3px solid var(--krw-accent); border-radius:12px; animation:krwIn .22s ease; }
        .krw-panel::-webkit-scrollbar { width:8px; height:8px; }
        .krw-panel::-webkit-scrollbar-track { background:#f1edf6; }
        .krw-panel::-webkit-scrollbar-thumb { background:${accent}88; border-radius:8px; }
        .krw-panel::-webkit-scrollbar-thumb:hover { background:${accent}; }
        .krw-backdrop { position:fixed; inset:0; background:rgba(20,14,28,.55); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; animation:krwFade .15s ease; }
        .krw-modal { background:#fff; border-radius:14px; width:100%; max-width:480px; max-height:92vh; overflow-y:auto; padding:24px; border-top:4px solid #6a1b9a; box-shadow:0 24px 70px rgba(20,14,28,.4); animation:krwPop .18s ease; }
        .krw-modal::-webkit-scrollbar { width:8px; }
        .krw-modal::-webkit-scrollbar-track { background:#f1edf6; }
        .krw-modal::-webkit-scrollbar-thumb { background:#b39ddb; border-radius:8px; }
        .krw-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; color:#fff; font-weight:600; font-size:0.85rem; background:#2e7d32; box-shadow:0 8px 24px rgba(0,0,0,.25); animation:krwSlide .2s ease; }
        @keyframes krwIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
        @keyframes krwFade { from { opacity:0; } to { opacity:1; } }
        @keyframes krwPop { from { opacity:0; transform:translateY(10px) scale(.98); } to { opacity:1; transform:none; } }
        @keyframes krwSlide { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }
        @media (max-width:640px) {
          .krw-tab { font-size:0.8rem; padding:10px 6px; gap:5px; }
          .krw-tab .krw-ico { font-size:0.95rem; }
        }
      `}</style>

      <div className="krw-tabbar" role="tablist" aria-label="Bagian karyawan">
        <div className="krw-pill" aria-hidden="true" />
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className="krw-tab"
            onClick={() => setTab(t.id)}
          >
            <span className="krw-ico">{t.icon}</span>
            <span>{t.label}</span>
            <span className="krw-count">{t.id === "karyawan" ? rows.length : divisions.length}</span>
          </button>
        ))}
      </div>

      <div className="krw-panel" key={tab}>
        {tab === "karyawan" ? (
          <TabelKaryawan rows={rows} divisions={divisions} onAdd={() => setAddOpen(true)} />
        ) : (
          <DivisiPanel divisions={divisions} />
        )}
      </div>

      {addOpen && (
        <div className="krw-backdrop" onClick={() => setAddOpen(false)}>
          <div className="krw-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <h3 style={{ margin: 0, color: "#241f31" }}>Tambah Karyawan</h3>
              <button
                onClick={() => setAddOpen(false)}
                aria-label="Tutup"
                style={{ border: "none", background: "#e5e1ea", color: "#3a3444", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontWeight: 700 }}
              >✕</button>
            </div>
            <FormKaryawan
              divisions={divisions}
              onDone={(name) => {
                setAddOpen(false);
                setToast(`${name} ditambahkan.`);
                router.refresh();
              }}
            />
          </div>
        </div>
      )}

      {toast && <div className="krw-toast">{toast}</div>}
    </div>
  );
}
