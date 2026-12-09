import { supabaseServer } from "@/lib/supabase-server";
import { isSpendable } from "@/lib/accounts";

export type DayItem = { date: string; division: string; output: number; pool: number; headcount: number; share: number };
export type PayrollRow = { employee_id: string; name: string; division: string; days: number; amount: number; period_start: string; items: DayItem[] };
export type PaymentRow = { id: string; employee_name: string; amount: number; wallet_name: string; period_start: string; period_end: string; days_count: number; paid_at: string; items: DayItem[] };
export type Wallet = { id: string; name: string; type: "asset" | "liability" };

// Sumber dana = kas/bank + utang/kredit. Platform/transit tidak boleh jadi sumber bayar gaji.
export async function listWallets(storeId: string): Promise<Wallet[]> {
  const { data, error } = await supabaseServer
    .from("cash_accounts")
    .select("id, name, type, kind, is_active")
    .eq("store_id", storeId)
    .order("name");
  if (error) return [];
  return (data || []).filter(isSpendable).map((a: any) => ({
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
      .select("id, employee_id, date, clock_in, clock_out, employees(name, divisions(id, label, base_role, commission_rate))")
      .eq("store_id", storeId).lte("date", endDate).not("clock_in", "is", null),
    // Basis waktu = WAKTU LAPOR (created_at), bukan waktu validasi,
    // supaya komisi jatuh ke shift yang mengerjakan.
    supabaseServer.from("production_orders")
      .select("id, qty_produced, created_at, employee_id")
      .eq("store_id", storeId).eq("status", "validated").lt("created_at", endISO),
  ]);

  const lastEnd = new Map<string, string>();
  for (const p of pays || []) {
    const cur = lastEnd.get(p.employee_id);
    if (!cur || String(p.period_end) > cur) lastEnd.set(p.employee_id, String(p.period_end));
  }

  // Pekerja credited per order
  const orderIds = (orders || []).map((o: any) => o.id);
  const workersByOrder = new Map<string, string[]>();
  if (orderIds.length > 0) {
    const { data: ws } = await supabaseServer
      .from("production_workers")
      .select("production_order_id, employee_id")
      .in("production_order_id", orderIds);
    for (const w of ws || []) {
      if (!workersByOrder.has(w.production_order_id)) workersByOrder.set(w.production_order_id, []);
      workersByOrder.get(w.production_order_id)!.push(w.employee_id);
    }
  }

  // Divisi + rate tiap pekerja (untuk pool per divisi)
  const workerIds = [...new Set([...workersByOrder.values()].flat())];
  const empDiv = new Map<string, { id: string; label: string; rate: number }>();
  if (workerIds.length > 0) {
    const { data: emps } = await supabaseServer
      .from("employees")
      .select("id, divisions(id, label, commission_rate)")
      .in("id", workerIds);
    for (const e of emps || []) {
      const d: any = (e as any).divisions;
      if (d) empDiv.set(e.id, { id: d.id, label: d.label, rate: Number(d.commission_rate || 0) });
    }
  }

  // Index order per tanggal lapor
  type O = { id: string; qty: number; ts: number; date: string };
  const ordersByDate = new Map<string, O[]>();
  for (const o of orders || []) {
    if (!o.created_at) continue;
    const date = String(o.created_at).slice(0, 10);
    const rec: O = { id: o.id, qty: Number(o.qty_produced || 0), ts: new Date(o.created_at).getTime(), date };
    if (!ordersByDate.has(date)) ordersByDate.set(date, []);
    ordersByDate.get(date)!.push(rec);
  }

  const perEmp = new Map<string, PayrollRow>();
  const creditedShifts = new Map<string, Set<string>>();

  for (const a of atts || []) {
    const emp: any = (a as any).employees;
    const div: any = emp?.divisions;
    if (!div) continue;
    const date = String(a.date);
    const last = lastEnd.get(a.employee_id);
    if (last && date <= last) continue;

    const inT = new Date(a.clock_in).getTime();
    const outT = a.clock_out ? new Date(a.clock_out).getTime() : Infinity;

    for (const o of ordersByDate.get(date) || []) {
      // Hanya order yang waktu lapornya berada DALAM shift ini
      if (o.ts < inT || o.ts > outT) continue;
      const workers = workersByOrder.get(o.id) || [];
      if (!workers.includes(a.employee_id)) continue;

      // Bagi rata within divisi yang sama (pool = qty x rate divisi)
      const groups = new Map<string, string[]>();
      for (const wid of workers) {
        const key = empDiv.get(wid)?.id || "unknown";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(wid);
      }
      const myDiv = empDiv.get(a.employee_id);
      const group = groups.get(myDiv?.id || "unknown") || [a.employee_id];
      const rate = myDiv?.rate ?? Number(div.commission_rate || 0);
      const pool = o.qty * rate;
      if (pool <= 0) continue;
      const headcount = group.length;
      const share = pool / headcount;

      if (!perEmp.has(a.employee_id)) {
        perEmp.set(a.employee_id, {
          employee_id: a.employee_id, name: emp?.name || "-", division: div.label,
          days: 0, amount: 0, period_start: date, items: [],
        });
      }
      const row = perEmp.get(a.employee_id)!;
      row.items.push({ date, division: myDiv?.label || div.label, output: o.qty, pool, headcount, share });
      row.amount += share;
      if (date < row.period_start) row.period_start = date;

      if (!creditedShifts.has(a.employee_id)) creditedShifts.set(a.employee_id, new Set());
      creditedShifts.get(a.employee_id)!.add(a.id);
    }
  }

  for (const [id, row] of perEmp) {
    row.days = creditedShifts.get(id)?.size || 0;
    row.items.sort((x, y) => x.date.localeCompare(y.date));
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
