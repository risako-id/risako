import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import EnrollPanel from "@/components/enroll/EnrollPanel";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function EnrollPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding")
    .eq("store_id", storeId)
    .order("name");

  const employees = (data || []).map((e) => ({
    id: e.id,
    name: e.name,
    role: e.role,
    hasFace: !!e.face_embedding,
  }));

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 12px" }}>
      <h1>Enrollment Wajah</h1>
      <p style={{ color: "#666", marginTop: -6 }}>
        Daftarkan wajah karyawan untuk absen & submit kiosk. Tidak ada foto yang disimpan — hanya
        &ldquo;sidik jari wajah&rdquo; (128 angka). PIN tidak digunakan.
      </p>
      <EnrollPanel employees={employees} />
    </div>
  );
}
