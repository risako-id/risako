"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { editKaryawan, hapusKaryawan } from "@/app/karyawan/actions";

type Row = {
  id: string;
  name: string;
  role: string;
  commission_rate: number;
};

type Toast = { msg: string; type: "ok" | "err" } | null;

const ROLE_LABEL: Record<string, string> = {
  produksi: "Produksi",
  penjualan: "Penjualan",
  owner: "Owner",
};

export default function TabelKaryawan({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [sortBy, setSortBy] = useState("name");

  const [editItem, setEditItem] = useState<Row | null>(null);
  const [fName, setFName] = useState("");
  const [fRole, setFRole] = useState("produksi");
  const [fRate, setFRate] = useState(0);
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!editItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editItem]);

  const visible = useMemo(() => {
    let list = rows.filter((r) =>
      r.name.toLowerCase().includes(query.trim().toLowerCase())
    );
    if (roleFilter) list = list.filter((r) => r.role === roleFilter);
    list = [...list];
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "name_desc") list.sort((a, b) => b.name.localeCompare(a.name));
    if (sortBy === "rate_desc") list.sort((a, b) => b.commission_rate - a.commission_rate);
    if (sortBy === "role") list.sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
    return list;
  }, [rows, query, roleFilter, sortBy]);

  function openEdit(r: Row) {
    setEditItem(r);
    setFName(r.name);
    setFRole(r.role);
    setFRate(r.commission_rate);
    setModalError("");
  }

  async function saveEdit() {
    if (!editItem) return;
    if (!fName.trim()) { setModalError("Nama wajib diisi."); return; }
    if (fRate < 0) { setModalError("Tarif komisi tidak boleh negatif."); return; }
    setSaving(true);
    setModalError("");
    const fd = new FormData();
    fd.set("id", editItem.id);
    fd.set("name", fName.trim());
    fd.set("role", fRole);
    fd.set("commission_rate", String(fRate));
    const res = await editKaryawan(fd);
    setSaving(false);
    if (res?.error) { setModalError(res.error); return; }
    setEditItem(null);
    setToast({ msg: `Perubahan pada ${fName.trim()} disimpan.`, type: "ok" });
    router.refresh();
  }

  async function doDelete(r: Row) {
    setDeletingId(r.id);
    const res = await hapusKaryawan(r.id);
    setDeletingId(null);
    setConfirmId(null);
    if (res?.error) { setToast({ msg: res.error, type: "err" }); return; }
    setToast({ msg: `${r.name} dihapus.`, type: "ok" });
    router.refresh();
  }

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "9px 10px", border: "1px solid #d8d5e0",
    borderRadius: 6, fontSize: "0.9rem", background: "#fff", color: "#241f31",
    outline: "none",
  };
  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: "0.78rem", fontWeight: 600,
    color: "#6a1b9a", marginBottom: 4, letterSpacing: 0.3,
  };

  return (
    <div className="card kry-card" style={{ padding: 0, overflow: "hidden" }}>
      <style>{`
        .kry-card { border-top: 3px solid #6a1b9a; }
        .kry-toolbar { display:flex; gap:10px; flex-wrap:wrap; padding:14px 16px; background:linear-gradient(90deg,#f6f2fb,#fdfbff); border-bottom:1px solid #ece8f3; }
        .kry-toolbar input, .kry-toolbar select { padding:8px 10px; border:1px solid #d8d5e0; border-radius:6px; font-size:0.85rem; background:#fff; color:#241f31; outline:none; transition:border-color .15s, box-shadow .15s; }
        .kry-toolbar input:focus, .kry-toolbar select:focus { border-color:#6a1b9a; box-shadow:0 0 0 3px rgba(106,27,154,.15); }
        .kry-toolbar input { flex:1; min-width:160px; }
        .kry-count { align-self:center; font-size:0.78rem; color:#6a1b9a; font-weight:700; background:#efe7f7; padding:4px 10px; border-radius:999px; }
        .kry-scroll { overflow-x:auto; }
        .kry-scroll::-webkit-scrollbar { height:8px; width:8px; }
        .kry-scroll::-webkit-scrollbar-track { background:#f1edf6; }
        .kry-scroll::-webkit-scrollbar-thumb { background:#b39ddb; border-radius:8px; }
        .kry-scroll::-webkit-scrollbar-thumb:hover { background:#6a1b9a; }
        .kry-table { width:100%; border-collapse:collapse; font-size:0.88rem; }
        .kry-table th { text-align:left; padding:10px 16px; font-size:0.72rem; letter-spacing:.6px; text-transform:uppercase; color:#7a7488; background:#faf8fd; border-bottom:1px solid #ece8f3; }
        .kry-table td { padding:12px 16px; border-bottom:1px solid #f2eff7; vertical-align:middle; }
        .kry-table tbody tr { transition:background .12s; }
        .kry-table tbody tr:hover { background:#f8f4fc; }
        .kry-badge { display:inline-block; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:700; }
        .kry-badge.produksi { background:#e8f5e9; color:#2e7d32; }
        .kry-badge.penjualan { background:#e3f2fd; color:#1565c0; }
        .kry-badge.owner { background:#efe7f7; color:#6a1b9a; }
        .kry-btn { padding:6px 12px; font-size:0.78rem; font-weight:600; border:none; border-radius:6px; cursor:pointer; color:#fff; transition:filter .12s, transform .06s; }
        .kry-btn:hover { filter:brightness(1.12); }
        .kry-btn:active { transform:scale(.97); }
        .kry-btn:disabled { opacity:.55; cursor:not-allowed; }
        .kry-btn.edit { background:#555; }
        .kry-btn.del { background:#c62828; }
        .kry-btn.save { background:#2e7d32; }
        .kry-btn.ghost { background:#e5e1ea; color:#3a3444; }
        .kry-backdrop { position:fixed; inset:0; background:rgba(20,14,28,.55); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; animation:kryFade .15s ease; }
        .kry-modal { background:#fff; border-radius:12px; width:100%; max-width:440px; max-height:90vh; overflow-y:auto; padding:24px; box-shadow:0 20px 60px rgba(20,14,28,.35); animation:kryPop .18s ease; border-top:4px solid #6a1b9a; }
        .kry-modal::-webkit-scrollbar { width:8px; }
        .kry-modal::-webkit-scrollbar-track { background:#f1edf6; }
        .kry-modal::-webkit-scrollbar-thumb { background:#b39ddb; border-radius:8px; }
        .kry-modal input:focus, .kry-modal select:focus { border-color:#6a1b9a !important; box-shadow:0 0 0 3px rgba(106,27,154,.15); }
        .kry-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); animation:krySlide .2s ease; max-width:min(90vw,380px); }
        .kry-toast.ok { background:#2e7d32; }
        .kry-toast.err { background:#c62828; }
        @keyframes kryFade { from { opacity:0; } to { opacity:1; } }
        @keyframes kryPop { from { opacity:0; transform:translateY(10px) scale(.98); } to { opacity:1; transform:none; } }
        @keyframes krySlide { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }
        @media (max-width:640px) {
          .kry-table th, .kry-table td { padding:9px 10px; font-size:0.78rem; }
          .kry-toolbar { padding:10px; }
        }
      `}</style>

      <div className="kry-toolbar">
        <input
          placeholder="Cari nama karyawan…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Cari karyawan"
        />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter divisi">
          <option value="">Semua divisi</option>
          <option value="produksi">Produksi</option>
          <option value="penjualan">Penjualan</option>
          <option value="owner">Owner</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan">
          <option value="name">Nama A–Z</option>
          <option value="name_desc">Nama Z–A</option>
          <option value="rate_desc">Komisi tertinggi</option>
          <option value="role">Divisi</option>
        </select>
        <span className="kry-count">{visible.length} / {rows.length}</span>
      </div>

      <div className="kry-scroll">
        <table className="kry-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Divisi</th>
              <th>Tarif Komisi</th>
              <th style={{ width: 190 }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.name}</strong></td>
                <td><span className={`kry-badge ${r.role}`}>{ROLE_LABEL[r.role] || r.role}</span></td>
                <td>Rp {r.commission_rate.toLocaleString("id-ID")} / {r.role === "produksi" ? "pcs" : "resi"}</td>
                <td>
                  {confirmId === r.id ? (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span style={{ fontSize: "0.75rem", color: "#c62828", fontWeight: 700 }}>Yakin?</span>
                      <button className="kry-btn del" disabled={deletingId === r.id} onClick={() => doDelete(r)}>
                        {deletingId === r.id ? "…" : "Ya"}
                      </button>
                      <button className="kry-btn ghost" onClick={() => setConfirmId(null)}>Batal</button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="kry-btn edit" onClick={() => openEdit(r)}>Edit</button>
                      <button className="kry-btn del" onClick={() => setConfirmId(r.id)}>Hapus</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: 28, color: "#8a8496" }}>
                  {rows.length === 0 ? "Belum ada data karyawan." : "Tidak ada karyawan yang cocok dengan filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editItem && (
        <div className="kry-backdrop" onClick={() => setEditItem(null)}>
          <div className="kry-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 style={{ margin: "0 0 4px", color: "#241f31" }}>Edit Karyawan</h3>
            <p style={{ margin: "0 0 18px", fontSize: "0.8rem", color: "#7a7488" }}>
              Username & akun login tidak dapat diubah di sini.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={labelStyle}>Nama Lengkap</label>
                <input style={inputStyle} value={fName} onChange={(e) => setFName(e.target.value)} autoFocus />
              </div>
              <div>
                <label style={labelStyle}>Divisi</label>
                <select style={inputStyle} value={fRole} onChange={(e) => setFRole(e.target.value)}>
                  <option value="produksi">Produksi (Dapur)</option>
                  <option value="penjualan">Penjualan (Packing/CS)</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Tarif Komisi (Rp per {fRole === "produksi" ? "pcs" : "resi"})</label>
                <input style={inputStyle} type="number" min={0} step={100} value={fRate} onChange={(e) => setFRate(Number(e.target.value))} />
              </div>
            </div>

            {modalError && (
              <p style={{ margin: "14px 0 0", padding: "10px 12px", background: "#ffebee", color: "#c62828", borderRadius: 6, fontSize: "0.82rem", fontWeight: 600 }}>
                {modalError}
              </p>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
              <button className="kry-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setEditItem(null)}>Batal</button>
              <button className="kry-btn save" style={{ flex: 1, padding: 11 }} disabled={saving} onClick={saveEdit}>
                {saving ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`kry-toast ${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}
