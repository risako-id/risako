"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import { ensurePlatformWallet, postSettlementLedger, postWithdrawalLedger, processPendingLedger, PLATFORM_LABELS } from "@/lib/finance-posting";

export const PLATFORMS = Object.entries(PLATFORM_LABELS).map(([key, label]) => ({ key, label }));

async function getAccount(accountId: string, storeId: string) {
  const { data } = await supabaseServer.from("cash_accounts").select("*").eq("id", accountId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
  return data as any;
}
const isCashBank = (a: any) => a.type !== "liability" && a.kind !== "platform";
const isPlatform = (a: any) => a.type !== "liability" && a.kind === "platform";
const isLiability = (a: any) => a.type === "liability";

function refresh() {
  revalidatePath("/keuangan"); revalidatePath("/dompet"); revalidatePath("/laporan"); revalidatePath("/pesanan");
}

export async function sinkronPlatformWallets() {
  const storeId = await getActiveStoreId();
  for (const p of PLATFORMS) await ensurePlatformWallet(supabaseServer, storeId, p.key, null);
  refresh();
}

export async function setWithdrawTarget(fd: FormData) {
  const storeId = await getActiveStoreId();
  const plat = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  const target = await getAccount(String(fd.get("target_account_id") || ""), storeId);
  if (!isPlatform(plat)) throw new Error("Sumber harus dompet saldo platform.");
  if (!isCashBank(target)) throw new Error("Tujuan withdraw harus kas/bank.");
  await supabaseServer.from("cash_accounts").update({ withdraw_target_id: target.id }).eq("id", plat.id);
  refresh();
}

// Settlement manual (koreksi / platform tanpa API). Sumber tabel sama dengan cron: settlements.
export async function catatSettlementPlatform(fd: FormData) {
  const storeId = await getActiveStoreId();
  const wallet = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  if (!isPlatform(wallet)) throw new Error("Pilih dompet saldo platform.");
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

// Withdraw manual. Sumber tabel sama dengan cron: withdrawals.
export async function withdrawPlatform(fd: FormData) {
  const storeId = await getActiveStoreId();
  const wallet = await getAccount(String(fd.get("platform_account_id") || ""), storeId);
  if (!isPlatform(wallet)) throw new Error("Sumber harus dompet saldo platform.");
  let targetId = String(fd.get("target_account_id") || "");
  if (!targetId) targetId = wallet.withdraw_target_id || "";
  if (!targetId) throw new Error("Pasangkan dulu dompet tujuan withdraw untuk channel ini.");
  const target = await getAccount(targetId, storeId);
  if (!isCashBank(target)) throw new Error("Tujuan withdraw harus kas/bank.");
  const amount = Number(fd.get("amount") || 0);
  if (amount <= 0) throw new Error("Jumlah withdraw harus lebih dari 0.");
  if (amount > Number(wallet.balance || 0)) throw new Error("Saldo platform tidak cukup.");
  const { data: row, error } = await supabaseServer.from("withdrawals").insert({
    external_withdrawal_id: `manual-${Date.now()}`, store_id: storeId, shop_id: wallet.shop_id || null,
    amount, status: "COMPLETED", created_at: new Date().toISOString(), ledger_posted: false,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await postWithdrawalLedger(supabaseServer, { storeId, withdrawalId: row.id, walletId: wallet.id, targetId, amount, description: `Withdraw ${wallet.name} ke ${target.name}` });
  refresh();
}

export async function prosesLedgerTertunda() {
  const storeId = await getActiveStoreId();
  await processPendingLedger(supabaseServer, storeId);
  refresh();
}

export async function transferAntarDompet(fd: FormData) {
  const storeId = await getActiveStoreId();
  const sourceId = String(fd.get("source_account_id") || "");
  const targetId = String(fd.get("target_account_id") || "");
  const amount = Number(fd.get("amount") || 0);
  const note = String(fd.get("note") || "").trim();
  if (sourceId === targetId) throw new Error("Dompet sumber dan tujuan tidak boleh sama.");
  const source = await getAccount(sourceId, storeId);
  const target = await getAccount(targetId, storeId);
  if (!isCashBank(source) || !isCashBank(target)) throw new Error("Transfer hanya antar kas/bank.");
  if (amount <= 0) throw new Error("Jumlah transfer harus lebih dari 0.");
  if (amount > Number(source.balance || 0)) throw new Error("Saldo dompet sumber tidak cukup.");
  await supabaseServer.from("cash_transactions").insert([
    { store_id: storeId, cash_account_id: sourceId, type: "out", category: "transfer", amount, description: note || `Transfer ke ${target.name}` },
    { store_id: storeId, cash_account_id: targetId, type: "in", category: "transfer", amount, description: note || `Transfer dari ${source.name}` },
  ]);
  refresh();
}

export async function catatOwnerLoan(fd: FormData) {
  const storeId = await getActiveStoreId();
  const amount = Number(fd.get("amount") || 0);
  const note = String(fd.get("note") || "").trim();
  const cash = await getAccount(String(fd.get("cash_account_id") || ""), storeId);
  const debt = await getAccount(String(fd.get("liability_account_id") || ""), storeId);
  if (amount <= 0) throw new Error("Jumlah pinjaman harus lebih dari 0.");
  if (!isCashBank(cash)) throw new Error("Tujuan pinjaman harus kas/bank.");
  if (!isLiability(debt)) throw new Error("Pilih dompet utang (owner loan/kredit).");
  await supabaseServer.from("cash_transactions").insert([
    { store_id: storeId, cash_account_id: cash.id, type: "in", category: "owner_loan", amount, description: `Setoran Pinjaman: ${note || "Owner Loan"}` },
    { store_id: storeId, cash_account_id: debt.id, type: "out", category: "owner_loan", amount, description: `Utang bertambah: ${note || "Owner Loan"}` },
  ]);
  refresh();
}

export async function catatPengeluaran(fd: FormData) {
  const storeId = await getActiveStoreId();
  const amount = Number(fd.get("amount") || 0);
  const category = String(fd.get("category") || "opex").trim();
  const note = String(fd.get("note") || "").trim();
  const acc = await getAccount(String(fd.get("cash_account_id") || ""), storeId);
  if (amount <= 0) throw new Error("Jumlah pengeluaran harus lebih dari 0.");
  if (!isCashBank(acc)) throw new Error("Pengeluaran operasional dari kas/bank.");
  if (amount > Number(acc.balance || 0)) throw new Error("Saldo dompet tidak cukup.");
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId, cash_account_id: acc.id, type: "out", category, amount, description: note || "Pengeluaran Operasional",
  });
  refresh();
}

export async function bayarOwnerLoan(fd: FormData) {
  const storeId = await getActiveStoreId();
  const amount = Number(fd.get("amount") || 0);
  const source = await getAccount(String(fd.get("source_account_id") || ""), storeId);
  const target = await getAccount(String(fd.get("target_account_id") || ""), storeId);
  const note = String(fd.get("note") || "").trim();
  if (amount <= 0) throw new Error("Jumlah pembayaran harus lebih dari 0.");
  if (source.id === target.id) throw new Error("Dompet sumber dan tujuan tidak boleh sama.");
  if (!isCashBank(source)) throw new Error("Sumber pembayaran harus kas/bank.");
  if (!isLiability(target)) throw new Error("Tujuan harus dompet utang.");
  if (amount > Number(source.balance || 0)) throw new Error("Saldo dompet sumber tidak cukup.");
  if (amount > Number(target.balance || 0)) throw new Error("Jumlah melebihi sisa utang.");
  await supabaseServer.from("cash_transactions").insert([
    { store_id: storeId, cash_account_id: source.id, type: "out", category: "owner_loan_repayment", amount, description: note || "Pembayaran Utang ke Owner" },
    { store_id: storeId, cash_account_id: target.id, type: "in", category: "owner_loan_repayment", amount, description: note || "Pelunasan Utang Owner" },
  ]);
  refresh();
}
