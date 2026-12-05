"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { applyValidasi } from "@/lib/validasi";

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

export async function masukPacking(descriptor: number[]): Promise<ActionResult> {
  const storeId = await storeIdFromCookie();
  if (!storeId) return { ok: false, message: "Kiosk belum diaktivasi." };
  if (!descriptor || descriptor.length !== 128) return { ok: false, message: "Descriptor tidak valid." };

  const { data: emps, error } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, divisions(base_role, label)")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null);

  // [DIAGNOSTIK] kalau query error, tampilkan error aslinya
  if (error) return { ok: false, message: "Query enrollment gagal: " + error.message };

  if (!emps || emps.length === 0) {
    const { count: totalStore } = await supabaseServer
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId);
    const { count: totalEmbed } = await supabaseServer
      .from("employees")
      .select("id", { count: "exact", head: true })
      .not("face_embedding", "is", null);
    return {
      ok: false,
      message:
        `Enrollment tidak ketemu. ` +
        `Karyawan di store kiosk ini: ${totalStore ?? 0}. ` +
        `Karyawan punya face_embedding (semua store): ${totalEmbed ?? 0}. ` +
        `store_id kiosk: ${storeId}.`,
    };
  }

  let best: any = null;
  let bd = Infinity;
  for (const e of emps) {
    try {
      const d = dist(JSON.parse(e.face_embedding), descriptor);
      if (d < bd) { bd = d; best = e; }
    } catch {}
  }
  if (!best || bd > FACE_THRESHOLD) {
    return { ok: false, message: `Wajah tidak dikenali (jarak terdekat: ${bd === Infinity ? "-" : bd.toFixed(3)}).` };
  }

  const div = best.divisions as any;
  const baseRole = div?.base_role as string | undefined;
  const isOwner = baseRole === "owner";

  // [PERBAIKAN] owner bebas masuk; role lain tetap harus penjualan/packing
  if (!isOwner && baseRole !== "penjualan") {
    return { ok: false, message: `${best.name} bukan divisi penjualan/packing.` };
  }

  // [PERBAIKAN] owner tidak diblokir cek absen (biar bisa testing kiosk)
  if (!isOwner) {
    const att = await todayAttendance(best.id);
    if (!att || !att.clock_in || att.clock_out) {
      return { ok: false, message: `${best.name} belum absen atau sudah clock out hari ini.` };
    }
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

  // [PERBAIKAN] aturan sama seperti masukPacking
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
  const [{ data: pending }, { data: skus }] = await Promise.all([
    supabaseServer.from("production_orders")
      .select("id, created_at, qty_produced, note, products(name), employees(name)")
      .eq("store_id", s.storeId)
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    supabaseServer.from("skus")
      .select("id, sku_code, stock_qty, min_stock, products(name)")
      .eq("store_id", s.storeId)
      .order("sku_code"),
  ]);
  return { ok: true, message: "", name: s.name, label: s.label, pending: pending || [], skus: skus || [] };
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

export async function selesaiSesiPacking(token: string): Promise<ActionResult> {
  if (token) await supabaseServer.from("kiosk_sessions").delete().eq("id", token);
  return { ok: true, message: "" };
}
