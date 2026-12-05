import { supabaseServer } from "@/lib/supabase-server";

export type ValidasiResult = { ok: boolean; message: string };

export async function applyValidasi(
  storeId: string,
  productionId: string,
  validatorId: string,
  wasteQty: number,
  wasteReason: string
): Promise<ValidasiResult> {
  const { data: po } = await supabaseServer
    .from("production_orders")
    .select("id, product_id, qty_produced, status")
    .eq("id", productionId)
    .eq("store_id", storeId)
    .single();
  if (!po) return { ok: false, message: "Data produksi tidak ditemukan di toko aktif." };
  if (po.status !== "pending") return { ok: false, message: "Produksi ini sudah divalidasi." };

  const { error: eu } = await supabaseServer
    .from("production_orders")
    .update({ status: "validated", validated_by: validatorId, validated_at: new Date().toISOString() })
    .eq("id", productionId);
  if (eu) return { ok: false, message: eu.message };

  const { data: sku } = await supabaseServer
    .from("skus")
    .select("id")
    .eq("product_id", po.product_id)
    .eq("store_id", storeId)
    .limit(1)
    .maybeSingle();
  if (!sku) return { ok: false, message: "SKU produk tidak ditemukan di toko aktif." };

  const { data: recipes } = await supabaseServer
    .from("recipes")
    .select("raw_material_id, quantity_needed")
    .eq("sku_id", sku.id)
    .eq("store_id", storeId);

  for (const rec of recipes || []) {
    await supabaseServer.from("raw_material_movements").insert({
      raw_material_id: rec.raw_material_id,
      movement_type: "production",
      qty_change: -(Number(rec.quantity_needed) * po.qty_produced),
      note: `Produksi divalidasi: ${po.qty_produced} pcs (order ${productionId})`,
    });
  }

  await supabaseServer.from("stock_movements").insert({
    sku_id: sku.id,
    movement_type: "production",
    qty_change: po.qty_produced,
    note: `Hasil Produksi divalidasi: ${po.qty_produced} pcs (order ${productionId})`,
  });

  if (wasteQty > 0) {
    await supabaseServer.from("production_wastes").insert({
      production_order_id: productionId,
      store_id: storeId,
      qty: wasteQty,
      reason: wasteReason || "Tanpa keterangan",
    });
    await supabaseServer.from("stock_movements").insert({
      sku_id: sku.id,
      movement_type: "waste",
      qty_change: -wasteQty,
      note: `Waste divalidasi: ${wasteReason || "tanpa alasan"} (order ${productionId})`,
    });
  }

  return { ok: true, message: "" };
}
