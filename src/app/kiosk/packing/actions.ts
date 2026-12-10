"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { applyValidasi } from "@/lib/validasi";
import { activePackingWorkers } from "@/lib/packing-workers";
import { createShippingBatch } from "@/lib/shipping-batch";

const FACE_THRESHOLD = 0.6;
const SESSION_MINUTES = 5;

type ActionResult = {
  ok: boolean;
  message: string;
  expired?: boolean;
  token?: string;
  name?: string;
  label?: string;
  pending?: any[];
  skus?: any[];
  kemasan?: any[];
  orders?: any[];
  batchResult?: any;
};

function dist(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

async function storeIdFromCookie(): Promise<string | null> {
  const cs = await cookies();
  return cs.get("kiosk_store")?.value || null;
}

async function todayAttendance(employeeId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabaseServer
    .from("attendances")
    .select("id, clock_in, clock_out")
    .eq("employee_id", employeeId)
    .eq("date", today)
    .maybeSingle();
  return data || null;
}

async function fetchKemasan(storeId: string): Promise<any[]> {
  const candidates = ["packaging_materials", "packaging", "kemasan", "packaging_items"];
  for (const table of candidates) {
    const { data, error } = await supabaseServer.from(table).select("*").eq("store_id", storeId);
    if (!error && data) {
      return data
        .map((r: any) => ({
          id: r.id,
          name: r.name ?? r.label ?? r.kode ?? "-",
          unit: r.unit ?? r.satuan ?? "pcs",
          stock_qty: Number(r.stock_qty ?? r.qty ?? r.stock ?? 0),
          min_stock: Number(r.min_stock ?? r.min_qty ?? r.min ?? 0),
        }))
        .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
    }
  }
  return [];
}

export async function masukPacking(descriptor: number[]): Promise<ActionResult> {
  const storeId = await storeIdFromCookie();
  if (!storeId) return { ok: false, message: "Kiosk belum diaktivasi." };
  if (!descriptor || descriptor.length !== 128) return { ok: false, message: "Descriptor tidak valid." };

  const { data: emps, error } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, divisions(base_role, label)")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null);
  if (error) return { ok: false, message: "Query enrollment gagal: " + error.message };
  if (!emps || emps.length === 0) return { ok: false, message: "Belum ada enrollment wajah." };

  let best: any = null;
  let bd = Infinity;
  for (const e of emps) {
    try {
      const d = dist(JSON.parse(e.face_embedding), descriptor);
      if (d < bd) { bd = d; best = e; }
    } catch {}
  }
  if (!best || bd > FACE_THRESHOLD) return { ok: false, message: "Wajah tidak dikenali." };

  const div = best.divisions as any;
  const baseRole = div?.base_role as string | undefined;
  const isOwner = baseRole === "owner";
  if (!isOwner && baseRole !== "penjualan") return { ok: false, message: `${best.name} bukan divisi penjualan/packing.` };
  if (!isOwner) {
    const att = await todayAttendance(best.id);
    if (!att || !att.clock_in || att.clock_out) return { ok: false, message: `${best.name} belum absen atau sudah clock out hari ini.` };
  }

  await supabaseServer.from("kiosk_sessions").delete().eq("employee_id", best.id).eq("scope", "packing");
  const expires = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
  const { data: ses, error: errSes } = await supabaseServer
    .from("kiosk_sessions")
    .insert({ store_id: storeId, employee_id: best.id, scope: "packing", expires_at: expires })
    .select("id")
    .single();
  if (errSes) return { ok: false, message: errSes.message };

  return { ok: true, message: "", token: ses.id, name: best.name, label: div?.label || "Penjualan" };
}

async function requireSession(token: string) {
  const storeId = await storeIdFromCookie();
  if (!storeId || !token) return null;
  const { data: ses } = await supabaseServer
    .from("kiosk_sessions")
    .select("id, employee_id, scope, expires_at, employees(name, role, divisions(base_role, label))")
    .eq("id", token)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!ses) return null;
  if (new Date(ses.expires_at).getTime() < Date.now()) {
    await supabaseServer.from("kiosk_sessions").delete().eq("id", ses.id);
    return null;
  }
  if (ses.scope !== "packing") return null;
  const emp = ses.employees as any;
  const div = emp?.divisions as any;
  const baseRole = div?.base_role as string | undefined;
  const isOwner = baseRole === "owner";
  if (!isOwner && baseRole !== "penjualan") return null;
  if (!isOwner) {
    const att = await todayAttendance(ses.employee_id);
    if (!att || !att.clock_in || att.clock_out) {
      await supabaseServer.from("kiosk_sessions").delete().eq("id", ses.id);
      return null;
    }
  }
  const expires = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
  await supabaseServer.from("kiosk_sessions").update({ expires_at: expires }).eq("id", ses.id);
  return { sessionId: ses.id, storeId, employeeId: ses.employee_id, name: emp?.name as string, label: (div?.label || "Penjualan") as string };
}

