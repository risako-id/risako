"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

async function assertSkuOwned(skuId: string, storeId: string) {
  const { data } = await supabaseServer.from("skus").select("id")
    .eq("id", skuId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Produk tidak ditemukan di toko aktif.");
}
async function assertRawMaterialOwned(rmId: string, storeId: string) {
  const { data } = await supabaseServer.from("raw_materials").select("id")
    .eq("id", rmId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Bahan tidak ditemukan di toko aktif.");
}
async function assertPackagingOwned(pkgId: string, storeId: string) {
  const { data } = await supabaseServer.from("packaging_materials").select("id")
    .eq("id", pkgId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Kemasan tidak ditemukan di toko aktif.");
}

export async function simpanResepBahan(fd: FormData) {
  const sku_id = String(fd.get("sku_id"));
  const raw_material_ids = fd.getAll("raw_material_id[]");
  const quantities = fd.getAll("quantity_needed[]");

  if (!sku_id || raw_material_ids.length === 0) return;

  const storeId = await getActiveStoreId();
  await assertSkuOwned(sku_id, storeId);

  // Ambil product_id dari SKU (untuk kolom NOT NULL lama)
  const { data: sku } = await supabaseServer
    .from("skus").select("product_id")
    .eq("id", sku_id).single();
  if (!sku?.product_id) throw new Error("SKU tidak punya product_id.");

  const inserts = [];
  for (let i = 0; i < raw_material_ids.length; i++) {
    const rm_id = String(raw_material_ids[i]);
    const qty = Number(quantities[i] || 0);
    if (rm_id && qty > 0) {
      await assertRawMaterialOwned(rm_id, storeId);
      inserts.push({ 
        sku_id, 
        product_id: sku.product_id, // <-- TAMBAH INI
        raw_material_id: rm_id, 
        quantity_needed: qty, 
        store_id: storeId 
      });
    }
  }

  if (inserts.length > 0) {
    const { error } = await supabaseServer.from("recipes").insert(inserts);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/resep");
}

export async function simpanResepKemasan(fd: FormData) {
  const sku_id = String(fd.get("sku_id"));
  const packaging_ids = fd.getAll("packaging_material_id[]");
  const quantities = fd.getAll("quantity_needed[]");

  if (!sku_id || packaging_ids.length === 0) return;

  const storeId = await getActiveStoreId();
  await assertSkuOwned(sku_id, storeId);

  const inserts = [];
  for (let i = 0; i < packaging_ids.length; i++) {
    const pkg_id = String(packaging_ids[i]);
    const qty = Number(quantities[i] || 0);
    const deduct_on = fd.get(`deduct_on_${i}`) === "all" ? "all" : "online";
    if (pkg_id && qty > 0) {
      await assertPackagingOwned(pkg_id, storeId);
      inserts.push({ 
        sku_id, 
        packaging_material_id: pkg_id, 
        quantity_needed: qty, 
        store_id: storeId, 
        deduct_on 
      });
    }
  }

  if (inserts.length > 0) {
    const { error } = await supabaseServer.from("recipe_packagings").insert(inserts);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/resep");
}

export async function hapusResepBahan(id: string) {
  const storeId = await getActiveStoreId();
  const { data } = await supabaseServer.from("recipes").select("id")
    .eq("id", id).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Resep tidak ditemukan di toko aktif.");
  await supabaseServer.from("recipes").delete().eq("id", id);
  revalidatePath("/resep");
}

export async function hapusResepKemasan(id: string) {
  const storeId = await getActiveStoreId();
  const { data } = await supabaseServer.from("recipe_packagings").select("id")
    .eq("id", id).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Resep tidak ditemukan di toko aktif.");
  await supabaseServer.from("recipe_packagings").delete().eq("id", id);
  revalidatePath("/resep");
}
