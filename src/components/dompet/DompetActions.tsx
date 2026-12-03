"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { editNamaDompet, toggleArsipDompet, hapusDompet, getRiwayatDompet } from "@/app/dompet/actions";

type Account = { id: string; name: string; type: string; is_active: boolean };

const btn = (bg: string): React.CSSProperties => ({
  padding: "4px 8px", fontSize: "0.75rem", background: bg, color: "#fff",
  border: "none", borderRadius: "4px", cursor: "pointer",
});

const overlay: React.CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
  display: "flex", justifyContent: "center", alignItems: "center", zIndex: 9999,
};

const modal: React.CSSProperties = {
  background: "#fff", borderRadius: "8px", padding: "20px",
  width: "100%", maxWidth: "480px", margin: "20px", maxHeight: "80vh", overflowY: "auto",
};

export default function DompetActions({ account }: { account: Account }) {
  const router = useRouter();
  const [mode, setMode] = useState<null | "edit" | "riwayat" | "hapus" | "arsip">(null);
  const [riwayat, setRiwayat] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { setMode(null); setError(null); setRiwayat(null); };

  const openRiwayat = async () => {
    setMode("riwayat"); setLoading(true);
    const res = await getRiwayatDompet(account.id);
    setRiwayat(res.rows || []);
    setError(res.error || null);
    setLoading(false);
  };

  const doHapus = async () => {
    setLoading(true);
    const res = await hapusDompet(account.id);
    setLoading(false);
    if (res.error) { setError(res.error); return; }
    close(); router.refresh();
  };

  const doArsip = async () => {
    setLoading(true);
    await toggleArsipDompet(account.id);
    setLoading(false);
    close(); router.refresh();
  };

  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button type="button" onClick={() => setMode("edit")} style={btn("#1565c0")}>Edit</button>
        <button type="button" onClick={openRiwayat} style={btn("#555")}>Riwayat</button>
        <button type="button" onClick={() => setMode("arsip")} style={btn("#ef6c00")}>
          {account.is_active ? "Arsip" : "Aktifkan"}
        </button>
        <button type="button" onClick={() => setMode("hapus")} style={btn("#c62828")}>Hapus</button>
      </div>

      {mode && (
        <div style={overlay} onClick={close}>
          <div style={modal} onClick={(e) => e.stopPropagation()}>
            {mode === "edit" && (
              <form action={editNamaDompet} onSubmit={() => setMode(null)}>
                <h3 style={{ marginTop: 0 }}>Edit Nama Dompet</h3>
                <input type="hidden" name="id" value={account.id} />
                <input name="name" defaultValue={account.name} required style={{ width: "100%", padding: "10px", marginBottom: "10px" }} />
                <p style={{ fontSize: "0.8rem", color: "#666" }}>Tipe dompet tidak dapat diubah demi keamanan riwayat.</p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={close} style={{ ...btn("#ccc"), color: "#333", flex: 1, padding: "10px" }}>Batal</button>
                  <button type="submit" style={{ ...btn("#2e7d32"), flex: 1, padding: "10px" }}>Simpan</button>
                </div>
              </form>
            )}

            {mode === "riwayat" && (
              <div>
                <h3 style={{ marginTop: 0 }}>Riwayat: {account.name}</h3>
                {loading && <p>Memuat...</p>}
                {!loading && error && <p style={{ color: "#c62828" }}>{error}</p>}
                {!loading && riwayat && riwayat.length === 0 && <p>Belum ada transaksi.</p>}
                {!loading && riwayat && riwayat.length > 0 && (
                  <table style={{ width: "100%", fontSize: "0.8rem", borderCollapse: "collapse" }}>
                    <thead>
                      <tr><th style={{ textAlign: "left" }}>Tanggal</th><th style={{ textAlign: "left" }}>Keterangan</th><th style={{ textAlign: "right" }}>Jumlah</th></tr>
                    </thead>
                    <tbody>
                      {riwayat.map((r, i) => (
                        <tr key={i}>
                          <td>{new Date(r.created_at).toLocaleDateString("id-ID")}</td>
                          <td>{r.description}</td>
                          <td style={{ color: r.type === "in" ? "#2e7d32" : "#c62828", textAlign: "right" }}>
                            {r.type === "in" ? "+" : "-"} {Number(r.amount).toLocaleString("id-ID")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <button type="button" onClick={close} style={{ ...btn("#ccc"), color: "#333", marginTop: 12, width: "100%", padding: "10px" }}>Tutup</button>
              </div>
            )}

            {mode === "arsip" && (
              <div>
                <h3 style={{ marginTop: 0 }}>{account.is_active ? "Arsipkan" : "Aktifkan"} Dompet</h3>
                <p style={{ fontSize: "0.9rem" }}>
                  {account.is_active
                    ? "Dompet akan disembunyikan dari dropdown kasir/keuangan, tapi riwayat tetap tersimpan."
                    : "Dompet akan muncul kembali di dropdown kasir/keuangan."}
                </p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={close} style={{ ...btn("#ccc"), color: "#333", flex: 1, padding: "10px" }}>Batal</button>
                  <button type="button" onClick={doArsip} disabled={loading} style={{ ...btn("#ef6c00"), flex: 1, padding: "10px" }}>
                    {loading ? "Proses..." : "Ya, Lanjutkan"}
                  </button>
                </div>
              </div>
            )}

            {mode === "hapus" && (
              <div>
                <h3 style={{ marginTop: 0 }}>Hapus Dompet</h3>
                <p style={{ fontSize: "0.9rem" }}>
                  Hanya dompet yang belum pernah dipakai yang bisa dihapus permanen. Kalau sudah ada riwayat, gunakan Arsip.
                </p>
                {error && <p style={{ color: "#c62828", fontSize: "0.85rem" }}>{error}</p>}
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={close} style={{ ...btn("#ccc"), color: "#333", flex: 1, padding: "10px" }}>Batal</button>
                  <button type="button" onClick={doHapus} disabled={loading} style={{ ...btn("#c62828"), flex: 1, padding: "10px" }}>
                    {loading ? "Menghapus..." : "Hapus Permanen"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
