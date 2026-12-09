"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";

async function actorName() {
  const emp = await getCurrentEmployee();
  return emp?.name ?? null;
}

async function assertRawMaterialOwned(rmId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("raw_materials").select("id")
    .eq("id", rmId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Bahan tidak ditemukan di toko aktif.");
}

export async function tambahBahanBaku(fd: FormData) {
  try {
    const name = String(fd.get("name") || "").trim();
    const unit = String(fd.get("unit") || "").trim();
    if (!name || !unit) return { error: "Nama dan satuan wajib diisi." };

    const storeId = await getActiveStoreId();
    const { data: rm, error } = await supabaseServer
      .from("raw_materials")
      .insert({
        store_id: storeId, name, unit, avg_cost: 0,
        min_stock: Number(fd.get("min_stock") || 0),
      })
      .select("id").single();
    if (error) return { error: error.message };

    const qty = Number(fd.get("stock_qty") || 0);
    if (qty > 0) {
      await supabaseServer.from("raw_material_movements").insert({
        raw_material_id: rm.id, movement_type: "in", qty_change: qty,
        note: "Stok awal", actor_name: await actorName(),
      });
    }
    revalidatePath("/bahan-baku");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menambah bahan." }; }
}

export async function koreksiStokBahan(fd: FormData) {
  try {
    const id = String(fd.get("id"));
    const qty_fisik = Number(fd.get("qty_fisik"));
    const alasan = String(fd.get("alasan") || "").trim();
    if (!id || !alasan) return { error: "Alasan koreksi wajib diisi." };
    if (Number.isNaN(qty_fisik) || qty_fisik < 0) return { error: "Stok fisik tidak valid." };

    const storeId = await getActiveStoreId();
    await assertRawMaterialOwned(id, storeId);

    const { data: rm } = await supabaseServer
      .from("raw_materials").select("stock_qty").eq("id", id).single();
    if (!rm) return { error: "Barang tidak ditemukan." };

    const selisih = qty_fisik - Number(rm.stock_qty);
    if (selisih === 0) return { error: "Tidak ada selisih antara stok fisik dan sistem." };

    const { error } = await supabaseServer.from("raw_material_movements").insert({
      raw_material_id: id, movement_type: "adjustment", qty_change: selisih,
      note: `Koreksi Fisik: ${alasan} (Sistem: ${rm.stock_qty} -> Fisik: ${qty_fisik})`,
      actor_name: await actorName(),
    });
    if (error) return { error: error.message };

    revalidatePath("/bahan-baku");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal koreksi stok." }; }
}

export async function editBahanBaku(fd: FormData) {
  try {
    const id = String(fd.get("id"));
    const name = String(fd.get("name") || "").trim();
    const unit = String(fd.get("unit") || "").trim();
    const min_stock = Number(fd.get("min_stock") || 0);
    if (!id || !name || !unit) return { error: "Nama dan satuan wajib diisi." };

    const storeId = await getActiveStoreId();
    await assertRawMaterialOwned(id, storeId);

    const { error } = await supabaseServer
      .from("raw_materials").update({ name, unit, min_stock }).eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/bahan-baku");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menyimpan perubahan." }; }
}

export async function hapusBahanBaku(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertRawMaterialOwned(id, storeId);

    const { count } = await supabaseServer
      .from("recipes").select("*", { count: "exact", head: true }).eq("raw_material_id", id);
    if (count && count > 0) return { error: "Gagal hapus: Bahan sudah masuk dalam Resep (BOM)." };

    const { count: mutCount } = await supabaseServer
      .from("raw_material_movements").select("*", { count: "exact", head: true }).eq("raw_material_id", id);
    if (mutCount && mutCount > 1) return { error: "Gagal hapus: Bahan sudah ada riwayat transaksi." };

    await supabaseServer.from("raw_materials").delete().eq("id", id);
    revalidatePath("/bahan-baku");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menghapus." }; }
}
