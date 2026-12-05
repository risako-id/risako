"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

async function assertEmployeeOwned(id: string, storeId: string) {
  const { data } = await supabaseServer.from("employees").select("id").eq("id", id).eq("store_id", storeId).maybeSingle();
  if (!data) throw new Error("Karyawan tidak ditemukan di toko aktif.");
}
async function assertDivisionKey(key: string, storeId: string) {
  const { data } = await supabaseServer.from("divisions").select("id").eq("store_id", storeId).eq("key", key).maybeSingle();
  if (!data) throw new Error("Divisi tidak valid untuk toko aktif.");
}

export async function tambahKaryawan(fd: FormData) {
  const name = String(fd.get("name") || "").trim();
  const username = String(fd.get("username") || "").trim().toLowerCase();
  const role = String(fd.get("role") || "").trim();
  if (!name || !username || !role) return;
  const storeId = await getActiveStoreId();
  await assertDivisionKey(role, storeId);
  const email = `${username}@risako.local`;
  const password = String(fd.get("password") || "123456");
  const { error: authError } = await supabaseServer.auth.admin.createUser({ email, password, email_confirm: true });
  if (authError) throw new Error("Gagal membuat akun login: " + authError.message);
  const { error } = await supabaseServer.from("employees").insert({ store_id: storeId, name, username, email, role });
  if (error) throw new Error(error.message);
  revalidatePath("/karyawan");
}

export async function editKaryawan(fd: FormData) {
  try {
    const id = String(fd.get("id") || "");
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role") || "").trim();
    if (!id || !name || !role) return { error: "Nama dan divisi wajib diisi." };
    const storeId = await getActiveStoreId();
    await assertEmployeeOwned(id, storeId);
    await assertDivisionKey(role, storeId);
    const { error } = await supabaseServer.from("employees").update({ name, role }).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/karyawan");
    revalidatePath("/rekap-absen");
    return { success: true };
  } catch (e: any) { return { error: e.message }; }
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
    for (const [t, c, m] of guards) {
      const { count } = await supabaseServer.from(t).select("*", { count: "exact", head: true }).eq(c, id);
      if (count && count > 0) return { error: "Gagal hapus: " + m };
    }
    const { data: emp } = await supabaseServer.from("employees").select("email").eq("id", id).single();
    if (emp?.email) {
      const { data: list } = await supabaseServer.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const u = list?.users?.find((x) => x.email === emp.email);
      if (u) {
        const { error: da } = await supabaseServer.auth.admin.deleteUser(u.id);
        if (da) return { error: "Gagal hapus akun login: " + da.message };
      }
    }
    const { error } = await supabaseServer.from("employees").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/karyawan");
    return { success: true };
  } catch (e: any) { return { error: e.message }; }
}

export async function simpanDivisi(fd: FormData) {
  try {
    const id = String(fd.get("id") || "");
    const label = String(fd.get("label") || "").trim();
    const rate = Number(fd.get("commission_rate") || 0);
    const unit = String(fd.get("commission_unit") || "pcs");
    const baseRole = String(fd.get("base_role") || "");
    if (!id || !label) return { error: "Label divisi wajib diisi." };
    if (rate < 0) return { error: "Tarif komisi tidak boleh negatif." };
    if (!["pcs", "resi"].includes(unit)) return { error: "Satuan komisi tidak valid." };
    const storeId = await getActiveStoreId();
    const { data: div } = await supabaseServer.from("divisions").select("id, is_system, base_role").eq("id", id).eq("store_id", storeId).single();
    if (!div) return { error: "Divisi tidak ditemukan di toko aktif." };
    const patch: any = { label, commission_rate: rate, commission_unit: unit };
    if (!div.is_system && ["owner", "produksi", "penjualan"].includes(baseRole)) patch.base_role = baseRole;
    const { error } = await supabaseServer.from("divisions").update(patch).eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/karyawan");
    return { success: true };
  } catch (e: any) { return { error: e.message }; }
}

export async function tambahDivisi(fd: FormData) {
  try {
    const label = String(fd.get("label") || "").trim();
    const baseRole = String(fd.get("base_role") || "");
    const rate = Number(fd.get("commission_rate") || 0);
    const unit = String(fd.get("commission_unit") || "pcs");
    if (!label) return { error: "Label divisi wajib diisi." };
    if (!["owner", "produksi", "penjualan"].includes(baseRole)) return { error: "Profil akses tidak valid." };
    if (rate < 0) return { error: "Tarif komisi tidak boleh negatif." };
    if (!["pcs", "resi"].includes(unit)) return { error: "Satuan komisi tidak valid." };
    const storeId = await getActiveStoreId();
    let key = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "divisi";
    const { data: exist } = await supabaseServer.from("divisions").select("key").eq("store_id", storeId);
    const taken = new Set((exist || []).map((d) => d.key));
    if (taken.has(key)) { let i = 2; while (taken.has(`${key}-${i}`)) i++; key = `${key}-${i}`; }
    const { error } = await supabaseServer.from("divisions").insert({ store_id: storeId, key, label, base_role: baseRole, commission_rate: rate, commission_unit: unit, is_system: false });
    if (error) return { error: error.message };
    revalidatePath("/karyawan");
    return { success: true };
  } catch (e: any) { return { error: e.message }; }
}

export async function hapusDivisi(id: string) {
  try {
    const storeId = await getActiveStoreId();
    const { data: div } = await supabaseServer.from("divisions").select("id, key, is_system").eq("id", id).eq("store_id", storeId).single();
    if (!div) return { error: "Divisi tidak ditemukan di toko aktif." };
    if (div.is_system) return { error: "Divisi sistem tidak dapat dihapus." };
    const { count } = await supabaseServer.from("employees").select("*", { count: "exact", head: true }).eq("store_id", storeId).eq("role", div.key);
    if (count && count > 0) return { error: "Gagal hapus: masih ada karyawan pada divisi ini." };
    const { error } = await supabaseServer.from("divisions").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidatePath("/karyawan");
    return { success: true };
  } catch (e: any) { return { error: e.message }; }
}
