"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

// Validasi dompet milik toko aktif
async function assertAccountOwned(accountId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("cash_accounts")
    .select("id")
    .eq("id", accountId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
}

export async function catatOwnerLoan(fd: FormData) {
  const amount = Number(fd.get("amount") || 0);
  const note = String(fd.get("note") || "").trim();
  const cash_account_id = String(fd.get("cash_account_id") || "");
  if (amount <= 0 || !cash_account_id) return;

  const storeId = await getActiveStoreId();
  await assertAccountOwned(cash_account_id, storeId);

  // Catat Uang Masuk ke Dompet Aset (Kas/Bank)
  // Trigger DB akan menambah saldo dompet
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId, cash_account_id, type: "in", category: "owner_loan", amount,
    description: `Setoran Pinjaman: ${note}`,
  });

  revalidatePath("/keuangan");
  revalidatePath("/dompet");
}

export async function catatPengeluaran(fd: FormData) {
  const amount = Number(fd.get("amount") || 0);
  const category = String(fd.get("category") || "opex").trim();
  const note = String(fd.get("note") || "").trim();
  const cash_account_id = String(fd.get("cash_account_id") || "");

  if (amount <= 0 || !cash_account_id) return;

  const storeId = await getActiveStoreId();
  await assertAccountOwned(cash_account_id, storeId);

  // Catat Uang Keluar dari Dompet
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId, cash_account_id, type: "out", category, amount,
    description: note || "Pengeluaran Operasional",
  });

  revalidatePath("/keuangan");
  revalidatePath("/dompet");
}

export async function bayarOwnerLoan(fd: FormData) {
  const amount = Number(fd.get("amount") || 0);
  const source_account_id = String(fd.get("source_account_id"));
  const target_account_id = String(fd.get("target_account_id"));
  const note = String(fd.get("note") || "").trim();

  if (amount <= 0 || !source_account_id || !target_account_id) return;
  if (source_account_id === target_account_id) {
    throw new Error("Dompet sumber dan tujuan tidak boleh sama.");
  }

  const storeId = await getActiveStoreId();
  await assertAccountOwned(source_account_id, storeId);
  await assertAccountOwned(target_account_id, storeId);

  // 1. Uang Keluar dari Kas/Bank (Trigger akan mengurangi saldo)
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId,
    cash_account_id: source_account_id,
    type: "out",
    category: "owner_loan_repayment",
    amount,
    description: note || "Pembayaran Utang ke Owner",
  });

  // 2. Uang Masuk ke Dompet Utang (Trigger akan mengurangi nilai utang)
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId,
    cash_account_id: target_account_id,
    type: "in",
    category: "owner_loan_repayment",
    amount,
    description: note || "Pelunasan Utang Owner",
  });

  revalidatePath("/keuangan");
  revalidatePath("/dompet");
}
