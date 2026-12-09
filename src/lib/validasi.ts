import { supabaseServer } from "@/lib/supabase-server";
import { getProductionWorkers } from "@/lib/produksi";

export type ValidasiResult = { ok: boolean; message: string };

export async function applyValidasi(
  storeId: string,
  productionId: string,
  validatorId: string,
  wasteQty: number,
  wasteReason: string
): Promise<ValidasiResult> {
  // 1. Ambil order + submitter (jejak audit)
  const { data: po } = await supabaseServer
    .from("production_orders")
    .select("id, product_id, qty_produced, status, employee_id")
    .eq("id", productionId)
    .eq("store_id", storeId)
    .single();
  if (!po) return { ok: false, message: "Data produksi tidak ditemukan di toko aktif." };
  if (po.status !== "pending") return { ok: false, message: "Produksi ini sudah divalidasi." };

  // 2. Nama submitter & validator + daftar pekerja (untuk note)
  const [workerRows, empRows] = await Promise.all([
    getProductionWorkers(productionId),
    supabaseServer
      .from("employees")
      .select("id, name")
      .in("id", [validatorId, po.employee_id].filter(Boolean)),
  ]);

  const empMap = new Map((empRows.data || []).map((e: any) => [e.id, e.name]));
  const actorName = empMap.get(po.employee_id) ?? null; // submitter = actor (aturan 6)
  const validatorName = empMap.get(validatorId) ?? "-";
  const workerNames = workerRows.map((w) => w.name).join(", ") || "-";

  // 3. Tandai validated
  const { error: eu } = await supabaseServer
    .from("production_orders")
    .update({
      status: "validated",
      validated_by: validatorId,
      validated_at: new Date().toISOString(),
    })
    .eq("id", productionId);
  if (eu) return { ok: false, message: eu.message };

  // 4. Cari SKU produk
  const { data: sku } = await supabaseServer
    .from("skus")
    .select("id")
    .eq("product_id", po.product_id)
    .eq("store_id", storeId)
    .limit(1)
    .maybeSingle();
  if (!sku) return { ok: false, message: "SKU produk tidak ditemukan di toko aktif." };

  // 5. Note standar: memuat pekerja + validator (aturan 3 & 6)
  const baseNote = `Produksi divalidasi: ${po.qty_produced} pcs (order ${productionId}) | Pekerja: ${workerNames} | Validator: ${validatorName}`;

  // 6. Keluarkan bahan baku (resep)
  const { data: recipes } = await supabaseServer
    .from("recipes")
    .select("raw_material_id, quantity_needed")
    .eq("sku_id", sku.id)
    .eq("store_id", storeId);

  for (const rec of recipes || []) {
    const { error } = await supabaseServer.from("raw_material_movements").insert({
      raw_material_id: rec.raw_material_id,
      movement_type: "production",
      qty_change: -(Number(rec.quantity_needed) * po.qty_produced),
      note: baseNote,
      actor_name: actorName,
    });
    if (error) return { ok: false, message: `Gagal catat mutasi bahan: ${error.message}` };
  }

  // 7. Tambah stok produk jadi
  const { error: eStock } = await supabaseServer.from("stock_movements").insert({
    sku_id: sku.id,
    movement_type: "production",
    qty_change: po.qty_produced,
    note: baseNote,
    actor_name: actorName,
  });
  if (eStock) return { ok: false, message: `Gagal catat stok produk: ${eStock.message}` };

  // 8. Waste (jika ada)
  if (wasteQty > 0) {
    const { error: eWaste } = await supabaseServer.from("production_wastes").insert({
      production_order_id: productionId,
      store_id: storeId,
      qty: wasteQty,
      reason: wasteReason || "Tanpa keterangan",
    });
    if (eWaste) return { ok: false, message: `Gagal catat waste: ${eWaste.message}` };

    const wasteNote = `Waste divalidasi: ${wasteQty} pcs (${wasteReason || "tanpa alasan"}) | Pekerja: ${workerNames} | Validator: ${validatorName} | Order ${productionId}`;
    const { error: eWasteStock } = await supabaseServer.from("stock_movements").insert({
      sku_id: sku.id,
      movement_type: "waste",
      qty_change: -wasteQty,
      note: wasteNote,
      actor_name: actorName,
    });
    if (eWasteStock) return { ok: false, message: `Gagal catat mutasi waste: ${eWasteStock.message}` };
  }

  return { ok: true, message: "" };
}
