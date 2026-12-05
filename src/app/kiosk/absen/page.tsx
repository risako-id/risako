import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AbsenKiosk from "@/components/kiosk/AbsenKiosk";

export const dynamic = "force-dynamic";

export default async function KioskAbsenPage() {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;
  if (!storeId) redirect("/kiosk");

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 12px' }}>
      <h1 style={{ textAlign: 'center' }}>Absen</h1>
      <p style={{ textAlign: 'center', color: '#666' }}>Hadapkan wajah lalu tekan Absen. Klik pertama masuk, klik kedua pulang.</p>
      <AbsenKiosk />
    </div>
  );
}
