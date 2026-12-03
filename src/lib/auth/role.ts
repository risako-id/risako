import { supabaseServer } from "@/lib/supabase-server";
import { createAuthServerClient } from "@/lib/auth/server";
import { cookies } from "next/headers";

export async function getCurrentEmployee() {
  const authSupabase = await createAuthServerClient();
  const { data: { user } } = await authSupabase.auth.getUser();

  if (!user?.email) return null;

  const { data: emp } = await supabaseServer
    .from("employees")
    .select("id, name, role, store_id")
    .eq("email", user.email)
    .single();

  return emp || null;
}

export async function getCurrentRole() {
  const emp = await getCurrentEmployee();
  return emp?.role || null;
}

// Karyawan: store_id dari DB (terkunci).
// Owner: cookie "active_store_id", fallback ke store_id di DB.
export async function getActiveStoreId(): Promise<string> {
  const emp = await getCurrentEmployee();

  if (!emp) {
    throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
  }

  if (emp.role !== "owner") {
    if (!emp.store_id) {
      throw new Error("Akun karyawan tidak terafiliasi dengan toko. Hubungi owner.");
    }
    return emp.store_id;
  }

  const cookieStore = await cookies();
  const activeStoreId = cookieStore.get("active_store_id")?.value;
  if (activeStoreId) return activeStoreId;

  if (emp.store_id) return emp.store_id;

  throw new Error("Owner tidak terafiliasi dengan toko manapun.");
}

export async function setActiveStoreId(storeId: string) {
  const emp = await getCurrentEmployee();
  if (!emp || emp.role !== "owner") {
    throw new Error("Hanya owner yang bisa mengganti toko aktif.");
  }

  const cookieStore = await cookies();
  cookieStore.set("active_store_id", storeId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
}

export async function clearActiveStoreId() {
  const cookieStore = await cookies();
  cookieStore.delete("active_store_id");
}
