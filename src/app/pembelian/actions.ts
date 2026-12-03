"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

// Helper validasi kepemilikan
async function assertSupplierOwned(supplierId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("suppliers").select("id")
    .eq("id", supplierId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Supplier tidak ditemukan di toko aktif.");
}

async function assertRawMaterialOwned(rmId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("raw_materials").select("id")
    .eq("id", rmId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Bahan baku tidak ditemukan di toko aktif.");
}

async function assertPackagingOwned(pkgId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("packaging_materials").select("id")
    .eq("id", pkgId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Kemasan tidak ditemukan di toko aktif.");
}

async function assertCashAccountOwned(accountId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("cash_accounts").select("id")
    .eq("id", accountId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
}

export async function catatPembelian(fd: FormData) {
  const item_type = String(fd.get("item_type"));
  const item_id = String(fd.get("item_id"));
  const supplier_id = String(fd.get("supplier_id"));
  const qty = Number(fd.get("qty") || 0);
  const total_price = Number(fd.get("total_price") || 0);
  const note = String(fd.get("note") || "").trim();
  const payment_method = String(fd.get("payment_method")); 
  const due_date = String(fd.get("due_date") || "");

  if (!item_type || !item_id || !supplier_id || qty <= 0 || total_price <= 0 || !payment_method) return;

  const storeId = await getActiveStoreId();

  // Validasi kepemilikan supplier
  await assertSupplierOwned(supplier_id, storeId);

  // Validasi kepemilikan item (bahan baku atau kemasan)
  if (item_type === "raw_material") {
    await assertRawMaterialOwned(item_id, storeId);
  } else {
    await assertPackagingOwned(item_id, storeId);
  }

  // Validasi kepemilikan dompet
  await assertCashAccountOwned(payment_method, storeId);

  // 1. Cek tipe dompet yang dipilih
  const { data: account } = await supabaseServer.from("cash_accounts").select("type").eq("id", payment_method).single();
  const isKredit = account?.type === "liability";

  // 2. Tentukan status pembayaran
  const { data: purchase, error: errPurchase } = await supabaseServer
    .from("purchases")
    .insert({
      store_id: storeId, item_type, item_id, supplier_id, qty, total_price,
      note: note || "Pembelian Barang", payment_status: "paid" 
    })
    .select("id").single();
  if (errPurchase) throw new Error(errPurchase.message);

  // 3. Update Stok
  const unit_cost = total_price / qty;
  if (item_type === "raw_material") {
    await supabaseServer.from("raw_material_movements").insert({ raw_material_id: item_id, movement_type: "in", qty_change: qty, note: "Pembelian" });
    await supabaseServer.from("raw_materials").update({ avg_cost: unit_cost }).eq("id", item_id);
  } else {
    await supabaseServer.from("packaging_movements").insert({ packaging_material_id: item_id, movement_type: "in", qty_change: qty, note: "Pembelian" });
    await supabaseServer.from("packaging_materials").update({ avg_cost: unit_cost }).eq("id", item_id);
  }

  // 4. Catat Uang / Utang
  if (isKredit) {
    await supabaseServer.from("cash_transactions").insert({
      store_id: storeId, 
      cash_account_id: payment_method, 
      type: "out",
      category: "purchase", 
      amount: total_price, 
      description: `Beli ${note || "barang"} via Kredit`
    });
  } else {
    await supabaseServer.from("cash_transactions").insert({
      store_id: storeId, 
      cash_account_id: payment_method, 
      type: "out", 
      category: item_type, 
      amount: total_price, 
      description: `Beli ${note || "barang"} via ${isKredit ? 'Kredit' : 'Kas'}`
    });
  }

  revalidatePath("/pembelian");
  revalidatePath("/bahan-baku");
  revalidatePath("/kemasan");
  revalidatePath("/dompet");
}
