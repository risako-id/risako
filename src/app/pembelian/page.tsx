import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { catatPembelian } from "./actions";
import FormPembelian from "@/components/pembelian/FormPembelian";

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

export const dynamic = "force-dynamic";

export default async function PembelianPage() {
  const storeId = await getActiveStoreId();

  const [rmRes, pkgRes, cashRes, supRes] = await Promise.all([
    supabaseServer.from("raw_materials").select("id, name").eq("store_id", storeId).order("name"),
    supabaseServer.from("packaging_materials").select("id, name").eq("store_id", storeId).order("name"),
    supabaseServer.from("cash_accounts").select("id, name, type").eq("store_id", storeId).eq("is_active", true).order("name"),
    supabaseServer.from("suppliers").select("id, name").eq("store_id", storeId).order("name"),
  ]);

  const { data: history } = await supabaseServer
    .from("purchases")
    .select("*, suppliers(name)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <div className="pembelian-wrap">
      <style>{`
        .pembelian-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.75rem !important; }
          .pembelian-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Pembelian Stok</h1>
      <FormPembelian 
        action={catatPembelian} 
        rawMaterials={rmRes.data || []} 
        packagings={pkgRes.data || []} 
        cashAccounts={cashRes.data || []}
        suppliers={supRes.data || []}
      />

      <h2 className="section-title">Riwayat Pembelian Terakhir</h2>
      <div className="card table-scroll" style={{ padding: 0 }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Supplier</th>
              <th>Keterangan</th>
              <th>Qty</th>
              <th>Total Biaya</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {history?.map((h) => (
              <tr key={h.id}>
                <td>{tglID(h.created_at)}</td>
                <td>{(h.suppliers as any)?.name || "-"}</td>
                <td>{h.note}</td>
                <td>{h.qty}</td>
                <td style={{ fontWeight: 'bold' }}>Rp {h.total_price.toLocaleString('id-ID')}</td>
                <td>
                  {h.payment_status === 'paid' ? 
                    <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>Lunas</span> : 
                    <span style={{ color: '#c62828', fontWeight: 'bold' }}>Hutang</span>
                  }
                </td>
              </tr>
            ))}
            {(!history || history.length === 0) && (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: '#888' }}>Belum ada riwayat pembelian.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
