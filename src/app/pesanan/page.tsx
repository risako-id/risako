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

export default async function PesananPage({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const activeTab = (resolvedSearchParams.tab as string) || "logistik";

  // Filter Logistik
  const statusFilter = (resolvedSearchParams.status as string) || "";
  const startDate = (resolvedSearchParams.startDate as string) || "";
  const endDate = (resolvedSearchParams.endDate as string) || "";
  const searchId = (resolvedSearchParams.searchId as string) || "";

  let orders: any[] = [];
  let settlements: any[] = [];
  let channels: any[] = [];

  // --- FETCHING DATA BERDASARKAN TAB ---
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
    // 1. Ambil data stores sebagai acuan channel
    const { data: stores } = await supabaseServer.from("stores").select("id, name");
    
    // 2. Ambil data settlements
    const { data: settlementsData } = await supabaseServer
      .from("settlements")
      .select(`id, net_amount, settled_at, store_id, orders (external_order_id)`)
      .order("settled_at", { ascending: false });
    settlements = settlementsData || [];

    // 3. Ambil data withdrawals
    const { data: withdrawals } = await supabaseServer.from("withdrawals").select("amount, store_id");

    // 4. Ambil pesanan COMPLETED yang BELUM ada di settlements (Untuk menghitung UNSETTLED)
    const settledOrderIds = new Set(settlements.map(s => s.orders?.external_order_id).filter(Boolean));
    const { data: completedOrders } = await supabaseServer
      .from("orders")
      .select("store_id, external_order_id, total_amount")
      .eq("status", "COMPLETED");
      
    const unsettledOrders = (completedOrders || []).filter(o => !settledOrderIds.has(o.external_order_id));

    // 5. Gabungkan semua data per Toko (store_id)
    channels = (stores || []).map(store => {
      const storeSettlements = settlements.filter(s => s.store_id === store.id);
      const storeWithdrawals = (withdrawals || []).filter(w => w.store_id === store.id);
      
      const unsettledCount = unsettledOrders.filter(o => o.store_id === store.id).length;
      const totalSettled = storeSettlements.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const totalWithdrawn = storeWithdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
      const saldoVirtual = totalSettled - totalWithdrawn;

      return {
        store_id: store.id,
        store_name: store.name,
        unsettled: unsettledCount,
        settled_amount: totalSettled,
        withdrawn: totalWithdrawn,
        saldo_virtual: saldoVirtual
      };
    }).filter(c => c.settled_amount > 0 || c.withdrawn > 0 || c.unsettled > 0); // Sembunyikan toko yang tidak ada aktivitas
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
