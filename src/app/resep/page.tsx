import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { hapusResepBahan, hapusResepKemasan } from "./actions";
import FormResep from "@/components/resep/FormResep";
import { getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ResepPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const [skusRes, rmRes, pkgRes, recipeRes, recipePkgRes] = await Promise.all([
    supabaseServer.from("skus").select("id, sku_code, products(name)").eq("store_id", storeId),
    supabaseServer.from("raw_materials").select("id, name").eq("store_id", storeId),
    supabaseServer.from("packaging_materials").select("id, name").eq("store_id", storeId),
    supabaseServer.from("recipes").select("id, quantity_needed, skus(sku_code, products(name)), raw_materials(name, unit)").eq("store_id", storeId),
    supabaseServer.from("recipe_packagings").select("id, quantity_needed, deduct_on, skus(sku_code, products(name)), packaging_materials(name, unit)").eq("store_id", storeId),
  ]);

  const skus = (skusRes.data || []).map(s => ({
    id: s.id, name: (s.products as any)?.name || "Unknown", sku_code: s.sku_code
  }));

  return (
    <div className="resep-wrap">
      <style>{`
        .resep-wrap { width: 100%; max-width: 1000px; margin: 0 auto; }
        .resep-cols { display: flex; gap: 20px; flex-wrap: wrap; margin-top: 30px; }
        .resep-card { flex: 1; min-width: 320px; padding: 0; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .resep-cols { flex-direction: column; gap: 12px; }
          .resep-card { min-width: 0; }
          .page-title { font-size: 1.25rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .resep-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Manajemen Resep (BOM)</h1>

      <FormResep
        skus={skus}
        rawMaterials={rmRes.data || []}
        packagings={pkgRes.data || []}
      />

      <div className="resep-cols">
        <div className="card resep-card">
          <h3 style={{ padding: '15px', margin: 0, borderBottom: '1px solid #eee' }}>Daftar Resep Dapur</h3>
          <div className="table-scroll">
            <table className="resp-table">
              <thead><tr><th>Produk</th><th>Bahan</th><th>Qty</th><th>Aksi</th></tr></thead>
              <tbody>
                {recipeRes.data?.map(r => (
                  <tr key={r.id}>
                    <td><strong>{(r.skus as any)?.products?.name}</strong> ({(r.skus as any)?.sku_code})</td>
                    <td>{(r.raw_materials as any)?.name}</td>
                    <td>{r.quantity_needed} {(r.raw_materials as any)?.unit}</td>
                    <td>
                      <form action={async () => { "use server"; await hapusResepBahan(r.id); }}>
                        <button type="submit" style={{ background: '#c62828', padding: '5px 10px', fontSize: '0.8rem' }}>Hapus</button>
                      </form>
                    </td>
                  </tr>
                ))}
                {(!recipeRes.data || recipeRes.data.length === 0) && (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: '20px', color: '#888' }}>Belum ada resep dapur.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card resep-card">
          <h3 style={{ padding: '15px', margin: 0, borderBottom: '1px solid #eee' }}>Daftar Resep Packing</h3>
          <div className="table-scroll">
            <table className="resp-table">
              <thead><tr><th>Produk</th><th>Kemasan</th><th>Qty</th><th>Potong Di</th><th>Aksi</th></tr></thead>
              <tbody>
                {recipePkgRes.data?.map(r => (
                  <tr key={r.id}>
                    <td><strong>{(r.skus as any)?.products?.name}</strong> ({(r.skus as any)?.sku_code})</td>
                    <td>{(r.packaging_materials as any)?.name}</td>
                    <td>{r.quantity_needed} {(r.packaging_materials as any)?.unit}</td>
                    <td>
                      <span style={{
                        padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold',
                        background: r.deduct_on === 'all' ? '#fff3cd' : '#e2e3e5',
                        color: r.deduct_on === 'all' ? '#856404' : '#383d41',
                      }}>
                        {r.deduct_on === 'all' ? 'ONLINE + KASIR' : 'ONLINE'}
                      </span>
                    </td>
                    <td>
                      <form action={async () => { "use server"; await hapusResepKemasan(r.id); }}>
                        <button type="submit" style={{ background: '#c62828', padding: '5px 10px', fontSize: '0.8rem' }}>Hapus</button>
                      </form>
                    </td>
                  </tr>
                ))}
                {(!recipePkgRes.data || recipePkgRes.data.length === 0) && (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: '#888' }}>Belum ada resep packing.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
