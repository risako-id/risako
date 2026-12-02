"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function tambahProduk(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const sku_code = String(fd.get("sku_code") || "").trim();
  if (!name || !sku_code) return;

  const storeId = await getActiveStoreId();

  const { data: p, error: errP } = await supabaseServer
    .from("products").insert({ store_id: storeId, name }).select("id").single();
  if (errP) throw new Error(errP.message);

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
  if (errS) throw new Error(errS.message);

  const qty = Number(fd.get("stock_qty") || 0);
  if (qty > 0) {
    await supabaseServer.from("stock_movements").insert({
      sku_id: s.id, movement_type: "in", qty_change: qty, note: "Stok awal",
    });
  }
  revalidatePath("/produk");
}

export async function editProduk(fd: FormData) {
  const id = String(fd.get("id"));
  const name = String(fd.get("name") || "").trim();
  const sku_code = String(fd.get("sku_code") || "").trim();
  if (!id || !name || !sku_code) return;

  const storeId = await getActiveStoreId();

  // Cek apakah SKU ini milik toko user
  const { data: sku } = await supabaseServer
    .from("skus")
    .select("product_id, store_id")
    .eq("id", id)
    .eq("store_id", storeId)
    .single();

  if (!sku) {
    throw new Error("Produk tidak ditemukan atau tidak dimiliki toko Anda.");
  }

  // Update nama produk (tabel products)
  if (sku.product_id) {
    await supabaseServer.from("products").update({ name }).eq("id", sku.product_id);
  }

  // Update detail SKU (tabel skus)
  await supabaseServer.from("skus").update({
    sku_code,
    variant_name: String(fd.get("variant_name") || "").trim() || null,
    cost_price: Number(fd.get("cost_price") || 0),
    sell_price: Number(fd.get("sell_price") || 0),
    min_stock: Number(fd.get("min_stock") || 0),
  }).eq("id", id);

  revalidatePath("/produk");
}

export async function hapusProduk(id: string) {
  try {
    const storeId = await getActiveStoreId();

    // Cek apakah SKU ini milik toko user
    const { data: sku } = await supabaseServer
      .from("skus")
      .select("product_id, store_id")
      .eq("id", id)
      .eq("store_id", storeId)
      .single();

    if (!sku) {
      return { error: "Produk tidak ditemukan atau tidak dimiliki toko Anda." };
    }

    // Cek apakah SKU ini pernah dipakai di order_items
    const { count } = await supabaseServer
      .from("order_items")
      .select("*", { count: 'exact', head: true })
      .eq("sku_id", id);
      
    if (count && count > 0) {
      return { error: "Gagal hapus: Produk sudah pernah terjual." };
    }

    // Cek apakah pernah dipakai di production (lewat relasi product_id)
    if (sku.product_id) {
      const { count: prodCount } = await supabaseServer
        .from("production_orders")
        .select("*", { count: 'exact', head: true })
        .eq("product_id", sku.product_id);
      
      if (prodCount && prodCount > 0) {
        return { error: "Gagal hapus: Produk sudah pernah diproduksi." };
      }
      // Hapus produk induk (SKU akan terhapus otomatis karena ON DELETE CASCADE)
      await supabaseServer.from("products").delete().eq("id", sku.product_id);
    }
    revalidatePath("/produk");
    return { success: true };
  } catch (err: any) {
    return { error: err.message };
  }
}
