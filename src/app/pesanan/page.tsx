import { supabaseServer } from "@/lib/supabase-server";
import TabNavigation from "@/components/pesanan/TabNavigation";
import FilterLogistik from "@/components/pesanan/FilterLogistik";
import OrderTable from "@/components/pesanan/OrderTable";
import SaldoCard from "@/components/pesanan/SaldoCard";
import SettledTable from "@/components/pesanan/SettledTable";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export interface ChannelSummary {
  shop_id: string;
  store_name: string;
  unsettled: number;
  settled: number;
  saldo_tiktok: number;
  withdrawn: number;
  pending_withdrawal: number;
}

export default async function PesananPage({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const activeTab = (resolvedSearchParams.tab as string) || "logistik";

  const statusFilter = (resolvedSearchParams.status as string) || "";
  const startDate = (resolvedSearchParams.startDate as string) || "";
  const endDate = (resolvedSearchParams.endDate as string) || "";
  const searchId = (resolvedSearchParams.searchId as string) || "";

  let orders: any[] = [];
  let settlements: any[] = [];
  let channels: ChannelSummary[] = [];

  if (activeTab === "logistik") {
    const allowedStatuses = ['AWAITING_COLLECTION', 'IN_TRANSIT', 'DELIVERED', 'COMPLETED', 'RETURNED', 'CANCELLED'];

    let query = supabaseServer
      .from("orders")
      .select(`id, external_order_id, status, created_at, total_amount, stores (name), order_items (quantity, skus (sku_code, products(name)))`)
      .in('status', allowedStatuses);

    if (statusFilter) query = query.eq('status', statusFilter);
    if (startDate) query = query.gte('created_at', `${startDate}T00:00:00Z`);
    if (endDate) query = query.lte('created_at', `${endDate}T23:59:59Z`);
    if (searchId) query = query.ilike('external_order_id', `%${searchId}%`);

    const { data } = await query.order("created_at", { ascending: false }).limit(50);
    orders = data || [];
  }
  else if (activeTab === "terbayar") {
    // 1. Settlements + status + shop_id + nama toko
    const { data } = await supabaseServer
      .from("settlements")
      .select(`id, shop_id, status, net_amount, settled_at, external_settlement_id, orders (external_order_id), stores (name)`)
      .order("settled_at", { ascending: false, nullsFirst: false });

    settlements = data || [];

    // 2. Withdrawals + status + shop_id
    const { data: withdrawals } = await supabaseServer
      .from("withdrawals")
      .select("shop_id, status, amount");

    // 3. Group per channel (shop_id)
    const channelMap = new Map<string, ChannelSummary>();

    for (const s of settlements) {
      const key = s.shop_id || "unknown";
      if (!channelMap.has(key)) {
        channelMap.set(key, {
          shop_id: key,
          store_name: (s.stores as any)?.name || "Toko",
          unsettled: 0,
          settled: 0,
          saldo_tiktok: 0,
          withdrawn: 0,
          pending_withdrawal: 0,
        });
      }
      const c = channelMap.get(key)!;
      if (s.status === "SETTLED") c.settled += Number(s.net_amount);
      if (s.status === "UNSETTLED") c.unsettled += Number(s.net_amount);
    }

    for (const w of withdrawals || []) {
      const key = w.shop_id || "unknown";
      const c = channelMap.get(key);
      if (!c) continue; // channel belum punya settlement -> lewati
      if (w.status === "COMPLETED") c.withdrawn += Number(w.amount);
      if (w.status === "PENDING") c.pending_withdrawal += Number(w.amount);
    }

    channels = [...channelMap.values()].map(c => ({
      ...c,
      saldo_tiktok: c.settled - c.withdrawn,
    }));
  }

  return (
    <div>
      <h1>Pesanan Online</h1>

      <TabNavigation activeTab={activeTab} />

      {activeTab === "logistik" && (
        <>
          <FilterLogistik searchId={searchId} startDate={startDate} endDate={endDate} statusFilter={statusFilter} />
          <OrderTable orders={orders} />
        </>
      )}

      {activeTab === "terbayar" && (
        <>
          <SaldoCard channels={channels} />
          <SettledTable settlements={settlements} />
        </>
      )}
    </div>
  );
}
