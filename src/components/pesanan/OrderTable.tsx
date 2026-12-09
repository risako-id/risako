'use client';

import { useState, useMemo } from 'react';

interface OrderTableProps {
  orders: any[];
}

export default function OrderTable({ orders }: OrderTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());

  // ✅ Filter client-side untuk search ID
  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const lowerQuery = searchQuery.toLowerCase();
    return orders.filter((order) =>
      order.external_order_id?.toLowerCase().includes(lowerQuery)
    );
  }, [orders, searchQuery]);

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    const parts = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value;
    return `${getPart('day')} ${getPart('month')} ${getPart('year')} ${getPart('hour')}:${getPart('minute')}`;
  };

  const formatRupiah = (amount: number) => {
    return `Rp ${Number(amount).toLocaleString('id-ID')}`;
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; color: string; icon: string }> = {
      AWAITING_COLLECTION: { bg: '#fff3e0', color: '#ef6c00', icon: '📦' },
      IN_TRANSIT: { bg: '#e3f2fd', color: '#1565c0', icon: '🚚' },
      DELIVERED: { bg: '#e8f5e9', color: '#2e7d32', icon: '✓' },
      COMPLETED: { bg: '#e8f5e9', color: '#2e7d32', icon: '✓' },
      RETURNED: { bg: '#fce4ec', color: '#c2185b', icon: '↩' },
      CANCELLED: { bg: '#ffebee', color: '#c62828', icon: '✕' },
    };
    const c = config[status] || { bg: '#eeeeee', color: '#666', icon: '?' };
    const label = status.replace(/_/g, ' ');

    return (
      <span style={{
        background: c.bg, color: c.color, padding: '6px 12px',
        borderRadius: '16px', fontSize: '0.75rem', fontWeight: '600',
        display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap'
      }}>
        <span style={{ fontSize: '0.85em' }}>{c.icon}</span> {label}
      </span>
    );
  };

  const toggleExpand = (orderId: string) => {
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid #e0e0e0', borderRadius: '12px', background: 'white' }}>
      {/* ✅ Header Tabel dengan Search Bar */}
      <div style={{
        padding: '16px 20px', borderBottom: '1px solid #e0e0e0',
        background: '#fafafa', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
      }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: '#333' }}>
          Daftar Pesanan ({filteredOrders.length})
        </h3>
        
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#888' }}>🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ID Pesanan..."
            style={{
              padding: '8px 12px 8px 36px',
              border: '1px solid #ddd',
              borderRadius: '8px',
              fontSize: '0.9rem',
              width: '250px',
              outline: 'none',
              transition: 'border-color 0.2s'
            }}
            onFocus={(e) => e.target.style.borderColor = '#1565c0'}
            onBlur={(e) => e.target.style.borderColor = '#ddd'}
          />
        </div>
      </div>

      {/* Desktop Table */}
      <div style={{ overflowX: 'auto' }} className="desktop-table-container">
        <table className="desktop-table" style={{
          width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', display: 'none'
        }}>
          <thead>
            <tr style={{ background: '#f5f5f5', borderBottom: '2px solid #e0e0e0' }}>
              <th style={thStyle}>WAKTU</th>
              <th style={thStyle}>ID PESANAN</th>
              <th style={thStyle}>PLATFORM</th>
              <th style={thStyle}>PRODUK</th>
              <th style={{...thStyle, textAlign: 'center'}}>QTY</th>
              <th style={{...thStyle, textAlign: 'right'}}>TOTAL</th>
              <th style={{...thStyle, textAlign: 'center'}}>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                  {searchQuery ? 'Tidak ada pesanan yang cocok dengan pencarian.' : 'Tidak ada pesanan.'}
                </td>
              </tr>
            ) : filteredOrders.map((order: any) => {
              const platformName = (order.platforms as any)?.name || 'Channel';
              const shopSuffix = order.shop_id ? String(order.shop_id).slice(-4) : '????';
              const channelLabel = `${platformName} ••••${shopSuffix}`;
              const totalQty = order.order_items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 0;

              return (
                <tr key={order.id} style={{ borderBottom: '1px solid #f0f0f0', transition: 'background 0.2s' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#fafafa'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'white'}>
                  <td style={{ padding: '12px', color: '#666', fontSize: '0.85rem' }}>{formatDate(order.created_at)}</td>
                  <td style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <code style={{ background: '#f5f5f5', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', color: '#333' }}>
                        {order.external_order_id}
                      </code>
                      <button onClick={(e) => { e.stopPropagation(); copyToClipboard(order.external_order_id); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', fontSize: '0.9rem', opacity: 0.6 }} title="Salin ID">
                        📋
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '12px', color: '#555' }}>{channelLabel}</td>
                  <td style={{ padding: '12px', maxWidth: '300px' }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {order.order_items?.map((item: any) => {
                        const productName = item.skus?.products?.name || item.skus?.sku_code || '-';
                        const skuCode = item.skus?.sku_code || '';
                        return `${productName} (${skuCode})`;
                      }).join(', ') || '-'}
                    </div>
                  </td>
                  <td style={{ padding: '12px', textAlign: 'center', fontWeight: '600' }}>{totalQty} pcs</td>
                  <td style={{ padding: '12px', textAlign: 'right', fontWeight: '600', color: '#2e7d32' }}>{formatRupiah(order.total_amount)}</td>
                  <td style={{ padding: '12px', textAlign: 'center' }}>{getStatusBadge(order.status)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="mobile-cards" style={{ padding: '16px', display: 'none' }}>
        {filteredOrders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: '#888' }}>
            <div style={{ fontSize: '3rem', marginBottom: '12px' }}>📭</div>
            <p style={{ fontSize: '1rem', margin: 0 }}>Tidak ada pesanan</p>
          </div>
        ) : filteredOrders.map((order: any) => {
          const platformName = (order.platforms as any)?.name || 'Channel';
          const shopSuffix = order.shop_id ? String(order.shop_id).slice(-4) : '????';
          const channelLabel = `${platformName} ••••${shopSuffix}`;
          const totalQty = order.order_items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 0;
          const isExpanded = expandedOrders.has(order.id);

          return (
            <div key={order.id} style={{
              background: 'white', border: '1px solid #e0e0e0', borderRadius: '12px', marginBottom: '12px', overflow: 'hidden'
            }}>
              <div onClick={() => toggleExpand(order.id)} style={{
                padding: '16px', cursor: 'pointer', background: isExpanded ? '#fafafa' : 'white'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <code style={{ background: '#f5f5f5', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', color: '#333' }}>
                        {order.external_order_id}
                      </code>
                      <button onClick={(e) => { e.stopPropagation(); copyToClipboard(order.external_order_id); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', fontSize: '0.85rem', opacity: 0.6 }}>
                        📋
                      </button>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#888' }}>{formatDate(order.created_at)}</div>
                  </div>
                  {getStatusBadge(order.status)}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid #f0f0f0' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.85rem', color: '#666', marginBottom: '4px' }}>{channelLabel}</div>
                    <div style={{ fontSize: '0.9rem', color: '#333', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {order.order_items?.[0]?.skus?.products?.name || order.order_items?.[0]?.skus?.sku_code || 'Produk'}
                      {order.order_items?.length > 1 && <span style={{ color: '#888', fontSize: '0.8rem' }}> +{order.order_items.length - 1} lainnya</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', marginLeft: '12px' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: '700', color: '#2e7d32' }}>{formatRupiah(order.total_amount)}</div>
                    <div style={{ fontSize: '0.75rem', color: '#888' }}>{totalQty} pcs</div>
                  </div>
                </div>
                <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '0.75rem', color: '#888' }}>
                  {isExpanded ? '▲ Sembunyikan detail' : '▼ Lihat detail'}
                </div>
              </div>

              {isExpanded && (
                <div style={{ padding: '16px', background: '#fafafa', borderTop: '1px solid #e0e0e0' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#555', marginBottom: '8px' }}>Detail Produk:</div>
                  {order.order_items?.map((item: any, index: number) => {
                    const productName = item.skus?.products?.name || item.skus?.sku_code || '-';
                    const skuCode = item.skus?.sku_code || '';
                    const qty = item.quantity || 0;
                    const price = item.price || 0;
                    return (
                      <div key={index} style={{ background: 'white', padding: '12px', borderRadius: '8px', marginBottom: '8px', border: '1px solid #e0e0e0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '0.9rem', fontWeight: '500', color: '#333', marginBottom: '4px' }}>{productName}</div>
                            <div style={{ fontSize: '0.75rem', color: '#888' }}>SKU: {skuCode}</div>
                          </div>
                          <div style={{ textAlign: 'right', marginLeft: '12px' }}>
                            <div style={{ fontSize: '0.85rem', color: '#666' }}>{qty} × {formatRupiah(price)}</div>
                            <div style={{ fontSize: '0.9rem', fontWeight: '600', color: '#2e7d32' }}>{formatRupiah(qty * price)}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <style jsx>{`
        @media (min-width: 768px) {
          .desktop-table { display: table !important; }
          .mobile-cards { display: none !important; }
        }
        @media (max-width: 767px) {
          .desktop-table-container { display: none !important; }
          .mobile-cards { display: block !important; }
        }
      `}</style>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '12px', textAlign: 'left', fontWeight: '600', color: '#555', fontSize: '0.8rem', textTransform: 'uppercase'
};
