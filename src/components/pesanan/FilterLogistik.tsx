'use client';

import { useRouter } from 'next/navigation';

interface ChannelOption {
  shop_id: string;
  label: string;
}

interface FilterLogistikProps {
  searchId: string;
  startDate: string;
  endDate: string;
  statusFilter: string;
  channelFilter: string;
  showOffline?: boolean; // ✅ Ganti dari excludeOffline
  channelOptions: ChannelOption[];
}

export default function FilterLogistik({
  searchId,
  startDate,
  endDate,
  statusFilter,
  channelFilter,
  showOffline = false, // ✅ Default: TIDAK tampilkan offline
  channelOptions,
}: FilterLogistikProps) {
  const router = useRouter();

  const handleFilter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const params = new URLSearchParams();

    params.set('tab', 'logistik');

    const searchIdVal = formData.get('searchId') as string;
    const startDateVal = formData.get('startDate') as string;
    const endDateVal = formData.get('endDate') as string;
    const statusVal = formData.get('status') as string;
    const channelVal = formData.get('channel') as string;
    const showOfflineVal = formData.get('showOffline') === 'on';

    if (searchIdVal) params.set('searchId', searchIdVal);
    if (startDateVal) params.set('startDate', startDateVal);
    if (endDateVal) params.set('endDate', endDateVal);
    if (statusVal) params.set('status', statusVal);
    if (channelVal) params.set('channel', channelVal);
    if (showOfflineVal) params.set('showOffline', 'true'); // ✅ Hanya tambah kalau dicentang

    router.push(`/pesanan?${params.toString()}`);
  };

  const handleReset = () => {
    router.push('/pesanan?tab=logistik'); // ✅ Reset = kembali ke default (tanpa showOffline)
  };

  const hasActiveFilters = searchId || startDate || endDate || statusFilter || channelFilter || showOffline;

  return (
    <div style={{
      background: 'white',
      borderRadius: '12px',
      border: '1px solid #e0e0e0',
      marginBottom: '20px',
      overflow: 'hidden',
      boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
    }}>
      <details open style={{ border: 'none' }}>
        <summary style={{
          padding: '16px 20px',
          background: '#fafafa',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          listStyle: 'none',
          borderBottom: '1px solid #e0e0e0',
          userSelect: 'none'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '1.2rem' }}>🔍</span>
            <div>
              <div style={{ fontWeight: '600', color: '#333', fontSize: '0.95rem' }}>
                Filter Pesanan
              </div>
              {hasActiveFilters && (
                <div style={{ fontSize: '0.75rem', color: '#1565c0', marginTop: '2px' }}>
                  Filter sedang aktif
                </div>
              )}
            </div>
          </div>
          <span style={{ fontSize: '0.85rem', color: '#666' }}>▼</span>
        </summary>

        <form onSubmit={handleFilter} style={{ padding: '20px' }}>
          <div className="filter-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
            marginBottom: '16px'
          }}>
            <div>
              <label style={labelStyle}>ID Pesanan</label>
              <input
                name="searchId"
                defaultValue={searchId}
                placeholder="Contoh: POS-1796..."
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Dari Tanggal</label>
              <input name="startDate" type="date" defaultValue={startDate} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Sampai Tanggal</label>
              <input name="endDate" type="date" defaultValue={endDate} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Status</label>
              <select name="status" defaultValue={statusFilter} style={inputStyle}>
                <option value="">Semua Status</option>
                <option value="AWAITING_COLLECTION">Awaiting Collection</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="DELIVERED">Delivered</option>
                <option value="COMPLETED">Completed</option>
                <option value="RETURNED">Returned</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Channel / Platform</label>
              <select name="channel" defaultValue={channelFilter} style={inputStyle}>
                <option value="">Semua Channel</option>
                {channelOptions.map(c => (
                  <option key={c.shop_id} value={c.shop_id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'end' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                padding: '10px 12px',
                border: '1px solid #ddd',
                borderRadius: '8px',
                background: '#fafafa',
                width: '100%',
                boxSizing: 'border-box'
              }}>
                <input
                  name="showOffline"
                  type="checkbox"
                  defaultChecked={showOffline} // ✅ Default false (unchecked)
                  style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#1565c0' }}
                />
                <span style={{ fontSize: '0.9rem', color: '#333', fontWeight: '500' }}>
                  Tampilkan pesanan offline
                </span>
              </label>
            </div>
          </div>

          <div style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            alignItems: 'center',
            paddingTop: '16px',
            borderTop: '1px solid #f0f0f0'
          }}>
            <button type="submit" style={primaryBtnStyle}>
              Terapkan Filter
            </button>
            <button type="button" onClick={handleReset} style={secondaryBtnStyle}>
              Reset
            </button>
          </div>
        </form>
      </details>

      <style jsx>{`
        summary::-webkit-details-marker { display: none; }
        @media (max-width: 768px) {
          .filter-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: '600',
  marginBottom: '6px',
  color: '#555',
  textTransform: 'uppercase',
  letterSpacing: '0.5px'
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #ddd',
  borderRadius: '8px',
  fontSize: '0.9rem',
  boxSizing: 'border-box',
  outline: 'none',
  transition: 'border-color 0.2s'
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '10px 24px',
  background: '#1565c0',
  color: 'white',
  border: 'none',
  borderRadius: '8px',
  cursor: 'pointer',
  fontWeight: '600',
  fontSize: '0.9rem',
  transition: 'background 0.2s'
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '10px 24px',
  background: 'white',
  color: '#666',
  border: '1px solid #ddd',
  borderRadius: '8px',
  cursor: 'pointer',
  fontWeight: '500',
  fontSize: '0.9rem',
  transition: 'all 0.2s'
};
