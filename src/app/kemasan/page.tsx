import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { tambahKemasan, koreksiStokKemasan } from "./actions";
import FormKemasan from "@/components/kemasan/FormKemasan";
import TabelKemasan from "@/components/kemasan/TabelKemasan";

export const dynamic = "force-dynamic";

export default async function KemasanPage() {
  const storeId = await getActiveStoreId();

  const { data, error } = await supabaseServer
    .from("packaging_materials")
    .select("id, name, unit, stock_qty, min_stock, avg_cost")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) {
    return <div className="card text-red">Error: {error.message}</div>;
  }

  return (
    <div className="kemasan-wrap">
      <style>{`
        .kemasan-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .kemasan-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Gudang Kemasan</h1>
      <FormKemasan action={tambahKemasan} />
      <h2 className="section-title">Daftar Kemasan</h2>
      <div className="table-scroll">
        <TabelKemasan rows={data || []} actionKoreksi={koreksiStokKemasan} />
      </div>
    </div>
  );
}
