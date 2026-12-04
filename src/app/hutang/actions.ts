"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function bayarHutang(fd: FormData) {
  const debt_id = String(fd.get("debt_id"));
  const amount = Number(fd.get("amount") || 0);
  const cash_account_id = String(fd.get("cash_account_id"));
  const note = String(fd.get("note") || "").trim();

  if (!debt_id || amount <= 0 || !cash_account_id) return;

  const storeId = await getActiveStoreId();

  // 1. Ambil data hutang + validasi milik toko aktif
  const { data: debt, error: errDebt } = await supabaseServer
    .from("supplier_debts")
    .select("remaining_amount, paid_amount, store_id, supplier_id, purchase_id")
    .eq("id", debt_id)
    .eq("store_id", storeId)
    .single();

  if (errDebt || !debt) throw new Error("Data hutang tidak ditemukan di toko aktif.");
  if (amount > debt.remaining_amount) throw new Error("Nominal pembayaran melebihi sisa hutang.");

  // 2. Validasi dompet: milik toko aktif (type asset/liability SAMA-SAMA boleh)
  const { data: account } = await supabaseServer
    .from("cash_accounts")
    .select("id, type")
    .eq("id", cash_account_id)
    .eq("store_id", storeId)
    .single();
  if (!account) throw new Error("Dompet tidak ditemukan di toko aktif.");

  // 3. Hitung nilai baru
  const new_paid = Number(debt.paid_amount) + amount;
  const new_remaining = Number(debt.remaining_amount) - amount;
  const new_status = new_remaining <= 0 ? "paid" : "partial";

  // 4. Catat riwayat pembayaran hutang
  const { error: errPay } = await supabaseServer.from("debt_payments").insert({
    debt_id,
    amount,
    payment_source_id: cash_account_id,
    note: note || "Pembayaran Hutang"
  });
  if (errPay) throw new Error(errPay.message);

  // 5. Update tabel hutang supplier
  const { error: errUpd } = await supabaseServer.from("supplier_debts").update({
    paid_amount: new_paid,
    remaining_amount: new_remaining,
    status: new_status
  }).eq("id", debt_id);
  if (errUpd) throw new Error(errUpd.message);

  // 6. Catat uang keluar dari dompet sumber dana
  //    - asset    => saldo kas berkurang
  //    - liability => utang internal bertambah (Owner Loan / Kredit BCA)
  await supabaseServer.from("cash_transactions").insert({
    store_id: storeId,
    cash_account_id,
    type: "out",
    category: "supplier_debt",
    amount,
    description: `Bayar Hutang Supplier: ${note || ""}`
  });

  // 7. Jika lunas, tandai pembelian terkait sebagai paid (best-effort)
  if (new_status === "paid" && debt.purchase_id) {
    try {
      await supabaseServer.from("purchases").update({ payment_status: "paid" }).eq("id", debt.purchase_id);
    } catch {}
  }

  revalidatePath("/hutang");
  revalidatePath("/dompet");
  revalidatePath("/keuangan");
  revalidatePath("/pembelian");
}
