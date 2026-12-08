"use client";
import { useRouter } from "next/navigation";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }
function tgl(d: string) { return new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "short" }); }
function addDays(date: string, n: number) { const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function monthShift(date: string, n: number) { const d = new Date(date + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }

type Row = { category: string; amount: number };
type Day = { date: string; in: number; out: number; net: number };
type Tx = { day: string; type: string; category: string; description: string; amount: number };

export default function LaporanPanel(p: {
  from: string; to: string; inRows: Row[]; outRows: Row[];
  totalIn: number; totalOut: number; net: number; margin: number;
  trend: Day[]; recent: Tx[]; valRaw: number; valPkg: number;
  purchaseTotal: number; payrollTotal: number;
}) {
  const router = useRouter();
  function go(from: string, to: string) { router.push(`/laporan?from=${from}&to=${to}`); }
  function thisMonth() { const t = new Date().toISOString().slice(0, 10); go(t.slice(0, 8) + "01", t); }
  function prevMonth() { const f = monthShift(p.from, -1); go(f.slice(0, 8) + "01", addDays(p.from, -1)); }
  function nextMonth() { const f = monthShift(p.from, 1); const t = new Date().toISOString().slice(0, 10); const last = addDays(monthShift(f, 1), -1); go(f.slice(0, 8) + "01", last > t ? t : last); }

  return (
    <div className="lp-wrap">
      <style>{CSS}</style>

      <div className="lp-bar no-print">
        <button className="lp-btn ghost" onClick={prevMonth}>← Bulan lalu</button>
        <input type="date" value={p.from} onChange={(e) => e.target.value && go(e.target.value, p.to)} />
        <span className="lp-sampai">sampai</span>
        <input type="date" value={p.to} onChange={(e) => e.target.value && go(p.from, e.target.value)} />
        <button className="lp-btn ghost" onClick={nextMonth}>Bulan depan →</button>
        <button className="lp-btn ghost" onClick={thisMonth}>Bulan ini</button>
        <button className="lp-btn primary" onClick={() => window.print()}>🖨 Cetak Laporan</button>
      </div>

      <div className="lp-report">
        <div className="lp-head">
          <strong>RISAKO ERP · LAPORAN LABA</strong>
          <span>{tgl(p.from)} – {tgl(p.to)}</span>
        </div>

        <div className="lp-stats">
          <div className="lp-stat in"><small>Pendapatan (kas masuk)</small><strong>{rp(p.totalIn)}</strong></div>
          <div className="lp-stat out"><small>Beban (kas keluar)</small><strong>{rp(p.totalOut)}</strong></div>
          <div className={`lp-stat net ${p.net >= 0 ? "pos" : "neg"}`}><small>Laba bersih kas</small><strong>{rp(p.net)}</strong><span>margin {p.margin.toFixed(1)}%</span></div>
        </div>

        <div className="lp-grid">
          <div className="lp-card">
            <h2 className="lp-h green">💰 Pendapatan per Kategori</h2>
            <table className="lp-table">
              <thead><tr><th>Kategori</th><th>Jumlah</th></tr></thead>
              <tbody>
                {p.inRows.map((r) => <tr key={r.category}><td>{r.category}</td><td className="lp-in">{rp(r.amount)}</td></tr>)}
                {p.inRows.length === 0 && <tr><td colSpan={2} className="lp-empty">Belum ada kas masuk pada periode ini.</td></tr>}
              </tbody>
              <tfoot><tr><td>Total</td><td className="lp-in">{rp(p.totalIn)}</td></tr></tfoot>
            </table>
          </div>

          <div className="lp-card">
            <h2 className="lp-h red">💸 Beban per Kategori</h2>
            <table className="lp-table">
              <thead><tr><th>Kategori</th><th>Jumlah</th></tr></thead>
              <tbody>
                {p.outRows.map((r) => <tr key={r.category}><td>{r.category}</td><td className="lp-out">{rp(r.amount)}</td></tr>)}
                {p.outRows.length === 0 && <tr><td colSpan={2} className="lp-empty">Belum ada kas keluar pada periode ini.</td></tr>}
              </tbody>
              <tfoot><tr><td>Total</td><td className="lp-out">{rp(p.totalOut)}</td></tr></tfoot>
            </table>
          </div>
        </div>

        <div className="lp-grid">
          <div className="lp-card">
            <h2 className="lp-h violet">📦 Nilai Persediaan (bahan & kemasan)</h2>
            <table className="lp-table">
              <tbody>
                <tr><td>Bahan baku (qty × avg_cost)</td><td>{rp(p.valRaw)}</td></tr>
                <tr><td>Kemasan (qty × avg_cost)</td><td>{rp(p.valPkg)}</td></tr>
              </tbody>
              <tfoot><tr><td>Total nilai persediaan</td><td>{rp(p.valRaw + p.valPkg)}</td></tr></tfoot>
            </table>
            <p className="lp-note">Pembelian periode ini: {rp(p.purchaseTotal)} · Gaji dibayar: {rp(p.payrollTotal)} (sudah termasuk di beban kategori payroll).</p>
          </div>

          <div className="lp-card">
            <h2 className="lp-h blue">📈 Arus Harian</h2>
            <div className="lp-scroll" style={{ maxHeight: 260 }}>
              <table className="lp-table">
                <thead><tr><th>Tanggal</th><th>Masuk</th><th>Keluar</th><th>Net</th></tr></thead>
                <tbody>
                  {p.trend.map((d) => (
                    <tr key={d.date}>
                      <td>{tgl(d.date)}</td>
                      <td className="lp-in">{rp(d.in)}</td>
                      <td className="lp-out">{rp(d.out)}</td>
                      <td className={d.net >= 0 ? "lp-in" : "lp-out"}>{rp(d.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="lp-card">
          <h2 className="lp-h">🧾 Transaksi Terbaru</h2>
          <div className="lp-scroll" style={{ maxHeight: 300 }}>
            <table className="lp-table">
              <thead><tr><th>Tanggal</th><th>Arah</th><th>Kategori</th><th>Keterangan</th><th>Jumlah</th></tr></thead>
              <tbody>
                {p.recent.map((t, i) => (
                  <tr key={i}>
                    <td>{tgl(t.day)}</td>
                    <td><span className={`lp-chip ${t.type}`}>{t.type === "in" ? "masuk" : "keluar"}</span></td>
                    <td>{t.category}</td>
                    <td>{t.description}</td>
                    <td className={t.type === "in" ? "lp-in" : "lp-out"}>{rp(t.amount)}</td>
                  </tr>
                ))}
                {p.recent.length === 0 && <tr><td colSpan={5} className="lp-empty">Belum ada transaksi pada periode ini.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

const CSS = `
  .lp-wrap{display:flex;flex-direction:column;gap:14px;color:#241f31;font-family:system-ui,-apple-system,sans-serif}
  .lp-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:10px 12px;position:sticky;top:8px;z-index:20;box-shadow:0 4px 14px rgba(36,31,49,.08)}
  .lp-bar input{padding:8px 10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.86rem;outline:none}
  .lp-bar input:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .lp-sampai{font-size:.8rem;color:#6b6478}
  .lp-btn{padding:8px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.8rem;color:#fff;transition:filter .12s,transform .06s}
  .lp-btn:hover{filter:brightness(1.1)} .lp-btn:active{transform:scale(.97)}
  .lp-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .lp-btn.ghost{background:#e5e1ea;color:#3a3444}
  .lp-report{display:flex;flex-direction:column;gap:14px}
  .lp-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px;border-radius:12px;background:linear-gradient(120deg,#ede7f6,#e8eaf6);border:1px solid #d9cff0;font-size:.9rem}
  .lp-head strong{letter-spacing:.6px}
  .lp-stats{display:grid;grid-template-columns:1fr 1fr 1.3fr;gap:12px}
  .lp-stat{background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:2px}
  .lp-stat small{font-size:.68rem;letter-spacing:.6px;text-transform:uppercase;color:#7a7488;font-weight:700}
  .lp-stat strong{font-size:1.3rem}
  .lp-stat span{font-size:.75rem;color:#6b6478}
  .lp-stat.in strong{color:#2e7d32}
  .lp-stat.out strong{color:#c62828}
  .lp-stat.net.pos{background:linear-gradient(120deg,#e8f5e9,#f1f8e9);border-color:#c8e6c9}
  .lp-stat.net.pos strong{color:#2e7d32}
  .lp-stat.net.neg{background:linear-gradient(120deg,#ffebee,#fce4ec);border-color:#ffcdd2}
  .lp-stat.net.neg strong{color:#c62828}
  .lp-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .lp-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden}
  .lp-h{margin:0;padding:11px 16px;font-size:.95rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .lp-h.green{color:#2e7d32;background:linear-gradient(90deg,#e8f5e9,#fff)}
  .lp-h.red{color:#c62828;background:linear-gradient(90deg,#ffebee,#fff)}
  .lp-h.blue{color:#1565c0;background:linear-gradient(90deg,#e3f2fd,#fff)}
  .lp-h.violet{color:#6a1b9a}
  .lp-table{width:100%;border-collapse:collapse;font-size:.84rem}
  .lp-table th{text-align:left;padding:8px 12px;font-size:.66rem;letter-spacing:.5px;text-transform:uppercase;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3;position:sticky;top:0}
  .lp-table td{padding:8px 12px;border-bottom:1px solid #f2eff7}
  .lp-table tfoot td{font-weight:900;background:#faf8fd}
  .lp-in{color:#2e7d32;font-weight:700}
  .lp-out{color:#c62828;font-weight:700}
  .lp-empty{text-align:center;color:#94a3b8;padding:16px !important}
  .lp-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.7rem;font-weight:800}
  .lp-chip.in{background:#e8f5e9;color:#2e7d32}
  .lp-chip.out{background:#ffebee;color:#c62828}
  .lp-note{margin:0;padding:10px 16px;font-size:.76rem;color:#6b6478;background:#faf8fd;border-top:1px solid #f2eff7}
  .lp-scroll{overflow:auto}
  .lp-scroll::-webkit-scrollbar{width:8px;height:8px}
  .lp-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .lp-scroll::-webkit-scrollbar-thumb{background:#b39ddb;border-radius:8px}
  .lp-scroll::-webkit-scrollbar-thumb:hover{background:#6a1b9a}
  @media (max-width:760px){.lp-stats{grid-template-columns:1fr}.lp-grid{grid-template-columns:1fr}}
  @media print{
    .no-print{display:none !important}
    .lp-wrap{gap:8px}
    .lp-card,.lp-stat{break-inside:avoid;box-shadow:none}
    .lp-scroll{max-height:none !important;overflow:visible}
  }
`;
