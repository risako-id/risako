import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { tambahSupplier } from "./actions";
import FormSupplier from "@/components/supplier/FormSupplier";
import TabelSupplier from "@/components/supplier/TabelSupplier";

export const dynamic = "force-dynamic";

export default async function SupplierPage() {
  const storeId = await getActiveStoreId();

  const { data, error } = await supabaseServer
    .from("suppliers")
    .select("id, name, contact")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) return <div className="card text-red">Error: {error.message}</div>;

  return (
    <div className="supplier-wrap">
      <style>{`
        .supplier-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .supplier-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Master Supplier</h1>
      <FormSupplier action={tambahSupplier} />
      <h2 className="section-title">Daftar Supplier</h2>
      <div className="table-scroll">
        <TabelSupplier rows={data || []} />
      </div>
    </div>
  );
}
