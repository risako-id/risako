import { supabaseServer } from "@/lib/supabase-server";
import { catatOwnerLoan, catatPengeluaran, bayarOwnerLoan } from "./actions";
import FormKeuangan from "@/components/keuangan/FormKeuangan";
import FormBayarOwnerLoan from "@/components/keuangan/FormBayarOwnerLoan";
import PlatformPanel from "@/components/keuangan/PlatformPanel";
import { getCurrentRole, getActiveStoreId } from "@/lib/auth/role";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const INTERNAL = new Set(["transfer", "withdraw", "owner_loan", "owner_loan_repayment"]);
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
  const cashBank = all.filter((a) => a.type !== "liability" && a.kind !== "platform");
  const platforms = all.filter((a) => a.kind === "platform");
  const liabilities = all.filter((a) => a.type === "liability");

  const totalKas = cashBank.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalPlatform = platforms.reduce((s, a) => s + Number(a.balance || 0), 0);
  const totalUtang = liabilities.reduce((s, a) => s + Number(a.balance || 0), 0);

  // Settlement (sumber tunggal: cron TikTok + settlement manual dari PlatformPanel)
  const { data: settlements } = await supabaseServer
    .from("settlements")
    .select(`
      id,
      gross_amount,
      platform_fee,
      discount_amount,
      other_amount,
      net_amount,
      settled_at,
      shop_id,
      ledger_posted,
      platforms (name)
    `)
    .eq("store_id", storeId)
    .eq("status", "SETTLED")
    .order("settled_at", { ascending: false, nullsFirst: false })
    .limit(10);

  // Riwayat transaksi terakhir (kategori internal ditandai chip biru)
  const { data: history } = await supabaseServer
    .from("cash_transactions")
    .select("*, cash_accounts(name, kind)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(15);

  return (
    <div className="ku-wrap">
      <style>{CSS}</style>
      <h1 className="ku-title">Arus Kas & Posisi Dompet</h1>
      <p className="ku-sub">
        Halaman ini mengurus <strong>gerak uang & saldo</strong> — termasuk transfer antar dompet,
        withdraw dari marketplace, dan pinjaman owner. Pendapatan & beban untuk laporan laba ada di
        menu <strong>Laporan Laba</strong>; keduanya tidak tumpang tindih.
      </p>

      <div className="ku-stats">
        <div className="ku-stat green">
          <small>Kas & Bank</small>
          <strong>{rp(totalKas)}</strong>
          <span>{cashBank.length} dompet</span>
        </div>
        <div className="ku-stat blue">
          <small>Saldo Platform (escrow)</small>
          <strong>{rp(totalPlatform)}</strong>
          <span>{platforms.length} dompet platform</span>
        </div>
        <div className="ku-stat red">
          <small>Utang (owner / kredit)</small>
          <strong>{rp(totalUtang)}</strong>
          <span>{liabilities.length} dompet utang</span>
        </div>
      </div>

      <PlatformPanel platforms={platforms} cashBank={cashBank} settlements={settlements || []} />
      <FormKeuangan actionOpex={catatPengeluaran} actionLoan={catatOwnerLoan} cashAccounts={all} />
      <FormBayarOwnerLoan action={bayarOwnerLoan} cashAccounts={all} />

      <div className="ku-card">
        <h2 className="ku-h">🧾 Riwayat Transaksi Terakhir</h2>
        <div className="ku-scroll">
          <table className="ku-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Keterangan</th>
                <th>Dompet</th>
                <th>Jenis</th>
                <th style={{ textAlign: "right" }}>Masuk</th>
                <th style={{ textAlign: "right" }}>Keluar</th>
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
                        {isInternal ? "internal" : h.type === "in" ? "masuk" : "keluar"}
                      </span>
                    </td>
                    <td className="ku-in" style={{ textAlign: "right" }}>
                      {h.type === "in" ? rp(Number(h.amount)) : "-"}
                    </td>
                    <td className="ku-out" style={{ textAlign: "right" }}>
                      {h.type === "out" ? rp(Number(h.amount)) : "-"}
                    </td>
                  </tr>
                );
              })}
              {(!history || history.length === 0) && (
                <tr>
                  <td colSpan={6} className="ku-empty">Belum ada transaksi.</td>
                </tr>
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
  .ku-stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:14px}
  .ku-stat{background:#fff;border:1px solid #e2dcec;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:2px}
  .ku-stat small{font-size:.68rem;letter-spacing:.6px;text-transform:uppercase;color:#7a7488;font-weight:700}
  .ku-stat strong{font-size:1.3rem}
  .ku-stat span{font-size:.74rem;color:#6b6478}
  .ku-stat.green strong{color:#2e7d32}
  .ku-stat.blue strong{color:#1565c0}
  .ku-stat.red strong{color:#c62828}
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
  @media(max-width:760px){.ku-stats{grid-template-columns:1fr}}
`;
