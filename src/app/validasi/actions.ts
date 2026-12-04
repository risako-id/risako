"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function validasiProduksi(fd: FormData) {
  const production_id = String(fd.get("production_id"));
  const validator_id = String(fd.get("validator_id"));
  const waste_qty = Number(fd.get("waste_qty") || 0);
  const waste_reason = String(fd.get("waste_reason") || "").trim();

  if (!production_id || !validator_id) return;

  const storeId = await getActiveStoreId();

  // 1. Ambil data produksi (validasi milik toko aktif)
  const { data: po } = await supabaseServer
    .from("production_orders")
    .select("product_id, qty_produced, employee_id")
    .eq("id", production_id)
    .eq("store_id", storeId)
    .single();
  if (!po) throw new Error("Data produksi tidak ditemukan di toko aktif.");

  // 2. Update status → validated
  const { error: errUpdate } = await supabaseServer.from("production_orders").update({
    status: 'validated',
    validated_by: validator_id,
    validated_at: new Date().toISOString()
  }).eq("id", production_id);
  if (errUpdate) throw new Error(errUpdate.message);

  // 3. Cari SKU dari produk ini (milik toko aktif)
  const { data: sku } = await supabaseServer
    .from("skus")
    .select("id")
    .eq("product_id", po.product_id)
    .eq("store_id", storeId)
    .limit(1)
    .single();
  if (!sku) throw new Error("SKU produk tidak ditemukan di toko aktif.");

  // 4. BACKFLUSH: potong bahan baku sesuai resep (BARU SEKARANG, saat validasi)
  const { data: recipes } = await supabaseServer
    .from("recipes")
    .select("raw_material_id, quantity_needed")
    .eq("sku_id", sku.id)
    .eq("store_id", storeId);

  for (const rec of recipes || []) {
    await supabaseServer.from("raw_material_movements").insert({
      raw_material_id: rec.raw_material_id,
      movement_type: 'production',
      qty_change: -(Number(rec.quantity_needed) * po.qty_produced),
      note: `Produksi divalidasi: ${po.qty_produced} pcs (order ${production_id})`
    });
  }

  // 5. Tambah stok produk jadi
  await supabaseServer.from("stock_movements").insert({
    sku_id: sku.id,
    movement_type: 'production',
    qty_change: po.qty_produced,
    note: `Hasil Produksi divalidasi: ${po.qty_produced} pcs (order ${production_id})`
  });

  // 6. Handle waste (kurangi stok jadi yang baru ditambah)
  if (waste_qty > 0) {
    await supabaseServer.from("production_wastes").insert({
      production_order_id: production_id,
      store_id: storeId,
      qty: waste_qty,
      reason: waste_reason || "Tanpa keterangan"
    });

    await supabaseServer.from("stock_movements").insert({
      sku_id: sku.id,
      movement_type: "waste",
      qty_change: -waste_qty,
      note: `Waste divalidasi: ${waste_reason || 'tanpa alasan'} (order ${production_id})`
    });
  }

  revalidatePath("/validasi");
  revalidatePath("/produksi");
  revalidatePath("/produk");
  revalidatePath("/bahan-baku");
}
