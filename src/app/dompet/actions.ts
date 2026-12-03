"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

async function assertAccountOwned(accountId: string, storeId: string) {
  const { data } = await supabaseServer
    .from("cash_accounts").select("id")
    .eq("id", accountId).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");
}

export async function tambahDompet(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const type = String(fd.get("type") || "asset").trim();
  const initial_balance = Number(fd.get("initial_balance") || 0);
  if (!name) return;

  const storeId = await getActiveStoreId();
  const { error } = await supabaseServer
    .from("cash_accounts")
    .insert({ store_id: storeId, name, type, balance: initial_balance, is_active: true });
  if (error) throw new Error(error.message);
  revalidatePath("/dompet");
}

export async function editNamaDompet(fd: FormData) {
  const id = String(fd.get("id"));
  const name = String(fd.get("name") || "").trim();
  if (!id || !name) return;

  const storeId = await getActiveStoreId();
  await assertAccountOwned(id, storeId);

  const { error } = await supabaseServer.from("cash_accounts").update({ name }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/dompet");
}

export async function toggleArsipDompet(id: string) {
  const storeId = await getActiveStoreId();
  const { data } = await supabaseServer
    .from("cash_accounts").select("id, is_active")
    .eq("id", id).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Dompet tidak ditemukan di toko aktif.");

  await supabaseServer.from("cash_accounts").update({ is_active: !data.is_active }).eq("id", id);
  revalidatePath("/dompet");
  revalidatePath("/kasir");
  revalidatePath("/keuangan");
}

export async function hapusDompet(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertAccountOwned(id, storeId);

    const { count: txCount } = await supabaseServer
      .from("cash_transactions").select("*", { count: "exact", head: true })
      .eq("cash_account_id", id);
    if (txCount && txCount > 0) return { error: "Gagal hapus: dompet sudah punya riwayat transaksi. Gunakan Arsip." };

    const { count: debtCount } = await supabaseServer
      .from("debt_payments").select("*", { count: "exact", head: true })
      .eq("payment_source_id", id);
    if (debtCount && debtCount > 0) return { error: "Gagal hapus: dompet dipakai untuk pembayaran hutang. Gunakan Arsip." };

    // Guard mapping channel (kolom mungkin belum ada; abaikan jika belum)
    try {
      const { count: tokenCount } = await supabaseServer
        .from("tiktok_tokens").select("*", { count: "exact", head: true })
        .eq("cash_account_id", id);
      if (tokenCount && tokenCount > 0) return { error: "Gagal hapus: dompet tertaut ke channel. Putuskan tautan dulu." };
    } catch {}

    const { error } = await supabaseServer.from("cash_accounts").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/dompet");
    return { success: true };
  } catch (e: any) {
    return { error: e.message };
  }
}

export async function getRiwayatDompet(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertAccountOwned(id, storeId);
    const { data: rows } = await supabaseServer
      .from("cash_transactions")
      .select("created_at, type, category, amount, description")
      .eq("cash_account_id", id).eq("store_id", storeId)
      .order("created_at", { ascending: false }).limit(50);
    return { rows: rows || [] };
  } catch (e: any) {
    return { error: e.message, rows: [] };
  }
}
