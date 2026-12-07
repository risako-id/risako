"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { bayarGaji } from "@/app/payroll/actions";
import type { DayItem, PayrollRow, PaymentRow, Wallet } from "@/lib/payroll";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }
function tgl(d: string) { return new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }); }
function jam(iso: string) { return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
function shift(d: string, n: number) { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

type Slip = { name: string; division: string; period_start: string; period_end: string; items: DayItem[]; total: number; paid?: { at: string; wallet: string } };

export default function PayrollPanel({ end, rows, history, wallets }: { end: string; rows: PayrollRow[]; history: PaymentRow[]; wallets: Wallet[] }) {
  const router = useRouter();
  const [payRow, setPayRow] = useState<PayrollRow | null>(null);
  const [walletId, setWalletId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [detail, setDetail] = useState<PayrollRow | null>(null);
  const [slip, setSlip] = useState<Slip | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function go(d: string) { router.push(`/payroll?end=${d}`); }
  function flash(t: string) { setToast(t); setTimeout(() => setToast(null), 3200); }

  async function doPay() {
    if (!payRow || !walletId) { setMsg("Pilih dompet dulu."); return; }
    setBusy(true); setMsg("");
    const res = await bayarGaji(payRow.employee_id, walletId, end, note.trim());
    setBusy(false);
    if (!res.ok) { setMsg(res.message || "Gagal."); return; }
    setPayRow(null); setNote(""); setWalletId("");
    flash(res.message || "Gaji dibayar.");
    router.refresh();
  }

  function slipFromRow(r: PayrollRow): Slip {
    return { name: r.name, division: r.division, period_start: r.period_start, period_end: end, items: r.items, total: r.amount };
  }
  function slipFromPay(p: PaymentRow): Slip {
    return { name: p.employee_name, division: p.items[0]?.division || "-", period_start: p.period_start, period_end: p.period_end, items: p.items, total: p.amount, paid: { at: p.paid_at, wallet: p.wallet_name } };
  }

  const totalUnpaid = rows.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="py-wrap">
      <style>{CSS}</style>

      <div className="py-bar">
        <span className="py-bar-label">Hitung sampai</span>
        <button className="py-btn ghost" onClick={() => go(shift(end, -1))}>←</button>
        <input type="date" value={end} onChange={(e) => e.target.value && go(e.target.value)} />
        <button className="py-btn ghost" onClick={() => go(shift(end, 1))}>→</button>
        <button className="py-btn ghost" onClick={() => go(new Date().toISOString().slice(0, 10))}>Hari ini</button>
      </div>

      <div className="py-total">
        <span>Total terhutang ke karyawan ({rows.length} orang)</span>
        <strong>{rp(totalUnpaid)}</strong>
      </div>

      <div className="py-card">
        <h2 className="py-h">🧾 Upah Terhutang per Karyawan</h2>
        <div className="py-scroll">
          <table className="py-table">
            <thead><tr><th>Karyawan</th><th>Divisi</th><th>Hari</th><th>Terhutang</th><th style={{ width: 210 }}>Aksi</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee_id}>
                  <td><strong>{r.name}</strong></td>
                  <td>{r.division}</td>
                  <td>{r.days}</td>
                  <td className="py-amt">{rp(r.amount)}</td>
                  <td>
                    <div className="py-acts">
                      <button className="py-btn primary" onClick={() => { setPayRow(r); setMsg(""); setWalletId(wallets[0]?.id ?? ""); }}>💸 Bayar</button>
                      <button className="py-btn ghost" onClick={() => setDetail(r)}>🔍 Rincian</button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="py-empty">Belum ada upah terhutang. Semua sudah dibayar atau belum ada output tervalidasi.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="py-card">
        <h2 className="py-h blue">📚 Riwayat Pembayaran Gaji</h2>
        <div className="py-scroll">
          <table className="py-table">
            <thead><tr><th>Dibayar</th><th>Karyawan</th><th>Periode</th><th>Hari</th><th>Jumlah</th><th>Dompet</th><th style={{ width: 90 }}>Slip</th></tr></thead>
            <tbody>
              {history.map((p) => (
                <tr key={p.id}>
                  <td>{jam(p.paid_at)}</td>
                  <td><strong>{p.employee_name}</strong></td>
                  <td>{tgl(p.period_start)} – {tgl(p.period_end)}</td>
                  <td>{p.days_count}</td>
                  <td className="py-amt">{rp(p.amount)}</td>
                  <td>{p.wallet_name}</td>
                  <td><button className="py-btn ghost" onClick={() => setSlip(slipFromPay(p))}>🖨 Cetak</button></td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={7} className="py-empty">Belum ada pembayaran gaji.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {payRow && (
        <div className="py-backdrop" onClick={() => setPayRow(null)}>
          <div className="py-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Bayar Gaji — {payRow.name}</h3>
            <p className="py-modal-sub">{payRow.days} hari kerja · {tgl(payRow.period_start)} – {tgl(end)}</p>
            <div className="py-modal-amt">{rp(payRow.amount)}</div>
            <label className="py-label">Sumber dompet</label>
            <select value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              <option value="">-- Pilih dompet --</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name} (saldo {rp(w.balance)})</option>)}
            </select>
            <label className="py-label">Catatan (opsional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. gaji minggu ke-2" />
            {msg && <p className="py-err">{msg}</p>}
            <div className="py-modal-btns">
              <button className="py-btn ghost" onClick={() => setPayRow(null)}>Batal</button>
              <button className="py-btn primary" disabled={busy || !walletId} onClick={doPay}>{busy ? "Memproses…" : "💸 Konfirmasi Bayar"}</button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="py-backdrop" onClick={() => setDetail(null)}>
          <div className="py-modal wide" onClick={(e) => e.stopPropagation()}>
            <h3>Rincian Upah — {detail.name}</h3>
            <p className="py-modal-sub">{detail.division} · {detail.days} hari · {tgl(detail.period_start)} – {tgl(end)}</p>
            <div className="py-scroll" style={{ maxHeight: 320 }}>
              <table className="py-table">
                <thead><tr><th>Tanggal</th><th>Output</th><th>Pool</th><th>Org</th><th>Bagian</th></tr></thead>
                <tbody>
                  {detail.items.map((it, i) => (
                    <tr key={i}><td>{tgl(it.date)}</td><td>{it.output}</td><td>{rp(it.pool)}</td><td>{it.headcount}</td><td className="py-amt">{rp(it.share)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="py-modal-total">Total: <strong>{rp(detail.amount)}</strong></div>
            <div className="py-modal-btns">
              <button className="py-btn ghost" onClick={() => setDetail(null)}>Tutup</button>
              <button className="py-btn ghost" onClick={() => { setSlip(slipFromRow(detail)); setDetail(null); }}>🖨 Cetak Slip</button>
              <button className="py-btn primary" onClick={() => { setPayRow(detail); setDetail(null); setWalletId(wallets[0]?.id ?? ""); }}>💸 Bayar</button>
            </div>
          </div>
        </div>
      )}

      {slip && (
        <div className="py-backdrop" onClick={() => setSlip(null)}>
          <div className="py-modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="slip">
              <div className="slip-head">
                <strong>RISAKO ERP</strong>
                <span>SLIP GAJI BORONGAN</span>
              </div>
              <div className="slip-meta">
                <div><small>Karyawan</small><strong>{slip.name}</strong></div>
                <div><small>Divisi</small><strong>{slip.division}</strong></div>
                <div><small>Periode</small><strong>{tgl(slip.period_start)} – {tgl(slip.period_end)}</strong></div>
                {slip.paid && <div><small>Dibayar</small><strong>{jam(slip.paid.at)} · {slip.paid.wallet}</strong></div>}
              </div>
              <table className="slip-table">
                <thead><tr><th>Tanggal</th><th>Output</th><th>Pool divisi</th><th>Org</th><th>Bagian</th></tr></thead>
                <tbody>
                  {slip.items.map((it, i) => (
                    <tr key={i}><td>{tgl(it.date)}</td><td>{it.output}</td><td>{rp(it.pool)}</td><td>{it.headcount}</td><td>{rp(it.share)}</td></tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={4}>TOTAL DITERIMA</td><td>{rp(slip.total)}</td></tr></tfoot>
              </table>
              <div className="slip-foot">
                <span>Penerima,<br /><br /><br />{slip.name}</span>
                <span>Owner,<br /><br /><br />____________</span>
              </div>
            </div>
            <div className="py-modal-btns no-print">
              <button className="py-btn ghost" onClick={() => setSlip(null)}>Tutup</button>
              <button className="py-btn primary" onClick={() => window.print()}>🖨 Cetak Slip</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="py-toast">{toast}</div>}
    </div>
  );
}

const CSS = `
  .py-wrap{display:flex;flex-direction:column;gap:14px;color:#241f31;font-family:system-ui,-apple-system,sans-serif}
  .py-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:10px 12px;position:sticky;top:8px;z-index:20;box-shadow:0 4px 14px rgba(36,31,49,.08)}
  .py-bar-label{font-size:.8rem;font-weight:700;color:#6b6478}
  .py-bar input{padding:8px 10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.88rem;outline:none}
  .py-bar input:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .py-btn{padding:8px 14px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.8rem;color:#fff;transition:filter .12s,transform .06s}
  .py-btn:hover{filter:brightness(1.1)} .py-btn:active{transform:scale(.97)} .py-btn:disabled{opacity:.55;cursor:not-allowed}
  .py-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .py-btn.ghost{background:#e5e1ea;color:#3a3444}
  .py-total{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 18px;border-radius:12px;background:linear-gradient(120deg,#ede7f6,#e8eaf6);border:1px solid #d9cff0;font-size:.9rem}
  .py-total strong{font-size:1.3rem;color:#4527a0}
  .py-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden}
  .py-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .py-h.blue{color:#1565c0;background:linear-gradient(90deg,#e3f2fd,#fff)}
  .py-scroll{overflow:auto;max-height:420px}
  .py-scroll::-webkit-scrollbar{width:8px;height:8px}
  .py-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .py-scroll::-webkit-scrollbar-thumb{background:#b39ddb;border-radius:8px}
  .py-table{width:100%;border-collapse:collapse;font-size:.85rem}
  .py-table th{text-align:left;padding:9px 12px;font-size:.68rem;letter-spacing:.5px;text-transform:uppercase;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3;position:sticky;top:0}
  .py-table td{padding:9px 12px;border-bottom:1px solid #f2eff7}
  .py-amt{font-weight:800;color:#2e7d32}
  .py-acts{display:flex;gap:6px;flex-wrap:wrap}
  .py-empty{text-align:center;color:#94a3b8;padding:18px !important}
  .py-backdrop{position:fixed;inset:0;background:rgba(24,17,38,.55);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}
  .py-modal{background:#fff;border-radius:14px;border-top:4px solid #6a1b9a;width:100%;max-width:420px;max-height:92vh;overflow-y:auto;padding:22px}
  .py-modal.wide{max-width:640px}
  .py-modal h3{margin:0 0 4px}
  .py-modal-sub{margin:0 0 12px;color:#6b6478;font-size:.82rem}
  .py-modal-amt{font-size:1.6rem;font-weight:900;color:#4527a0;margin-bottom:14px}
  .py-label{display:block;font-size:.75rem;font-weight:700;color:#6a1b9a;margin:10px 0 4px}
  .py-modal select,.py-modal input{width:100%;padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.88rem;outline:none}
  .py-modal select:focus,.py-modal input:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .py-err{background:#ffebee;color:#c62828;padding:10px;border-radius:8px;font-size:.82rem;font-weight:600;margin:12px 0 0}
  .py-modal-btns{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
  .py-modal-total{margin-top:12px;font-size:.95rem}
  .py-modal-total strong{color:#2e7d32;font-size:1.1rem}
  .py-toast{position:fixed;right:16px;bottom:16px;background:#2e7d32;color:#fff;font-weight:700;padding:12px 18px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:10000}
  .slip{border:1px solid #d8d5e0;border-radius:10px;padding:18px;background:#fff}
  .slip-head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #241f31;padding-bottom:8px;margin-bottom:12px}
  .slip-head strong{font-size:1.05rem}
  .slip-head span{font-size:.75rem;letter-spacing:1px;font-weight:800;color:#6a1b9a}
  .slip-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
  .slip-meta small{display:block;color:#6b6478;font-size:.68rem;text-transform:uppercase;letter-spacing:.5px}
  .slip-meta strong{font-size:.88rem}
  .slip-table{width:100%;border-collapse:collapse;font-size:.8rem}
  .slip-table th,.slip-table td{border:1px solid #d8d5e0;padding:6px 8px;text-align:left}
  .slip-table th{background:#f6f2fb;font-size:.68rem;text-transform:uppercase;letter-spacing:.5px}
  .slip-table tfoot td{font-weight:900;background:#ede7f6}
  .slip-foot{display:flex;justify-content:space-between;margin-top:24px;font-size:.8rem;color:#3a3444}
  @media print{
    body *{visibility:hidden}
    .slip,.slip *{visibility:visible}
    .slip{position:absolute;left:0;top:0;width:100%;border:none;border-radius:0;padding:24px}
    .no-print{display:none !important}
  }
`;
