import { getCurrentEmployee } from "@/lib/auth/role";
import KioskPanel from "@/components/absen/KioskPanel";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AbsenPage() {
  const emp = await getCurrentEmployee();
  if (!emp) redirect("/login");

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '0 12px' }}>
      <h1>Kiosk Absensi</h1>
      <p style={{ color: '#666' }}>
        Hadapkan wajah ke kamera + masukkan PIN pribadi, lalu tekan Absen.
        Klik pertama = masuk, klik kedua = pulang.
      </p>
      <KioskPanel />
    </div>
  );
}
