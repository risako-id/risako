"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { ensurePlatformWallet, postSettlementLedger, postWithdrawalFull } from "@/lib/finance-posting";

function refresh() {
  revalidatePath("/pesanan"); revalidatePath("/keuangan"); revalidatePath("/dompet"); revalidatePath("/laporan");
}

async function getAccount(accountId: string, storeId: string) {
  const { data } = await supabaseServer.from("cash_accounts").select("*").eq("id", accountId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
  return data as any;
}

// Dipanggil wizard sebelum OAuth: buat dompet platform default + simpan pasangan withdraw
export async function prepareChannel(fd: FormData) {
  const storeId = await getActiveStoreId();
  const platformKey = String(fd.get("platform") || "tiktok");
  const targetId = String(fd.get("target_account_id") || "");
  const target = await getAccount(targetId, storeId);
  if (target.type === "liability" || target.kind === "platform" || target.kind === "transit") {
    throw new Error("Tujuan withdraw harus dompet kas/bank.");
  }
  const wallet = await ensurePlatformWallet(supabaseServer, storeId, platformKey, null);
  await supabaseServer.from("cash_accounts").update({ withdraw_target_id: target.id }).eq("id", wallet.id);
  refresh();
}

// Override pasangan per channel (dompet level shop)
export async function setChannelPairing(fd: FormData) {
  const storeId = await getActiveStoreId();
  const plat = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  const target = await getAccount(String(fd.get("target_account_id") || ""), storeId);
  if (plat.kind !== "platform") throw new Error("Sumber harus dompet saldo platform.");
  if (target.type === "liability" || target.kind !== "cash" && target.kind !== "bank") throw new Error("Tujuan withdraw harus kas/bank.");
  await supabaseServer.from("cash_accounts").update({ withdraw_target_id: target.id }).eq("id", plat.id);
  refresh();
}

// Settlement manual untuk platform tanpa API / koreksi
export async function catatSettlementManual(fd: FormData) {
  const storeId = await getActiveStoreId();
  const wallet = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  if (wallet.kind !== "platform") throw new Error("Pilih dompet saldo platform.");
  const gross = Number(fd.get("gross") || 0);
  const fee = Number(fd.get("fee") || 0);
  const discount = Number(fd.get("discount") || 0);
  const other = Number(fd.get("other") || 0);
  const net = gross - fee - discount - other;
  if (net <= 0) throw new Error("Net harus lebih dari 0.");
  const { data: plat } = await supabaseServer.from("platforms").select("id").eq("name", wallet.platform).maybeSingle();
  const { data: row, error } = await supabaseServer.from("settlements").insert({
    external_settlement_id: `manual-${Date.now()}`, order_id: null, store_id: storeId,
    platform_id: plat?.id || null, shop_id: wallet.shop_id || null,
    gross_amount: gross, platform_fee: fee, discount_amount: discount, other_amount: other,
    net_amount: net, status: "SETTLED", settled_at: new Date().toISOString(), ledger_posted: false,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await postSettlementLedger(supabaseServer, { storeId, settlementId: row.id, walletId: wallet.id, net, description: `Settlement manual ${wallet.platform} (net)` });
  refresh();
}

// Withdraw manual: langsung dua tahap (platform -> transit -> bank)
export async function withdrawManual(fd: FormData) {
  const storeId = await getActiveStoreId();
  const wallet = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  if (wallet.kind !== "platform") throw new Error("Sumber harus dompet saldo platform.");
  let targetId = String(fd.get("target_account_id") || "");
  if (!targetId) targetId = wallet.withdraw_target_id || "";
  if (!targetId) throw new Error("Pasangkan dulu dompet tujuan withdraw untuk channel ini.");
  const target = await getAccount(targetId, storeId);
  const amount = Number(fd.get("amount") || 0);
  if (amount <= 0) throw new Error("Jumlah withdraw harus lebih dari 0.");
  if (amount > Number(wallet.balance || 0)) throw new Error("Saldo platform tidak cukup.");
  const transit = await supabaseServer.from("cash_accounts").select("*")
    .eq("store_id", storeId).eq("kind", "transit").eq("platform", wallet.platform)
    .eq("shop_id", wallet.shop_id || null).maybeSingle();
  const transitRow = transit.data || await ensureTransitFor(storeId, wallet.platform, wallet.shop_id || null);
  const { data: row, error } = await supabaseServer.from("withdrawals").insert({
    external_withdrawal_id: `manual-${Date.now()}`, store_id: storeId, shop_id: wallet.shop_id || null,
    amount, status: "COMPLETED", created_at: new Date().toISOString(), ledger_stage: "none",
  }).select("id").single();
  if (error) throw new Error(error.message);
  await postWithdrawalFull(supabaseServer, { storeId, withdrawalId: row.id, walletId: wallet.id, transitId: transitRow.id, targetId: target.id, amount, description: `Withdraw manual ${wallet.name} ke ${target.name}` });
  refresh();
}

async function ensureTransitFor(storeId: string, platformKey: string, shopId: string | null) {
  const { ensureTransitWallet } = await import("@/lib/finance-posting");
  return ensureTransitWallet(supabaseServer, storeId, platformKey, shopId);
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
