import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { tambahBahanBaku, koreksiStokBahan } from "./actions";
import FormBahanBaku from "@/components/bahan-baku/FormBahanBaku";
import TabelBahanBaku from "@/components/bahan-baku/TabelBahanBaku";

export const dynamic = "force-dynamic";

export default async function BahanBakuPage() {
  const storeId = await getActiveStoreId();

  const { data, error } = await supabaseServer
    .from("raw_materials")
    .select("id, name, unit, stock_qty, min_stock, avg_cost")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) return <div className="card text-red">Error: {error.message}</div>;

  return (
    <div className="bahan-wrap">
      <style>{`
        .bahan-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .bahan-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Bahan Baku Dapur</h1>
      <FormBahanBaku action={tambahBahanBaku} />
      <h2 className="section-title">Daftar Bahan Baku</h2>
      <div className="table-scroll">
        <TabelBahanBaku rows={data || []} actionKoreksi={koreksiStokBahan} />
      </div>
    </div>
  );
}
