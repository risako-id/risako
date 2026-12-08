"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { syncFinanceManual } from "@/app/pesanan/actions";
import { prosesLedgerTertunda } from "@/app/keuangan/actions";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function MarketplaceMoneyPanel({ platforms, targetNames }: { platforms: any[]; targetNames: Record<string, string> }) {
  const router = useRouter();
  const [lookback, setLookback] = useState("auto");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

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

  const visible = platforms.filter((p) => p.shop_id);

  return (
    <div className="card" style={{ padding: 16, marginBottom: 20 }}>
      <style>{CSS}</style>
      <h3 style={{ margin: "0 0 4px" }}>💼 Saldo Platform (informasi posisi)</h3>
      <p style={{ margin: "0 0 12px", fontSize: ".8rem", color: "#6b6478" }}>
        Uang riil yang sudah cair tapi belum di-withdraw ke kas/bank. Bukan dompet transaksi — hanya bisa pindah ke kas/bank lewat withdraw (otomatis oleh sync).
      </p>

      {visible.length === 0 && <p className="mm-empty">Belum ada channel dengan saldo. Saldo muncul otomatis saat ada settlement masuk.</p>}
      <div className="mm-platlist">
        {visible.map((p) => (
          <div key={p.id} className="mm-platrow">
            <span className="mm-platname">{p.name}<small>tujuan withdraw: {targetNames[p.withdraw_target_id] || "belum dipasangkan"}</small></span>
            <strong className={Number(p.balance) > 0 ? "mm-saldo" : "mm-saldo zero"}>{rp(Number(p.balance))}</strong>
          </div>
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
      <p className="mm-hint">Sync memakai mesin yang sama dengan cron. Pasangan withdraw diatur lewat Kelola Channel (wizard).</p>

      {msg && <p className={msg.ok ? "mm-ok" : "mm-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .mm-platlist{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
  .mm-platrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px}
  .mm-platname{font-weight:700;font-size:.86rem;display:flex;flex-direction:column}
  .mm-platname small{color:#6b6478;font-weight:500}
  .mm-saldo{font-weight:800;color:#1565c0}
  .mm-saldo.zero{color:#94a3b8;font-weight:700}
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
`;
