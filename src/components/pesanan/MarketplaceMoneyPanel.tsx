"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setChannelPairing } from "@/app/pesanan/actions";
import { syncFinanceManual } from "@/app/pesanan/actions";
import { prosesLedgerTertunda } from "@/app/keuangan/actions";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function MarketplaceMoneyPanel({ platforms, cashBank }: { platforms: any[]; cashBank: any[] }) {
  const router = useRouter();
  const [lookback, setLookback] = useState("auto");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function runPairing(fd: FormData) {
    setBusy(true); setMsg(null);
    try { await setChannelPairing(fd); setMsg({ ok: true, text: "Pasangan withdraw channel disimpan." }); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  async function doSync() {
    setBusy(true); setMsg(null);
    try {
      const fd = new FormData();
      fd.set("lookback", lookback);
      const res = await syncFinanceManual(fd);
      setMsg({
        ok: res.success,
        text: `Sync selesai: ${res.processed} baris diproses · ${res.settled} settled · ${res.unsettled} unsettled · ${res.withdrawals} withdrawal${res.hasError ? " · sebagian error, cek Riwayat Sync" : ""}`,
      });
      router.refresh();
    } catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  async function doProses() {
    setBusy(true); setMsg(null);
    try { await prosesLedgerTertunda(); setMsg({ ok: true, text: "Ledger tertunda diproses." }); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  return (
    <div className="card" style={{ padding: 16, marginBottom: 20 }}>
      <style>{CSS}</style>
      <h3 style={{ margin: "0 0 12px" }}>💼 Uang Marketplace</h3>

      <div className="mm-platlist">
        {platforms.length === 0 && <p className="mm-empty">Belum ada dompet platform. Hubungkan channel lewat wizard.</p>}
        {platforms.map((p) => (
          <form key={p.id} className="mm-platrow" onSubmit={(e) => { e.preventDefault(); runPairing(new FormData(e.currentTarget)); }}>
            <input type="hidden" name="platform_account_id" value={p.id} />
            <span className="mm-platname">{p.name}<small>saldo {rp(Number(p.balance))}</small></span>
            <select name="target_account_id" defaultValue={p.withdraw_target_id || ""}>
              <option value="">-- tujuan withdraw --</option>
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button className="mm-btn ghost" disabled={busy}>Simpan</button>
          </form>
        ))}
      </div>

      <div className="mm-syncrow">
        <select value={lookback} onChange={(e) => setLookback(e.target.value)} className="mm-select">
          <option value="auto">Jendela otomatis (lanjutkan dari sync terakhir)</option>
          <option value="7d">Tarik ulang 7 hari terakhir</option>
          <option value="30d">Tarik ulang 30 hari terakhir</option>
          <option value="90d">Tarik ulang 90 hari terakhir</option>
        </select>
        <button className="mm-btn primary" onClick={doSync} disabled={busy}>🔄 Sync Sekarang</button>
        <button className="mm-btn ghost" onClick={doProses} disabled={busy}>🧲 Proses ledger tertunda</button>
      </div>
      <p className="mm-hint">Sync memakai mesin yang sama dengan cron; gunakan jendela lebih lebar hanya jika ada data yang terlewat.</p>

      {msg && <p className={msg.ok ? "mm-ok" : "mm-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .mm-platlist{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
  .mm-platrow{display:grid;grid-template-columns:1fr 1fr auto;gap:9px;align-items:center;padding:9px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px}
  .mm-platname{font-weight:700;font-size:.86rem;display:flex;flex-direction:column}
  .mm-platname small{color:#6b6478;font-weight:500}
  .mm-syncrow{display:flex;gap:9px;flex-wrap:wrap;align-items:center}
  .mm-select{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.85rem;outline:none;background:#fff;flex:1;min-width:220px}
  .mm-select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .mm-hint{margin:8px 0 0;color:#94a3b8;font-size:.75rem}
  .mm-btn{padding:10px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.84rem;color:#fff;transition:filter .12s,transform .06s}
  .mm-btn:hover{filter:brightness(1.1)} .mm-btn:active{transform:scale(.97)} .mm-btn:disabled{opacity:.55;cursor:not-allowed}
  .mm-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .mm-btn.ghost{background:#e5e1ea;color:#3a3444}
  .mm-ok{background:#e8f5e9;color:#2e7d32;padding:10px 16px;font-size:.82rem;font-weight:600;margin:12px 0 0;border-radius:8px}
  .mm-err{background:#ffebee;color:#c62828;padding:10px 16px;font-size:.82rem;font-weight:600;margin:12px 0 0;border-radius:8px}
  .mm-empty{color:#94a3b8;font-size:.84rem;text-align:center;padding:10px}
  @media(max-width:900px){.mm-platrow{grid-template-columns:1fr}}
`;
