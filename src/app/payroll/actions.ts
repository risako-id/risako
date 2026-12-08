import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";

export type DayItem = { date: string; division: string; output: number; pool: number; headcount: number; share: number };
export type PayrollRow = { employee_id: string; name: string; division: string; days: number; amount: number; period_start: string; items: DayItem[] };
export type PaymentRow = { id: string; employee_name: string; amount: number; wallet_name: string; period_start: string; period_end: string; days_count: number; paid_at: string; items: DayItem[] };
export type Wallet = { id: string; name: string; type: "asset" | "liability" };

// Sumber dana = tabel yang sama dengan pembelian & dompet
export async function listWallets(storeId: string): Promise<Wallet[]> {
  const { data, error } = await supabaseServer
    .from("cash_accounts")
    .select("id, name, type")
    .eq("store_id", storeId)
    .order("name");
  if (error) return [];
  return (data || []).map((a: any) => ({
    id: a.id,
    name: a.name,
    type: a.type === "liability" ? "liability" : "asset",
  }));
}

export function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function computePayroll(storeId: string, endDate: string) {
  const endISO = `${addDays(endDate, 1)}T00:00:00.000Z`;

  const [{ data: pays }, { data: atts }, { data: orders }] = await Promise.all([
    supabaseServer.from("payroll_payments").select("employee_id, period_end").eq("store_id", storeId),
    supabaseServer.from("attendances")
      .select("employee_id, date, employees(name, divisions(id, label, base_role, commission_rate))")
      .eq("store_id", storeId).lte("date", endDate).not("clock_in", "is", null),
    supabaseServer.from("production_orders").select("qty_produced, validated_at")
      .eq("store_id", storeId).eq("status", "validated").lt("validated_at", endISO),
  ]);

  const lastEnd = new Map<string, string>();
  for (const p of pays || []) {
    const cur = lastEnd.get(p.employee_id);
    if (!cur || String(p.period_end) > cur) lastEnd.set(p.employee_id, String(p.period_end));
  }

  const outputByDate = new Map<string, number>();
  for (const o of orders || []) {
    const k = String(o.validated_at || "").slice(0, 10);
    outputByDate.set(k, (outputByDate.get(k) || 0) + Number(o.qty_produced || 0));
  }

  type Cell = { label: string; base: string; rate: number; headcount: number; output: number; pool: number };
  const grid = new Map<string, Map<string, Cell>>();
  for (const a of atts || []) {
    const emp: any = a.employees;
    const div: any = emp?.divisions;
    if (!div) continue;
    const date = String(a.date);
    if (!grid.has(date)) grid.set(date, new Map());
    const m = grid.get(date)!;
    if (!m.has(div.id)) {
      const output = div.base_role === "produksi" ? (outputByDate.get(date) || 0) : 0;
      const rate = Number(div.commission_rate || 0);
      m.set(div.id, { label: div.label, base: div.base_role, rate, headcount: 0, output, pool: output * rate });
    }
    m.get(div.id)!.headcount += 1;
  }

  const perEmp = new Map<string, PayrollRow>();
  for (const a of atts || []) {
    const emp: any = a.employees;
    const div: any = emp?.divisions;
    if (!div) continue;
    const date = String(a.date);
    const last = lastEnd.get(a.employee_id);
    if (last && date <= last) continue;
    const cell = grid.get(date)?.get(div.id);
    if (!cell || cell.headcount === 0 || cell.pool <= 0) continue;
    const share = cell.pool / cell.headcount;
    if (!perEmp.has(a.employee_id)) {
      perEmp.set(a.employee_id, { employee_id: a.employee_id, name: emp?.name || "-", division: div.label, days: 0, amount: 0, period_start: date, items: [] });
    }
    const row = perEmp.get(a.employee_id)!;
    row.items.push({ date, division: cell.label, output: cell.output, pool: cell.pool, headcount: cell.headcount, share });
    row.amount += share;
    row.days += 1;
    if (date < row.period_start) row.period_start = date;
  }

  const rows = [...perEmp.values()].sort((x, y) => y.amount - x.amount);

  const { data: hist } = await supabaseServer.from("payroll_payments")
    .select("id, employee_id, amount, wallet_name, period_start, period_end, days_count, paid_at, employees(name)")
    .eq("store_id", storeId).order("paid_at", { ascending: false }).limit(50);
  const ids = (hist || []).map((h: any) => h.id);
  const itemsByPay = new Map<string, DayItem[]>();
  if (ids.length) {
    const { data: its } = await supabaseServer.from("payroll_payment_items").select("*").in("payment_id", ids);
    for (const it of its || []) {
      if (!itemsByPay.has(it.payment_id)) itemsByPay.set(it.payment_id, []);
      itemsByPay.get(it.payment_id)!.push({ date: String(it.date), division: it.division, output: Number(it.output), pool: Number(it.pool), headcount: Number(it.headcount), share: Number(it.share) });
    }
  }
  const history: PaymentRow[] = (hist || []).map((h: any) => ({
    id: h.id, employee_name: h.employees?.name || "-", amount: Number(h.amount), wallet_name: h.wallet_name || "-",
    period_start: String(h.period_start), period_end: String(h.period_end), days_count: h.days_count, paid_at: h.paid_at,
    items: (itemsByPay.get(h.id) || []).sort((x, y) => x.date.localeCompare(y.date)),
  }));

  const wallets = await listWallets(storeId);
  return { rows, history, wallets };
}

export async function bayarGaji(employeeId: string, walletId: string, endDate: string, note: string) {
  "use server";
  const role = await getCurrentRole();
  if (role !== "owner") return { ok: false, message: "Hanya owner yang boleh membayar gaji." };
  const storeId = await getActiveStoreId();

  const { rows } = await computePayroll(storeId, endDate);
  const row = rows.find((r) => r.employee_id === employeeId);
  if (!row || row.amount <= 0) return { ok: false, message: "Tidak ada upah terhutang untuk karyawan ini." };

  const { data: account } = await supabaseServer
    .from("cash_accounts").select("id, name, type")
    .eq("id", walletId).eq("store_id", storeId).maybeSingle();
  if (!account) return { ok: false, message: "Sumber dana tidak ditemukan di toko aktif." };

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

  // Efek uang = ledger yang sama dengan pembelian (cash_transactions)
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
