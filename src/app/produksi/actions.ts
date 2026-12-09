"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";
import { activeProductionWorkers, validateManualWorkers, setProductionWorkers } from "@/lib/produksi";

export async function catatProduksi(fd: FormData) {
  const sku_id = String(fd.get("sku_id") || "");
  const qty_produced = Number(fd.get("qty_produced") || 0);
  const note = String(fd.get("note") || "").trim();
  const manualIds = fd.getAll("worker_ids").map(String).filter(Boolean);
  const legacyId = String(fd.get("employee_id") || "");

  if (!sku_id) throw new Error("Pilih produk.");
  if (qty_produced <= 0) throw new Error("Jumlah harus lebih dari 0.");

  const storeId = await getActiveStoreId();
  const emp = await getCurrentEmployee();
  if (!emp) throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
  const isOwner = emp.role === "owner";

  const { data: skuData } = await supabaseServer
    .from("skus")
    .select("product_id")
    .eq("id", sku_id)
    .eq("store_id", storeId)
    .single();
  if (!skuData) throw new Error("Produk tidak ditemukan di toko aktif.");

  let workers;
  try {
    if (isOwner) {
      const ids = manualIds.length > 0 ? manualIds : legacyId ? [legacyId] : [];
      workers = await validateManualWorkers(storeId, ids);
    } else {
      workers = await activeProductionWorkers(storeId);
      if (workers.length === 0) {
        throw new Error(
          "Kamu tidak sedang dalam shift absen hari ini. Check-in dulu, atau minta owner mencatat lewat form ini sebagai backup."
        );
      }
    }
  } catch (e: any) {
    throw new Error(e?.message || "Gagal menentukan pekerja produksi.");
  }

  const names = workers.map((w) => w.name).join(", ");
  const { data: order, error } = await supabaseServer
    .from("production_orders")
    .insert({
      store_id: storeId,
      product_id: skuData.product_id,
      employee_id: emp.id,
      qty_produced,
      note: `${note || "Produksi Harian"} | Pekerja: ${names}`,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  try {
    await setProductionWorkers(storeId, order.id, workers.map((w) => w.id));
  } catch (e: any) {
    throw new Error(`Produksi tercatat, tapi gagal menyimpan daftar pekerja: ${e?.message}`);
  }

  revalidatePath("/produksi");
  revalidatePath("/produk");
  revalidatePath("/validasi");
  revalidatePath("/kiosk/produksi");
}
