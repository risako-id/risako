import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";
import { workersMapForOrders } from "@/lib/produksi";
import { catatProduksi } from "./actions";
import FormProduksi from "@/components/produksi/FormProduksi";
import { redirect } from "next/navigation";

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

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
    .select("id, name, role")
    .eq("store_id", storeId)
    .in("role", ["produksi", "owner"]);

  const { data: history } = await supabaseServer
    .from("production_orders")
    .select("id, qty_produced, note, created_at, status, product_id, employee_id, validated_by, validated_at")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);

  const employeeIds = new Set<string>();
  history?.forEach(h => {
    if (h.employee_id) employeeIds.add(h.employee_id);
    if (h.validated_by) employeeIds.add(h.validated_by);
  });

  let employeeMap: Record<string, string> = {};
  if (employeeIds.size > 0) {
    const { data: emps } = await supabaseServer
      .from("employees").select("id, name").in("id", Array.from(employeeIds));
    (emps || []).forEach(e => { employeeMap[e.id] = e.name; });
  }

  const productIds = new Set<string>();
  history?.forEach(h => { if (h.product_id) productIds.add(h.product_id); });

  let productMap: Record<string, string> = {};
  if (productIds.size > 0) {
    const { data: prods } = await supabaseServer
      .from("products").select("id, name").in("id", Array.from(productIds));
    (prods || []).forEach(p => { productMap[p.id] = p.name; });
  }

  const workersMap = await workersMapForOrders((history || []).map(h => h.id));

  return (
    <div className="produksi-wrap">
      <style>{`
        .produksi-wrap { width: 100%; max-width: 1000px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.75rem !important; }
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

      <h2 className="section-title">Riwayat Produksi</h2>
      <div className="card table-scroll" style={{ padding: 0 }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Submitter</th>
              <th>Pekerja (shift)</th>
              <th>Produk</th>
              <th>Jumlah</th>
              <th>Status</th>
              <th>Divalidasi Oleh</th>
              <th>Tgl Validasi</th>
            </tr>
          </thead>
          <tbody>
            {history?.map((h) => (
              <tr key={h.id}>
                <td>{tglID(h.created_at)}</td>
                <td>{employeeMap[h.employee_id] || "-"}</td>
                <td>
                  {(workersMap[h.id] || []).length > 0 ? (
                    <span style={{ fontWeight: 600, color: "#6a1b9a" }}>
                      {(workersMap[h.id] || []).join(", ")}
                    </span>
                  ) : (
                    employeeMap[h.employee_id] || "-"
                  )}
                </td>
                <td><strong>{productMap[h.product_id] || "-"}</strong></td>
                <td>{h.qty_produced} pcs</td>
                <td>
                  {h.status === 'pending' ?
                    <span style={{ color: '#f57c00', fontWeight: 'bold' }}>Pending QC</span> :
                    <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>Validated</span>
                  }
                </td>
                <td>{h.validated_by ? (employeeMap[h.validated_by] || "-") : "-"}</td>
                <td>{tglID(h.validated_at)}</td>
              </tr>
            ))}
            {(!history || history.length === 0) && (
              <tr><td colSpan={8} style={{ textAlign: 'center', color: '#888' }}>Belum ada riwayat produksi.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
