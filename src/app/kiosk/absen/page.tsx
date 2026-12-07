import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AbsenKiosk from "@/components/kiosk/AbsenKiosk";

export const dynamic = "force-dynamic";

export default async function KioskAbsenPage() {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;
  if (!storeId) redirect("/kiosk");

  return (
    <div style={{ minHeight: "100vh", background: "#f6f4fa", padding: "20px 12px" }}>
      <div style={{ maxWidth: 620, margin: "0 auto" }}>
        <AbsenKiosk />
      </div>
    </div>
  );
}
