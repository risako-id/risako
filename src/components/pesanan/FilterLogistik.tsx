'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

interface ChannelOption {
  shop_id: string;
  label: string;
  platform?: string;
}

interface FilterLogistikProps {
  searchId: string;
  startDate: string;
  endDate: string;
  statusFilter: string;
  channelFilter: string;
  channelOptions: ChannelOption[];
  activeTab: string;
}

export default function FilterLogistik({
  searchId,
  startDate,
  endDate,
  statusFilter,
  channelFilter,
  channelOptions,
  activeTab,
}: FilterLogistikProps) {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(true);

  const handleFilter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    
    params.set('tab', activeTab);
    
    const searchIdValue = formData.get('searchId') as string;
    const startDateValue = formData.get('startDate') as string;
    const endDateValue = formData.get('endDate') as string;
    const statusValue = formData.get('status') as string;
    const channelValue = formData.get('channel') as string;
    const excludeOffline = formData.get('excludeOffline') === 'on';

    if (searchIdValue) params.set('searchId', searchIdValue);
    if (startDateValue) params.set('startDate', startDateValue);
    if (endDateValue) params.set('endDate', endDateValue);
    if (statusValue) params.set('status', statusValue);
    if (channelValue) params.set('channel', channelValue);
    if (excludeOffline) params.set('excludeOffline', 'true');
    
    router.push(`/pesanan?${params.toString()}`);
  };

  const handleReset = () => {
    router.push(`/pesanan?tab=${activeTab}`);
  };

  const hasActiveFilters = searchId || startDate || endDate || statusFilter || channelFilter;

  return (
    <div style={{
      background: 'white',
      borderRadius: '12px',
      border: '1px solid #e0e0e0',
      marginBottom: '20px',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        style={{
          padding: '16px 20px',
          background: '#fafafa',
          borderBottom: isExpanded ? '1px solid #e0e0e0' : 'none',
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          transition: 'background 0.2s'
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = '#f5f5f5'}
        onMouseLeave={(e) => e.currentTarget.style.background = '#fafafa'}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '1.1rem' }}>🔍</span>
          <div>
            <div style={{ fontWeight: '600', color: '#333', fontSize: '0.95rem' }}>
              Filter Pesanan
            </div>
            {hasActiveFilters && (
              <div style={{ fontSize: '0.75rem', color: '#1565c0', marginTop: '2px' }}>
                Filter aktif
              </div>
            )}
          </div>
        </div>
        <span style={{
          fontSize: '0.85rem',
          color: '#666',
          transition: 'transform 0.3s',
          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)'
        }}>
          ▼
        </span>
      </div>

      {/* Filter Body */}
      {isExpanded && (
        <form onSubmit={handleFilter} style={{ padding: '20px' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
            marginBottom: '16px'
          }}>
            {/* Search ID */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '600',
                marginBottom: '6px',
                color: '#555',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                ID Pesanan
              </label>
              <input
                name="searchId"
                defaultValue={searchId}
                placeholder="Contoh: POS-1796..."
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box'
                }}
                onFocus={(e) => e.target.style.borderColor = '#1565c0'}
                onBlur={(e) => e.target.style.borderColor = '#ddd'}
              />
            </div>

            {/* Start Date */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '600',
                marginBottom: '6px',
                color: '#555',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                Dari Tanggal
              </label>
              <input
                name="startDate"
                type="date"
                defaultValue={startDate}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* End Date */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '600',
                marginBottom: '6px',
                color: '#555',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                Sampai Tanggal
              </label>
              <input
                name="endDate"
                type="date"
                defaultValue={endDate}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Status */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '600',
                marginBottom: '6px',
                color: '#555',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                Status
              </label>
              <select
                name="status"
                defaultValue={statusFilter}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  background: 'white',
                  cursor: 'pointer',
                  boxSizing: 'border-box'
                }}
              >
                <option value="">Semua Status</option>
                <option value="AWAITING_COLLECTION">Awaiting Collection</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="DELIVERED">Delivered</option>
                <option value="COMPLETED">Completed</option>
                <option value="RETURNED">Returned</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            {/* Channel */}
            <div>
              <label style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '600',
                marginBottom: '6px',
                color: '#555',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                Channel / Platform
              </label>
              <select
                name="channel"
                defaultValue={channelFilter}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  background: 'white',
                  cursor: 'pointer',
                  boxSizing: 'border-box'
                }}
              >
                <option value="">Semua Channel</option>
                {channelOptions.map(c => (
                  <option key={c.shop_id} value={c.shop_id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Exclude Offline */}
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
                  name="excludeOffline"
                  type="checkbox"
                  defaultChecked={true}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '0.9rem', color: '#333', fontWeight: '500' }}>
                  Sembunyikan Offline
                </span>
              </label>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            paddingTop: '16px',
            borderTop: '1px solid #f0f0f0'
          }}>
            <button
              type="submit"
              style={{
                padding: '10px 24px',
                background: '#1565c0',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '0.9rem',
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = '#0d47a1'}
              onMouseLeave={(e) => e.currentTarget.style.background = '#1565c0'}
            >
              <span>🔍</span>
              Terapkan Filter
            </button>
            
            <button
              type="button"
              onClick={handleReset}
              style={{
                padding: '10px 24px',
                background: 'white',
                color: '#666',
                border: '1px solid #ddd',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '0.9rem',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#f5f5f5';
                e.currentTarget.style.borderColor = '#999';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'white';
                e.currentTarget.style.borderColor = '#ddd';
              }}
            >
              Reset
            </button>

            {hasActiveFilters && (
              <div style={{
                marginLeft: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.85rem',
                color: '#666'
              }}>
                <span>Filter aktif:</span>
                <span style={{
                  background: '#e3f2fd',
                  color: '#1565c0',
                  padding: '4px 12px',
                  borderRadius: '12px',
                  fontWeight: '600'
                }}>
                  {[searchId, startDate, endDate, statusFilter, channelFilter]
                    .filter(Boolean)
                    .length} kondisi
                </span>
              </div>
            )}
          </div>
        </form>
      )}

      {/* Mobile Responsive */}
      <style jsx>{`
        @media (max-width: 768px) {
          form > div:first-child {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
