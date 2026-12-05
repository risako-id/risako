"use server";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

const FACE_THRESHOLD = 0.6; // jarak euclidean; < 0.6 = orang yang sama

function dist(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

function verifyPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(pin, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(hash, "hex"));
}

export async function absen(liveDescriptor: number[], pin: string) {
  const storeId = await getActiveStoreId();

  if (!liveDescriptor || liveDescriptor.length !== 128) {
    return { ok: false, message: "Descriptor wajah tidak valid." };
  }

  // 1. Muat semua karyawan yang sudah enrollment wajah+PIN
  const { data: emps } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, pin_hash")
    .eq("store_id", storeId)
    .not("face_embedding", "is", null)
    .not("pin_hash", "is", null);

  if (!emps || emps.length === 0) {
    return { ok: false, message: "Belum ada karyawan yang enrollment wajah+PIN." };
  }

  // 2. Cocokkan wajah (server-side)
  let best: any = null;
  let bestDist = Infinity;
  for (const e of emps) {
    try {
      const emb = JSON.parse(e.face_embedding);
      const d = dist(emb, liveDescriptor);
      if (d < bestDist) { bestDist = d; best = e; }
    } catch {}
  }

  if (!best || bestDist > FACE_THRESHOLD) {
    return { ok: false, message: "Wajah tidak dikenali. Pastikan cahaya cukup & wajah menghadap kamera." };
  }

  // 3. Verifikasi PIN karyawan yang cocok
  if (!verifyPin(pin, best.pin_hash)) {
    return { ok: false, message: `Wajah dikenali (${best.name}) tapi PIN salah.` };
  }

  // 4. Upsert absensi harian
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const { data: existing } = await supabaseServer
    .from("attendances")
    .select("id, clock_in, clock_out")
    .eq("employee_id", best.id)
    .eq("date", today)
    .maybeSingle();

  if (!existing) {
    const { error } = await supabaseServer.from("attendances").insert({
      store_id: storeId,
      employee_id: best.id,
      date: today,
      role_shift: best.role,
      clock_in: now,
    });
    if (error) return { ok: false, message: error.message };
    revalidatePath("/absen");
    return { ok: true, type: "in", name: best.name, time: now };
  }

  if (!existing.clock_out) {
    const { error } = await supabaseServer
      .from("attendances")
      .update({ clock_out: now })
      .eq("id", existing.id);
    if (error) return { ok: false, message: error.message };
    revalidatePath("/absen");
    return { ok: true, type: "out", name: best.name, time: now };
  }

  return { ok: false, message: `${best.name} sudah clock out hari ini.` };
}
