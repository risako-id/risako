"use server";
import { revalidatePath } from "next/cache";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { applyValidasi } from "@/lib/validasi";

export async function validasiProduksi(fd: FormData) {
  const role = await getCurrentRole();
  if (role !== "owner" && role !== "penjualan") throw new Error("Tidak berwenang melakukan validasi.");

  const production_id = String(fd.get("production_id") || "");
  const validator_id = String(fd.get("validator_id") || "");
  const waste_qty = Number(fd.get("waste_qty") || 0);
  const waste_reason = String(fd.get("waste_reason") || "").trim();
  if (!production_id || !validator_id) return;

  const storeId = await getActiveStoreId();
  const res = await applyValidasi(storeId, production_id, validator_id, waste_qty, waste_reason);
  if (!res.ok) throw new Error(res.message);

  revalidatePath("/validasi");
  revalidatePath("/produksi");
  revalidatePath("/produk");
  revalidatePath("/bahan-baku");
}
