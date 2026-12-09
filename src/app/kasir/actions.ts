"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentEmployee } from "@/lib/auth/role";
import { assertSpendable } from "@/lib/accounts";

export async function prosesKasir(fd: FormData) {
  const sku_id = String(fd.get("sku_id"));
  const qty = Number(fd.get("qty") || 0);
  const cash_account_id = String(fd.get("cash_account_id"));
  if (!sku_id || qty <= 0 || !cash_account_id) return;

  const storeId = await getActiveStoreId();
  const emp = await getCurrentEmployee();
  const actor = emp?.name ?? null;

  const { data: platform } = await supabaseServer.from("platforms").select("id").eq("name", "Offline").single();
  if (!platform) throw new Error("Data master belum siap.");

  const { data: sku } = await supabaseServer
    .from("skus").select("sell_price, cost_price")
    .eq("id", sku_id).eq("store_id", storeId).single();
  if (!sku) throw new Error("Produk tidak ditemukan di toko aktif.");

  const { data: account } = await supabaseServer
    .from("cash_accounts").select("id, name, kind, is_active")
    .eq("id", cash_account_id).eq("store_id", storeId).maybeSingle();
  if (!account) throw new Error("Dompet tidak ditemukan di toko aktif.");
  assertSpendable(account, "Dompet penerimaan kasir");

  const total_amount = sku.sell_price * qty;
  const external_order_id = `POS-${Date.now()}`;

  const { data: order, error: errOrder } = await supabaseServer
    .from("orders")
    .insert({
      store_id: storeId,
      platform_id: platform.id,
      external_order_id,
      status: "COMPLETED",
      total_amount: total_amount,
      ordered_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (errOrder) throw new Error(errOrder.message);

  const { data: orderItem, error: errItem } = await supabaseServer
    .from("order_items")
    .insert({
      order_id: order.id,
      store_id: storeId,
      sku_id: sku_id,
      quantity: qty,
      unit_price: sku.sell_price,
      historical_cost: sku.cost_price
    })
    .select("id")
    .single();
  if (errItem) throw new Error(errItem.message);

  await supabaseServer.from("stock_movements").insert({
    sku_id: sku_id,
    movement_type: "sale",
    qty_change: -qty,
    order_item_id: orderItem.id,
    note: `Penjualan Offline: ${external_order_id}`,
    actor_name: actor,
  });

  const { data: pkgRecipes } = await supabaseServer
    .from("recipe_packagings")
    .select("packaging_material_id, quantity_needed")
    .eq("sku_id", sku_id)
    .eq("deduct_on", "all");
  for (const pr of pkgRecipes || []) {
    await supabaseServer.from("packaging_movements").insert({
      packaging_material_id: pr.packaging_material_id,
      movement_type: "sale",
      qty_change: -(qty * Number(pr.quantity_needed)),
      order_id: order.id,
      note: `Penjualan Offline: ${external_order_id}`,
      actor_name: actor,
    });
  }

  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId,
    cash_account_id: cash_account_id,
    type: "in",
    category: "sale",
    amount: total_amount,
    description: `Penjualan Offline: ${qty} pcs`
  });

  revalidatePath("/kasir");
  revalidatePath("/produk");
  revalidatePath("/kemasan");
  revalidatePath("/dompet");
  revalidatePath("/keuangan");
}
