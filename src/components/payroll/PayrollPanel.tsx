"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Pool } from "@/app/payroll/page";

function jam(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
function rp(n: number) {
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}
function shiftDate(date: string, delta: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export default function PayrollPanel({ date, pools, total }: { date: string; pools: Pool[]; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(pools[0]?.base_role ?? null);

  function go(d: string) { router.push(`/payroll?date=${d}`); }

  return (
    <div className="py-wrap">
      <style>{CSS}</style>

      <div className="py-bar">
        <button className="py-btn ghost" onClick={() => go(shiftDate(date, -1))}>← Kemarin</button>
        <input type="date" value={date} onChange={(e) => e.target.value && go(e.target.value)} />
        <button className="py-btn ghost" onClick={() => go(shiftDate(date, 1))}>Besok →</button>
        <button className="py-btn ghost" onClick={() => go(new Date().toISOString().slice(0, 10))}>Hari ini</button>
        <button className="py-btn primary" onClick={() => window.print()}>🖨 Cetak</button>
      </div>

      <div className="py-total">
        <span>Total upah borongan tanggal {new Date(date + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</span>
        <strong>{rp(total)}</strong>
      </div>

      {pools.length === 0 && <div className="py-card py-empty">Belum ada divisi dengan tarif komisi. Atur di Karyawan → Divisi & Komisi.</div>}

      {pools.map((p) => (
        <div key={p.base_role} className="py-card">
          <button className="py-head" onClick={() => setOpen(open === p.base_role ? null : p.base_role)}>
            <span className="py-title">{p.base_role === "produksi" ? "🍳" : "📦"} {p.label}</span>
            <span className="py-meta">
              {p.output} {p.unit} × {rp(p.rate)} = <strong>{rp(p.pool)}</strong> · {p.headcount} orang · <strong>{rp(p.per)}/orang</strong>
            </span>
            <span className="py-chev">{open === p.base_role ? "▼" : "▶"}</span>
          </button>

          {p.note && <p className="py-note">{p.note}</p>}

          {open === p.base_role && (
            <div className="py-body">
              {p.headcount === 0 ? (
                <p className="py-empty">Tidak ada karyawan divisi ini yang absen hari itu. Pool tidak dibagikan.</p>
              ) : (
                <table className="py-table">
                  <thead><tr><th>Karyawan</th><th>Masuk</th><th>Pulang</th><th>Bagian</th></tr></thead>
                  <tbody>
                    {p.members.map((m) => (
                      <tr key={m.employee_id}>
                        <td><strong>{m.name}</strong></td>
                        <td>{jam(m.clock_in)}</td>
                        <td>{jam(m.clock_out)}</td>
                        <td className="py-share">{rp(p.per)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const CSS = `
  .py-wrap{display:flex;flex-direction:column;gap:14px;color:#241f31;font-family:system-ui,-apple-system,sans-serif}
  .py-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:10px 12px;position:sticky;top:8px;z-index:20;box-shadow:0 4px 14px rgba(36,31,49,.08)}
  .py-bar input{padding:8px 10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.88rem;outline:none}
  .py-bar input:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .py-btn{padding:8px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.82rem;color:#fff;transition:filter .12s,transform .06s}
  .py-btn:hover{filter:brightness(1.1)} .py-btn:active{transform:scale(.97)}
  .py-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .py-btn.ghost{background:#e5e1ea;color:#3a3444}
  .py-total{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 18px;border-radius:12px;background:linear-gradient(120deg,#ede7f6,#e8eaf6);border:1px solid #d9cff0;font-size:.9rem}
  .py-total strong{font-size:1.3rem;color:#4527a0}
  .py-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden}
  .py-head{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 16px;background:linear-gradient(90deg,#f6f2fb,#fff);border:none;cursor:pointer;text-align:left}
  .py-title{font-weight:800;font-size:1rem}
  .py-meta{font-size:.83rem;color:#6b6478}
  .py-meta strong{color:#241f31}
  .py-chev{color:#6a1b9a;font-size:.8rem}
  .py-note{margin:0;padding:10px 16px;background:#fff8e1;color:#8d6e63;font-size:.8rem;border-top:1px solid #f3e3d3}
  .py-body{padding:12px 16px;overflow-x:auto}
  .py-table{width:100%;border-collapse:collapse;font-size:.86rem}
  .py-table th{text-align:left;padding:8px 10px;font-size:.7rem;letter-spacing:.5px;text-transform:uppercase;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3}
  .py-table td{padding:9px 10px;border-bottom:1px solid #f2eff7}
  .py-share{font-weight:800;color:#2e7d32}
  .py-empty{padding:18px;text-align:center;color:#94a3b8;font-size:.85rem}
  @media print{.py-bar{display:none}.py-card{break-inside:avoid}}
`;
