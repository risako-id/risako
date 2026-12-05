import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";
import SetupPanel from "@/components/kiosk-setup/SetupPanel";

export const dynamic = "force-dynamic";

export default async function KioskSetupPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: store } = await supabaseServer
    .from("stores")
    .select("id, name, kiosk_token")
    .eq("id", storeId)
    .single();

  if (!store) redirect("/");

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "0 12px" }}>
      <h1 style={{ marginBottom: 4 }}>Setup Kiosk</h1>
      <p style={{ color: "#666", marginTop: 0, marginBottom: 18 }}>
        Ikat perangkat lantai (dapur/packing) ke toko ini sekali saja. Setelah aktif, perangkat langsung
        membuka home kiosk tanpa login.
      </p>
      <SetupPanel store={{ id: store.id, name: store.name, kiosk_token: store.kiosk_token || "" }} />
    </div>
  );
}
