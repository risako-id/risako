import { supabaseServer } from "@/lib/supabase-server";

export type DayItem = { date: string; division: string; output: number; pool: number; headcount: number; share: number };
export type PayrollRow = { employee_id: string; name: string; division: string; days: number; amount: number; period_start: string; items: DayItem[] };
export type PaymentRow = { id: string; employee_name: string; amount: number; wallet_name: string; period_start: string; period_end: string; days_count: number; paid_at: string; items: DayItem[] };
export type Wallet = { id: string; name: string; balance: number; type: "asset" | "liability" };

type WalletMeta = { table: string; balanceCol: string; nameCol: string | null; storeCol: string | null; typeCol: string | null };

const BALANCE_COLS = ["balance", "saldo", "current_balance", "amount", "nilai"];
const TYPE_COLS = ["type", "kind", "tipe", "kategori", "category", "wallet_type", "jenis"];
const KEYWORD = /wallet|dompet|cash|bank|account|kas|fund|balance/i;

let metaCache: WalletMeta | null | undefined;

function normType(row: any, typeCol: string | null): "asset" | "liability" {
  if (row?.is_liability === true || row?.is_credit === true) return "liability";
  if (!typeCol) return "asset";
  const v = String(row?.[typeCol] ?? "").toLowerCase();
  if (/liab|hutang|credit|kredit|pasif|passive/.test(v)) return "liability";
  return "asset";
}

async function listExposedTables(): Promise<Record<string, any>> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return {};
  try {
    const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return {};
    const spec: any = await r.json();
    return spec.definitions || {};
  } catch {
    return {};
  }
}

async function detectWallet(): Promise<WalletMeta | null> {
  if (metaCache !== undefined) return metaCache;

  for (const t of ["wallets", "cash_wallets", "dompet", "accounts"]) {
    const { data, error } = await supabaseServer.from(t).select("*").limit(1);
    if (!error) {
      const row: any = data?.[0];
      const balanceCol = row ? (BALANCE_COLS.find((c) => c in row) ?? null) : null;
      if (balanceCol) {
        metaCache = {
          table: t,
          balanceCol,
          nameCol: row ? (["name", "label", "title"].find((c) => c in row) ?? null) : "name",
          storeCol: row && "store_id" in row ? "store_id" : null,
          typeCol: row ? (TYPE_COLS.find((c) => c in row) ?? null) : null,
        };
        return metaCache;
      }
    }
  }

  const defs = await listExposedTables();
  for (const [table, def] of Object.entries(defs)) {
    if (!KEYWORD.test(table)) continue;
    const props: Record<string, any> = def?.properties || {};
    const balanceCol = BALANCE_COLS.find((c) => c in props) || Object.keys(props).find((c) => /saldo|balance/i.test(c));
    if (!balanceCol) continue;
    metaCache = {
      table,
      balanceCol,
      nameCol: ["name", "label", "title"].find((c) => c in props) ?? null,
      storeCol: "store_id" in props ? "store_id" : null,
      typeCol: TYPE_COLS.find((c) => c in props) ?? null,
    };
    return metaCache;
  }

  metaCache = null;
  return null;
}

export async function listWallets(storeId: string): Promise<Wallet[]> {
  const m = await detectWallet();
  if (!m) return [];
  let res = m.storeCol
    ? await supabaseServer.from(m.table).select("*").eq(m.storeCol, storeId)
    : await supabaseServer.from(m.table).select("*");
  if (res.error) res = await supabaseServer.from(m.table).select("*");
  if (res.error) return [];
  return (res.data || []).map((w: any) => ({
    id: w.id,
    name: (m.nameCol && w[m.nameCol]) || w.name || w.label || "Dompet",
    balance: Number(w[m.balanceCol] ?? 0),
    type: normType(w, m.typeCol),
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

export async function deductWallet(storeId: string, walletId: string, amount: number): Promise<{ ok: boolean; message?: string }> {
  const m = await detectWallet();
  if (!m) return { ok: false, message: "Tabel dompet tidak ditemukan." };
  const { data: w, error } = await supabaseServer.from(m.table).select("*").eq("id", walletId).maybeSingle();
  if (error || !w) return { ok: false, message: "Dompet tidak ditemukan." };

  const bal = Number((w as any)[m.balanceCol] ?? 0);
  const isLiability = normType(w, m.typeCol) === "liability";

  if (!isLiability && bal < amount) {
    return { ok: false, message: `Saldo dompet aset tidak cukup (saldo ${bal.toLocaleString("id-ID")}).` };
  }

  // aset: saldo berkurang · liability: saldo (hutang) bertambah
  const newBal = isLiability ? bal + amount : bal - amount;
  const { error: up } = await supabaseServer.from(m.table).update({ [m.balanceCol]: newBal }).eq("id", walletId);
  if (up) return { ok: false, message: up.message };
  return { ok: true };
}
