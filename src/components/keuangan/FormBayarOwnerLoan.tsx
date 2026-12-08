"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function FormBayarOwnerLoan({ action, cashAccounts }: {
  action: (fd: FormData) => Promise<void>;
  cashAccounts: any[];
}) {
  const router = useRouter();
  const cashBank = cashAccounts.filter((a) => a.type !== "liability" && a.kind !== "platform" && a.kind !== "transit");
  const outstanding = cashAccounts.filter((a) => a.type === "liability" && Number(a.balance || 0) > 0);

  const [f, setF] = useState({ amount: "", source: "", target: "", note: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (outstanding.length === 0) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const fd = new FormData();
    fd.set("amount", f.amount); fd.set("source_account_id", f.source);
    fd.set("target_account_id", f.target); fd.set("note", f.note);
    try { await action(fd); setMsg({ ok: true, text: "Pembayaran utang tercatat (kas turun, utang turun)." }); setF({ amount: "", source: "", target: "", note: "" }); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  return (
    <div className="ku-card">
      <style>{CSS}</style>
      <h2 className="ku-h red">🤝 Bayar Utang Owner / Kredit</h2>
      <form onSubmit={submit} className="ku-form" style={{ padding: 16 }}>
        <div className="ku-row">
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required />
          <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} required>
            <option value="">-- Dari kas/bank --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} required>
            <option value="">-- Ke dompet utang --</option>
            {outstanding.map((a) => <option key={a.id} value={a.id}>{a.name} (sisa {Number(a.balance).toLocaleString("id-ID")})</option>)}
          </select>
          <input placeholder="Keterangan" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          <button className="ku-btn primary" disabled={busy}>Bayar Utang</button>
        </div>
      </form>
      {msg && <p className={msg.ok ? "ku-ok" : "ku-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .ku-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden;margin-bottom:14px}
  .ku-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .ku-h.red{color:#c62828;background:linear-gradient(90deg,#ffebee,#fff)}
  .ku-form{display:flex;flex-direction:column;gap:9px}
  .ku-row{display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto;gap:9px}
  .ku-form input,.ku-form select{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.87rem;outline:none;background:#fff}
  .ku-form input:focus,.ku-form select:focus{border-color:#6a1b9a;box-shadow:0 0 0 3px rgba(106,27,154,.15)}
  .ku-btn{padding:10px 16px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:.84rem;color:#fff;transition:filter .12s,transform .06s}
  .ku-btn:hover{filter:brightness(1.1)} .ku-btn:active{transform:scale(.97)} .ku-btn:disabled{opacity:.55;cursor:not-allowed}
  .ku-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0)}
  .ku-ok{background:#e8f5e9;color:#2e7d32;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  .ku-err{background:#ffebee;color:#c62828;padding:10px 16px;font-size:.82rem;font-weight:600;margin:0}
  @media(max-width:900px){.ku-row{grid-template-columns:1fr}}
`;