export async function getMenuPacking(token: string): Promise<ActionResult> {
  const s = await requireSession(token);
  if (!s) return { ok: false, expired: true, message: "Sesi berakhir. Verifikasi wajah lagi." };

  const [{ data: pending }, { data: skusRaw }, kemasan, { data: orders }] = await Promise.all([
    supabaseServer.from("production_orders")
      .select("id, created_at, qty_produced, note, products!production_orders_product_id_fkey(name), employees!production_orders_employee_id_fkey(name)")
      .eq("store_id", s.storeId)
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    supabaseServer.from("skus")
      .select("id, sku_code, stock_qty, min_stock, product_id")
      .eq("store_id", s.storeId)
      .order("sku_code"),
    fetchKemasan(s.storeId),
    supabaseServer.from("orders")
      .select(`
        id, external_order_id, created_at, total_amount, status,
        platforms(name),
        order_items(quantity, skus(sku_code, products(name)))
      `)
      .eq("store_id", s.storeId)
      .eq("status", "AWAITING_SHIPMENT")
      .is("shipping_batch_id", null)
      .order("created_at", { ascending: true }),
  ]);

  const ids = (skusRaw || []).map((x: any) => x.product_id).filter(Boolean);
  let prodMap = new Map<string, string>();
  if (ids.length) {
    const { data: prods } = await supabaseServer.from("products").select("id, name").in("id", ids);
    prodMap = new Map((prods || []).map((p: any) => [p.id, p.name]));
  }
  const skus = (skusRaw || []).map((x: any) => ({ ...x, product_name: prodMap.get(x.product_id) || x.sku_code }));

  return { ok: true, message: "", name: s.name, label: s.label, pending: pending || [], skus, kemasan, orders: orders || [] };
}

export async function validasiKiosk(token: string, productionId: string, wasteQty: number, wasteReason: string): Promise<ActionResult> {
  const s = await requireSession(token);
  if (!s) return { ok: false, expired: true, message: "Sesi berakhir. Verifikasi wajah lagi." };
  if (!productionId) return { ok: false, message: "Produksi tidak valid." };
  if (wasteQty < 0) return { ok: false, message: "Waste tidak boleh negatif." };
  const res = await applyValidasi(s.storeId, productionId, s.employeeId, wasteQty, wasteReason);
  if (!res.ok) return { ok: false, message: res.message };
  revalidatePath("/kiosk/packing");
  revalidatePath("/validasi");
  revalidatePath("/produksi");
  revalidatePath("/produk");
  revalidatePath("/bahan-baku");
  return { ok: true, message: "" };
}

export async function eksekusiBatchKiosk(token: string, orderIds: string[]): Promise<ActionResult> {
  const s = await requireSession(token);
  if (!s) return { ok: false, expired: true, message: "Sesi berakhir. Verifikasi wajah lagi." };
  if (!orderIds || orderIds.length === 0) return { ok: false, message: "Pilih minimal 1 order." };

  try {
    const workers = await activePackingWorkers(s.storeId);
    const workerIds = workers.map(w => w.id);

    const result = await createShippingBatch(s.storeId, orderIds, s.employeeId, workerIds);

    revalidatePath("/kiosk/packing");
    revalidatePath("/pesanan");

    return { 
      ok: true, 
      message: `✅ ${result.totalOrders} resi dicetak. Upah: Rp ${result.totalFee.toLocaleString('id-ID')}`,
      batchResult: result 
    };
  } catch (e: any) {
    return { ok: false, message: e.message || "Gagal membuat batch." };
  }
}

export async function selesaiSesiPacking(token: string): Promise<ActionResult> {
  if (token) await supabaseServer.from("kiosk_sessions").delete().eq("id", token);
  return { ok: true, message: "" };
}
