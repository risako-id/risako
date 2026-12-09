"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";

async function actorName() {
  const emp = await getCurrentEmployee();
  return emp?.name ?? null;
}

async function assertPackagingOwned(pmId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("packaging_materials").select("id")
    .eq("id", pmId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Kemasan tidak ditemukan di toko aktif.");
}

export async function tambahKemasan(fd: FormData) {
  try {
    const name = String(fd.get("name") || "").trim();
    const unit = String(fd.get("unit") || "").trim();
    if (!name || !unit) return { error: "Nama dan satuan wajib diisi." };

    const storeId = await getActiveStoreId();
    const { data: pm, error } = await supabaseServer
      .from("packaging_materials")
      .insert({
        store_id: storeId, name, unit, avg_cost: 0,
        min_stock: Number(fd.get("min_stock") || 0),
      })
      .select("id").single();
    if (error) return { error: error.message };

    const qty = Number(fd.get("stock_qty") || 0);
    if (qty > 0) {
      await supabaseServer.from("packaging_movements").insert({
        packaging_material_id: pm.id, movement_type: "in", qty_change: qty,
        note: "Stok awal", actor_name: await actorName(),
      });
    }
    revalidatePath("/kemasan");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menambah kemasan." }; }
}

export async function koreksiStokKemasan(fd: FormData) {
  try {
    const id = String(fd.get("id"));
    const qty_fisik = Number(fd.get("qty_fisik"));
    const alasan = String(fd.get("alasan") || "").trim();
    if (!id || !alasan) return { error: "Alasan koreksi wajib diisi." };
    if (Number.isNaN(qty_fisik) || qty_fisik < 0) return { error: "Stok fisik tidak valid." };

    const storeId = await getActiveStoreId();
    await assertPackagingOwned(id, storeId);

    const { data: pm } = await supabaseServer
      .from("packaging_materials").select("stock_qty").eq("id", id).single();
    if (!pm) return { error: "Barang tidak ditemukan." };

    const selisih = qty_fisik - Number(pm.stock_qty);
    if (selisih === 0) return { error: "Tidak ada selisih antara stok fisik dan sistem." };

    const { error } = await supabaseServer.from("packaging_movements").insert({
      packaging_material_id: id, movement_type: "adjustment", qty_change: selisih,
      note: `Koreksi Fisik: ${alasan} (Sistem: ${pm.stock_qty} -> Fisik: ${qty_fisik})`,
      actor_name: await actorName(),
    });
    if (error) return { error: error.message };

    revalidatePath("/kemasan");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal koreksi stok." }; }
}

export async function editKemasan(fd: FormData) {
  try {
    const id = String(fd.get("id"));
    const name = String(fd.get("name") || "").trim();
    const unit = String(fd.get("unit") || "").trim();
    const min_stock = Number(fd.get("min_stock") || 0);
    if (!id || !name || !unit) return { error: "Nama dan satuan wajib diisi." };

    const storeId = await getActiveStoreId();
    await assertPackagingOwned(id, storeId);

    const { error } = await supabaseServer
      .from("packaging_materials").update({ name, unit, min_stock }).eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/kemasan");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menyimpan perubahan." }; }
}

export async function hapusKemasan(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertPackagingOwned(id, storeId);

    const { count } = await supabaseServer
      .from("recipe_packagings").select("*", { count: "exact", head: true }).eq("packaging_material_id", id);
    if (count && count > 0) return { error: "Gagal hapus: Kemasan sudah masuk dalam Resep Packing." };

    const { count: mutCount } = await supabaseServer
      .from("packaging_movements").select("*", { count: "exact", head: true }).eq("packaging_material_id", id);
    if (mutCount && mutCount > 1) return { error: "Gagal hapus: Kemasan sudah ada riwayat transaksi." };

    await supabaseServer.from("packaging_materials").delete().eq("id", id);
    revalidatePath("/kemasan");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menghapus." }; }
}
