import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";
import { computePayroll } from "@/lib/payroll";
import PayrollPanel from "@/components/payroll/PayrollPanel";

export const dynamic = "force-dynamic";

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ end?: string }> }) {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();
  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const end = /^\d{4}-\d{2}-\d{2}$/.test(sp.end || "") ? (sp.end as string) : today;

  const { rows, history, wallets } = await computePayroll(storeId, end);

  return (
    <div style={{ maxWidth: 1020, margin: "0 auto", padding: "0 12px 60px" }}>
      <h1 style={{ marginBottom: 4 }}>Rekap Upah Borongan</h1>
      <p style={{ color: "#666", marginTop: 0, marginBottom: 18 }}>
        Upah menabung harian sejak pembayaran terakhir. Bayar kapan saja (3 hari, 7 hari, dst) — sistem sudah menghitung per karyawan.
      </p>
      <PayrollPanel end={end} rows={rows} history={history} wallets={wallets} />
    </div>
  );
}
