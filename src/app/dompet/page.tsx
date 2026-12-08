import { supabaseServer } from "@/lib/supabase-server";
import { tambahDompet } from "./actions";
import FormDompet from "@/components/dompet/FormDompet";
import DompetActions from "@/components/dompet/DompetActions";
import { getCurrentRole, getActiveStoreId } from "@/lib/auth/role";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DompetPage() {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const { data: accounts } = await supabaseServer
    .from("cash_accounts")
    .select("*")
    .eq("store_id", storeId)
    .order("type", { ascending: true })
    .order("created_at", { ascending: true });

  // Hanya dompet kas/bank & utang yang ditampilkan. Saldo platform & dana dalam perjalanan
  // adalah informasi posisi (dikelola otomatis oleh sync & wizard), bukan dompet transaksi.
  const visible = (accounts || []).filter(
    (a) => a.kind !== "platform" && a.kind !== "transit"
  );

  const totalAset = visible
    .filter((a) => a.type !== "liability")
    .reduce((acc, curr) => acc + Number(curr.balance), 0);
  const totalUtang = visible
    .filter((a) => a.type === "liability")
    .reduce((acc, curr) => acc + Number(curr.balance), 0);

  return (
    <div className="dompet-wrap">
      <style>{`
        .dompet-wrap { width: 100%; max-width: 900px; margin: 0 auto; }
        .stat-row { display: flex; gap: 20px; margin-bottom: 20px; flex-wrap: wrap; }
        .stat-card { flex: 1; min-width: 220px; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 640px) {
          .stat-row { flex-direction: column; gap: 12px; }
          .stat-card { min-width: 0; }
          .grid-form { grid-template-columns: 1fr !important; }
          .page-title { font-size: 1.25rem !important; }
          .section-title { font-size: 1.05rem !important; }
          .resp-table th, .resp-table td { padding: 8px 6px !important; font-size: 0.78rem !important; }
          .dompet-wrap .card { padding: 12px !important; }
        }
      `}</style>

      <h1 className="page-title">Dompet & Akun Kredit</h1>
      <div className="stat-row">
        <div className="card stat-card" style={{ borderLeft: "4px solid #2e7d32" }}>
          <p style={{ margin: 0, color: "#666" }}>Total Uang Fisik (Aset)</p>
          <h2 style={{ margin: "5px 0 0 0", color: "#2e7d32" }}>Rp {totalAset.toLocaleString("id-ID")}</h2>
        </div>
        <div className="card stat-card" style={{ borderLeft: "4px solid #c62828" }}>
          <p style={{ margin: 0, color: "#666" }}>Total Utang (Liabilitas)</p>
          <h2 style={{ margin: "5px 0 0 0", color: "#c62828" }}>Rp {totalUtang.toLocaleString("id-ID")}</h2>
        </div>
      </div>

      <FormDompet action={tambahDompet} />

      <h2 className="section-title">Daftar Dompet</h2>
      <div className="card table-scroll" style={{ padding: 0 }}>
        <table className="resp-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Tipe</th>
              <th>Saldo / Utang</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((a) => (
              <tr key={a.id} style={{ opacity: a.is_active ? 1 : 0.55 }}>
                <td><strong>{a.name}</strong></td>
                <td style={{ textTransform: "capitalize" }}>
                  {a.type === "liability" ? "Utang / Kredit" : "Aset / Uang"}
                </td>
                <td
                  style={{
                    color: a.type === "liability" ? "#c62828" : "#2e7d32",
                    fontWeight: "bold",
                  }}
                >
                  Rp {Number(a.balance).toLocaleString("id-ID")}
                </td>
                <td>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: "4px",
                      fontSize: "0.7rem",
                      fontWeight: "bold",
                      background: a.is_active ? "#d4edda" : "#e2e3e5",
                      color: a.is_active ? "#155724" : "#383d41",
                    }}
                  >
                    {a.is_active ? "AKTIF" : "NONAKTIF"}
                  </span>
                </td>
                <td>
                  <DompetActions
                    account={{
                      id: a.id,
                      name: a.name,
                      type: a.type,
                      is_active: a.is_active,
                    }}
                  />
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", color: "#888", padding: "20px" }}>
                  Belum ada dompet. Tambahkan di atas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
