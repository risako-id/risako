import { supabaseServer } from "@/lib/supabase-server";

export type ProductionWorker = { id: string; name: string };

// Pekerja aktif = absen HARI INI yang rentang shift-nya memuat waktu `at`.
// Shift = [clock_in, clock_out]; clock_out null = shift masih berjalan.
// Hanya base_role 'produksi'; owner tidak pernah jadi pekerja.
export async function activeProductionWorkers(
  storeId: string,
  at: Date = new Date()
): Promise<ProductionWorker[]> {
  const today = at.toISOString().slice(0, 10);
  const { data, error } = await supabaseServer
    .from("attendances")
    .select("employee_id, clock_in, clock_out, employees(id, name, store_id, divisions(base_role))")
    .eq("date", today)
    .not("clock_in", "is", null);
  if (error) throw new Error(error.message);

  const t = at.getTime();
  const map = new Map<string, ProductionWorker>();
  for (const row of data || []) {
    const emp = (row as any).employees;
    if (!emp || emp.store_id !== storeId) continue;
    if ((emp.divisions as any)?.base_role !== "produksi") continue;
    const inT = new Date(row.clock_in).getTime();
    const outT = row.clock_out ? new Date(row.clock_out).getTime() : null;
    if (inT > t) continue;
    if (outT !== null && outT < t) continue;
    map.set(emp.id, { id: emp.id, name: emp.name });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Backup owner: pilih manual, wajib divisi produksi & milik toko aktif.
export async function validateManualWorkers(
  storeId: string,
  ids: string[]
): Promise<ProductionWorker[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) throw new Error("Pilih minimal satu pekerja produksi.");
  const { data, error } = await supabaseServer
    .from("employees")
    .select("id, name, store_id, divisions(base_role)")
    .in("id", unique);
  if (error) throw new Error(error.message);
  const map = new Map((data || []).map((e: any) => [e.id, e]));
  const out: ProductionWorker[] = [];
  for (const id of unique) {
    const emp: any = map.get(id);
    if (!emp || emp.store_id !== storeId) throw new Error("Pekerja tidak ditemukan di toko aktif.");
    if ((emp.divisions as any)?.base_role !== "produksi") {
      throw new Error(`${emp.name} bukan divisi produksi.`);
    }
    out.push({ id: emp.id, name: emp.name });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function setProductionWorkers(
  storeId: string,
  productionOrderId: string,
  workerIds: string[]
) {
  await supabaseServer.from("production_workers").delete().eq("production_order_id", productionOrderId);
  if (workerIds.length === 0) return;
  const { error } = await supabaseServer.from("production_workers").insert(
    workerIds.map((id) => ({
      store_id: storeId,
      production_order_id: productionOrderId,
      employee_id: id,
    }))
  );
  if (error) throw new Error(error.message);
}

export async function getProductionWorkers(productionOrderId: string): Promise<ProductionWorker[]> {
  const { data } = await supabaseServer
    .from("production_workers")
    .select("employee_id, employees(name)")
    .eq("production_order_id", productionOrderId);
  return (data || [])
    .map((r: any) => ({ id: r.employee_id, name: r.employees?.name || "?" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function workersMapForOrders(orderIds: string[]): Promise<Record<string, string[]>> {
  const map: Record<string, string[]> = {};
  if (orderIds.length === 0) return map;
  const { data } = await supabaseServer
    .from("production_workers")
    .select("production_order_id, employees(name)")
    .in("production_order_id", orderIds);
  for (const r of data || []) {
    const name = (r as any).employees?.name || "?";
    (map[r.production_order_id] ||= []).push(name);
  }
  for (const k of Object.keys(map)) map[k].sort((a, b) => a.localeCompare(b));
  return map;
}
