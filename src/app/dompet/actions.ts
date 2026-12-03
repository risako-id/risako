"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export async function tambahDompet(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const type = String(fd.get("type") || "asset").trim(); // Default aset
  const initial_balance = Number(fd.get("initial_balance") || 0);

  if (!name) return;

  const storeId = await getActiveStoreId();

  const { error } = await supabaseServer
    .from("cash_accounts")
    .insert({ store_id: storeId, name, type, balance: initial_balance });

  if (error) throw new Error(error.message);
  revalidatePath("/dompet");
}
