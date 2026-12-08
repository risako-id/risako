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
const INCOME_REV = [
  { key: "penjualan_lain", label: "Penjualan lain / non-kasir" },
  { key: "refund", label: "Refund dari supplier" },
  { key: "kompensasi", label: "Kompensasi platform" },
  { key: "lain_lain", label: "Pemasukan lain-lain" },
];
const INCOME_NONREV = [
  { key: "setoran_modal", label: "Setoran modal owner (bukan pendapatan)" },
];

export default function FormKeuangan({ actionOpex, actionIncome, actionTransfer, cashAccounts }: {
  actionOpex: (fd: FormData) => Promise<void>;
  actionIncome: (fd: FormData) => Promise<void>;
  actionTransfer: (fd: FormData) => Promise<void>;
  cashAccounts: any[];
}) {
  const router = useRouter();
  const cashBank = cashAccounts.filter((a) => a.type !== "liability" && a.kind !== "platform" && a.kind !== "transit");
  const liabilities = cashAccounts.filter((a) => a.type === "liability");

  const [opex, setOpex] = useState({ amount: "", category: "opex", account: "", note: "" });
  const [inc, setInc] = useState({ amount: "", category: "penjualan_lain", account: "", note: "" });
  const [tf, setTf] = useState({ source: "", target: "", amount: "", note: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(fn: (fd: FormData) => Promise<void>, fd: FormData, okText: string, reset: () => void) {
    setBusy(true); setMsg(null);
    try { await fn(fd); setMsg({ ok: true, text: okText }); reset(); router.refresh(); }
    catch (err: any) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }
  function fdOf(obj: Record<string, string>) { const fd = new FormData(); for (const [k, v] of Object.entries(obj)) fd.set(k, v); return fd; }

  return (
    <div className="ku-card">
      <style>{CSS}</style>
      <h2 className="ku-h">💸 Pengeluaran, Pemasukan Lain & Transfer</h2>
      <div className="ku-trio">
        <form className="ku-form" onSubmit={(e) => { e.preventDefault(); submit(actionOpex, fdOf({ amount: opex.amount, category: opex.category, cash_account_id: opex.account, note: opex.note }), "Pengeluaran tercatat.", () => setOpex({ amount: "", category: "opex", account: "", note: "" })); }}>
          <h3>Pengeluaran Operasional</h3>
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={opex.amount} onChange={(e) => setOpex({ ...opex, amount: e.target.value })} required />
          <select value={opex.category} onChange={(e) => setOpex({ ...opex, category: e.target.value })}>
            {OPEX.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          <select value={opex.account} onChange={(e) => setOpex({ ...opex, account: e.target.value })} required>
            <option value="">-- Sumber dana --</option>
            <optgroup label="💵 Kas & Bank (saldo berkurang)">
              {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </optgroup>
            <optgroup label="💳 Kredit & Utang (utang bertambah, kas aman)">
              {liabilities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </optgroup>
          </select>
          <input placeholder="Keterangan" value={opex.note} onChange={(e) => setOpex({ ...opex, note: e.target.value })} />
          <button className="ku-btn primary" disabled={busy}>Simpan Pengeluaran</button>
        </form>

        <form className="ku-form" onSubmit={(e) => { e.preventDefault(); submit(actionIncome, fdOf({ amount: inc.amount, category: inc.category, cash_account_id: inc.account, note: inc.note }), "Pemasukan tercatat.", () => setInc({ amount: "", category: "penjualan_lain", account: "", note: "" })); }}>
          <h3>Pemasukan Lain</h3>
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={inc.amount} onChange={(e) => setInc({ ...inc, amount: e.target.value })} required />
          <select value={inc.category} onChange={(e) => setInc({ ...inc, category: e.target.value })}>
            <optgroup label="Masuk laporan laba">
              {INCOME_REV.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </optgroup>
            <optgroup label="TIDAK masuk laporan laba">
              {INCOME_NONREV.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </optgroup>
          </select>
          <select value={inc.account} onChange={(e) => setInc({ ...inc, account: e.target.value })} required>
            <option value="">-- Masuk ke dompet --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input placeholder="Keterangan" value={inc.note} onChange={(e) => setInc({ ...inc, note: e.target.value })} />
          <button className="ku-btn primary" disabled={busy}>Simpan Pemasukan</button>
        </form>

        <form className="ku-form" onSubmit={(e) => { e.preventDefault(); submit(actionTransfer, fdOf({ source_account_id: tf.source, target_account_id: tf.target, amount: tf.amount, note: tf.note }), "Transfer antar dompet tercatat.", () => setTf({ source: "", target: "", amount: "", note: "" })); }}>
          <h3>Transfer Antar Kas/Bank</h3>
          <select value={tf.source} onChange={(e) => setTf({ ...tf, source: e.target.value })} required>
            <option value="">-- Dari --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={tf.target} onChange={(e) => setTf({ ...tf, target: e.target.value })} required>
            <option value="">-- Ke --</option>
            {cashBank.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input type="number" min={1} placeholder="Jumlah (Rp)" value={tf.amount} onChange={(e) => setTf({ ...tf, amount: e.target.value })} required />
          <input placeholder="Keterangan" value={tf.note} onChange={(e) => setTf({ ...tf, note: e.target.value })} />
          <button className="ku-btn ghost" disabled={busy}>Transfer</button>
        </form>
      </div>
      {msg && <p className={msg.ok ? "ku-ok" : "ku-err"}>{msg.text}</p>}
    </div>
  );
}

const CSS = `
  .ku-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden;margin-bottom:14px}
  .ku-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .ku-trio{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;padding:16px}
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
  @media(max-width:900px){.ku-trio{grid-template-columns:1fr}}
`;
