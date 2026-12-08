"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { sinkronPlatformWallets, setWithdrawTarget, transferAntarDompet, prosesLedgerTertunda } from "@/app/keuangan/actions";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function PlatformPanel({ platforms, cashBank }: { platforms: any[]; cashBank: any[] }) {
  const router = useRouter();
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
      <h2 className="ku-h blue">🛒 Saldo Platform & Pasangan Withdraw</h2>
      <div className="ku-pad">
        <div className="ku-platlist">
          {platforms.length === 0 && <p className="ku-empty">Belum ada dompet platform. Hubungkan channel di Pesanan Online atau klik sinkron.</p>}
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

        <form className="ku-form" onSubmit={(e) => { e.preventDefault(); run(transferAntarDompet, fdOf({ source_account_id: tf.source, target_account_id: tf.target, amount: tf.amount, note: tf.note }), "Transfer antar dompet tercatat.", () => setTf({ source: "", target: "", amount: "", note: "" })); }}>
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
  @media(max-width:900px){.ku-row4{grid-template-columns:1fr}.ku-platrow{grid-template-columns:1fr}}
`;
