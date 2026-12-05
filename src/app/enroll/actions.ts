"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";

async function assertOwned(id: string, storeId: string) {
  const { data } = await supabaseServer
    .from("employees")
    .select("id")
    .eq("id", id)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!data) throw new Error("Karyawan tidak ditemukan di toko aktif.");
}

export async function simpanWajah(employeeId: string, embedding: number[]) {
  try {
    const role = await getCurrentRole();
    if (role !== "owner") return { error: "Hanya owner yang boleh melakukan enrollment." };
    const storeId = await getActiveStoreId();
    await assertOwned(employeeId, storeId);
    if (!embedding || embedding.length !== 128) {
      return { error: "Embedding wajah tidak valid (harus 128 angka)." };
    }
    const { error } = await supabaseServer
      .from("employees")
      .update({ face_embedding: JSON.stringify(embedding) })
      .eq("id", employeeId);
    if (error) return { error: error.message };
    revalidatePath("/enroll");
    revalidatePath("/kiosk/absen");
    return { success: true };
  } catch (e: any) {
    return { error: e.message };
  }
}

export async function hapusWajah(employeeId: string) {
  try {
    const role = await getCurrentRole();
    if (role !== "owner") return { error: "Hanya owner yang boleh mengubah enrollment." };
    const storeId = await getActiveStoreId();
    await assertOwned(employeeId, storeId);

    const { data: emp } = await supabaseServer
      .from("employees")
      .select("face_embedding")
      .eq("id", employeeId)
      .single();
    let previous: number[] | null = null;
    try {
      previous = emp?.face_embedding ? JSON.parse(emp.face_embedding) : null;
    } catch {
      previous = null;
    }

    const { error } = await supabaseServer
      .from("employees")
      .update({ face_embedding: null })
      .eq("id", employeeId);
    if (error) return { error: error.message };
    revalidatePath("/enroll");
    revalidatePath("/kiosk/absen");
    return { success: true, previous };
  } catch (e: any) {
    return { error: e.message };
  }
}
