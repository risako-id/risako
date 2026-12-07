"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { computePayroll, deductWallet } from "@/lib/payroll";

export async function bayarGaji(employeeId: string, walletId: string, endDate: string, note: string) {
  const role = await getCurrentRole();
  if (role !== "owner") return { ok: false, message: "Hanya owner yang boleh membayar gaji." };
  const storeId = await getActiveStoreId();

  const { rows, wallets } = await computePayroll(storeId, endDate);
  const row = rows.find((r) => r.employee_id === employeeId);
  if (!row || row.amount <= 0) return { ok: false, message: "Tidak ada upah terhutang untuk karyawan ini." };
  const wallet = wallets.find((w) => w.id === walletId);
  if (!wallet) return { ok: false, message: "Pilih dompet sumber dana." };

  const ded = await deductWallet(storeId, walletId, row.amount);
  if (!ded.ok) return { ok: false, message: ded.message || "Gagal memotong saldo." };

  const { data: pay, error } = await supabaseServer.from("payroll_payments").insert({
    store_id: storeId, employee_id: employeeId, wallet_id: walletId, wallet_name: wallet.name,
    amount: row.amount, period_start: row.period_start, period_end: endDate, days_count: row.days, note: note || null,
  }).select("id").single();
  if (error) return { ok: false, message: error.message };

  const items = row.items.map((it) => ({ payment_id: pay.id, store_id: storeId, date: it.date, division: it.division, output: it.output, pool: it.pool, headcount: it.headcount, share: it.share }));
  const { error: ei } = await supabaseServer.from("payroll_payment_items").insert(items);
  if (ei) return { ok: false, message: ei.message };

  revalidatePath("/payroll");
  revalidatePath("/dompet");
  return { ok: true, message: `Gaji ${row.name} dibayar dari ${wallet.name}.` };
}
