"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

async function assertSupplierOwned(id: string, storeId: string) {
  const { data } = await supabaseServer
    .from("suppliers").select("id")
    .eq("id", id).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Supplier tidak ditemukan di toko aktif.");
}

export async function tambahSupplier(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const contact = String(fd.get("contact") || "").trim();
  if (!name) return;

  const storeId = await getActiveStoreId();
  const { error } = await supabaseServer.from("suppliers").insert({
    store_id: storeId, name, contact
  });
  if (error) throw new Error(error.message);
  revalidatePath("/supplier");
}

export async function editSupplier(fd: FormData) {
  const id = String(fd.get("id"));
  const name = String(fd.get("name") || "").trim();
  const contact = String(fd.get("contact") || "").trim();
  if (!id || !name) return;

  const storeId = await getActiveStoreId();
  await assertSupplierOwned(id, storeId);

  const { error } = await supabaseServer.from("suppliers").update({ name, contact }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/supplier");
}

export async function hapusSupplier(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertSupplierOwned(id, storeId);

    // Guard: cek apakah supplier sudah pernah dipakai di pembelian
    const { count: purchaseCount } = await supabaseServer
      .from("purchases").select("*", { count: 'exact', head: true })
      .eq("supplier_id", id);
    if (purchaseCount && purchaseCount > 0) return { error: "Gagal hapus: Supplier sudah punya riwayat pembelian." };

    // Guard: cek apakah supplier punya hutang
    const { count: debtCount } = await supabaseServer
      .from("supplier_debts").select("*", { count: 'exact', head: true })
      .eq("supplier_id", id);
    if (debtCount && debtCount > 0) return { error: "Gagal hapus: Supplier masih punya hutang." };

    const { error } = await supabaseServer.from("suppliers").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/supplier");
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}
