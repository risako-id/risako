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
  let total: any = null;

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
    // 1. Semua settlements (untuk tabel + hitungan)
    const { data: settlementsData, error: settlementsError } = await supabaseServer
      .from("settlements")
      .select(`id, net_amount, settled_at, store_id, shop_id, status, external_settlement_id, orders (external_order_id, stores (name))`)
      .order("settled_at", { ascending: false, nullsFirst: false });

    if (settlementsError) console.error("settlements fetch error:", settlementsError.message);
    const allSettlements = settlementsData || [];
    settlements = allSettlements;

    // 2. Semua withdrawals
    const { data: withdrawals, error: withdrawalsError } = await supabaseServer
      .from("withdrawals")
      .select("amount, store_id, shop_id, status");

    if (withdrawalsError) console.error("withdrawals fetch error:", withdrawalsError.message);

    // 3. Daftar channel terhubung (dari tiktok_tokens + cadangan dari data keuangan)
    const { data: tokens } = await supabaseServer
      .from("tiktok_tokens")
      .select("shop_id, store_id, stores (name)");

    const channelKeys = new Map<string, { store_name: string }>();
    for (const t of tokens || []) {
      if (t.shop_id) channelKeys.set(t.shop_id, { store_name: (t.stores as any)?.name || "Toko" });
    }
    for (const s of allSettlements) {
      if (s.shop_id && !channelKeys.has(s.shop_id)) {
        channelKeys.set(s.shop_id, { store_name: (s.orders as any)?.stores?.name || "Toko" });
      }
    }
    for (const w of withdrawals || []) {
      if (w.shop_id && !channelKeys.has(w.shop_id)) {
        channelKeys.set(w.shop_id, { store_name: "Toko" });
      }
    }

    // 4. Hitung per channel (group by shop_id)
    channels = [...channelKeys.entries()].map(([shop_id, meta]) => {
      const settledRows = allSettlements.filter(s => s.shop_id === shop_id && s.status === 'SETTLED');
      const unsettledRows = allSettlements.filter(s => s.shop_id === shop_id && s.status === 'UNSETTLED');
      const wRows = (withdrawals || []).filter(w => w.shop_id === shop_id);

      const unsettled = unsettledRows.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const settled_amount = settledRows.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const withdrawn = wRows.filter(w => w.status === 'COMPLETED').reduce((sum, w) => sum + Number(w.amount), 0);
      const pending_withdrawal = wRows.filter(w => w.status === 'PENDING').reduce((sum, w) => sum + Number(w.amount), 0);

      return {
        shop_id,
        store_name: meta.store_name,
        unsettled,
        settled_amount,
        withdrawn,
        pending_withdrawal,
        saldo_virtual: settled_amount - withdrawn,
      };
    });

    // 5. Total semua channel
    total = channels.reduce((acc, c) => ({
      unsettled: acc.unsettled + c.unsettled,
      settled_amount: acc.settled_amount + c.settled_amount,
      withdrawn: acc.withdrawn + c.withdrawn,
      pending_withdrawal: acc.pending_withdrawal + c.pending_withdrawal,
      saldo_virtual: acc.saldo_virtual + c.saldo_virtual,
    }), { unsettled: 0, settled_amount: 0, withdrawn: 0, pending_withdrawal: 0, saldo_virtual: 0 });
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
          <SaldoCard total={total} channels={channels} />
          <SettledTable settlements={settlements} />
        </>
      )}
    </div>
  );
}
