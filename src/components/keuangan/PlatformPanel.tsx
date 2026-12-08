"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { sinkronPlatformWallets, setWithdrawTarget, catatSettlementPlatform, withdrawPlatform, transferAntarDompet, prosesLedgerTertunda, PLATFORMS } from "@/app/keuangan/actions";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function PlatformPanel({ platforms, cashBank, settlements }: { platforms: any[]; cashBank: any[]; settlements: any[] }) {
  const router = useRouter();
  const [st, setSt] = useState({ platform: "", order_ref: "", gross: "", fee: "", discount: "", other: "", note: "" });
  const [wd, setWd] = useState({ platform: "", target: "", amount: "", note: "" });
  const [tf, setTf] = useState({ source: "", target: "", amount: "", note: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: (fd: FormData) => Promise<any>, fd: FormData, okText: string, reset?: () => void) {
    setBusy(true); setMsg(null);
    try { await fn(fd); setMsg({ ok: true, text: okText }); reset?.(); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }
  function fdOf(obj: Record<string, string>) { const fd = new FormData(); for (const [k, v] of Object.entries(obj)) fd.set(k, v); return fd; }

  return (
    <div className="ku-card">
      <style>{CSS}</style>
      <h2 className="ku-h blue">🛒 Saldo Platform, Settlement & Withdraw</h2>
      <div className="ku-pad">
        <div className="ku-platlist">
          {platforms.length === 0 && <p className="ku-empty">Belum ada dompet platform. Klik sinkron, atau biarkan cron membuatnya otomatis per channel.</p>}
          {platforms.map((p) => (
            <form key={p.id} className="ku-platrow" onSubmit={(e) => { e.preventDefault(); run(setWithdrawTarget, new FormData(e.currentTarget), "Pasangan withdraw disimpan."); }}>
              <input type="hidden" name="platform_account_id" value={p.id} />
              <span className="ku-platname">{p.name}<small>saldo {rp(Number(p.balance))}</small></span>
              <select name="target_account_id" defaultValue={p.withdraw_target_id || ""}>
                <option value="">-- tujuan withdraw --</option>
                {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <button className="ku-btn ghost" disabled={busy}>Simpan pasangan</button>
            </form>
          ))}
          <div className="ku-btnrow">
            <form onSubmit={(e) => { e.preventDefault(); run(sinkronPlatformWallets, new FormData(), "Dompet platform dasar disinkron."); }}>
              <button className="ku-btn ghost" disabled={busy}>🔄 Sinkron dompet platform</button>
            </form>
            <form onSubmit={(e) => { e.preventDefault(); run(prosesLedgerTertunda, new FormData(), "Ledger tertunda diproses."); }}>
              <button className="ku-btn ghost" disabled={busy}>🧲 Proses ledger tertunda</button>
            </form>
          </div>
        </div>

        <div className="ku-duo">
          <form className="ku-form" onSubmit={(e) => { e.preventDefault(); run(catatSettlementPlatform, fdOf({ platform_account_id: st.platform, gross: st.gross, fee: st.fee, discount: st.discount, other: st.other, note: st.note }), "Settlement net tercatat (saldo platform & pendapatan).", () => setSt({ platform: "", order_ref: "", gross: "", fee: "", discount: "", other: "", note: "" })); }}>
            <h3>Settlement manual / koreksi (net = pendapatan)</h3>
            <select value={st.platform} onChange={(e) => setSt({ ...st, platform: e.target.value })} required>
              <option value="">-- dompet platform --</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="number" min={0} placeholder="Gross (Rp)" value={st.gross} onChange={(e) => setSt({ ...st, gross: e.target.value })} required />
            <input type="number" min={0} placeholder="Komisi/fee platform (Rp)" value={st.fee} onChange={(e) => setSt({ ...st, fee: e.target.value })} />
            <input type="number" min={0} placeholder="Voucher/diskon (Rp)" value={st.discount} onChange={(e) => setSt({ ...st, discount: e.target.value })} />
            <input type="number" placeholder="Penyesuaian lain (Rp)" value={st.other} onChange={(e) => setSt({ ...st, other: e.target.value })} />
            <button className="ku-btn primary" disabled={busy}>Catat settlement net</button>
          </form>

          <form className="ku-form" onSubmit={(e) => { e.preventDefault(); run(withdrawPlatform, fdOf({ platform_account_id: wd.platform, target_account_id: wd.target, amount: wd.amount, note: wd.note }), "Withdraw tercatat (transfer, bukan pendapatan).", () => setWd({ platform: "", target: "", amount: "", note: "" })); }}>
            <h3>Withdraw manual ke kas/bank</h3>
            <select value={wd.platform} onChange={(e) => setWd({ ...wd, platform: e.target.value })} required>
              <option value="">-- dari dompet platform --</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name} ({rp(Number(p.balance))})</option>)}
            </select>
            <select value={wd.target} onChange={(e) => setWd({ ...wd, target: e.target.value })}>
              <option value="">-- pakai pasangan tersimpan --</option>
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input type="number" min={1} placeholder="Jumlah withdraw (Rp)" value={wd.amount} onChange={(e) => setWd({ ...wd, amount: e.target.value })} required />
            <button className="ku-btn primary" disabled={busy}>Withdraw</button>
          </form>
        </div>

        <form className="ku-form" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); run(transferAntarDompet, fdOf({ source_account_id: tf.source, target_account_id: tf.target, amount: tf.amount, note: tf.note }), "Transfer antar dompet tercatat.", () => setTf({ source: "", target: "", amount: "", note: "" })); }}>
          <h3>Transfer antar kas/bank</h3>
          <div className="ku-row4">
            <select value={tf.source} onChange={(e) => setTf({ ...tf, source: e.target.value })} required>
              <option value="">-- dari --</option>
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select value={tf.target} onChange={(e) => setTf({ ...tf, target: e.target.value })} required>
              <option value="">-- ke --</option>
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input type="number" min={1} placeholder="Jumlah (Rp)" value={tf.amount} onChange={(e) => setTf({ ...tf, amount: e.target.value })} required />
            <button className="ku-btn ghost" disabled={busy}>Transfer</button>
          </div>
        </form>

        {settlements.length > 0 && (
          <div className="ku-scroll" style={{ marginTop: 12 }}>
            <table className="ku-table">
              <thead><tr><th>Waktu</th><th>Channel</th><th>Gross</th><th>Potongan</th><th>Net</th><th>Ledger</th></tr></thead>
              <tbody>
                {settlements.map((s) => (
                  <tr key={s.id}>
                    <td>{s.settled_at ? new Date(s.settled_at).toLocaleDateString("id-ID") : "-"}</td>
                    <td>{s.shop_id ? `••••${String(s.shop_id).slice(-4)}` : (s.platforms?.name || "-")}</td>
                    <td>{rp(Number(s.gross_amount))}</td>
                    <td className="ku-out">{rp(Number(s.platform_fee) + Number(s.discount_amount || 0) + Number(s.other_amount || 0))}</td>
                    <td className="ku-in">{rp(Number(s.net_amount))}</td>
                    <td>{s.ledger_posted ? <span className="ku-chip in">masuk</span> : <span className="ku-chip int">menunggu</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {msg && <p className={msg.ok ? "ku-ok" : "ku-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .ku-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden;margin-bottom:14px}
  .ku-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .ku-h.blue{color:#1565c0;background:linear-gradient(90deg,#e3f2fd,#fff)}
  .ku-pad{padding:16px}
  .ku-platlist{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
  .ku-platrow{display:grid;grid-template-columns:1fr 1fr auto;gap:9px;align-items:center;padding:9px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px}
  .ku-platname{font-weight:700;font-size:.86rem;display:flex;flex-direction:column}
  .ku-platname small{color:#6b6478;font-weight:500}
  .ku-btnrow{display:flex;gap:8px;flex-wrap:wrap}
  .ku-duo{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .ku-form{display:flex;flex-direction:column;gap:9px}
  .ku-form h3{margin:0 0 2px;font-size:.88rem;color:#3a3444}
  .ku-form input,.ku-form select,.ku-platrow select{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.87rem;outline:none;background:#fff}
  .ku-form input:focus,.ku-form select:focus,.ku-platrow select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .ku-row4{display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:9px}
  .ku-btn{padding:10px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.84rem;color:#fff;transition:filter .12s,transform .06s}
  .ku-btn:hover{filter:brightness(1.1)} .ku-btn:active{transform:scale(.97)} .ku-btn:disabled{opacity:.55;cursor:not-allowed}
  .ku-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .ku-btn.ghost{background:#e5e1ea;color:#3a3444}
  .ku-ok{background:#e8f5e9;color:#2e7d32;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  .ku-err{background:#ffebee;color:#c62828;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  .ku-empty{color:#94a3b8;font-size:.84rem;text-align:center;padding:10px}
  .ku-scroll{overflow:auto;max-height:260px}
  .ku-scroll::-webkit-scrollbar{width:8px;height:8px}
  .ku-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .ku-scroll::-webkit-scrollbar-thumb{background:#b39ddb;border-radius:8px}
  .ku-table{width:100%;border-collapse:collapse;font-size:.82rem}
  .ku-table th{text-align:left;padding:8px 10px;font-size:.66rem;text-transform:uppercase;letter-spacing:.5px;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3;position:sticky;top:0}
  .ku-table td{padding:8px 10px;border-bottom:1px solid #f2eff7}
  .ku-in{color:#2e7d32;font-weight:700}
  .ku-out{color:#c62828;font-weight:700}
  .ku-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.68rem;font-weight:800}
  .ku-chip.in{background:#e8f5e9;color:#2e7d32}
  .ku-chip.int{background:#e3f2fd;color:#1565c0}
  @media(max-width:900px){.ku-duo{grid-template-columns:1fr}.ku-row4{grid-template-columns:1fr}.ku-platrow{grid-template-columns:1fr}}
`;
