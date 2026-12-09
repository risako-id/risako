import type { SupabaseClient } from "@supabase/supabase-js";

export const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok Shop", shopee: "Shopee", tokopedia: "Tokopedia", lazada: "Lazada",
};
export const PLATFORMS = Object.entries(PLATFORM_LABELS).map(([key, label]) => ({ key, label }));

async function findWallet(sb: SupabaseClient, storeId: string, kind: string, platformKey: string, shopId: string) {
  const { data } = await sb.from("cash_accounts").select("*")
    .eq("store_id", storeId).eq("kind", kind).eq("platform", platformKey).eq("shop_id", shopId)
    .maybeSingle();
  return data as any;
}

export async function ensurePlatformWallet(sb: SupabaseClient, storeId: string, platformKey: string, shopId: string) {
  if (!shopId) throw new Error("ensurePlatformWallet: shopId wajib. Dompet platform hanya dibuat saat channel terhubung.");
  const existing = await findWallet(sb, storeId, "platform", platformKey, shopId);
  if (existing) return existing;
  const label = PLATFORM_LABELS[platformKey] || platformKey;
  const suffix = ` ••••${String(shopId).slice(-4)}`;
  const { data, error } = await sb.from("cash_accounts").insert({
    store_id: storeId, name: `Saldo ${label}${suffix}`, type: "asset", kind: "platform",
    platform: platformKey, shop_id: shopId, balance: 0, is_active: true,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return data as any;
}

export async function ensureTransitWallet(sb: SupabaseClient, storeId: string, platformKey: string, shopId: string) {
  if (!shopId) throw new Error("ensureTransitWallet: shopId wajib.");
  const existing = await findWallet(sb, storeId, "transit", platformKey, shopId);
  if (existing) return existing;
  const label = PLATFORM_LABELS[platformKey] || platformKey;
  const suffix = ` ••••${String(shopId).slice(-4)}`;
  const { data, error } = await sb.from("cash_accounts").insert({
    store_id: storeId, name: `Dana Dalam Perjalanan ${label}${suffix}`, type: "asset", kind: "transit",
    platform: platformKey, shop_id: shopId, balance: 0, is_active: true,
  }).select("*").single();
  if (error) throw new Error(error.message);
  return data as any;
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

export async function postWithdrawalPending(sb: SupabaseClient, a: { storeId: string; withdrawalId: string; walletId: string; transitId: string; amount: number; description: string }) {
  const { error } = await sb.from("cash_transactions").insert([
    { store_id: a.storeId, cash_account_id: a.walletId, type: "out", category: "withdraw", amount: a.amount, description: a.description },
    { store_id: a.storeId, cash_account_id: a.transitId, type: "in", category: "withdraw", amount: a.amount, description: a.description },
  ]);
  if (error) throw new Error(error.message);
  const { error: ue } = await sb.from("withdrawals").update({ ledger_stage: "pending" }).eq("id", a.withdrawalId);
  if (ue) throw new Error(ue.message);
}

export async function postWithdrawalCompleted(sb: SupabaseClient, a: { storeId: string; withdrawalId: string; transitId: string; targetId: string; amount: number; description: string }) {
  const { error } = await sb.from("cash_transactions").insert([
    { store_id: a.storeId, cash_account_id: a.transitId, type: "out", category: "withdraw", amount: a.amount, description: a.description },
    { store_id: a.storeId, cash_account_id: a.targetId, type: "in", category: "withdraw", amount: a.amount, description: a.description },
  ]);
  if (error) throw new Error(error.message);
  const { error: ue } = await sb.from("withdrawals").update({ ledger_stage: "completed", ledger_posted: true }).eq("id", a.withdrawalId);
  if (ue) throw new Error(ue.message);
}

export async function postWithdrawalFull(sb: SupabaseClient, a: { storeId: string; withdrawalId: string; walletId: string; transitId: string; targetId: string; amount: number; description: string }) {
  await postWithdrawalPending(sb, a);
  await postWithdrawalCompleted(sb, a);
}

export async function processPendingLedger(sb: SupabaseClient, storeId: string) {
  const { data: plats } = await sb.from("platforms").select("id, name");
  const platKey = new Map((plats || []).map((p: any) => [p.id, String(p.name).toLowerCase()]));
  let posted = 0, waiting = 0;

  const { data: pendSet } = await sb.from("settlements")
    .select("id, net_amount, shop_id, platform_id")
    .eq("store_id", storeId).eq("status", "SETTLED").eq("ledger_posted", false);
  for (const s of pendSet || []) {
    const key = platKey.get(s.platform_id) || "tiktok";
    if (!s.shop_id) { waiting++; continue; }
    const wallet = await ensurePlatformWallet(sb, storeId, key, s.shop_id);
    await postSettlementLedger(sb, { storeId, settlementId: s.id, walletId: wallet.id, net: Number(s.net_amount), description: `Settlement ${key} (net) — sinkron ulang` });
    posted++;
  }

  const { data: pendWd } = await sb.from("withdrawals")
    .select("id, amount, shop_id, status, ledger_stage")
    .eq("store_id", storeId).neq("ledger_stage", "completed");
  for (const w of pendWd || []) {
    if (!w.shop_id) { waiting++; continue; }
    const wallet = await ensurePlatformWallet(sb, storeId, "tiktok", w.shop_id);
    const transit = await ensureTransitWallet(sb, storeId, "tiktok", w.shop_id);
    const target = wallet.withdraw_target_id;
    if (w.status === "PENDING" && w.ledger_stage === "none") {
      await postWithdrawalPending(sb, { storeId, withdrawalId: w.id, walletId: wallet.id, transitId: transit.id, amount: Number(w.amount), description: "Withdraw diajukan — dana dalam perjalanan" });
      posted++;
    } else if (w.status === "COMPLETED" && w.ledger_stage === "none") {
      if (!target) { waiting++; continue; }
      await postWithdrawalFull(sb, { storeId, withdrawalId: w.id, walletId: wallet.id, transitId: transit.id, targetId: target, amount: Number(w.amount), description: "Withdraw selesai — sinkron ulang" });
      posted++;
    } else if (w.status === "COMPLETED" && w.ledger_stage === "pending") {
      if (!target) { waiting++; continue; }
      await postWithdrawalCompleted(sb, { storeId, withdrawalId: w.id, transitId: transit.id, targetId: target, amount: Number(w.amount), description: "Withdraw selesai masuk bank" });
      posted++;
    }
  }
  return { posted, waiting };
}
