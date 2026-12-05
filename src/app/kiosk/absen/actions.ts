"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";

const FACE_THRESHOLD = 0.6;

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

  const { data: emps } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null);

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

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const { data: existing } = await supabaseServer
    .from("attendances").select("id, clock_in, clock_out")
    .eq("employee_id", best.id).eq("date", today).maybeSingle();

  if (!existing) {
    const { error } = await supabaseServer.from("attendances").insert({
      store_id: storeId, employee_id: best.id, date: today, role_shift: best.role, clock_in: now,
    });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/kiosk/absen");
    return { ok: true, type: "in", name: best.name, time: now };
  }
  if (!existing.clock_out) {
    const { error } = await supabaseServer.from("attendances").update({ clock_out: now }).eq("id", existing.id);
    if (error) return { ok: false, message: error.message };
    revalidatePath("/kiosk/absen");
    return { ok: true, type: "out", name: best.name, time: now };
  }
  return { ok: false, message: `${best.name} sudah clock out hari ini.` };
}
