"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";

const FACE_THRESHOLD = 0.6;
const MIN_GAP_MS = 60 * 1000; // pengaman: jangan langsung clock-out setelah clock-in

function dist(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

export async function absenKiosk(liveDescriptor: number[]) {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;
  if (!storeId) return { ok: false, message: "Kiosk belum diaktivasi." };
  if (!liveDescriptor || liveDescriptor.length !== 128) return { ok: false, message: "Descriptor wajah tidak valid." };

  const { data: emps, error } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, divisions(base_role, label)")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null);

  if (error) return { ok: false, message: "Query enrollment gagal: " + error.message };
  if (!emps || emps.length === 0) return { ok: false, message: "Belum ada karyawan enrollment wajah." };

  let best: any = null;
  let bestDist = Infinity;
  for (const e of emps) {
    try {
      const d = dist(JSON.parse(e.face_embedding), liveDescriptor);
      if (d < bestDist) { bestDist = d; best = e; }
    } catch {}
  }
  if (!best || bestDist > FACE_THRESHOLD) {
    return { ok: false, message: "Wajah tidak dikenali. Cukup cahaya & hadapkan wajah ke kamera." };
  }

  const label = (best.divisions as any)?.label || best.role;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const { data: existing } = await supabaseServer
    .from("attendances").select("id, clock_in, clock_out")
    .eq("employee_id", best.id).eq("date", today).maybeSingle();

  if (!existing) {
    const { error: err } = await supabaseServer.from("attendances").insert({
      store_id: storeId, employee_id: best.id, date: today, role_shift: best.role, clock_in: now,
    });
    if (err) return { ok: false, message: err.message };
    revalidatePath("/kiosk/absen");
    revalidatePath("/rekap-absen");
    return { ok: true, type: "in", name: best.name, label, time: now };
  }
  if (!existing.clock_out) {
    // pengaman auto-absen: tolak clock-out jika baru saja clock-in
    if (Date.now() - new Date(existing.clock_in).getTime() < MIN_GAP_MS) {
      return { ok: false, message: `${best.name} baru saja Clock IN. Tunggu ±1 menit sebelum Clock OUT.` };
    }
    const { error: err } = await supabaseServer.from("attendances").update({ clock_out: now }).eq("id", existing.id);
    if (err) return { ok: false, message: err.message };
    revalidatePath("/kiosk/absen");
    revalidatePath("/rekap-absen");
    return { ok: true, type: "out", name: best.name, label, time: now };
  }
  return { ok: false, message: `${best.name} sudah clock out hari ini.` };
}
