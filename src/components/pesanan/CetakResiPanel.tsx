"use client";

import { useState, useMemo } from "react";
import { eksekusiBatchResi } from "@/app/pesanan/cetak-resi/actions";

interface CetakResiPanelProps {
  orders: any[];
}

export default function CetakResiPanel({ orders }: CetakResiPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const lower = searchQuery.toLowerCase();
    return orders.filter(o => o.external_order_id?.toLowerCase().includes(lower));
  }, [orders, searchQuery]);

  const toggleOrder = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === filteredOrders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredOrders.map(o => o.id)));
    }
  };

  const handleCetak = async () => {
    if (selectedIds.size === 0) return;
    setBusy(true);
    const res = await eksekusiBatchResi(Array.from(selectedIds));
    setBusy(false);
    setToast({ ok: res.ok, text: res.message });
    if (res.ok) {
      setSelectedIds(new Set());
      setTimeout(() => setToast(null), 4000);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    const parts = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const get = (t: string) => parts.find(p => p.type === t)?.value;
    return `${get('day')} ${get('month')} ${get('hour')}:${get('minute')}`;
  };

  const formatRupiah = (n: number) => `Rp ${Number(n).toLocaleString('id-ID')}`;

  const totalFee = selectedIds.size * 700; // Rate default, akan dioverride di server

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid #e0e0e0', borderRadius: '12px', background: 'white' }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px', borderBottom: '1px solid #e0e0e0',
        background: 'linear-gradient(90deg, #fff3e0, #fff)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
      }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: '#e65100' }}>
            🖨️ Order Siap Cetak ({filteredOrders.length})
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#666' }}>
            Pilih order → klik "Cetak Batch" → PDF label 80mm siap print
          </p>
        </div>
        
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
              outline: 'none'
            }}
            onFocus={(e) => e.target.style.borderColor = '#e65100'}
            onBlur={(e) => e.target.style.borderColor = '#ddd'}
          />
        </div>
      </div>

      {/* Toolbar */}
      <div style={{
        padding: '12px 20px', borderBottom: '1px solid #e0e0e0',
        background: '#fafafa', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
      }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
          <input
            type="checkbox"
            checked={selectedIds.size === filteredOrders.length && filteredOrders.length > 0}
            onChange={toggleAll}
            style={{ width: '18px', height: '18px', accentColor: '#e65100' }}
          />
          <strong>{selectedIds.size} dipilih</strong>
        </label>
        
        <button
          onClick={handleCetak}
          disabled={busy || selectedIds.size === 0}
          style={{
            padding: '10px 24px',
            background: selectedIds.size > 0 ? 'linear-gradient(120deg, #e65100, #bf360c)' : '#ccc',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            fontWeight: '700',
            fontSize: '0.9rem',
            cursor: selectedIds.size > 0 ? 'pointer' : 'not-allowed',
            boxShadow: selectedIds.size > 0 ? '0 4px 12px rgba(230,81,0,.25)' : 'none'
          }}
        >
          {busy ? '⏳ Memproses...' : `🖨️ Cetak Batch (${selectedIds.size})`}
        </button>
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ background: '#f5f5f5', borderBottom: '2px solid #e0e0e0' }}>
              <th style={{ padding: '12px', width: '50px' }}></th>
              <th style={thStyle}>WAKTU</th>
              <th style={thStyle}>ID PESANAN</th>
              <th style={thStyle}>PLATFORM</th>
              <th style={thStyle}>PRODUK</th>
              <th style={{...thStyle, textAlign: 'center'}}>QTY</th>
              <th style={{...thStyle, textAlign: 'right'}}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                  {searchQuery ? 'Tidak ada pesanan yang cocok.' : '🎉 Tidak ada order siap cetak. Semua order sudah diproses!'}
                </td>
              </tr>
            ) : filteredOrders.map((order) => {
              const isSelected = selectedIds.has(order.id);
              const platformName = order.platforms?.name || 'Channel';
              const shopSuffix = order.shop_id ? String(order.shop_id).slice(-4) : '????';
              const totalQty = order.order_items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 0;

              return (
                <tr
                  key={order.id}
                  onClick={() => toggleOrder(order.id)}
                  style={{
                    borderBottom: '1px solid #f0f0f0',
                    background: isSelected ? '#fff3e0' : 'white',
                    cursor: 'pointer',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = '#fafafa'; }}
                  onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'white'; }}
                >
                  <td style={{ padding: '12px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleOrder(order.id)}
                      onClick={(e) => e.stopPropagation()}
                      style={{ width: '18px', height: '18px', accentColor: '#e65100' }}
                    />
                  </td>
                  <td style={{ padding: '12px', color: '#666', fontSize: '0.85rem' }}>{formatDate(order.created_at)}</td>
                  <td style={{ padding: '12px' }}>
                    <code style={{ background: '#f5f5f5', padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>
                      {order.external_order_id}
                    </code>
                  </td>
                  <td style={{ padding: '12px', color: '#555' }}>{platformName} ••••{shopSuffix}</td>
                  <td style={{ padding: '12px', maxWidth: '300px' }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {order.order_items?.map((item: any) => {
                        const name = item.skus?.products?.name || item.skus?.sku_code || '-';
                        return `${name} ×${item.quantity}`;
                      }).join(', ') || '-'}
                    </div>
                  </td>
                  <td style={{ padding: '12px', textAlign: 'center', fontWeight: '600' }}>{totalQty} pcs</td>
                  <td style={{ padding: '12px', textAlign: 'right', fontWeight: '600', color: '#2e7d32' }}>{formatRupiah(order.total_amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Info */}
      {selectedIds.size > 0 && (
        <div style={{
          padding: '12px 20px', background: '#fff3e0', borderTop: '1px solid #ffe0b2',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem'
        }}>
          <span style={{ color: '#e65100' }}>
            💰 Estimasi upah packing: <strong>{formatRupiah(totalFee)}</strong> (dibagi ke pekerja absen divisi Penjualan)
          </span>
          <span style={{ color: '#666' }}>
            {selectedIds.size} order × Rp 700
          </span>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', right: '20px', bottom: '20px',
          background: toast.ok ? '#2e7d32' : '#c62828',
          color: 'white', padding: '14px 20px', borderRadius: '10px',
          fontWeight: '700', boxShadow: '0 8px 24px rgba(0,0,0,.25)',
          zIndex: 9999, animation: 'slideUp 0.3s ease'
        }}>
          {toast.ok ? '✅' : '❌'} {toast.text}
        </div>
      )}

      <style>{`
        @keyframes slideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '12px', textAlign: 'left', fontWeight: '600', color: '#555', fontSize: '0.8rem', textTransform: 'uppercase'
};
