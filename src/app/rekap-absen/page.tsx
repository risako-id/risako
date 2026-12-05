import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId, getCurrentRole } from "@/lib/auth/role";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function fmtTime(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function fmtHours(inIso: string | null, outIso: string | null) {
  if (!inIso || !outIso) return "-";
  const ms = new Date(outIso).getTime() - new Date(inIso).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.round((ms % 3600000) / 60000);
  return `${h}j ${m}m`;
}

export default async function RekapAbsenPage({
  searchParams,
}: {
  searchParams: Promise<{ tanggal?: string }>;
}) {
  const role = await getCurrentRole();
  if (role !== "owner") redirect("/");
  const storeId = await getActiveStoreId();

  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const tanggal = sp.tanggal || today;

  const { data } = await supabaseServer
    .from("attendances")
    .select("id, date, role_shift, clock_in, clock_out, employees(name)")
    .eq("store_id", storeId)
    .eq("date", tanggal)
    .order("clock_in", { ascending: true });

  const rows = data || [];

  const countByRole: Record<string, number> = {};
  rows.forEach(r => { countByRole[r.role_shift] = (countByRole[r.role_shift] || 0) + 1; });

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 12px' }}>
      <h1>Rekap Absensi Harian</h1>
      <p style={{ color: '#666' }}>Siapa hadir per tanggal + headcount per divisi (bahan bagi-hasil borongan).</p>

      <form method="get" style={{ display: 'flex', gap: 8, margin: '16px 0', flexWrap: 'wrap' }}>
        <input type="date" name="tanggal" defaultValue={tanggal} style={{ padding: 10 }} />
        <button type="submit" style={{ padding: 10, background: '#1565c0', color: '#fff', border: 'none', borderRadius: 4 }}>Lihat</button>
      </form>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {['produksi', 'penjualan', 'owner'].map(r => (
          <div key={r} className="card" style={{ padding: '12px 20px', textAlign: 'center', minWidth: 120 }}>
            <div style={{ fontSize: '1.6rem', fontWeight: 'bold' }}>{countByRole[r] || 0}</div>
            <div style={{ color: '#666', fontSize: '0.85rem', textTransform: 'capitalize' }}>{r}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #ddd' }}>
              <th style={{ textAlign: 'left', padding: 10 }}>Nama</th>
              <th style={{ textAlign: 'left', padding: 10 }}>Divisi</th>
              <th style={{ textAlign: 'center', padding: 10 }}>Clock In</th>
              <th style={{ textAlign: 'center', padding: 10 }}>Clock Out</th>
              <th style={{ textAlign: 'center', padding: 10 }}>Jam Kerja</th>
              <th style={{ textAlign: 'center', padding: 10 }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: 10 }}><strong>{(r.employees as any)?.name}</strong></td>
                <td style={{ padding: 10, textTransform: 'capitalize' }}>{r.role_shift}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{fmtTime(r.clock_in)}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{fmtTime(r.clock_out)}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>{fmtHours(r.clock_in, r.clock_out)}</td>
                <td style={{ padding: 10, textAlign: 'center' }}>
                  {r.clock_in && r.clock_out
                    ? <span style={{ color: '#2e7d32', fontWeight: 'bold' }}>Selesai</span>
                    : <span style={{ color: '#f57c00', fontWeight: 'bold' }}>Masih bekerja</span>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 20, color: '#888' }}>Tidak ada absensi pada tanggal ini.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
