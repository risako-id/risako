import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { createAuthServerClient } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase-server";
import { cookies } from "next/headers";

export const metadata = { title: "Risako ERP", description: "Sistem Manajemen Toko" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const authSupabase = await createAuthServerClient();
  const { data: { user } } = await authSupabase.auth.getUser();

  let role: string | null = null;
  let storeName: string | null = null;

  if (user?.email) {
    const { data: emp } = await supabaseServer
      .from("employees")
      .select("role, store_id")
      .eq("email", user.email)
      .single();

    role = emp?.role || "owner";

    let storeId: string | null = emp?.store_id || null;
    if (emp?.role === "owner") {
      const cookieStore = await cookies();
      storeId = cookieStore.get("active_store_id")?.value || storeId;
    }

    if (storeId) {
      const { data: store } = await supabaseServer
        .from("stores")
        .select("name")
        .eq("id", storeId)
        .single();
      storeName = store?.name || null;
    }
  }

  return (
    <html lang="id">
      <body>
        <Sidebar role={role} storeName={storeName} />
        <div className="main-content">
          {children}
        </div>
      </body>
    </html>
  );
}
