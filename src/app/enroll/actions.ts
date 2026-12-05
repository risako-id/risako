"use server";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";

function hashPin(pin: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pin, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export async function simpanEnroll(employeeId: string, embedding: number[], pin: string) {
  const role = await getCurrentRole();
  if (role !== "owner") throw new Error("Hanya owner yang boleh melakukan enrollment.");

  const storeId = await getActiveStoreId();

  const { data: emp } = await supabaseServer
    .from("employees")
    .select("id")
    .eq("id", employeeId)
    .eq("store_id", storeId)
    .single();
  if (!emp) throw new Error("Karyawan tidak ditemukan di toko aktif.");

  if (!/^\d{4,6}$/.test(pin)) throw new Error("PIN harus 4-6 digit angka.");
  if (!embedding || embedding.length !== 128) throw new Error("Embedding wajah tidak valid (harus 128 angka).");

  const pin_hash = hashPin(pin);

  const { error } = await supabaseServer
    .from("employees")
    .update({ face_embedding: JSON.stringify(embedding), pin_hash })
    .eq("id", employeeId);
  if (error) throw new Error(error.message);

  revalidatePath("/enroll");
  revalidatePath("/karyawan");
}
