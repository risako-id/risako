import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";
import LaporanPanel from "@/components/laporan/LaporanPanel";

export const dynamic = "force-dynamic";

function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isDate = (s: string | undefined) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();
  const sp = await searchParams;

  const today = new Date().toISOString().slice(0, 10);
  const from = isDate(sp.from) ? (sp.from as string) : today.slice(0, 8) + "01";
  const to = isDate(sp.to) ? (sp.to as string) : today;
  const startISO = `${from}T00:00:00.000Z`;
  const endISO = `${addDays(to, 1)}T00:00:00.000Z`;

  const [{ data: tx }, { data: raws }, { data: pkgs }, { data: purch }, { data: pays }] = await Promise.all([
    supabaseServer.from("cash_transactions").select("*").eq("store_id", storeId).gte("created_at", startISO).lt("created_at", endISO),
    supabaseServer.from("raw_materials").select("stock_qty, avg_cost").eq("store_id", storeId),
    supabaseServer.from("packaging_materials").select("stock_qty, avg_cost").eq("store_id", storeId),
    supabaseServer.from("purchases").select("total_price, created_at").eq("store_id", storeId).gte("created_at", startISO).lt("created_at", endISO),
    supabaseServer.from("payroll_payments").select("amount, paid_at").eq("store_id", storeId).gte("paid_at", startISO).lt("paid_at", endISO),
  ]);

  const inMap = new Map<string, number>();
  const outMap = new Map<string, number>();
  const dayMap = new Map<string, { in: number; out: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) dayMap.set(d, { in: 0, out: 0 });

  let totalIn = 0, totalOut = 0;
  const recent: any[] = [];
  for (const t of tx || []) {
    const amt = Number(t.amount || 0);
    const cat = String(t.category || "lainnya");
    const day = String(t.created_at || "").slice(0, 10);
    if (t.type === "in") {
      totalIn += amt;
      inMap.set(cat, (inMap.get(cat) || 0) + amt);
      if (dayMap.has(day)) dayMap.get(day)!.in += amt;
    } else {
      totalOut += amt;
      outMap.set(cat, (outMap.get(cat) || 0) + amt);
      if (dayMap.has(day)) dayMap.get(day)!.out += amt;
    }
    recent.push({ day, type: t.type, category: cat, description: t.description || "-", amount: amt });
  }
  recent.sort((a, b) => (a.day < b.day ? 1 : -1));

  const inRows = [...inMap.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  const outRows = [...outMap.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  const trend = [...dayMap.entries()].map(([date, v]) => ({ date, ...v, net: v.in - v.out }));
  const net = totalIn - totalOut;
  const margin = totalIn > 0 ? (net / totalIn) * 100 : 0;
  const valRaw = (raws || []).reduce((s: number, r: any) => s + Number(r.stock_qty || 0) * Number(r.avg_cost || 0), 0);
  const valPkg = (pkgs || []).reduce((s: number, r: any) => s + Number(r.stock_qty || 0) * Number(r.avg_cost || 0), 0);
  const purchaseTotal = (purch || []).reduce((s: number, p: any) => s + Number(p.total_price || 0), 0);
  const payrollTotal = (pays || []).reduce((s: number, p: any) => s + Number(p.amount || 0), 0);

  return (
    <div style={{ maxWidth: 1020, margin: "0 auto", padding: "0 12px 60px" }}>
      <h1 style={{ marginBottom: 4 }}>Laporan Laba</h1>
      <p style={{ color: "#666", marginTop: 0, marginBottom: 18 }}>
        Basis kas: semua uang masuk & keluar tercatat di ledger dompet. Laba = masuk − keluar pada periode terpilih.
      </p>
      <LaporanPanel
        from={from} to={to}
        inRows={inRows} outRows={outRows}
        totalIn={totalIn} totalOut={totalOut} net={net} margin={margin}
        trend={trend} recent={recent.slice(0, 40)}
        valRaw={valRaw} valPkg={valPkg}
        purchaseTotal={purchaseTotal} payrollTotal={payrollTotal}
      />
    </div>
  );
}
