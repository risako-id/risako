import { supabaseServer } from "@/lib/supabase-server";
import { setPackingWorkers } from "./packing-workers";

export async function createShippingBatch(
  storeId: string,
  orderIds: string[],
  actorId: string | null,
  workerIds: string[]
) {
  if (orderIds.length === 0) throw new Error("Pilih minimal 1 order.");

  // Ambil rate dari worker pertama (dinamis dari divisions.commission_rate)
  let rate = 700;
  if (workerIds.length > 0) {
    const { data: emp } = await supabaseServer
      .from("employees")
      .select("divisions(commission_rate)")
      .eq("id", workerIds[0])
      .single();
    if (emp && (emp as any)?.divisions?.commission_rate) {
      rate = Number((emp as any).divisions.commission_rate);
    }
  }

  const totalOrders = orderIds.length;
  const totalFee = totalOrders * rate;

  // Insert Batch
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

  // Update Orders (link ke batch + set printed_at)
  const { error: errOrders } = await supabaseServer
    .from("orders")
    .update({
      shipping_batch_id: batch.id,
      label_printed_at: new Date().toISOString(),
      status: "AWAITING_COLLECTION",
    })
    .in("id", orderIds);
  if (errOrders) throw new Error(errOrders.message);

  // Simpan Pekerja Packing
  await setPackingWorkers(storeId, batch.id, workerIds);

  return { 
    batchId: batch.id, 
    totalOrders: totalOrders,
    totalFee, 
    workerCount: workerIds.length, 
    rate 
  };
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
    .eq("status", "AWAITING_SHIPMENT")
    .is("shipping_batch_id", null)
    .order("created_at", { ascending: true });
  
  if (error) throw new Error(error.message);
  return data || [];
}
