import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import ProduksiKiosk from "@/components/kiosk/ProduksiKiosk";

export const dynamic = "force-dynamic";

export default async function KioskProduksiPage() {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;
  if (!storeId) redirect("/kiosk");

  return (
    <div style={{ padding: "12px" }}>
      <ProduksiKiosk />
    </div>
  );
}
