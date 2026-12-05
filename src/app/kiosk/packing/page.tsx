import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import PackingKiosk from "@/components/kiosk/PackingKiosk";

export const dynamic = "force-dynamic";

export default async function KioskPackingPage() {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;
  if (!storeId) redirect("/kiosk");

  return (
    <div style={{ padding: "12px" }}>
      <PackingKiosk />
    </div>
  );
}
