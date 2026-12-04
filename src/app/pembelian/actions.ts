"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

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
  const payment_mode = String(fd.get("payment_mode") || "lunas");
  const due_date = String(fd.get("due_date") || "");

  if (!item_type || !item_id || !supplier_id || qty <= 0 || total_price <= 0) return;
  if (payment_mode === "tempo" && !due_date) throw new Error("Jatuh tempo wajib diisi untuk pembelian tempo.");

  const storeId = await getActiveStoreId();

  // Validasi kepemilikan
  await assertSupplierOwned(supplier_id, storeId);
  if (item_type === "raw_material") {
    await assertRawMaterialOwned(item_id, storeId);
  } else {
    await assertPackagingOwned(item_id, storeId);
  }

  // Cek tipe dompet (hanya jika lunas)
  let isKredit = false;
  if (payment_mode === "lunas" && payment_method && payment_method !== "tempo") {
    await assertCashAccountOwned(payment_method, storeId);
    const { data: account } = await supabaseServer.from("cash_accounts").select("type").eq("id", payment_method).single();
    isKredit = account?.type === "liability";
  }

  // Status pembayaran
  const payment_status = payment_mode === "tempo" ? "unpaid" : "paid";

  // 1. Insert pembelian
  const { data: purchase, error: errPurchase } = await supabaseServer
    .from("purchases")
    .insert({
      store_id: storeId, item_type, item_id, supplier_id, qty, total_price,
      note: note || "Pembelian Barang", payment_status
    })
    .select("id").single();
  if (errPurchase) throw new Error(errPurchase.message);

  // 2. Update stok
  const unit_cost = total_price / qty;
  if (item_type === "raw_material") {
    await supabaseServer.from("raw_material_movements").insert({ raw_material_id: item_id, movement_type: "in", qty_change: qty, note: "Pembelian" });
    await supabaseServer.from("raw_materials").update({ avg_cost: unit_cost }).eq("id", item_id);
  } else {
    await supabaseServer.from("packaging_movements").insert({ packaging_material_id: item_id, movement_type: "in", qty_change: qty, note: "Pembelian" });
    await supabaseServer.from("packaging_materials").update({ avg_cost: unit_cost }).eq("id", item_id);
  }

  // 3. Catat uang / hutang
  if (payment_mode === "tempo") {
    // MODE TEMPO: Catat hutang ke supplier
    await supabaseServer.from("supplier_debts").insert({
      store_id: storeId,
      purchase_id: purchase.id,
      supplier_id: supplier_id,
      total_amount: total_price,
      paid_amount: 0,
      remaining_amount: total_price,
      due_date: due_date || null,
      status: "unpaid"
    });
  } else if (isKredit) {
    // MODE LUNAS VIA KREDIT (Owner Loan)
    await supabaseServer.from("cash_transactions").insert({
      store_id: storeId,
      cash_account_id: payment_method,
      type: "out",
      category: "purchase",
      amount: total_price,
      description: `Beli ${note || "barang"} via Kredit`
    });
  } else {
    // MODE LUNAS VIA KAS/BANK
    await supabaseServer.from("cash_transactions").insert({
      store_id: storeId,
      cash_account_id: payment_method,
      type: "out",
      category: item_type,
      amount: total_price,
      description: `Beli ${note || "barang"} via Kas`
    });
  }

  revalidatePath("/pembelian");
  revalidatePath("/bahan-baku");
  revalidatePath("/kemasan");
  revalidatePath("/dompet");
  revalidatePath("/hutang");
}
