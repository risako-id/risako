"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { catatSettlementManual, withdrawManual, setChannelPairing } from "@/app/pesanan/actions";
import { prosesLedgerTertunda, sinkronPlatformWallets } from "@/app/keuangan/actions";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function MarketplaceMoneyPanel({ platforms, cashBank }: { platforms: any[]; cashBank: any[] }) {
  const router = useRouter();
  const [st, setSt] = useState({ platform: "", gross: "", fee: "", discount: "", other: "" });
  const [wd, setWd] = useState({ platform: "", target: "", amount: "" });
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
    <div className="card" style={{ padding: 16, marginBottom: 20 }}>
      <style>{CSS}</style>
      <h3 style={{ margin: "0 0 12px" }}>💼 Uang Marketplace (manual & pasangan)</h3>

      <div className="mm-platlist">
        {platforms.length === 0 && <p className="mm-empty">Belum ada dompet platform. Hubungkan channel lewat wizard, atau klik sinkron.</p>}
        {platforms.map((p) => (
          <form key={p.id} className="mm-platrow" onSubmit={(e) => { e.preventDefault(); run(setChannelPairing, new FormData(e.currentTarget), "Pasangan withdraw channel disimpan."); }}>
            <input type="hidden" name="platform_account_id" value={p.id} />
            <span className="mm-platname">{p.name}<small>saldo {rp(Number(p.balance))}</small></span>
            <select name="target_account_id" defaultValue={p.withdraw_target_id || ""}>
              <option value="">-- tujuan withdraw --</option>
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button className="mm-btn ghost" disabled={busy}>Simpan</button>
          </form>
        ))}
        <div className="mm-btnrow">
          <form onSubmit={(e) => { e.preventDefault(); run(sinkronPlatformWallets, new FormData(), "Dompet platform dasar disinkron."); }}>
            <button className="mm-btn ghost" disabled={busy}>🔄 Sinkron dompet</button>
          </form>
          <form onSubmit={(e) => { e.preventDefault(); run(prosesLedgerTertunda, new FormData(), "Ledger tertunda diproses."); }}>
            <button className="mm-btn ghost" disabled={busy}>🧲 Proses ledger tertunda</button>
          </form>
        </div>
      </div>

      <div className="mm-duo">
        <form className="mm-form" onSubmit={(e) => { e.preventDefault(); run(catatSettlementManual, fdOf({ platform_account_id: st.platform, gross: st.gross, fee: st.fee, discount: st.discount, other: st.other }), "Settlement net tercatat sebagai pendapatan.", () => setSt({ platform: "", gross: "", fee: "", discount: "", other: "" })); }}>
          <h4>Settlement manual / koreksi (net = pendapatan)</h4>
          <select value={st.platform} onChange={(e) => setSt({ ...st, platform: e.target.value })} required>
            <option value="">-- dompet platform --</option>
            {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="number" min={0} placeholder="Gross (Rp)" value={st.gross} onChange={(e) => setSt({ ...st, gross: e.target.value })} required />
          <input type="number" min={0} placeholder="Komisi/fee (Rp)" value={st.fee} onChange={(e) => setSt({ ...st, fee: e.target.value })} />
          <input type="number" min={0} placeholder="Voucher/diskon (Rp)" value={st.discount} onChange={(e) => setSt({ ...st, discount: e.target.value })} />
          <input type="number" placeholder="Penyesuaian lain (Rp)" value={st.other} onChange={(e) => setSt({ ...st, other: e.target.value })} />
          <button className="mm-btn primary" disabled={busy}>Catat settlement net</button>
        </form>

        <form className="mm-form" onSubmit={(e) => { e.preventDefault(); run(withdrawManual, fdOf({ platform_account_id: wd.platform, target_account_id: wd.target, amount: wd.amount }), "Withdraw tercatat (platform → transit → bank).", () => setWd({ platform: "", target: "", amount: "" })); }}>
          <h4>Withdraw manual ke kas/bank</h4>
          <select value={wd.platform} onChange={(e) => setWd({ ...wd, platform: e.target.value })} required>
            <option value="">-- dari dompet platform --</option>
            {platforms.map((p) => <option key={p.id} value={p.id}>{p.name} ({rp(Number(p.balance))})</option>)}
          </select>
          <select value={wd.target} onChange={(e) => setWd({ ...wd, target: e.target.value })}>
            <option value="">-- pakai pasangan tersimpan --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input type="number" min={1} placeholder="Jumlah withdraw (Rp)" value={wd.amount} onChange={(e) => setWd({ ...wd, amount: e.target.value })} required />
          <button className="mm-btn primary" disabled={busy}>Withdraw</button>
        </form>
      </div>

      {msg && <p className={msg.ok ? "mm-ok" : "mm-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .mm-platlist{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
  .mm-platrow{display:grid;grid-template-columns:1fr 1fr auto;gap:9px;align-items:center;padding:9px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px}
  .mm-platname{font-weight:700;font-size:.86rem;display:flex;flex-direction:column}
  .mm-platname small{color:#6b6478;font-weight:500}
  .mm-btnrow{display:flex;gap:8px;flex-wrap:wrap}
  .mm-duo{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .mm-form{display:flex;flex-direction:column;gap:9px}
  .mm-form h4{margin:0 0 2px;font-size:.86rem;color:#3a3444}
  .mm-form input,.mm-form select,.mm-platrow select{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.87rem;outline:none;background:#fff}
  .mm-form input:focus,.mm-form select:focus,.mm-platrow select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .mm-btn{padding:10px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.84rem;color:#fff;transition:filter .12s,transform .06s}
  .mm-btn:hover{filter:brightness(1.1)} .mm-btn:active{transform:scale(.97)} .mm-btn:disabled{opacity:.55;cursor:not-allowed}
  .mm-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .mm-btn.ghost{background:#e5e1ea;color:#3a3444}
  .mm-ok{background:#e8f5e9;color:#2e7d32;padding:10px 16px;font-size:.82rem;font-weight:600;margin:12px 0 0;border-radius:8px}
  .mm-err{background:#ffebee;color:#c62828;padding:10px 16px;font-size:.82rem;font-weight:600;margin:12px 0 0;border-radius:8px}
  .mm-empty{color:#94a3b8;font-size:.84rem;text-align:center;padding:10px}
  @media(max-width:900px){.mm-duo{grid-template-columns:1fr}.mm-platrow{grid-template-columns:1fr}}
`;
