import { supabaseServer } from "@/lib/supabase-server";
import { setPackingWorkers } from "./packing-workers";

export async function createShippingBatch(
  storeId: string,
  orderIds: string[],
  actorId: string | null,
  workerIds: string[]
) {
  if (orderIds.length === 0) throw new Error("Pilih minimal 1 order.");

  // 1. Ambil rate packing dari divisi (dinamis)
  // Asumsi: semua worker packing punya rate yang sama. Kita ambil dari worker pertama.
  let rate = 700; // Default fallback
  if (workerIds.length > 0) {
    const { data: emp } = await supabaseServer
      .from("employees")
      .select("divisions(commission_rate)")
      .eq("id", workerIds[0])
      .single();
    if ((emp?.divisions as any)?.commission_rate) {
      rate = Number((emp.divisions as any).commission_rate);
    }
  }

  const totalOrders = orderIds.length;
  const totalFee = totalOrders * rate;

  // 2. Insert Batch
  const { data: batch, error: errBatch } = await supabaseServer
    .from("shipping_batches")
    .insert({
      store_id: storeId,
      created_by: actorId,
      total_orders: totalOrders,
      total_fee: totalFee,
      status: "printed",
    })
    .select("id")
    .single();
  if (errBatch) throw new Error(errBatch.message);

  // 3. Update Orders (link ke batch + set printed_at)
  const { error: errOrders } = await supabaseServer
    .from("orders")
    .update({
      shipping_batch_id: batch.id,
      label_printed_at: new Date().toISOString(),
      status: "AWAITING_COLLECTION", // Update status sesuai request
    })
    .in("id", orderIds);
  if (errOrders) throw new Error(errOrders.message);

  // 4. Simpan Pekerja Packing
  await setPackingWorkers(storeId, batch.id, workerIds);

  return { batchId: batch.id, totalFee, workerCount: workerIds.length };
}

export async function getReadyToShipOrders(storeId: string) {
  const { data, error } = await supabaseServer
    .from("orders")
    .select(`
      id, external_order_id, created_at, total_amount, status,
      platforms(name),
      order_items(quantity, skus(sku_code, products(name)))
    `)
    .eq("store_id", storeId)
    .eq("status", "AWAITING_SHIPMENT") // Status dari webhook TikTok
    .is("shipping_batch_id", null) // Belum masuk batch
    .order("created_at", { ascending: true }); // Yang lama dulu
  
  if (error) throw new Error(error.message);
  return data || [];
}
