interface OrderTableProps {
  orders: any[];
}

export default function OrderTable({ orders }: OrderTableProps) {
  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(d);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value;
    return `${getPart('day')}-${getPart('month')}-${getPart('year')} ${getPart('hour')}:${getPart('minute')}`;
  };

  const formatRupiah = (amount: number) => {
    return `Rp ${Number(amount).toLocaleString('id-ID')}`;
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { bg: string; color: string }> = {
      AWAITING_COLLECTION: { bg: '#fff3e0', color: '#ef6c00' },
      IN_TRANSIT: { bg: '#e3f2fd', color: '#1565c0' },
      DELIVERED: { bg: '#e8f5e9', color: '#2e7d32' },
      COMPLETED: { bg: '#e8f5e9', color: '#2e7d32' },
      RETURNED: { bg: '#fce4ec', color: '#c2185b' },
      CANCELLED: { bg: '#ffebee', color: '#c62828' },
    };
    const config = statusConfig[status] || { bg: '#eeeeee', color: '#666' };
    return (
      <span style={{ background: config.bg, color: config.color, padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold' }}>
        {status.replace('_', ' ')}
      </span>
    );
  };

  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr>
            <th>WAKTU</th>
            <th>ID PESANAN</th>
            <th>PLATFORM / CHANNEL</th>
            <th>PRODUK</th>
            <th>QTY</th>
            <th>TOTAL</th>
            <th>STATUS</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order: any) => {
            const platformName = (order.platforms as any)?.name || 'Channel';
            const shopSuffix = order.shop_id ? String(order.shop_id).slice(-4) : '????';
            const channelLabel = `${platformName} ••••${shopSuffix}`;

            return (
              <tr key={order.id}>
                <td>{formatDate(order.created_at)}</td>
                <td>{order.external_order_id}</td>
                <td>{channelLabel}</td>
                <td>
                  {order.order_items?.map((item: any) => {
                    const productName = item.skus?.products?.name || item.skus?.sku_code || '-';
                    const skuCode = item.skus?.sku_code || '';
                    return `${productName} (${skuCode})`;
                  }).join(', ') || '-'}
                </td>
                <td>{order.order_items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 0} pcs</td>
                <td>{formatRupiah(order.total_amount)}</td>
                <td>{getStatusBadge(order.status)}</td>
              </tr>
            );
          })}
          {orders.length === 0 && (
            <tr>
              <td colSpan={7} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>
                Tidak ada pesanan.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
