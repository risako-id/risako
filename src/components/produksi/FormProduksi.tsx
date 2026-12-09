"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Sku = { id: string; name: string; sku_code: string };
type Karyawan = { id: string; name: string; role?: string };
type Emp = { id: string; name: string; role: string } | null;

export default function FormProduksi({
  action,
  skus,
  karyawan,
  currentEmployee,
}: {
  action: (fd: FormData) => Promise<void>;
  skus: Sku[];
  karyawan: Karyawan[];
  currentEmployee: Emp;
}) {
  const router = useRouter();
  const isOwner = currentEmployee?.role === "owner";
  const workerOptions = karyawan.filter((k) => (k.role ? k.role !== "owner" : true));

  const [checked, setChecked] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  function toggle(id: string) {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr("");
    setOk("");

    const form = e.currentTarget;
    const fd = new FormData(form);

    if (isOwner) {
      if (checked.length === 0) {
        setErr("Pilih minimal satu pekerja produksi.");
        return;
      }
      checked.forEach((id) => fd.append("worker_ids", id));
    }

    setBusy(true);
    try {
      await action(fd);
      setOk(
        isOwner
          ? `Produksi tercatat untuk ${checked.length} pekerja.`
          : "Produksi tercatat untuk pekerja shift berjalan."
      );
      setChecked([]);
      form.reset();
      router.refresh();
    } catch (e: any) {
      setErr(e?.message || "Gagal mencatat produksi. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card" style={{ borderTop: "3px solid #6a1b9a" }}>
      <style>{CSS}</style>
      <h2 style={{ marginTop: 0 }}>Lapor Produksi</h2>
      <p style={{ fontSize: ".8rem", color: "#7a7488", marginTop: -8 }}>
        {isOwner
          ? "Mode backup owner: pilih siapa saja yang mengerjakan produksi ini (boleh lebih dari satu)."
          : "Pekerja dihitung otomatis dari absen shift yang sedang berjalan hari ini."}
      </p>

      <div className="prd-grid">
        <div className="prd-field">
          <label>Produk *</label>
          <select name="sku_id" required defaultValue="">
            <option value="" disabled>Pilih produk…</option>
            {skus.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.sku_code})</option>
            ))}
          </select>
        </div>
        <div className="prd-field">
          <label>Jumlah Produksi (pcs) *</label>
          <input name="qty_produced" type="number" min={1} required placeholder="ex: 20" />
        </div>
        <div className="prd-field prd-wide">
          <label>Catatan</label>
          <input name="note" placeholder="opsional" />
        </div>
      </div>

      {isOwner ? (
        <div className="prd-workers">
          <div className="prd-workers-title">Pekerja produksi *</div>
          <div className="prd-chips">
            {workerOptions.map((k) => (
              <label key={k.id} className={`prd-chip ${checked.includes(k.id) ? "on" : ""}`}>
                <input
                  type="checkbox"
                  checked={checked.includes(k.id)}
                  onChange={() => toggle(k.id)}
                />
                {k.name}
              </label>
            ))}
            {workerOptions.length === 0 && (
              <span style={{ fontSize: ".8rem", color: "#c62828" }}>
                Belum ada karyawan divisi produksi. Daftarkan dulu di menu Karyawan.
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="prd-info">
          ℹ️ Kamu tercatat sebagai <strong>submitter</strong>. Kredit produksi & upah dibagi ke semua
          pekerja yang absen pada shift yang memuat waktu lapor ini.
        </div>
      )}

      {err && <p className="prd-err">{err}</p>}
      {ok && <p className="prd-ok">{ok}</p>}

      <div style={{ marginTop: 16 }}>
        <button type="submit" className="prd-submit" disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan Laporan Produksi"}
        </button>
      </div>
    </form>
  );
}

const CSS = `
.prd-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.prd-wide{grid-column:1/-1;}
.prd-field label{display:block;font-size:.78rem;font-weight:600;color:#6a1b9a;margin-bottom:4px;}
.prd-field input,.prd-field select{width:100%;padding:9px 10px;border:1px solid #d8d5e0;border-radius:6px;font-size:.9rem;outline:none;box-sizing:border-box;background:#fff;color:#241f31;}
.prd-field input:focus,.prd-field select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15);}
.prd-workers{margin-top:14px;padding:12px;background:#faf8fd;border:1px solid #ece8f3;border-radius:8px;}
.prd-workers-title{font-size:.78rem;font-weight:700;color:#6a1b9a;margin-bottom:8px;}
.prd-chips{display:flex;flex-wrap:wrap;gap:8px;}
.prd-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid #d8d5e0;border-radius:999px;font-size:.82rem;cursor:pointer;background:#fff;transition:all .15s;}
.prd-chip input{accent-color:#6a1b9a;margin:0;}
.prd-chip.on{background:#6a1b9a;color:#fff;border-color:#6a1b9a;}
.prd-chip.on input{accent-color:#fff;}
.prd-info{margin-top:14px;padding:10px 12px;background:#efe7f7;border-radius:8px;font-size:.8rem;color:#4a2a6a;}
.prd-err{margin:12px 0 0;padding:10px 12px;background:#ffebee;color:#c62828;border-radius:6px;font-size:.82rem;font-weight:600;}
.prd-ok{margin:12px 0 0;padding:10px 12px;background:#e8f5e9;color:#2e7d32;border-radius:6px;font-size:.82rem;font-weight:600;}
.prd-submit{padding:11px 22px;border:none;border-radius:8px;cursor:pointer;color:#fff;font-weight:800;font-size:.88rem;background:linear-gradient(120deg,#6a1b9a,#4527a0);box-shadow:0 6px 16px rgba(106,27,154,.3);transition:filter .12s,transform .06s;}
.prd-submit:hover{filter:brightness(1.1);} .prd-submit:active{transform:scale(.97);} .prd-submit:disabled{opacity:.55;cursor:not-allowed;}
@media(max-width:640px){.prd-grid{grid-template-columns:1fr;}}
`;
