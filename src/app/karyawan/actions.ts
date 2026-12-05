"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

async function assertEmployeeOwned(id: string, storeId: string) {
  const { data } = await supabaseServer
    .from("employees")
    .select("id")
    .eq("id", id)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!data) throw new Error("Karyawan tidak ditemukan di toko aktif.");
}

export async function tambahKaryawan(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const username = String(fd.get("username") || "").trim().toLowerCase();
  const role = String(fd.get("role") || "").trim();
  const commission_rate = Number(fd.get("commission_rate") || 0);

  if (!name || !username || !role) return;

  const storeId = await getActiveStoreId();
  const email = `${username}@risako.local`;
  const defaultPassword = String(fd.get("password") || "123456");

  const { error: authError } = await supabaseServer.auth.admin.createUser({
    email,
    password: defaultPassword,
    email_confirm: true,
  });
  if (authError) throw new Error("Gagal membuat akun login: " + authError.message);

  const { error } = await supabaseServer.from("employees").insert({
    store_id: storeId,
    name,
    username,
    email,
    role,
    commission_rate,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/karyawan");
}

export async function editKaryawan(fd: FormData) {
  try {
    const id = String(fd.get("id") || "");
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role") || "").trim();
    const commission_rate = Number(fd.get("commission_rate") || 0);

    if (!id || !name || !role) return { error: "Nama dan divisi wajib diisi." };
    if (!["produksi", "penjualan", "owner"].includes(role)) return { error: "Divisi tidak valid." };
    if (commission_rate < 0) return { error: "Tarif komisi tidak boleh negatif." };

    const storeId = await getActiveStoreId();
    await assertEmployeeOwned(id, storeId);

    const { error } = await supabaseServer
      .from("employees")
      .update({ name, role, commission_rate })
      .eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/karyawan");
    revalidatePath("/rekap-absen");
    return { success: true };
  } catch (e: any) {
    return { error: e.message };
  }
}

export async function hapusKaryawan(id: string) {
  try {
    const storeId = await getActiveStoreId();
    await assertEmployeeOwned(id, storeId);

    const guards: Array<[string, string, string]> = [
      ["production_orders", "employee_id", "Karyawan punya riwayat laporan produksi."],
      ["production_orders", "validated_by", "Karyawan pernah melakukan validasi QC."],
      ["attendances", "employee_id", "Karyawan punya riwayat absensi."],
      ["kiosk_sessions", "employee_id", "Karyawan masih punya sesi kiosk aktif."],
    ];
    for (const [table, col, msg] of guards) {
      const { count } = await supabaseServer
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq(col, id);
      if (count && count > 0) return { error: "Gagal hapus: " + msg };
    }

    const { data: emp } = await supabaseServer
      .from("employees")
      .select("email")
      .eq("id", id)
      .single();

    if (emp?.email) {
      const { data: list } = await supabaseServer.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const authUser = list?.users?.find((u) => u.email === emp.email);
      if (authUser) {
        const { error: delAuthErr } = await supabaseServer.auth.admin.deleteUser(authUser.id);
        if (delAuthErr) return { error: "Gagal hapus akun login: " + delAuthErr.message };
      }
    }

    const { error } = await supabaseServer.from("employees").delete().eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/karyawan");
    return { success: true };
  } catch (e: any) {
    return { error: e.message };
  }
}
