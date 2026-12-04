import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";
import { catatProduksi } from "./actions";
import FormProduksi from "@/components/produksi/FormProduksi";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProduksiPage() {
  const currentEmployee = await getCurrentEmployee();
  if (currentEmployee?.role !== "owner" && currentEmployee?.role !== "produksi") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: skusData } = await supabaseServer
    .from("skus")
    .select("id, sku_code, products(name)")
    .eq("store_id", storeId);
  const skus = (skusData || []).map(s => ({ id: s.id, name: (s.products as any)?.name, sku_code: s.sku_code }));

  const { data: karyawanData } = await supabaseServer
    .from("employees")
    .select("id, name")
    .eq("store_id", storeId)
    .in("role", ["produksi", "owner"]);

  const { data: history } = await supabaseServer
    .from("production_orders")
    .select("id, qty_produced, note, created_at, status, products(name), employees(name)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <div className="produksi-wrap">
      <style>{`
        .produksi-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .produksi-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Dapur Produksi</h1>
      <FormProduksi 
        action={catatProduksi} 
        skus={skus} 
        karyawan={karyawanData || []} 
        currentEmployee={currentEmployee} 
      />

      <h2 className="section-title">Riwayat Produksi Terakhir</h2>
      <div className="card table-scroll" style={{ padding: 0 }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Juru Masak</th>
              <th>Produk</th>
              <th>Jumlah</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {history?.map((h) => (
              <tr key={h.id}>
                <td>{new Date(h.created_at).toLocaleString('id-ID')}</td>
                <td>{(h.employees as any)?.name || "-"}</td>
                <td><strong>{(h.products as any)?.name}</strong></td>
                <td>{h.qty_produced} pcs</td>
                <td>
                  {h.status === 'pending' ? 
                    <span style={{ color: '#f57c00', fontWeight: 'bold' }}>Pending QC</span> : 
                    <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>Validated</span>
                  }
                </td>
              </tr>
            ))}
            {(!history || history.length === 0) && (
              <tr><td colSpan={5} style={{ textAlign: 'center', color: '#888' }}>Belum ada riwayat produksi.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
