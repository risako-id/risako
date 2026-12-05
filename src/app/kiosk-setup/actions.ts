"use server";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";

export async function regenerateKioskToken() {
  try {
    const role = await getCurrentRole();
    if (role !== "owner") return { error: "Hanya owner yang boleh mengubah token kiosk." };
    const storeId = await getActiveStoreId();
    const token = crypto.randomBytes(16).toString("hex");
    const { error } = await supabaseServer.from("stores").update({ kiosk_token: token }).eq("id", storeId);
    if (error) return { error: error.message };
    revalidatePath("/kiosk-setup");
    return { success: true, token };
  } catch (e: any) {
    return { error: e.message };
  }
}
