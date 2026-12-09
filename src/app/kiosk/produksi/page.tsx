"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { activeProductionWorkers, setProductionWorkers } from "@/lib/produksi";

const FACE_THRESHOLD = 0.6;
const SESSION_MINUTES = 5;

type ActionResult = {
  ok: boolean;
  message: string;
  expired?: boolean;
  token?: string;
  name?: string;
  label?: string;
  skus?: any[];
  raws?: any[];
  history?: any[];
  workers?: { id: string; name: string }[];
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

export async function masukProduksi(descriptor: number[]): Promise<ActionResult> {
  const storeId = await storeIdFromCookie();
  if (!storeId) return { ok: false, message: "Kiosk belum diaktivasi." };
  if (!descriptor || descriptor.length !== 128) return { ok: false, message: "Descriptor tidak valid." };

  const { data: emps, error } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, divisions(base_role, label)")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null);

  if (error) return { ok: false, message: "Query gagal: " + error.message };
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
  const base = div?.base_role;
  const isOwner = base === "owner";
  if (base !== "produksi" && !isOwner) {
    return { ok: false, message: `${best.name} bukan divisi produksi.` };
  }

  if (!isOwner) {
    const att = await todayAttendance(best.id);
    if (!att || !att.clock_in || att.clock_out) {
      return { ok: false, message: `${best.name} belum absen atau sudah clock out hari ini.` };
    }
  }

  await supabaseServer.from("kiosk_sessions").delete().eq("employee_id", best.id).eq("scope", "produksi");
  const expires = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
  const { data: ses, error: errSes } = await supabaseServer
    .from("kiosk_sessions")
    .insert({ store_id: storeId, employee_id: best.id, scope: "produksi", expires_at: expires })
    .select("id")
    .single();
  if (errSes) return { ok: false, message: errSes.message };

  return { ok: true, message: "", token: ses.id, name: best.name, label: div?.label || "Produksi" };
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
  if (ses.scope !== "produksi") return null;
  const emp = ses.employees as any;
  const div = emp?.divisions as any;
  const base = div?.base_role;
  const isOwner = base === "owner";
  if (base !== "produksi" && !isOwner) return null;
  if (!isOwner) {
    const att = await todayAttendance(ses.employee_id);
    if (!att || !att.clock_in || att.clock_out) {
      await supabaseServer.from("kiosk_sessions").delete().eq("id", ses.id);
      return null;
    }
  }
  const expires = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
  await supabaseServer.from("kiosk_sessions").update({ expires_at: expires }).eq("id", ses.id);
  return {
    sessionId: ses.id, storeId, employeeId: ses.employee_id,
    name: emp?.name as string, label: (div?.label || "Produksi") as string,
  };
}

export async function getMenuProduksi(token: string): Promise<ActionResult> {
  const s = await requireSession(token);
  if (!s) return { ok: false, expired: true, message: "Sesi berakhir. Verifikasi wajah lagi." };

  const [{ data: skus }, { data: raws }, { data: history }, workers] = await Promise.all([
    supabaseServer.from("skus")
      .select("id, sku_code, products!skus_product_id_fkey(name)")
      .eq("store_id", s.storeId)
      .order("sku_code"),

    supabaseServer.from("raw_materials")
      .select("id, name, unit, stock_qty, min_stock")
      .eq("store_id", s.storeId)
      .order("name"),

    supabaseServer.from("production_orders")
      .select("id, created_at, qty_produced, status, products!production_orders_product_id_fkey(name), employees!production_orders_employee_id_fkey(name), validator:employees!production_orders_validated_by_fkey(name)")
      .eq("store_id", s.storeId)
      .order("created_at", { ascending: false })
      .limit(10),

    activeProductionWorkers(s.storeId),
  ]);

  return {
    ok: true,
    message: "",
    name: s.name,
    label: s.label,
    skus: skus || [],
    raws: raws || [],
    history: history || [],
    workers,
  };
}

export async function laporProduksiKiosk(token: string, skuId: string, qty: number, note: string): Promise<ActionResult> {
  const s = await requireSession(token);
  if (!s) return { ok: false, expired: true, message: "Sesi berakhir. Verifikasi wajah lagi." };
  if (!skuId) return { ok: false, message: "Pilih produk." };
  if (!qty || qty <= 0) return { ok: false, message: "Jumlah harus lebih dari 0." };

  const { data: sku } = await supabaseServer
    .from("skus").select("id, product_id").eq("id", skuId).eq("store_id", s.storeId).single();
  if (!sku) return { ok: false, message: "Produk tidak ditemukan di toko aktif." };

  // Pekerja = shift yang memuat waktu lapor
  let workers;
  try {
    workers = await activeProductionWorkers(s.storeId, new Date());
  } catch (e: any) {
    return { ok: false, message: `Gagal memuat pekerja shift: ${e.message}` };
  }

  if (workers.length === 0) {
    return {
      ok: false,
      message: "Tidak ada staf produksi yang sedang dalam shift. Minta owner mencatat lewat form ERP sebagai backup.",
    };
  }

  const workerNames = workers.map((w) => w.name).join(", ");
  const { data: order, error } = await supabaseServer.from("production_orders").insert({
    store_id: s.storeId,
    product_id: sku.product_id,
    employee_id: s.employeeId,
    qty_produced: qty,
    note: `${note || "Produksi Kiosk"} | Pekerja shift: ${workerNames}`,
    status: "pending",
  }).select("id").single();
  if (error) return { ok: false, message: error.message };

  // Simpan daftar pekerja (graceful: kalau tabel belum ada, abaikan)
  try {
    await setProductionWorkers(s.storeId, order.id, workers.map((w) => w.id));
  } catch (e: any) {
    // Log error tapi jangan gagalkan seluruh proses
    console.error("Gagal menyimpan production_workers:", e.message);
  }

  revalidatePath("/kiosk/produksi");
  revalidatePath("/produksi");
  revalidatePath("/validasi");
  return { ok: true, message: `Tercatat untuk ${workers.length} pekerja: ${workerNames}` };
}

export async function selesaiSesi(token: string): Promise<ActionResult> {
  if (token) await supabaseServer.from("kiosk_sessions").delete().eq("id", token);
  return { ok: true, message: "" };
}
