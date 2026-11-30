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

// Komponen kecil: 3 ember yang dipakai ulang oleh kartu total & kartu channel
function EmberGrid({ unsettled, saldo, withdrawn }: { unsettled: number; saldo: number; withdrawn: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
      <div style={{ background: '#fff3e0', borderLeft: '4px solid #ef6c00', padding: '12px', borderRadius: '6px' }}>
        <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Menunggu Settlement*</p>
        <h3 style={{ margin: '5px 0 0 0', color: '#ef6c00' }}>Rp {unsettled.toLocaleString('id-ID')}</h3>
      </div>
      <div style={{ background: '#e8f5e9', borderLeft: '4px solid #2e7d32', padding: '12px', borderRadius: '6px' }}>
        <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Saldo di Marketplace</p>
        <h3 style={{ margin: '5px 0 0 0', color: '#2e7d32' }}>Rp {saldo.toLocaleString('id-ID')}</h3>
      </div>
      <div style={{ background: '#e3f2fd', borderLeft: '4px solid #1565c0', padding: '12px', borderRadius: '6px' }}>
        <p style={{ margin: 0, color: '#666', fontSize: '0.85rem' }}>Total Ditarik ke Bank</p>
        <h3 style={{ margin: '5px 0 0 0', color: '#1565c0' }}>Rp {withdrawn.toLocaleString('id-ID')}</h3>
      </div>
    </div>
  );
}

export default function SaldoCard({ total, channels }: { total: Total | null; channels: Channel[] }) {
  if (!total || channels.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
        Belum ada channel terhubung atau data saldo.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '20px' }}>
      {/* KARTU TOTAL */}
      <div className="card" style={{ margin: 0, padding: '15px', border: '2px solid #333' }}>
        <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#333', fontSize: '1rem' }}>
          💰 TOTAL SEMUA CHANNEL
        </p>
        <EmberGrid unsettled={total.unsettled} saldo={total.saldo_virtual} withdrawn={total.withdrawn} />
        {total.pending_withdrawal > 0 && (
          <p style={{ margin: '10px 0 0 0', fontSize: '0.85rem', color: '#888' }}>
            ⏳ Rp {total.pending_withdrawal.toLocaleString('id-ID')} sedang proses penarikan (belum masuk bank).
          </p>
        )}
        <p style={{ margin: '8px 0 0 0', color: '#999', fontSize: '0.75rem', fontStyle: 'italic' }}>
          *Estimasi, dapat berubah sebelum settlement final
        </p>
      </div>

      {/* RINCIAN PER CHANNEL */}
      <p style={{ margin: '5px 0 0 0', fontWeight: 'bold', color: '#555', fontSize: '0.9rem' }}>
        Rincian per Channel:
      </p>
      {channels.map(c => (
        <div key={c.shop_id} className="card" style={{ margin: 0, padding: '15px' }}>
          <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#333' }}>
            🛒 {c.store_name} — TikTok ••••{String(c.shop_id).slice(-4)}
          </p>
          <EmberGrid unsettled={c.unsettled} saldo={c.saldo_virtual} withdrawn={c.withdrawn} />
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
