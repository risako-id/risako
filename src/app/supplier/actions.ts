"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function tambahSupplier(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const contact = String(fd.get("contact") || "").trim();
  
  if (!name) return;

  const storeId = await getActiveStoreId();

  const { error } = await supabaseServer.from("suppliers").insert({
    store_id: storeId,
    name,
    contact
  });

  if (error) throw new Error(error.message);
  revalidatePath("/supplier");
}
