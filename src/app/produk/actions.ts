"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";

async function actorName() {
  const emp = await getCurrentEmployee();
  return emp?.name ?? null;
}

export async function tambahProduk(fd: FormData) {
  try {
    const name = String(fd.get("name") || "").trim();
    const sku_code = String(fd.get("sku_code") || "").trim();
    if (!name || !sku_code) return { error: "Nama dan kode SKU wajib diisi." };

    const storeId = await getActiveStoreId();

    const { data: p, error: errP } = await supabaseServer
      .from("products").insert({ store_id: storeId, name }).select("id").single();
    if (errP) return { error: errP.message };

    const { data: s, error: errS } = await supabaseServer
      .from("skus")
      .insert({
        store_id: storeId, product_id: p.id, sku_code,
        variant_name: String(fd.get("variant_name") || "").trim() || null,
        cost_price: Number(fd.get("cost_price") || 0),
        sell_price: Number(fd.get("sell_price") || 0),
        min_stock: Number(fd.get("min_stock") || 0),
      })
      .select("id").single();
    if (errS) return { error: errS.message };

    const qty = Number(fd.get("stock_qty") || 0);
    if (qty > 0) {
      await supabaseServer.from("stock_movements").insert({
        sku_id: s.id, movement_type: "in", qty_change: qty,
        note: "Stok awal", actor_name: await actorName(),
      });
    }
    revalidatePath("/produk");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menambah produk." }; }
}

export async function editProduk(fd: FormData) {
  try {
    const id = String(fd.get("id"));
    const name = String(fd.get("name") || "").trim();
    const sku_code = String(fd.get("sku_code") || "").trim();
    if (!id || !name || !sku_code) return { error: "Nama dan kode SKU wajib diisi." };

    const storeId = await getActiveStoreId();
    const { data: sku } = await supabaseServer
      .from("skus").select("product_id, store_id")
      .eq("id", id).eq("store_id", storeId).single();
    if (!sku) return { error: "Produk tidak ditemukan atau bukan milik toko Anda." };

    if (sku.product_id) {
      await supabaseServer.from("products").update({ name }).eq("id", sku.product_id);
    }

    const { error } = await supabaseServer.from("skus").update({
      sku_code,
      variant_name: String(fd.get("variant_name") || "").trim() || null,
      cost_price: Number(fd.get("cost_price") || 0),
      sell_price: Number(fd.get("sell_price") || 0),
      min_stock: Number(fd.get("min_stock") || 0),
    }).eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/produk");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menyimpan perubahan." }; }
}

export async function hapusProduk(id: string) {
  try {
    const storeId = await getActiveStoreId();
    const { data: sku } = await supabaseServer
      .from("skus").select("product_id, store_id")
      .eq("id", id).eq("store_id", storeId).single();
    if (!sku) return { error: "Produk tidak ditemukan atau bukan milik toko Anda." };

    const { count } = await supabaseServer
      .from("order_items").select("*", { count: "exact", head: true }).eq("sku_id", id);
    if (count && count > 0) return { error: "Gagal hapus: Produk sudah pernah terjual." };

    if (sku.product_id) {
      const { count: prodCount } = await supabaseServer
        .from("production_orders").select("*", { count: "exact", head: true }).eq("product_id", sku.product_id);
      if (prodCount && prodCount > 0) return { error: "Gagal hapus: Produk sudah pernah diproduksi." };
      await supabaseServer.from("products").delete().eq("id", sku.product_id);
    }
    revalidatePath("/produk");
    return { success: true };
  } catch (e: any) { return { error: e?.message || "Gagal menghapus." }; }
}
