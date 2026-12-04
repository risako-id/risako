"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { editSupplier, hapusSupplier } from "@/app/supplier/actions";

type Row = {
  id: string;
  name: string;
  contact: string | null;
};

export default function TabelSupplier({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [editItem, setEditItem] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const handleHapus = async (id: string, name: string) => {
    if (!confirm(`Yakin hapus supplier "${name}"?`)) return;
    setDeleting(id);
    const res = await hapusSupplier(id);
    setDeleting(null);
    if (res.error) alert(res.error);
    else router.refresh();
  };

  return (
    <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
      <table>
        <thead>
          <tr>
            <th>Nama Supplier</th>
            <th>Kontak</th>
            <th style={{ width: '180px' }}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><strong>{r.name}</strong></td>
              <td>{r.contact || "-"}</td>
              <td>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button type="button" onClick={() => setEditItem(r)} style={{ padding: '5px 10px', fontSize: '0.8rem', background: '#555', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                    Edit
                  </button>
                  <button type="button" onClick={() => handleHapus(r.id, r.name)} disabled={deleting === r.id} style={{ padding: '5px 10px', fontSize: '0.8rem', background: '#c62828', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                    {deleting === r.id ? "..." : "Hapus"}
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={3} style={{ textAlign: 'center', padding: '20px', color: '#888' }}>Belum ada data supplier.</td></tr>
          )}
        </tbody>
      </table>

      {editItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '20px' }} onClick={() => setEditItem(null)}>
          <div style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '420px', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, marginBottom: '16px' }}>Edit Supplier</h3>
            <form action={editSupplier} onSubmit={() => setEditItem(null)}>
              <input type="hidden" name="id" value={editItem.id} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Nama Supplier</label>
                  <input name="name" defaultValue={editItem.name} placeholder="Nama Supplier" required style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Kontak / No HP</label>
                  <input name="contact" defaultValue={editItem.contact || ""} placeholder="Kontak (opsional)" style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                <button type="button" onClick={() => setEditItem(null)} style={{ flex: 1, padding: '10px', background: '#ccc', color: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Batal</button>
                <button type="submit" style={{ flex: 1, padding: '10px', background: '#2e7d32', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
