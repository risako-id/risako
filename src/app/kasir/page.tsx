import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { isSpendable } from "@/lib/accounts";
import { prosesKasir } from "./actions";
import FormKasir from "@/components/kasir/FormKasir";

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

export const dynamic = "force-dynamic";

export default async function KasirPage() {
  const storeId = await getActiveStoreId();

  const { data: skusData } = await supabaseServer
    .from("skus")
    .select("id, sku_code, sell_price, products(name)")
    .eq("store_id", storeId);
  const skus = (skusData || []).map(s => ({
    id: s.id, name: (s.products as any)?.name, sku_code: s.sku_code, sell_price: s.sell_price
  }));

  const { data: cashData } = await supabaseServer
    .from("cash_accounts")
    .select("id, name, kind, is_active")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .order("name");
  const cashAccounts = (cashData || []).filter(isSpendable);

  const { data: offlinePlatform } = await supabaseServer
    .from("platforms").select("id").eq("name", "Offline").maybeSingle();

  let orders: any[] = [];
  if (offlinePlatform) {
    const { data } = await supabaseServer
      .from("orders")
      .select(`
        id, external_order_id, total_amount, created_at,
        order_items (quantity, skus (sku_code, products(name)))
      `)
      .eq("store_id", storeId)
      .eq("platform_id", offlinePlatform.id)
      .order("created_at", { ascending: false })
      .limit(10);
    orders = data || [];
  }

  return (
    <div className="kasir-wrap">
      <style>{`
        .kasir-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .kasir-table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .kasir-title { font-size: 1.25rem !important; }
          .kasir-sub { font-size: 1.05rem !important; margin-top: 16px !important; }
          .kasir-table th, .kasir-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .kasir-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="kasir-title">Kasir Offline</h1>
      <FormKasir action={prosesKasir} skus={skus} cashAccounts={cashAccounts} />

      <h2 className="kasir-sub">Riwayat Transaksi Offline Terakhir</h2>
      <div className="card kasir-table-scroll" style={{ padding: 0 }}>
        <table className="kasir-table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>ID Transaksi</th>
              <th>Produk</th>
              <th>Qty</th>
              <th>Total (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {orders?.map((o) => (
              <tr key={o.id}>
                <td>{tglID(o.created_at)}</td>
                <td>{o.external_order_id}</td>
                <td>
                  {o.order_items?.map((item: any, i: number) => (
                    <div key={i}>{item.skus?.products?.name}</div>
                  ))}
                </td>
                <td>{o.order_items?.[0]?.quantity} pcs</td>
                <td style={{ color: '#2e7d32', fontWeight: 'bold' }}>{o.total_amount.toLocaleString('id-ID')}</td>
              </tr>
            ))}
            {(!orders || orders.length === 0) && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: '#888' }}>Belum ada transaksi offline.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
