import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { validasiProduksi } from "./actions";
import FormValidasi from "@/components/validasi/FormValidasi";
import { redirect } from "next/navigation";

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

export const dynamic = "force-dynamic";

export default async function ValidasiPage() {
  const role = await getCurrentRole();
  if (role !== "owner" && role !== "penjualan") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: penjualData } = await supabaseServer
    .from("employees")
    .select("id, name")
    .eq("store_id", storeId)
    .in("role", ["penjualan", "owner"]);
  
  const { data: pendingProductions } = await supabaseServer
    .from("production_orders")
    .select("id, qty_produced, note, created_at, products(name)")
    .eq("store_id", storeId)
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  return (
    <div className="validasi-wrap">
      <style>{`
        .validasi-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .validasi-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Validasi Hasil Produksi</h1>
      <p style={{ color: '#666' }}>Daftar hasil masak dari Tim Produksi yang menunggu pengecekan dan validasi Anda.</p>

      <div className="card table-scroll" style={{ padding: 0, marginTop: '20px' }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Waktu Masak</th>
              <th>Produk</th>
              <th>Qty Masak</th>
              <th>Catatan Produksi</th>
              <th>Aksi Validasi</th>
            </tr>
          </thead>
          <tbody>
            {pendingProductions?.map((p) => (
              <tr key={p.id}>
                <td>{tglID(p.created_at)}</td>
                <td><strong>{(p.products as any)?.name}</strong></td>
                <td>{p.qty_produced} pcs</td>
                <td>{p.note || "-"}</td>
                <td>
                  <FormValidasi 
                    production_id={p.id} 
                    penjualList={penjualData || []} 
                    action={validasiProduksi} 
                  />
                </td>
              </tr>
            ))}
            {(!pendingProductions || pendingProductions.length === 0) && (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: '#888' }}>Tidak ada produksi yang menunggu validasi.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
