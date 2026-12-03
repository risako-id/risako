import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { createAuthServerClient } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export const metadata = { title: "Risako ERP", description: "Sistem Manajemen Toko" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const authSupabase = await createAuthServerClient();
  const { data: { user } } = await authSupabase.auth.getUser();
  
  let role = null;
  let storeName = null;
  
  if (user?.email) {
    const { data: emp } = await supabaseServer
      .from("employees")
      .select("role")
      .eq("email", user.email)
      .single();
      
    role = emp?.role || "owner";
    
    // Fetch nama toko aktif
    try {
      const storeId = await getActiveStoreId();
      const { data: store } = await supabaseServer
        .from("stores")
        .select("name")
        .eq("id", storeId)
        .single();
      storeName = store?.name || null;
    } catch (e) {
      // Kalau belum login atau error, biarkan null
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
