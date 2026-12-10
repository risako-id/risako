import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";
import TabNavigation from "@/components/pesanan/TabNavigation";
import FilterLogistik from "@/components/pesanan/FilterLogistik";
import OrderTable from "@/components/pesanan/OrderTable";
import SaldoCard from "@/components/pesanan/SaldoCard";
import SettledTable from "@/components/pesanan/SettledTable";
import ChannelWizard from "@/components/pesanan/ChannelWizard";
import SyncHistoryModal from "@/components/pesanan/SyncHistoryModal";
import MarketplaceMoneyPanel from "@/components/pesanan/MarketplaceMoneyPanel";
import CetakResiPanel from "@/components/pesanan/CetakResiPanel";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function PesananPage({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const activeTab = (resolvedSearchParams.tab as string) || "logistik";

  const storeId = await getActiveStoreId();
  const { data: activeStore } = await supabaseServer
    .from("stores")
    .select("id, name")
    .eq("id", storeId)
    .maybeSingle();

  const { data: cashAccounts } = await supabaseServer
    .from("cash_accounts")
    .select("*")
    .eq("store_id", storeId)
    .order("name");

  const allAccounts = cashAccounts || [];
  const cashBank = allAccounts.filter(
    (a) => a.type !== "liability" && a.kind !== "platform" && a.kind !== "transit"
  );
  const platformWallets = allAccounts.filter((a) => a.kind === "platform");

  const statusFilter = (resolvedSearchParams.status as string) || "";
  const startDate = (resolvedSearchParams.startDate as string) || "";
  const endDate = (resolvedSearchParams.endDate as string) || "";
  const channelFilter = (resolvedSearchParams.channel as string) || "";

  let orders: any[] = [];
  let settlements: any[] = [];
  let channels: any[] = [];
  let total: any = null;
  let syncLogs: any[] = [];

  if (activeTab === "logistik") {
    const allowedStatuses = [
      "AWAITING_COLLECTION",
      "IN_TRANSIT",
      "DELIVERED",
      "COMPLETED",
      "RETURNED",
      "CANCELLED",
    ];

    const { data: tokens } = await supabaseServer
      .from("tiktok_tokens")
      .select("shop_id, store_id, stores (name)");
    const channelOptions = (tokens || []).map((t) => ({
      shop_id: t.shop_id,
      label: `TikTok ••••${String(t.shop_id).slice(-4)}`,
    }));

    let query = supabaseServer
      .from("orders")
      .select(
        `id, external_order_id, status, created_at, total_amount, store_id, shop_id, platform_id, platforms (name), stores (name), order_items (quantity, skus (sku_code, products(name)))`
      )
      .in("status", allowedStatuses)
      .eq("store_id", storeId)
      .not("shop_id", "is", null);

    if (statusFilter) query = query.eq("status", statusFilter);
    if (startDate) query = query.gte("created_at", `${startDate}T00:00:00Z`);
    if (endDate) query = query.lte("created_at", `${endDate}T23:59:59Z`);
    if (channelFilter) query = query.eq("shop_id", channelFilter);

    const { data } = await query.order("created_at", { ascending: false }).limit(50);
    orders = data || [];

    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h1 style={{ margin: 0 }}>Pesanan Online</h1>
          <ChannelWizard activeStoreId={storeId} activeStoreName={activeStore?.name || "Toko aktif"} cashAccounts={allAccounts} />
        </div>

        <TabNavigation activeTab={activeTab} />

        <FilterLogistik
          startDate={startDate}
          endDate={endDate}
          statusFilter={statusFilter}
          channelFilter={channelFilter}
          channelOptions={channelOptions}
        />

        <OrderTable orders={orders} />
      </div>
    );
  }

  if (activeTab === "terbayar") {
    const { data: settlementsData } = await supabaseServer
      .from("settlements")
      .select(
        `id, gross_amount, platform_fee, discount_amount, other_amount, net_amount, settled_at, store_id, shop_id, platform_id, status, external_settlement_id, ledger_posted, orders (external_order_id, stores (name)), platforms (name)`
      )
      .eq("store_id", storeId)
      .order("settled_at", { ascending: false, nullsFirst: false });

    const allSettlements = settlementsData || [];
    settlements = allSettlements;

    const { data: withdrawals } = await supabaseServer
      .from("withdrawals")
      .select("amount, store_id, shop_id, status")
      .eq("store_id", storeId);

    const { data: tokens } = await supabaseServer
      .from("tiktok_tokens")
      .select("shop_id, store_id, stores (name)");
    const channelKeys = new Map<string, { store_name: string }>();
    for (const t of tokens || []) if (t.shop_id) channelKeys.set(t.shop_id, { store_name: (t.stores as any)?.name || "Toko" });
    for (const s of allSettlements) if (s.shop_id && !channelKeys.has(s.shop_id)) channelKeys.set(s.shop_id, { store_name: (s.orders as any)?.stores?.name || "Toko" });
    for (const w of withdrawals || []) if (w.shop_id && !channelKeys.has(w.shop_id)) channelKeys.set(w.shop_id, { store_name: "Toko" });

    channels = [...channelKeys.entries()].map(([shop_id, meta]) => {
      const settledRows = allSettlements.filter((s) => s.shop_id === shop_id && s.status === "SETTLED");
      const unsettledRows = allSettlements.filter((s) => s.shop_id === shop_id && s.status === "UNSETTLED");
      const wRows = (withdrawals || []).filter((w) => w.shop_id === shop_id);
      const unsettled = unsettledRows.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const settled_amount = settledRows.reduce((sum, s) => sum + Number(s.net_amount), 0);
      const withdrawn = wRows.filter((w) => w.status === "COMPLETED").reduce((sum, w) => sum + Number(w.amount), 0);
      const pending_withdrawal = wRows.filter((w) => w.status === "PENDING").reduce((sum, w) => sum + Number(w.amount), 0);
      return { shop_id, store_name: meta.store_name, unsettled, settled_amount, withdrawn, pending_withdrawal, saldo_virtual: settled_amount - withdrawn - pending_withdrawal };
    });

    total = channels.reduce(
      (acc, c) => ({
        unsettled: acc.unsettled + c.unsettled,
        settled_amount: acc.settled_amount + c.settled_amount,
        withdrawn: acc.withdrawn + c.withdrawn,
        pending_withdrawal: acc.pending_withdrawal + c.pending_withdrawal,
        saldo_virtual: acc.saldo_virtual + c.saldo_virtual,
      }),
      { unsettled: 0, settled_amount: 0, withdrawn: 0, pending_withdrawal: 0, saldo_virtual: 0 }
    );

    const { data: syncLogsData } = await supabaseServer
      .from("finance_sync_logs")
      .select(`id, run_id, store_id, platform_id, trigger_type, sync_type, status, total_processed, total_settled, finished_at, error_message, created_at, stores (name), platforms (name)`)
      .order("created_at", { ascending: false })
      .limit(100);
    syncLogs = syncLogsData || [];

    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h1 style={{ margin: 0 }}>Pesanan Online</h1>
          <ChannelWizard activeStoreId={storeId} activeStoreName={activeStore?.name || "Toko aktif"} cashAccounts={allAccounts} />
        </div>

        <TabNavigation activeTab={activeTab} />

        <SyncHistoryModal logs={syncLogs} />
        <SaldoCard total={total} channels={channels} />
        <MarketplaceMoneyPanel
          platforms={platformWallets}
          targetNames={Object.fromEntries(allAccounts.map((a) => [a.id, a.name]))}
        />
        <SettledTable settlements={settlements} />
      </div>
    );
  }

  if (activeTab === "cetak-resi") {
    const { data: readyOrders } = await supabaseServer
      .from("orders")
      .select(`
        id, external_order_id, created_at, total_amount, status, shop_id,
        platforms(name),
        order_items(quantity, skus(sku_code, products(name)))
      `)
      .eq("store_id", storeId)
      .eq("status", "AWAITING_SHIPMENT")
      .is("shipping_batch_id", null)
      .order("created_at", { ascending: true });

    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h1 style={{ margin: 0 }}>Pesanan Online</h1>
          <ChannelWizard activeStoreId={storeId} activeStoreName={activeStore?.name || "Toko aktif"} cashAccounts={allAccounts} />
        </div>

        <TabNavigation activeTab={activeTab} />

        <CetakResiPanel orders={readyOrders || []} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h1 style={{ margin: 0 }}>Pesanan Online</h1>
        <ChannelWizard activeStoreId={storeId} activeStoreName={activeStore?.name || "Toko aktif"} cashAccounts={allAccounts} />
      </div>
      <TabNavigation activeTab={activeTab} />
      <div style={{ padding: "40px", textAlign: "center", color: "#888" }}>
        Tab tidak dikenali.
      </div>
    </div>
  );
}
