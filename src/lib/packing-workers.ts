import { supabaseServer } from "@/lib/supabase-server";

export type PackingWorker = { id: string; name: string; rate: number };

// Ambil karyawan divisi 'penjualan' yang sedang dalam shift absen hari ini
export async function activePackingWorkers(
  storeId: string,
  at: Date = new Date()
): Promise<PackingWorker[]> {
  const today = at.toISOString().slice(0, 10);
  const { data, error } = await supabaseServer
    .from("attendances")
    .select("employee_id, clock_in, clock_out, employees(id, name, store_id, divisions(id, label, base_role, commission_rate))")
    .eq("date", today)
    .not("clock_in", "is", null);
  if (error) throw new Error(error.message);

  const t = at.getTime();
  const map = new Map<string, PackingWorker>();
  for (const row of data || []) {
    const emp = (row as any).employees;
    if (!emp || emp.store_id !== storeId) continue;
    if ((emp.divisions as any)?.base_role !== "penjualan") continue;
    const inT = new Date(row.clock_in).getTime();
    const outT = row.clock_out ? new Date(row.clock_out).getTime() : null;
    if (inT > t) continue;
    if (outT !== null && outT < t) continue;
    map.set(emp.id, {
      id: emp.id,
      name: emp.name,
      rate: Number((emp.divisions as any).commission_rate || 700),
    });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function setPackingWorkers(
  storeId: string,
  batchId: string,
  workerIds: string[]
) {
  await supabaseServer.from("packing_workers").delete().eq("shipping_batch_id", batchId);
  if (workerIds.length === 0) return;
  const { error } = await supabaseServer.from("packing_workers").insert(
    workerIds.map((id) => ({
      store_id: storeId,
      shipping_batch_id: batchId,
      employee_id: id,
    }))
  );
  if (error) throw new Error(error.message);
}

export async function getPackingWorkers(batchId: string): Promise<PackingWorker[]> {
  const { data, error } = await supabaseServer
    .from("packing_workers")
    .select("employee_id, employees(id, name, divisions(commission_rate))")
    .eq("shipping_batch_id", batchId);
  if (error) return [];
  return (data || [])
    .map((r: any) => ({
      id: r.employee_id,
      name: r.employees?.name || "?",
      rate: Number((r.employees?.divisions as any)?.commission_rate || 700),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
