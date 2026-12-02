import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase-server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// Helper untuk create Auth client
async function createAuthServerClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
    { auth: { persistSession: false } }
  );
}

export async function getCurrentRole() {
  const emp = await getCurrentEmployee();
  return emp?.role || null;
}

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

// HELPER BARU: Ambil store_id aktif user
// - Karyawan: langsung dari employees.store_id (terkunci)
// - Owner: dari cookie "active_store_id", fallback ke employees.store_id
export async function getActiveStoreId(): Promise<string> {
  const emp = await getCurrentEmployee();
  
  if (!emp) {
    redirect("/login");
  }

  // Karyawan (bukan owner) → langsung dari DB, tidak bisa ganti
  if (emp.role !== "owner") {
    if (!emp.store_id) {
      throw new Error("Akun karyawan tidak terafiliasi dengan toko. Hubungi owner.");
    }
    return emp.store_id;
  }

  // Owner → cek cookie "active_store_id"
  const cookieStore = await cookies();
  const activeStoreId = cookieStore.get("active_store_id")?.value;

  // Kalau ada cookie, pakai itu
  if (activeStoreId) {
    return activeStoreId;
  }

  // Kalau tidak ada cookie, pakai store_id dari employees (default)
  if (emp.store_id) {
    return emp.store_id;
  }

  // Owner tidak punya store_id sama sekali → error
  throw new Error("Owner tidak terafiliasi dengan toko manapun.");
}

// HELPER BARU: Owner set toko aktif (via cookie)
export async function setActiveStoreId(storeId: string) {
  const emp = await getCurrentEmployee();
  
  if (!emp || emp.role !== "owner") {
    throw new Error("Hanya owner yang bisa mengganti toko aktif.");
  }

  const cookieStore = await cookies();
  cookieStore.set("active_store_id", storeId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 hari
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
}

// HELPER BARU: Clear toko aktif (untuk logout atau reset)
export async function clearActiveStoreId() {
  const cookieStore = await cookies();
  cookieStore.delete("active_store_id");
}
