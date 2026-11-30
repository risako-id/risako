interface Channel {
  store_id: string;
  store_name: string;
  unsettled: number;
  settled_amount: number;
  withdrawn: number;
  pending_withdrawal: number;
  saldo_virtual: number;
}

export default function SaldoCard({ channels }: { channels: Channel[] }) {
  if (channels.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
        Belum ada data saldo channel.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '20px' }}>
      {channels.map(c => (
        <div key={c.store_id} className="card" style={{ margin: 0, padding: '15px' }}>
          <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#333' }}>
            🛒 {c.store_name}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
            <div style={{ background: '#fff3e0', borderLeft: '4px solid #ef6c00', padding: '12px', borderRadius: '6px' }}>
              <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>
                Menunggu Settlement*
              </p>
              <h3 style={{ margin: '5px 0 0 0', color: '#ef6c00' }}>
                Rp {c.unsettled.toLocaleString('id-ID')}
              </h3>
              <p style={{ margin: '5px 0 0 0', color: '#999', fontSize: '0.75rem', fontStyle: 'italic' }}>
                *Estimasi, dapat berubah
              </p>
            </div>
            <div style={{ background: '#e8f5e9', borderLeft: '4px solid #2e7d32', padding: '12px', borderRadius: '6px' }}>
              <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Saldo TikTok (Belum Ditarik)</p>
              <h3 style={{ margin: '5px 0 0 0', color: '#2e7d32' }}>Rp {c.saldo_virtual.toLocaleString('id-ID')}</h3>
            </div>
            <div style={{ background: '#e3f2fd', borderLeft: '4px solid #1565c0', padding: '12px', borderRadius: '6px' }}>
              <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Total Ditarik ke Bank</p>
              <h3 style={{ margin: '5px 0 0 0', color: '#1565c0' }}>Rp {c.withdrawn.toLocaleString('id-ID')}</h3>
            </div>
          </div>
          {c.pending_withdrawal > 0 && (
            <p style={{ margin: '10px 0 0 0', fontSize: '0.85rem', color: '#888' }}>
              ⏳ Rp {c.pending_withdrawal.toLocaleString('id-ID')} sedang proses penarikan (belum masuk bank).
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
