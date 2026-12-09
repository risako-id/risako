import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { tambahProduk, editProduk, hapusProduk } from "./actions";
import TabelInventori, { type InvRow } from "@/components/shared/TabelInventori";
import { ACCENTS, accVars, invCss, StatCard } from "@/components/shared/inventory-ui-base";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ProdukPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const storeId = await getActiveStoreId();
  const accent = ACCENTS.produk;

  const { data, error } = await supabaseServer
    .from("skus")
    .select("id, sku_code, variant_name, stock_qty, min_stock, sell_price, cost_price, products(name)")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) return <div className="card text-red">Error: {error.message}</div>;

  const rows: InvRow[] = (data || []).map((r: any) => ({
    id: r.id,
    name: r.products?.name || r.sku_code,
    sub: r.sku_code + (r.variant_name ? ` • ${r.variant_name}` : ""),
    unit: "pcs",
    stock_qty: Number(r.stock_qty),
    min_stock: Number(r.min_stock),
    price: Number(r.sell_price),
    cost: Number(r.cost_price),
  }));

  const menipis = rows.filter((r) => r.stock_qty > 0 && r.stock_qty <= r.min_stock).length;
  const habis = rows.filter((r) => r.stock_qty <= 0).length;
  const nilaiModal = rows.reduce((s, r) => s + r.stock_qty * (r.cost || 0), 0);
  const rp = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

  return (
    <div style={{ width: "100%", maxWidth: 1000, margin: "0 auto", ...accVars(accent) }}>
      <style>{invCss}</style>

      <div style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: "1.4rem" }}>🍱 Produk & Stok Jadi</h1>
        <p style={{ margin: "4px 0 0", fontSize: ".85rem", color: "#7a7488" }}>
          Stok barang jadi, harga jual, dan riwayat mutasi per SKU — termasuk penjualan marketplace.
        </p>
      </div>

      <div className="inv-stats">
        <StatCard icon="🏷️" label="Total SKU" value={String(rows.length)} href="/produk" />
        <StatCard icon="⚠️" label="Stok Menipis" value={String(menipis)} href="/produk?stok=menipis" tone="warn" />
        <StatCard icon="🚫" label="Stok Habis" value={String(habis)} href="/produk?stok=habis" tone="bad" />
        <StatCard icon="💰" label="Nilai Modal Stok" value={rp(nilaiModal)} />
      </div>

      <TabelInventori
        kind="produk"
        rows={rows}
        accent={accent}
        entityLabel="Produk"
        initialStock={(sp.stok as string) || ""}
        actions={{ tambah: tambahProduk, edit: editProduk, hapus: hapusProduk }}
      />
    </div>
  );
}
