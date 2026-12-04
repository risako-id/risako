import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { bayarHutang } from "./actions";
import FormBayarHutang from "@/components/hutang/FormBayarHutang";
import { redirect } from "next/navigation";

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

export const dynamic = "force-dynamic";

export default async function HutangPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  // Tampilkan SEMUA dompet aktif milik toko aktif (tanpa filter type)
  // Validasi tipe asset dilakukan di actions.ts saat submit
  const { data: cashAccounts } = await supabaseServer
    .from("cash_accounts")
    .select("id, name")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .order("name");

  const { data: debts } = await supabaseServer
    .from("supplier_debts")
    .select(`
      id, total_amount, paid_amount, remaining_amount, due_date, status, created_at,
      suppliers (name),
      purchases (note, item_type)
    `)
    .eq("store_id", storeId)
    .neq("status", "paid")
    .order("due_date", { ascending: true });

  return (
    <div className="hutang-wrap">
      <style>{`
        .hutang-wrap { width: 100%; max-width: 1000px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .page-title { font-size: 1.25rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.75rem !important; }
          .hutang-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Hutang Supplier</h1>
      <p style={{ color: '#666', marginTop: '-10px' }}>Daftar tagihan supplier yang belum lunas.</p>

      <div className="card table-scroll" style={{ padding: 0, marginTop: '20px' }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Tgl Transaksi</th>
              <th>Supplier</th>
              <th>Keterangan</th>
              <th>Total Hutang</th>
              <th>Sisa Hutang</th>
              <th>Jatuh Tempo</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {debts?.map((d) => {
              const isOverdue = d.due_date && new Date(d.due_date) < new Date();
              return (
                <tr key={d.id}>
                  <td>{tglID(d.created_at)}</td>
                  <td><strong>{(d.suppliers as any)?.name}</strong></td>
                  <td>{(d.purchases as any)?.note || "-"}</td>
                  <td>Rp {Number(d.total_amount).toLocaleString('id-ID')}</td>
                  <td style={{ color: '#c62828', fontWeight: 'bold' }}>Rp {Number(d.remaining_amount).toLocaleString('id-ID')}</td>
                  <td style={{ color: isOverdue ? '#c62828' : 'inherit', fontWeight: isOverdue ? 'bold' : 'normal' }}>
                    {tglID(d.due_date)} {isOverdue && "(Lewat)"}
                  </td>
                  <td>
                    <span style={{ background: d.status === 'partial' ? '#fff3e0' : '#ffebee', color: d.status === 'partial' ? '#e65100' : '#c62828', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
                      {d.status === 'partial' ? 'Dicicil' : 'Belum Bayar'}
                    </span>
                  </td>
                  <td>
                    <FormBayarHutang action={bayarHutang} debt={d} cashAccounts={cashAccounts || []} />
                  </td>
                </tr>
              );
            })}
            {(!debts || debts.length === 0) && (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: '20px', color: '#888' }}>Tidak ada hutang supplier. Semua lunas!</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
