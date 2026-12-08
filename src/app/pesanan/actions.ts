"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { ensurePlatformWallet } from "@/lib/finance-posting";
import { runTikTokFinanceSync } from "@/lib/tiktok-finance-sync";

function refresh() {
  revalidatePath("/pesanan"); revalidatePath("/keuangan"); revalidatePath("/dompet"); revalidatePath("/laporan");
}

async function getAccount(accountId: string, storeId: string) {
  const { data } = await supabaseServer.from("cash_accounts").select("*").eq("id", accountId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
  return data as any;
}

export async function prepareChannel(fd: FormData) {
  const storeId = await getActiveStoreId();
  const platformKey = String(fd.get("platform") || "tiktok");
  const target = await getAccount(String(fd.get("target_account_id") || ""), storeId);
  if (target.type === "liability" || target.kind === "platform" || target.kind === "transit") {
    throw new Error("Tujuan withdraw harus dompet kas/bank.");
  }
  const wallet = await ensurePlatformWallet(supabaseServer, storeId, platformKey, null);
  await supabaseServer.from("cash_accounts").update({ withdraw_target_id: target.id }).eq("id", wallet.id);
  refresh();
}

export async function setChannelPairing(fd: FormData) {
  const storeId = await getActiveStoreId();
  const plat = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  const target = await getAccount(String(fd.get("target_account_id") || ""), storeId);
  if (plat.kind !== "platform") throw new Error("Sumber harus dompet saldo platform.");
  if (target.type === "liability" || target.kind === "platform" || target.kind === "transit") throw new Error("Tujuan withdraw harus kas/bank.");
  await supabaseServer.from("cash_accounts").update({ withdraw_target_id: target.id }).eq("id", plat.id);
  refresh();
}

// Backup cron: menjalankan mesin sync yang sama, dengan jendela tarik pilihan
export async function syncFinanceManual(fd: FormData) {
  const role = await getCurrentRole();
  if (role !== "owner") throw new Error("Hanya owner yang boleh menjalankan sync.");
  const lookback = String(fd.get("lookback") || "auto");
  const map: Record<string, number> = { "7d": 7 * 86400, "30d": 30 * 86400, "90d": 90 * 86400 };
  const summary = await runTikTokFinanceSync(supabaseServer, map[lookback]);
  refresh();
  return summary;
}

export async function simulasiPesanan(fd: FormData) {
  const sku_id = String(fd.get("sku_id"));
  const qty = Number(fd.get("qty") || 0);
  if (!sku_id || qty <= 0) return;

  const { data: store } = await supabaseServer.from("stores").select("id").limit(1).single();
  const { data: platform } = await supabaseServer.from("platforms").select("id").eq("name", "TikTok").single();
  if (!store || !platform) throw new Error("Data master belum siap.");

  const external_order_id = `SIM-${Date.now()}`;
  const { data: order, error: errOrder } = await supabaseServer
    .from("orders")
    .insert({ store_id: store.id, platform_id: platform.id, external_order_id, status: "AWAITING_SHIPMENT", ordered_at: new Date().toISOString() })
    .select("id").single();
  if (errOrder) throw new Error(errOrder.message);

  const { data: sku } = await supabaseServer.from("skus").select("sell_price, cost_price").eq("id", sku_id).single();

  const { data: orderItem, error: errItem } = await supabaseServer
    .from("order_items")
    .insert({ order_id: order.id, store_id: store.id, sku_id, quantity: qty, unit_price: sku?.sell_price || 0, historical_cost: sku?.cost_price || 0 })
    .select("id").single();
  if (errItem) throw new Error(errItem.message);

  await supabaseServer.from("stock_movements").insert({
    sku_id, movement_type: "sale", qty_change: -qty, order_item_id: orderItem.id, note: `Penjualan Online: ${external_order_id}`,
  });

  const { data: packRecipes } = await supabaseServer.from("recipe_packagings").select("packaging_material_id, quantity_needed").eq("sku_id", sku_id);
  if (packRecipes && packRecipes.length > 0) {
    for (const pr of packRecipes) {
      await supabaseServer.from("packaging_movements").insert({
        packaging_material_id: pr.packaging_material_id, movement_type: "used",
        qty_change: -(pr.quantity_needed * qty), order_id: order.id, note: `Packing order: ${external_order_id}`,
      });
    }
  }

  revalidatePath("/pesanan");
  revalidatePath("/produk");
  revalidatePath("/kemasan");
}
