"use client";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { simpanDivisi, tambahDivisi, hapusDivisi } from "@/app/karyawan/actions";

type Division = {
  id: string; key: string; label: string; base_role: string;
  commission_rate: number; commission_unit: string; is_system: boolean;
};
type Toast = { msg: string; type: "ok" | "err" } | null;

const ACCESS_LABEL: Record<string, string> = { owner: "Owner", produksi: "Produksi", penjualan: "Penjualan" };

export default function DivisiPanel({ divisions }: { divisions: Division[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState<Division | null>(null);
  const [eLabel, setELabel] = useState("");
  const [eRate, setERate] = useState(0);
  const [eUnit, setEUnit] = useState("pcs");
  const [eBase, setEBase] = useState("produksi");
  const [modalErr, setModalErr] = useState("");
  const [saving, setSaving] = useState(false);

  const [aLabel, setALabel] = useState("");
  const [aBase, setABase] = useState("produksi");
  const [aRate, setARate] = useState(0);
  const [aUnit, setAUnit] = useState("pcs");
  const [addErr, setAddErr] = useState("");
  const [adding, setAdding] = useState(false);

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!edit) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setEdit(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [edit]);

  function openEdit(d: Division) {
    setEdit(d); setELabel(d.label); setERate(Number(d.commission_rate)); setEUnit(d.commission_unit); setEBase(d.base_role); setModalErr("");
  }

  async function saveEdit() {
    if (!edit) return;
    if (!eLabel.trim()) { setModalErr("Label wajib diisi."); return; }
    if (eRate < 0) { setModalErr("Tarif tidak boleh negatif."); return; }
    setSaving(true); setModalErr("");
    const fd = new FormData();
    fd.set("id", edit.id); fd.set("label", eLabel.trim()); fd.set("commission_rate", String(eRate));
    fd.set("commission_unit", eUnit); fd.set("base_role", eBase);
    const res = await simpanDivisi(fd);
    setSaving(false);
    if (res?.error) { setModalErr(res.error); return; }
    setEdit(null); setToast({ msg: "Divisi disimpan.", type: "ok" }); router.refresh();
  }

  async function add() {
    if (!aLabel.trim()) { setAddErr("Label wajib diisi."); return; }
    if (aRate < 0) { setAddErr("Tarif tidak boleh negatif."); return; }
    setAdding(true); setAddErr("");
    const fd = new FormData();
    fd.set("label", aLabel.trim()); fd.set("base_role", aBase); fd.set("commission_rate", String(aRate)); fd.set("commission_unit", aUnit);
    const res = await tambahDivisi(fd);
    setAdding(false);
    if (res?.error) { setAddErr(res.error); return; }
    setALabel(""); setARate(0); setToast({ msg: "Divisi baru ditambahkan.", type: "ok" }); router.refresh();
  }

  async function doDelete(d: Division) {
    setDeletingId(d.id);
    const res = await hapusDivisi(d.id);
    setDeletingId(null); setConfirmId(null);
    if (res?.error) { setToast({ msg: res.error, type: "err" }); return; }
    setToast({ msg: `Divisi ${d.label} dihapus.`, type: "ok" }); router.refresh();
  }

  const input: CSSProperties = { width: "100%", padding: "9px 10px", border: "1px solid #d8d5e0", borderRadius: 6, fontSize: "0.9rem", background: "#fff", color: "#241f31", outline: "none" };
  const label: CSSProperties = { display: "block", fontSize: "0.78rem", fontWeight: 600, color: "#6a1b9a", marginBottom: 4 };

  return (
    <div className="card div-card" style={{ padding: 0, overflow: "hidden", marginTop: 20 }}>
      <style>{`
        .div-card { border-top:3px solid #00695c; }
        .div-head { padding:14px 16px; background:linear-gradient(90deg,#e0f2f1,#e8f5e9); border-bottom:1px solid #dfece9; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
        .div-scroll { overflow-x:auto; }
        .div-scroll::-webkit-scrollbar { height:8px; }
        .div-scroll::-webkit-scrollbar-track { background:#eef9f7; }
        .div-scroll::-webkit-scrollbar-thumb { background:#80cbc4; border-radius:8px; }
        .div-scroll::-webkit-scrollbar-thumb:hover { background:#00695c; }
        .div-table { width:100%; border-collapse:collapse; font-size:0.88rem; }
        .div-table th { text-align:left; padding:10px 16px; font-size:0.72rem; letter-spacing:.6px; text-transform:uppercase; color:#7a7488; background:#fafdfc; border-bottom:1px solid #e3efec; }
        .div-table td { padding:12px 16px; border-bottom:1px solid #eef6f4; }
        .div-table tbody tr:hover { background:#f4fbf9; }
        .div-badge { display:inline-block; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:700; background:#e0f2f1; color:#00695c; }
        .div-badge.sys { background:#ede7f6; color:#4527a0; }
        .div-btn { padding:6px 12px; font-size:0.78rem; font-weight:600; border:none; border-radius:6px; cursor:pointer; color:#fff; transition:filter .12s, transform .06s; }
        .div-btn:hover { filter:brightness(1.12); }
        .div-btn:active { transform:scale(.97); }
        .div-btn:disabled { opacity:.55; cursor:not-allowed; }
        .div-btn.edit { background:#00695c; }
        .div-btn.del { background:#c62828; }
        .div-btn.save { background:#2e7d32; }
        .div-btn.ghost { background:#e5e1ea; color:#3a3444; }
        .div-add { display:flex; gap:10px; flex-wrap:wrap; padding:14px 16px; background:#fafdfc; border-top:1px solid #e3efec; align-items:flex-end; }
        .div-add > div { flex:1; min-width:130px; }
        .div-backdrop { position:fixed; inset:0; background:rgba(20,14,28,.55); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; }
        .div-modal { background:#fff; border-radius:12px; width:100%; max-width:440px; max-height:90vh; overflow-y:auto; padding:24px; border-top:4px solid #00695c; box-shadow:0 20px 60px rgba(20,14,28,.35); }
        .div-modal::-webkit-scrollbar { width:8px; }
        .div-modal::-webkit-scrollbar-thumb { background:#80cbc4; border-radius:8px; }
        .div-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); }
        .div-toast.ok { background:#2e7d32; }
        .div-toast.err { background:#c62828; }
        .div-err { margin:10px 0 0; padding:10px 12px; background:#ffebee; color:#c62828; border-radius:6px; font-size:0.82rem; font-weight:600; }
        @media (max-width:640px){ .div-table th,.div-table td { padding:9px 10px; font-size:0.78rem; } }
      `}</style>

      <div className="div-head">
        <div>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Divisi & Tarif Komisi</h2>
          <p style={{ margin: "2px 0 0", fontSize: "0.78rem", color: "#666" }}>Komisi berlaku untuk semua karyawan pada divisi tersebut.</p>
        </div>
      </div>

      <div className="div-scroll">
        <table className="div-table">
          <thead>
            <tr><th>Divisi</th><th>Profil Akses</th><th>Tarif Komisi</th><th>Jenis</th><th style={{ width: 170 }}>Aksi</th></tr>
          </thead>
          <tbody>
            {divisions.map((d) => (
              <tr key={d.id}>
                <td><strong>{d.label}</strong> <span style={{ color: "#9a94a8", fontSize: "0.75rem" }}>({d.key})</span></td>
                <td>{ACCESS_LABEL[d.base_role] || d.base_role}</td>
                <td>Rp {Number(d.commission_rate).toLocaleString("id-ID")} / {d.commission_unit}</td>
                <td><span className={`div-badge ${d.is_system ? "sys" : ""}`}>{d.is_system ? "Sistem" : "Kustom"}</span></td>
                <td>
                  {confirmId === d.id ? (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span style={{ fontSize: "0.75rem", color: "#c62828", fontWeight: 700 }}>Yakin?</span>
                      <button className="div-btn del" disabled={deletingId === d.id} onClick={() => doDelete(d)}>{deletingId === d.id ? "…" : "Ya"}</button>
                      <button className="div-btn ghost" onClick={() => setConfirmId(null)}>Batal</button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="div-btn edit" onClick={() => openEdit(d)}>Edit</button>
                      {!d.is_system && <button className="div-btn del" onClick={() => setConfirmId(d.id)}>Hapus</button>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="div-add">
        <div><label style={label}>Divisi Baru</label><input style={input} placeholder="Label (ex: Quality Control)" value={aLabel} onChange={(e) => setALabel(e.target.value)} /></div>
        <div><label style={label}>Profil Akses</label>
          <select style={input} value={aBase} onChange={(e) => setABase(e.target.value)}>
            <option value="produksi">Produksi</option><option value="penjualan">Penjualan</option><option value="owner">Owner</option>
          </select>
        </div>
        <div><label style={label}>Tarif (Rp)</label><input style={input} type="number" min={0} value={aRate} onChange={(e) => setARate(Number(e.target.value))} /></div>
        <div><label style={label}>Satuan</label>
          <select style={input} value={aUnit} onChange={(e) => setAUnit(e.target.value)}><option value="pcs">pcs</option><option value="resi">resi</option></select>
        </div>
        <button className="div-btn save" style={{ padding: "10px 16px" }} disabled={adding} onClick={add}>{adding ? "…" : "+ Tambah"}</button>
      </div>
      {addErr && <p className="div-err" style={{ margin: "0 16px 14px" }}>{addErr}</p>}

      {edit && (
        <div className="div-backdrop" onClick={() => setEdit(null)}>
          <div className="div-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 style={{ margin: "0 0 16px" }}>Edit Divisi — {edit.label}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div><label style={label}>Label</label><input style={input} value={eLabel} onChange={(e) => setELabel(e.target.value)} autoFocus /></div>
              <div><label style={label}>Tarif Komisi (Rp)</label><input style={input} type="number" min={0} value={eRate} onChange={(e) => setERate(Number(e.target.value))} /></div>
              <div><label style={label}>Satuan</label>
                <select style={input} value={eUnit} onChange={(e) => setEUnit(e.target.value)}><option value="pcs">pcs</option><option value="resi">resi</option></select>
              </div>
              {!edit.is_system && (
                <div><label style={label}>Profil Akses</label>
                  <select style={input} value={eBase} onChange={(e) => setEBase(e.target.value)}>
                    <option value="produksi">Produksi</option><option value="penjualan">Penjualan</option><option value="owner">Owner</option>
                  </select>
                </div>
              )}
            </div>
            {modalErr && <p className="div-err">{modalErr}</p>}
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              <button className="div-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setEdit(null)}>Batal</button>
              <button className="div-btn save" style={{ flex: 1, padding: 11 }} disabled={saving} onClick={saveEdit}>{saving ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`div-toast ${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}
