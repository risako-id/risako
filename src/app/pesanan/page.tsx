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

  const statusFilter = (resolvedSearchParams.status as string) || "";
  const startDate = (resolvedSearchParams.startDate as string) || "";
  const endDate = (resolvedSearchParams.endDate as string) || "";
  const searchId = (resolvedSearchParams.searchId as string) || "";

  let orders: any[] = [];
  let settlements: any[] = [];
  let channels: any[] = [];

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
    // 1. Ambil stores
    const { data: stores } = await supabaseServer.from("stores").select("id, name");
    
    // 2. Ambil settlements yang SETTLED (filter status)
    const { data: settlementsData } = await supabaseServer
      .from("settlements")
      .select(`id, net_amount, settled_at, store_id, status, orders (external_order_id)`)
      .eq('status', 'SETTLED')  // ✅ FILTER
      .order("settled_at", { ascending: false });
    settlements = settlementsData || [];

    // 3. Ambil settlements UNSETTLED (untuk hitung nominal menunggu)
    const { data: unsettledSettlements } = await supabaseServer
      .from("settlements")
      .select(`store_id, net_amount`)
      .eq('status', 'UNSETTLED');

    // 4. Ambil withdrawals (COMPLETED dan PENDING terpisah)
    const { data: withdrawals } = await supabaseServer.from("withdrawals").select("amount, store_id, status");

    // 5. Gabungkan per toko
    channels = (stores || []).map(store => {
      const storeSettlements = settlements.filter(s => s.store_id === store.id);
      const storeUnsettled = (unsettledSettlements || []).filter(s => s.store_id === store.id);
      
      const storeWithdrawals = (withdrawals || []).filter(w => w.store_id === store.id);
      const completedWithdrawals = storeWithdrawals.filter(w => w.status === 'COMPLETED');
      const pendingWithdrawals = storeWithdrawals.filter(w => w.status === 'PENDING');
      
      // ✅ FIX: Hitung NOMINAL, bukan count
      const unsettled = storeUnsettled.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const settled_amount = storeSettlements.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const withdrawn = completedWithdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
      const pending_withdrawal = pendingWithdrawals.reduce((sum, w) => sum + Number(w.amount), 0);
      const saldo_virtual = settled_amount - withdrawn;

      return {
        store_id: store.id,
        store_name: store.name,
        unsettled,           // ✅ NOMINAL, bukan count
        settled_amount,
        withdrawn,
        pending_withdrawal,  // ✅ Tambah pending
        saldo_virtual
      };
    }).filter(c => c.settled_amount > 0 || c.withdrawn > 0 || c.unsettled > 0);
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
