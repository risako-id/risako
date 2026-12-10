"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";
import { createShippingBatch } from "@/lib/shipping-batch";
import { activePackingWorkers } from "@/lib/packing-workers";

export async function getReadyToPrintOrders() {
  const storeId = await getActiveStoreId();
  
  const { data, error } = await supabaseServer
    .from("orders")
    .select(`
      id, external_order_id, created_at, total_amount, status, shop_id,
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

export async function eksekusiBatchResi(orderIds: string[]) {
  if (!orderIds || orderIds.length === 0) {
    return { ok: false, message: "Pilih minimal 1 order." };
  }

  try {
    const storeId = await getActiveStoreId();
    const emp = await getCurrentEmployee();
    
    // Ambil worker packing aktif (divisi penjualan yang absen hari ini)
    const workers = await activePackingWorkers(storeId);
    const workerIds = workers.map(w => w.id);

    const result = await createShippingBatch(storeId, orderIds, emp?.id || null, workerIds);

    revalidatePath("/pesanan?tab=cetak-resi");
    revalidatePath("/kiosk/packing");

    return { 
      ok: true, 
      message: `Batch berhasil! ${result.totalOrders} resi dicetak. Upah packing: Rp ${result.totalFee.toLocaleString('id-ID')} (${result.workerCount} pekerja)`,
      batchId: result.batchId 
    };
  } catch (e: any) {
    return { ok: false, message: e.message || "Gagal membuat batch." };
  }
}
