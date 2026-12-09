"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { assertSpendable } from "@/lib/accounts";
import { computePayroll } from "@/lib/payroll";

export async function bayarGaji(employeeId: string, walletId: string, endDate: string, note: string) {
  const role = await getCurrentRole();
  if (role !== "owner") return { ok: false, message: "Hanya owner yang boleh membayar gaji." };
  const storeId = await getActiveStoreId();

  const { rows } = await computePayroll(storeId, endDate);
  const row = rows.find((r) => r.employee_id === employeeId);
  if (!row || row.amount <= 0) return { ok: false, message: "Tidak ada upah terhutang untuk karyawan ini." };

  const { data: account } = await supabaseServer
    .from("cash_accounts").select("id, name, type, kind, is_active")
    .eq("id", walletId).eq("store_id", storeId).maybeSingle();
  if (!account) return { ok: false, message: "Sumber dana tidak ditemukan di toko aktif." };
  try {
    assertSpendable(account, "Sumber pembayaran gaji");
  } catch (e: any) {
    return { ok: false, message: e.message };
  }

  const { data: pay, error } = await supabaseServer.from("payroll_payments").insert({
    store_id: storeId, employee_id: employeeId, wallet_id: walletId, wallet_name: account.name,
    amount: row.amount, period_start: row.period_start, period_end: endDate, days_count: row.days, note: note || null,
  }).select("id").single();
  if (error) return { ok: false, message: error.message };

  const items = row.items.map((it) => ({
    payment_id: pay.id, store_id: storeId, date: it.date, division: it.division,
    output: it.output, pool: it.pool, headcount: it.headcount, share: it.share,
  }));
  const { error: ei } = await supabaseServer.from("payroll_payment_items").insert(items);
  if (ei) return { ok: false, message: ei.message };

  const desc = `Gaji borongan ${row.name} (${row.period_start} s/d ${endDate})${note ? " · " + note : ""}`;
  const { error: ec } = await supabaseServer.from("cash_transactions").insert({
    store_id: storeId,
    cash_account_id: walletId,
    type: "out",
    category: "payroll",
    amount: row.amount,
    description: desc,
  });
  if (ec) return { ok: false, message: ec.message };

  revalidatePath("/payroll");
  revalidatePath("/dompet");
  revalidatePath("/keuangan");
  return { ok: true, message: `Gaji ${row.name} dibayar dari ${account.name}.` };
}
