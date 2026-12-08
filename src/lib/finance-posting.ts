import type { SupabaseClient } from "@supabase/supabase-js";

export const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok Shop", shopee: "Shopee", tokopedia: "Tokopedia", lazada: "Lazada",
};

export async function ensurePlatformWallet(sb: SupabaseClient, storeId: string, platformKey: string, shopId: string | null) {
  const label = PLATFORM_LABELS[platformKey] || platformKey;
  const suffix = shopId ? ` ••••${String(shopId).slice(-4)}` : "";
  const name = `Saldo ${label}${suffix}`;
  let q = sb.from("cash_accounts").select("*").eq("store_id", storeId).eq("kind", "platform").eq("platform", platformKey);
  q = shopId ? q.eq("shop_id", shopId) : q.is("shop_id", null);
  const { data } = await q.maybeSingle();
  if (data) return data as any;
  const { data: created, error } = await sb.from("cash_accounts")
    .insert({ store_id: storeId, name, type: "asset", kind: "platform", platform: platformKey, shop_id: shopId, balance: 0, is_active: true })
    .select("*").single();
  if (error) throw new Error(error.message);
  return created as any;
}

export async function postSettlementLedger(sb: SupabaseClient, a: { storeId: string; settlementId: string; walletId: string; net: number; description: string }) {
  const { error } = await sb.from("cash_transactions").insert({
    store_id: a.storeId, cash_account_id: a.walletId, type: "in", category: "platform_settlement",
    amount: a.net, description: a.description,
  });
  if (error) throw new Error(error.message);
  const { error: ue } = await sb.from("settlements").update({ ledger_posted: true }).eq("id", a.settlementId);
  if (ue) throw new Error(ue.message);
}

export async function postWithdrawalLedger(sb: SupabaseClient, a: { storeId: string; withdrawalId: string; walletId: string; targetId: string; amount: number; description: string }) {
  const { error } = await sb.from("cash_transactions").insert([
    { store_id: a.storeId, cash_account_id: a.walletId, type: "out", category: "withdraw", amount: a.amount, description: a.description },
    { store_id: a.storeId, cash_account_id: a.targetId, type: "in", category: "withdraw", amount: a.amount, description: a.description },
  ]);
  if (error) throw new Error(error.message);
  const { error: ue } = await sb.from("withdrawals").update({ ledger_posted: true }).eq("id", a.withdrawalId);
  if (ue) throw new Error(ue.message);
}

// Catch-up: proses baris SETTLED/COMPLETED yang belum masuk ledger (mis. dulu belum ada pasangan dompet)
export async function processPendingLedger(sb: SupabaseClient, storeId: string) {
  const { data: plats } = await sb.from("platforms").select("id, name");
  const platKey = new Map((plats || []).map((p: any) => [p.id, String(p.name).toLowerCase()]));
  let posted = 0, waiting = 0;

  const { data: pendSet } = await sb.from("settlements")
    .select("id, net_amount, shop_id, platform_id")
    .eq("store_id", storeId).eq("status", "SETTLED").eq("ledger_posted", false);
  for (const s of pendSet || []) {
    const key = platKey.get(s.platform_id) || "tiktok";
    const wallet = await ensurePlatformWallet(sb, storeId, key, s.shop_id || null);
    await postSettlementLedger(sb, { storeId, settlementId: s.id, walletId: wallet.id, net: Number(s.net_amount), description: `Settlement ${key} (net) — sinkron ulang` });
    posted++;
  }

  const { data: pendWd } = await sb.from("withdrawals")
    .select("id, amount, shop_id")
    .eq("store_id", storeId).eq("status", "COMPLETED").eq("ledger_posted", false);
  for (const w of pendWd || []) {
    const wallet = await ensurePlatformWallet(sb, storeId, "tiktok", w.shop_id || null);
    if (!wallet.withdraw_target_id) { waiting++; continue; }
    await postWithdrawalLedger(sb, { storeId, withdrawalId: w.id, walletId: wallet.id, targetId: wallet.withdraw_target_id, amount: Number(w.amount), description: "Withdraw platform ke dompet — sinkron ulang" });
    posted++;
  }
  return { posted, waiting };
}
