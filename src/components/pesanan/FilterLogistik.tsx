"use client";

import { useRouter } from "next/navigation";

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
  channelOptions: ChannelOption[];
}

export default function FilterLogistik({
  searchId,
  startDate,
  endDate,
  statusFilter,
  channelFilter,
  channelOptions,
}: FilterLogistikProps) {
  const router = useRouter();

  const handleFilter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    params.set("tab", "logistik");
    if (formData.get("searchId")) params.set("searchId", formData.get("searchId") as string);
    if (formData.get("startDate")) params.set("startDate", formData.get("startDate") as string);
    if (formData.get("endDate")) params.set("endDate", formData.get("endDate") as string);
    if (formData.get("status")) params.set("status", formData.get("status") as string);
    if (formData.get("channel")) params.set("channel", formData.get("channel") as string);
    router.push(`/pesanan?${params.toString()}`);
  };

  const handleReset = () => {
    router.push("/pesanan?tab=logistik");
  };

  return (
    <form onSubmit={handleFilter} style={{ marginBottom: '20px', padding: '15px', background: '#f5f5f5', borderRadius: '8px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '12px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Cari ID Pesanan</label>
          <input
            name="searchId"
            defaultValue={searchId}
            placeholder="Contoh: 5873..."
            style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Dari Tanggal</label>
          <input
            name="startDate"
            type="date"
            defaultValue={startDate}
            style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Sampai Tanggal</label>
          <input
            name="endDate"
            type="date"
            defaultValue={endDate}
            style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Status</label>
          <select
            name="status"
            defaultValue={statusFilter}
            style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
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
        <div>
          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Channel</label>
          <select
            name="channel"
            defaultValue={channelFilter}
            style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
          >
            <option value="">Semua Channel</option>
            {channelOptions.map(c => (
              <option key={c.shop_id} value={c.shop_id}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '10px' }}>
        <button type="submit" style={{ padding: '8px 20px', background: '#1565c0', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
          Filter
        </button>
        <button type="button" onClick={handleReset} style={{ padding: '8px 20px', background: '#888', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
          Reset
        </button>
      </div>
    </form>
  );
}
