import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import EnrollPanel from "@/components/enroll/EnrollPanel";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function EnrollPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: emps } = await supabaseServer
    .from("employees")
    .select("id, name, role, face_embedding, pin_hash")
    .eq("store_id", storeId)
    .order("name");

  const employees = (emps || []).map(e => ({
    id: e.id,
    name: e.name,
    role: e.role,
    hasFace: !!e.face_embedding,
    hasPin: !!e.pin_hash,
  }));

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 12px' }}>
      <h1>Enrollment Wajah & PIN</h1>
      <p style={{ color: '#666' }}>
        Daftarkan wajah + PIN tiap karyawan sekali saja. <strong>Tidak ada foto yang disimpan</strong> — hanya "sidik jari wajah" (128 angka).
      </p>
      <EnrollPanel employees={employees} />
    </div>
  );
}
