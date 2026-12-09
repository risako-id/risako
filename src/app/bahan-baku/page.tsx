import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { tambahBahanBaku, koreksiStokBahan, editBahanBaku, hapusBahanBaku } from "./actions";
import TabelInventori, { type InvRow } from "@/components/shared/TabelInventori";
import { ACCENTS, accVars, invCss, StatCard } from "@/components/shared/inventory-ui-base";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function BahanBakuPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const storeId = await getActiveStoreId();
  const accent = ACCENTS.bahan;

  const { data, error } = await supabaseServer
    .from("raw_materials")
    .select("id, name, unit, stock_qty, min_stock, avg_cost")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) return <div className="card text-red">Error: {error.message}</div>;

  const rows: InvRow[] = (data || []).map((r: any) => ({
    id: r.id,
    name: r.name,
    sub: null,
    unit: r.unit,
    stock_qty: Number(r.stock_qty),
    min_stock: Number(r.min_stock),
    price: Number(r.avg_cost),
  }));

  const menipis = rows.filter((r) => r.stock_qty > 0 && r.stock_qty <= r.min_stock).length;
  const habis = rows.filter((r) => r.stock_qty <= 0).length;
  const nilai = rows.reduce((s, r) => s + r.stock_qty * r.price, 0);
  const rp = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

  return (
    <div style={{ width: "100%", maxWidth: 1000, margin: "0 auto", ...accVars(accent) }}>
      <style>{invCss}</style>

      <div style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: "1.4rem" }}>🥩 Bahan Baku Dapur</h1>
        <p style={{ margin: "4px 0 0", fontSize: ".85rem", color: "#7a7488" }}>
          Kelola stok bahan, koreksi fisik, dan telusuri setiap mutasi lewat riwayat.
        </p>
      </div>

      <div className="inv-stats">
        <StatCard icon="🧺" label="Total Bahan" value={String(rows.length)} href="/bahan-baku" />
        <StatCard icon="⚠️" label="Stok Menipis" value={String(menipis)} href="/bahan-baku?stok=menipis" tone="warn" />
        <StatCard icon="🚫" label="Stok Habis" value={String(habis)} href="/bahan-baku?stok=habis" tone="bad" />
        <StatCard icon="💰" label="Nilai Stok" value={rp(nilai)} />
      </div>

      <TabelInventori
        kind="bahan"
        rows={rows}
        accent={accent}
        entityLabel="Bahan Baku"
        initialStock={(sp.stok as string) || ""}
        actions={{ tambah: tambahBahanBaku, edit: editBahanBaku, hapus: hapusBahanBaku, koreksi: koreksiStokBahan }}
      />
    </div>
  );
}
