import { supabaseServer } from "@/lib/supabase-server";
import { catatPengeluaran, catatPemasukanLain, transferAntarDompet, bayarOwnerLoan } from "./actions";
import FormKeuangan from "@/components/keuangan/FormKeuangan";
import FormBayarOwnerLoan from "@/components/keuangan/FormBayarOwnerLoan";
import { getCurrentRole, getActiveStoreId } from "@/lib/auth/role";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const INTERNAL = new Set(["transfer", "withdraw", "owner_loan", "owner_loan_repayment", "setoran_modal"]);
function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default async function KeuanganPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: accounts } = await supabaseServer
    .from("cash_accounts")
    .select("*")
    .eq("store_id", storeId)
    .order("name");

  const all = accounts || [];
  const cashBank = all.filter((a) => a.type !== "liability" && a.kind !== "platform" && a.kind !== "transit");
  const platforms = all.filter((a) => a.kind === "platform");
  const transit = all.filter((a) => a.kind === "transit");
  const liabilities = all.filter((a) => a.type === "liability");

  const totalKas = cashBank.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalPlatform = platforms.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalTransit = transit.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalUtangOwner = liabilities.reduce((s, a) => s + Number(a.balance || 0), 0);

  const { data: supplierDebts } = await supabaseServer
    .from("supplier_debts")
    .select("remaining_amount, due_date, status")
    .eq("store_id", storeId)
    .neq("status", "paid");

  const totalHutangSupplier = (supplierDebts || []).reduce((s, d) => s + Number(d.remaining_amount || 0), 0);
  const supplierDebtCount = supplierDebts?.length || 0;
  const overdueCount = (supplierDebts || []).filter((d) => d.due_date && new Date(d.due_date) < new Date()).length;
  const totalKewajiban = totalUtangOwner + totalHutangSupplier;

  const { data: history } = await supabaseServer
    .from("cash_transactions")
    .select("*, cash_accounts(name, kind)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(15);

  // Peta ID dompet → nama (untuk tujuan withdraw)
  const accountNameMap = Object.fromEntries(all.map((a) => [a.id, a.name]));

  return (
    <div className="ku-wrap">
      <style>{CSS}</style>
      <h1 className="ku-title">Arus Kas & Posisi Dompet</h1>
      <p className="ku-sub">
        Halaman ini mengurus <strong>gerak uang & saldo</strong>: pengeluaran, pemasukan lain, transfer,
        dan pelunasan utang. Uang marketplace dikelola di <strong>Pesanan Online</strong>; laba ada di <strong>Laporan Laba</strong>.
      </p>

      <div className="ku-stats">
        {/* Kartu 1: Kas & Bank */}
        <details className="ku-stat green ku-expandable">
          <summary>
            <small>Kas & Bank</small>
            <strong>{rp(totalKas)}</strong>
            <span>{cashBank.length} dompet</span>
            <span className="ku-chevron">▾</span>
          </summary>
          <div className="ku-detail">
            {cashBank.map((a) => (
              <div key={a.id} className="ku-detail-row">
                <span>{a.name}</span>
                <strong>{rp(Number(a.balance))}</strong>
              </div>
            ))}
            {cashBank.length === 0 && <div className="ku-detail-empty">Belum ada dompet kas/bank.</div>}
          </div>
        </details>

        {/* Kartu 2: Saldo Platform */}
        <details className="ku-stat blue ku-expandable">
          <summary>
            <small>Saldo Platform (escrow)</small>
            <strong>{rp(totalPlatform)}</strong>
            <span>{platforms.length} dompet platform</span>
            <span className="ku-chevron">▾</span>
          </summary>
          <div className="ku-detail">
            {platforms.map((a) => (
              <div key={a.id} className="ku-detail-row">
                <span>{a.name}<br /><small>{a.withdraw_target_id ? `→ ${accountNameMap[a.withdraw_target_id] || "tujuan tidak dikenal"}` : "belum dipasangkan"}</small></span>
                <strong>{rp(Number(a.balance))}</strong>
              </div>
            ))}
            {platforms.length === 0 && <div className="ku-detail-empty">Belum ada dompet platform.</div>}
          </div>
        </details>

        {/* Kartu 3: Dana Dalam Perjalanan */}
        <details className="ku-stat amber ku-expandable">
          <summary>
            <small>Dana Dalam Perjalanan</small>
            <strong>{rp(totalTransit)}</strong>
            <span>{transit.length} dompet transit</span>
            <span className="ku-chevron">▾</span>
          </summary>
          <div className="ku-detail">
            {transit.map((a) => (
              <div key={a.id} className="ku-detail-row">
                <span>{a.name}</span>
                <strong>{rp(Number(a.balance))}</strong>
              </div>
            ))}
            {transit.length === 0 && <div className="ku-detail-empty">Tidak ada dana dalam perjalanan.</div>}
          </div>
        </details>

        {/* Kartu 4: Total Kewajiban */}
        <details className="ku-stat red ku-expandable">
          <summary>
            <small>Total Kewajiban</small>
            <strong>{rp(totalKewajiban)}</strong>
            <span>{liabilities.length} dompet utang · {supplierDebtCount} tagihan supplier{overdueCount > 0 ? ` · ${overdueCount} lewat jatuh tempo` : ""}</span>
            <span className="ku-chevron">▾</span>
          </summary>
          <div className="ku-detail">
            <div className="ku-detail-row">
              <span>Utang Owner / Kredit</span>
              <strong>{rp(totalUtangOwner)}</strong>
            </div>
            {liabilities.map((a) => (
              <div key={a.id} className="ku-detail-row ku-sub-row">
                <span>↳ {a.name}</span>
                <strong>{rp(Number(a.balance))}</strong>
              </div>
            ))}
            <div className="ku-detail-row ku-divider">
              <span>Hutang Supplier</span>
              <strong>{rp(totalHutangSupplier)}</strong>
            </div>
            {supplierDebtCount > 0 && <div className="ku-detail-row ku-sub-row"><span>↳ {supplierDebtCount} tagihan{overdueCount > 0 ? ` (${overdueCount} lewat tempo)` : ""}</span><strong></strong></div>}
          </div>
        </details>
      </div>

      <FormKeuangan actionOpex={catatPengeluaran} actionIncome={catatPemasukanLain} actionTransfer={transferAntarDompet} cashAccounts={all} />
      <FormBayarOwnerLoan action={bayarOwnerLoan} cashAccounts={all} />

      <div className="ku-card">
        <h2 className="ku-h">🧾 Riwayat Transaksi Terakhir</h2>
        <div className="ku-scroll">
          <table className="ku-table">
            <thead>
              <tr>
                <th>Tanggal</th><th>Keterangan</th><th>Dompet</th><th>Jenis</th>
                <th style={{ textAlign: "right" }}>Masuk</th><th style={{ textAlign: "right" }}>Keluar</th>
              </tr>
            </thead>
            <tbody>
              {(history || []).map((h) => {
                const isInternal = INTERNAL.has(h.category);
                return (
                  <tr key={h.id}>
                    <td>{new Date(h.created_at).toLocaleDateString("id-ID")}</td>
                    <td>{h.description || "-"}</td>
                    <td>{(h.cash_accounts as any)?.name || "-"}</td>
                    <td>
                      <span className={`ku-chip ${isInternal ? "int" : h.type}`}>
                        {isInternal ? "internal/non-laba" : h.type === "in" ? "masuk" : "keluar"}
                      </span>
                    </td>
                    <td className="ku-in" style={{ textAlign: "right" }}>{h.type === "in" ? rp(Number(h.amount)) : "-"}</td>
                    <td className="ku-out" style={{ textAlign: "right" }}>{h.type === "out" ? rp(Number(h.amount)) : "-"}</td>
                  </tr>
                );
              })}
              {(!history || history.length === 0) && (
                <tr><td colSpan={6} className="ku-empty">Belum ada transaksi.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const CSS = `
  .ku-wrap{width:100%;max-width:1000px;margin:0 auto;padding:0 12px 60px;color:#241f31;font-family:system-ui,-apple-system,sans-serif}
  .ku-title{margin:0 0 4px;font-size:1.4rem}
  .ku-sub{margin:0 0 16px;color:#6b6478;font-size:.86rem}
  .ku-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px}
  .ku-stat{background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:14px 16px;position:relative}
  .ku-stat small{font-size:.68rem;letter-spacing:.6px;text-transform:uppercase;color:#7a7488;font-weight:700}
  .ku-stat strong{font-size:1.25rem;display:block;margin:2px 0}
  .ku-stat span{font-size:.74rem;color:#6b6478}
  .ku-stat.green strong{color:#2e7d32}
  .ku-stat.blue strong{color:#1565c0}
  .ku-stat.amber strong{color:#b45309}
  .ku-stat.red strong{color:#c62828}
  .ku-expandable{cursor:pointer;transition:box-shadow .2s}
  .ku-expandable:hover{box-shadow:0 4px 12px rgba(0,0,0,.08)}
  .ku-expandable summary{list-style:none;display:flex;flex-direction:column;gap:2px}
  .ku-expandable summary::-webkit-details-marker{display:none}
  .ku-chevron{position:absolute;right:16px;top:16px;font-size:1.2rem;color:#94a3b8;transition:transform .2s}
  .ku-expandable[open] .ku-chevron{transform:rotate(180deg)}
  .ku-detail{margin-top:12px;padding-top:12px;border-top:1px solid #e2dcec;display:flex;flex-direction:column;gap:8px}
  .ku-detail-row{display:flex;justify-content:space-between;align-items:center;font-size:.82rem}
  .ku-detail-row span{color:#6b6478}
  .ku-detail-row small{font-size:.7rem;color:#94a3b8;font-weight:400}
  .ku-detail-row strong{color:#241f31;font-size:.9rem}
  .ku-stat.green .ku-detail-row strong{color:#2e7d32}
  .ku-stat.blue .ku-detail-row strong{color:#1565c0}
  .ku-stat.amber .ku-detail-row strong{color:#b45309}
  .ku-stat.red .ku-detail-row strong{color:#c62828}
  .ku-sub-row{padding-left:8px}
  .ku-sub-row span{font-size:.75rem}
  .ku-divider{border-top:1px dashed #e2dcec;padding-top:8px;margin-top:4px}
  .ku-detail-empty{color:#94a3b8;font-size:.78rem;text-align:center;padding:4px 0}
  .ku-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:12px;overflow:hidden;margin-bottom:14px}
  .ku-h{margin:0;padding:12px 16px;font-size:1rem;color:#6a1b9a;background:linear-gradient(90deg,#f6f2fb,#fff);border-bottom:1px solid #e2dcec}
  .ku-scroll{overflow:auto;max-height:360px}
  .ku-scroll::-webkit-scrollbar{width:8px;height:8px}
  .ku-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .ku-scroll::-webkit-scrollbar-thumb{background:#b39ddb;border-radius:8px}
  .ku-scroll::-webkit-scrollbar-thumb:hover{background:#6a1b9a}
  .ku-table{width:100%;border-collapse:collapse;font-size:.83rem}
  .ku-table th{text-align:left;padding:8px 12px;font-size:.66rem;text-transform:uppercase;letter-spacing:.5px;color:#7a7488;background:#faf8fd;border-bottom:1px solid #ece8f3;position:sticky;top:0;z-index:2}
  .ku-table td{padding:8px 12px;border-bottom:1px solid #f2eff7}
  .ku-in{color:#2e7d32;font-weight:700}
  .ku-out{color:#c62828;font-weight:700}
  .ku-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.68rem;font-weight:800}
  .ku-chip.in{background:#e8f5e9;color:#2e7d32}
  .ku-chip.out{background:#ffebee;color:#c62828}
  .ku-chip.int{background:#e3f2fd;color:#1565c0}
  .ku-empty{color:#94a3b8;text-align:center;padding:16px !important}
  @media(max-width:900px){.ku-stats{grid-template-columns:1fr 1fr}}
  @media(max-width:560px){.ku-stats{grid-template-columns:1fr}}
`;
