"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const OPEX = [
  { key: "opex", label: "Operasional Umum" },
  { key: "listrik_air", label: "Listrik & Air" },
  { key: "sewa", label: "Sewa Tempat" },
  { key: "transport", label: "Transport / Ongkir" },
  { key: "marketing", label: "Marketing / Iklan" },
  { key: "lain", label: "Lain-lain" },
];

export default function FormKeuangan({ actionOpex, actionLoan, cashAccounts }: {
  actionOpex: (fd: FormData) => Promise<void>;
  actionLoan: (fd: FormData) => Promise<void>;
  cashAccounts: any[];
}) {
  const router = useRouter();
  const cashBank = cashAccounts.filter((a) => a.type !== "liability" && a.kind !== "platform");
  const liabilities = cashAccounts.filter((a) => a.type === "liability");

  const [opex, setOpex] = useState({ amount: "", category: "opex", account: "", note: "" });
  const [loan, setLoan] = useState({ amount: "", account: "", liability: "", note: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitOpex(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.set("amount", opex.amount); fd.set("category", opex.category);
    fd.set("cash_account_id", opex.account); fd.set("note", opex.note);
    try { await actionOpex(fd); setMsg({ ok: true, text: "Pengeluaran tercatat." }); setOpex({ amount: "", category: "opex", account: "", note: "" }); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }
  async function submitLoan(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.set("amount", loan.amount); fd.set("cash_account_id", loan.account);
    fd.set("liability_account_id", loan.liability); fd.set("note", loan.note);
    try { await actionLoan(fd); setMsg({ ok: true, text: "Pinjaman tercatat: kas & utang naik bersamaan." }); setLoan({ amount: "", account: "", liability: "", note: "" }); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  return (
    <div className="ku-card">
      <style>{CSS}</style>
      <h2 className="ku-h">💸 Pengeluaran & Pinjaman Owner</h2>
      <div className="ku-duo">
        <form onSubmit={submitOpex} className="ku-form">
          <h3>Pengeluaran Operasional</h3>
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={opex.amount} onChange={(e) => setOpex({ ...opex, amount: e.target.value })} required />
          <select value={opex.category} onChange={(e) => setOpex({ ...opex, category: e.target.value })}>
            {OPEX.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          <select value={opex.account} onChange={(e) => setOpex({ ...opex, account: e.target.value })} required>
            <option value="">-- Dari dompet kas/bank --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input placeholder="Keterangan" value={opex.note} onChange={(e) => setOpex({ ...opex, note: e.target.value })} />
          <button className="ku-btn primary" disabled={busy}>Simpan Pengeluaran</button>
        </form>

        <form onSubmit={submitLoan} className="ku-form">
          <h3>Pinjaman Owner (kas + utang naik)</h3>
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={loan.amount} onChange={(e) => setLoan({ ...loan, amount: e.target.value })} required />
          <select value={loan.account} onChange={(e) => setLoan({ ...loan, account: e.target.value })} required>
            <option value="">-- Masuk ke kas/bank --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={loan.liability} onChange={(e) => setLoan({ ...loan, liability: e.target.value })} required>
            <option value="">-- Catat utang di --</option>
            {liabilities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input placeholder="Keterangan" value={loan.note} onChange={(e) => setLoan({ ...loan, note: e.target.value })} />
          <button className="ku-btn primary" disabled={busy}>Simpan Pinjaman</button>
        </form>
      </div>
      {msg && <p className={msg.ok ? "ku-ok" : "ku-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .ku-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden;margin-bottom:14px}
  .ku-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .ku-duo{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:16px}
  .ku-form{display:flex;flex-direction:column;gap:9px}
  .ku-form h3{margin:0 0 2px;font-size:.88rem;color:#3a3444}
  .ku-form input,.ku-form select{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.87rem;outline:none;background:#fff}
  .ku-form input:focus,.ku-form select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .ku-btn{padding:10px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.84rem;color:#fff;transition:filter .12s,transform .06s}
  .ku-btn:hover{filter:brightness(1.1)} .ku-btn:active{transform:scale(.97)} .ku-btn:disabled{opacity:.55;cursor:not-allowed}
  .ku-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .ku-btn.ghost{background:#e5e1ea;color:#3a3444}
  .ku-ok{background:#e8f5e9;color:#2e7d32;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  .ku-err{background:#ffebee;color:#c62828;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  @media(max-width:760px){.ku-duo{grid-template-columns:1fr}}
`;
