"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function catatProduksi(fd: FormData) {
  const sku_id = String(fd.get("sku_id"));
  const employee_id = String(fd.get("employee_id"));
  const qty_produced = Number(fd.get("qty_produced") || 0);
  const note = String(fd.get("note") || "").trim();
  
  if (!sku_id || !employee_id || qty_produced <= 0) return;

  const storeId = await getActiveStoreId();

  // Validasi SKU milik toko aktif
  const { data: skuData } = await supabaseServer
    .from("skus")
    .select("product_id")
    .eq("id", sku_id)
    .eq("store_id", storeId)
    .single();
  if (!skuData) throw new Error("Produk tidak ditemukan di toko aktif.");

  const { error } = await supabaseServer.from("production_orders").insert({
    store_id: storeId,
    product_id: skuData.product_id,
    employee_id,
    qty_produced,
    note: note || "Produksi Harian",
  });

  if (error) throw new Error(error.message);
  revalidatePath("/produksi");
  revalidatePath("/produk");
  revalidatePath("/validasi");
}
