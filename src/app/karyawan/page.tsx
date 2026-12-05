import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";
import { tambahKaryawan } from "./actions";
import FormKaryawan from "@/components/karyawan/FormKaryawan";
import TabelKaryawan from "@/components/karyawan/TabelKaryawan";
import DivisiPanel from "@/components/karyawan/DivisiPanel";

export const dynamic = "force-dynamic";

export default async function KaryawanPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: divs } = await supabaseServer
    .from("divisions")
    .select("id, key, label, base_role, commission_rate, commission_unit, is_system")
    .eq("store_id", storeId)
    .order("is_system", { ascending: false })
    .order("label");

  const divisions = divs || [];
  const divMap = new Map(divisions.map((d) => [d.key, d]));

  const { data: emps } = await supabaseServer
    .from("employees")
    .select("id, name, role")
    .eq("store_id", storeId)
    .order("name");

  const rows = (emps || []).map((e) => {
    const d = divMap.get(e.role);
    return {
      id: e.id,
      name: e.name,
      role: e.role,
      label: d?.label || e.role,
      base_role: d?.base_role || e.role,
      commission_rate: Number(d?.commission_rate || 0),
      commission_unit: d?.commission_unit || "pcs",
    };
  });

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 12px" }}>
      <h1>Karyawan & Divisi</h1>
      <p style={{ color: "#666", marginTop: -6 }}>
        Tarif komisi ditetapkan per divisi, bukan per karyawan. Ubah divisi karyawan tidak memerlukan enroll ulang.
      </p>
      <FormKaryawan action={tambahKaryawan} divisions={divisions} />
      <DivisiPanel divisions={divisions} />
      <h2 style={{ marginTop: 28 }}>Daftar Karyawan</h2>
      <TabelKaryawan rows={rows} divisions={divisions} />
    </div>
  );
}
