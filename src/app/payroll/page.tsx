import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";
import PayrollPanel from "@/components/payroll/PayrollPanel";

export const dynamic = "force-dynamic";

export type PoolMember = {
  employee_id: string;
  name: string;
  clock_in: string | null;
  clock_out: string | null;
};
export type Pool = {
  base_role: string;
  label: string;
  rate: number;
  unit: string;
  output: number;
  pool: number;
  headcount: number;
  per: number;
  members: PoolMember[];
  note?: string;
};

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date || "") ? (sp.date as string) : today;

  const startISO = `${date}T00:00:00.000Z`;
  const endISO = `${new Date(new Date(startISO).getTime() + 86400000).toISOString().slice(0, 10)}T00:00:00.000Z`;

  const [{ data: divs }, { data: atts }, { data: orders }] = await Promise.all([
    supabaseServer.from("divisions").select("id, label, base_role, commission_rate, commission_unit, is_system").eq("store_id", storeId),
    supabaseServer.from("attendances")
      .select("employee_id, clock_in, clock_out, employees(name, divisions(base_role, label))")
      .eq("store_id", storeId).eq("date", date).not("clock_in", "is", null),
    supabaseServer.from("production_orders")
      .select("qty_produced, validated_at")
      .eq("store_id", storeId).eq("status", "validated")
      .gte("validated_at", startISO).lt("validated_at", endISO),
  ]);

  const divisions = divs || [];
  const produksiQty = (orders || []).reduce((s: number, o: any) => s + Number(o.qty_produced || 0), 0);

  const pools: Pool[] = [];
  for (const base of ["produksi", "penjualan"]) {
    const div = divisions.find((d: any) => d.base_role === base && d.is_system) || divisions.find((d: any) => d.base_role === base);
    if (!div) continue;
    const rate = Number(div.commission_rate || 0);
    const unit = div.commission_unit || (base === "produksi" ? "pcs" : "resi");
    const members: PoolMember[] = (atts || [])
      .filter((a: any) => a.employees?.divisions?.base_role === base)
      .map((a: any) => ({ employee_id: a.employee_id, name: a.employees?.name || "-", clock_in: a.clock_in, clock_out: a.clock_out }));
    const output = base === "produksi" ? produksiQty : 0;
    const pool = output * rate;
    const headcount = members.length;
    pools.push({
      base_role: base,
      label: div.label,
      rate, unit, output, pool, headcount,
      per: headcount > 0 ? pool / headcount : 0,
      members,
      note: base === "penjualan" ? "Pool resi menunggu modul Pesanan/Cetak Resi. Tarif sudah tersimpan; output resi belum tersedia." : undefined,
    });
  }

  const total = pools.reduce((s, p) => s + p.pool, 0);

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "0 12px 60px" }}>
      <h1 style={{ marginBottom: 4 }}>Rekap Upah Borongan</h1>
      <p style={{ color: "#666", marginTop: 0, marginBottom: 18 }}>
        Pool harian = output × tarif divisi, dibagi rata ke karyawan divisi yang hadir hari itu.
      </p>
      <PayrollPanel date={date} pools={pools} total={total} />
    </div>
  );
}
