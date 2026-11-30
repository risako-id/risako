"use client";

import { useState } from "react";

interface Channel {
  shop_id: string;
  store_name: string;
  unsettled: number;
  settled_amount: number;
  withdrawn: number;
  pending_withdrawal: number;
  saldo_virtual: number;
}

interface Total {
  unsettled: number;
  settled_amount: number;
  withdrawn: number;
  pending_withdrawal: number;
  saldo_virtual: number;
}

export default function SaldoCard({ total, channels }: { total: Total | null; channels: Channel[] }) {
  const [open, setOpen] = useState(false);

  if (!total || channels.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
        Belum ada channel terhubung atau data saldo.
      </div>
    );
  }

  return (
    <div className="card" style={{ margin: '0 0 20px 0', padding: '15px' }}>
      <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#333' }}>
        💰 TOTAL SEMUA CHANNEL
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
        <div style={{ background: '#fff3e0', borderLeft: '4px solid #ef6c00', padding: '12px', borderRadius: '6px' }}>
          <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Menunggu Settlement*</p>
          <h3 style={{ margin: '5px 0 0 0', color: '#ef6c00' }}>Rp {total.unsettled.toLocaleString('id-ID')}</h3>
        </div>
        <div style={{ background: '#e8f5e9', borderLeft: '4px solid #2e7d32', padding: '12px', borderRadius: '6px' }}>
          <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Saldo di Marketplace</p>
          <h3 style={{ margin: '5px 0 0 0', color: '#2e7d32' }}>Rp {total.saldo_virtual.toLocaleString('id-ID')}</h3>
        </div>
        <div style={{ background: '#e3f2fd', borderLeft: '4px solid #1565c0', padding: '12px', borderRadius: '6px' }}>
          <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Total Ditarik ke Bank</p>
          <h3 style={{ margin: '5px 0 0 0', color: '#1565c0' }}>Rp {total.withdrawn.toLocaleString('id-ID')}</h3>
        </div>
      </div>

      {total.pending_withdrawal > 0 && (
        <p style={{ margin: '10px 0 0 0', fontSize: '0.85rem', color: '#888' }}>
          ⏳ Rp {total.pending_withdrawal.toLocaleString('id-ID')} sedang proses penarikan (belum masuk bank).
        </p>
      )}

      <p style={{ margin: '8px 0 0 0', color: '#999', fontSize: '0.75rem', fontStyle: 'italic' }}>
        *Estimasi, dapat berubah sebelum settlement final
      </p>

      {/* Tombol rincian */}
      <button
        onClick={() => setOpen(!open)}
        style={{
          margin: '12px 0 0 0',
          background: 'none',
          border: 'none',
          color: '#1565c0',
          fontSize: '0.85rem',
          fontWeight: 'bold',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        {open ? '▴ Sembunyikan rincian per channel' : '▾ Lihat rincian per channel'}
      </button>

      {/* Tabel rincian (muncul saat diklik) */}
      {open && (
        <div style={{ overflowX: 'auto', marginTop: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
                <th style={{ padding: '6px 8px' }}>Channel</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Menunggu*</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Saldo</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>Ditarik</th>
                <th style={{ padding: '6px 8px', textAlign: 'right' }}>⏳ Proses</th>
              </tr>
            </thead>
            <tbody>
              {channels.map(c => (
                <tr key={c.shop_id} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '6px 8px' }}>
                    {c.store_name} — TikTok ••••{String(c.shop_id).slice(-4)}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', color: '#ef6c00' }}>
                    Rp {c.unsettled.toLocaleString('id-ID')}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', color: '#2e7d32', fontWeight: 'bold' }}>
                    Rp {c.saldo_virtual.toLocaleString('id-ID')}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', color: '#1565c0' }}>
                    Rp {c.withdrawn.toLocaleString('id-ID')}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', color: '#888' }}>
                    {c.pending_withdrawal > 0 ? `Rp ${c.pending_withdrawal.toLocaleString('id-ID')}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
