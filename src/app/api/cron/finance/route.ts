import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getValidTikTokToken } from '@/lib/tiktok';
// [BARU] Helper penulisan ledger dompet platform (satu writer tunggal)
import { ensurePlatformWallet, postSettlementLedger, postWithdrawalLedger } from '@/lib/finance-posting';

export const dynamic = 'force-dynamic';

function generateTikTokSignature(path: string, params: Record<string, string>, appSecret: string): string {
  const sortedKeys = Object.keys(params).sort();
  let signString = appSecret + path;
  for (const key of sortedKeys) signString += key + params[key];
  signString += appSecret;
  return crypto.createHmac('sha256', appSecret).update(signString).digest('hex');
}

async function callTikTokAPI(path: string, params: Record<string, string>, accessToken: string, appSecret: string): Promise<any> {
  params.timestamp = Math.floor(Date.now() / 1000).toString();
  params.sign = generateTikTokSignature(path, params, appSecret);
  const url = `https://open-api.tiktokglobalshop.com${path}?${new URLSearchParams(params).toString()}`;
  const res = await fetch(url, { method: 'GET', headers: { 'x-tts-access-token': accessToken } });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).substring(0, 200)}`);
  const result = await res.json();
  if (result.code !== 0) throw new Error(`code ${result.code}: ${result.message}`);
  return result.data;
}

async function fetchAllPages(path: string, baseParams: Record<string, string>, accessToken: string, appSecret: string, listKey: string, pageSize: string, maxPages = 20): Promise<any[]> {
  const all: any[] = [];
  let pageToken = '';
  for (let i = 0; i < maxPages; i++) {
    const params: Record<string, string> = { ...baseParams, page_size: pageSize };
    if (pageToken) params.page_token = pageToken;
    const data = await callTikTokAPI(path, params, accessToken, appSecret);
    all.push(...(data?.[listKey] || []));
    pageToken = data?.next_page_token || '';
    if (!pageToken) break;
  }
  return all;
}

export async function GET(request: Request) {
  const appKey = process.env.TIKTOK_APP_KEY;
  const appSecret = process.env.TIKTOK_APP_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cronSecret = process.env.CRON_FINANCE_SECRET;

  const secret = new URL(request.url).searchParams.get('secret');
  if (!cronSecret || secret !== cronSecret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!appKey || !appSecret || !supabaseUrl || !supabaseServiceKey) return NextResponse.json({ error: 'Missing env variables' }, { status: 500 });

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const runId = crypto.randomUUID();

  const { data: platformData } = await supabase.from('platforms').select('id').eq('name', 'tiktok').single();
  if (!platformData) return NextResponse.json({ error: 'Platform TikTok tidak ditemukan' }, { status: 500 });

  const { data: tokens } = await supabase.from('tiktok_tokens').select('*').not('store_id', 'is', null).not('shop_cipher', 'is', null);
  if (!tokens || tokens.length === 0) return NextResponse.json({ message: 'No active tokens found' });

  // Rentang dinamis: sejak sync sukses terakhir (buffer 24 jam), fallback 30 hari
  const now = Math.floor(Date.now() / 1000);
  const { data: lastLog } = await supabase.from('finance_sync_logs').select('created_at').in('status', ['success', 'partial']).order('created_at', { ascending: false }).limit(1);
  let since = now - 30 * 24 * 3600;
  if (lastLog && lastLog[0]?.created_at) {
    const t = Math.floor(new Date(lastLog[0].created_at).getTime() / 1000) - 24 * 3600;
    since = Math.max(t, now - 90 * 24 * 3600);
  }

  // Pre-fetch Orders ke Map (hindari N+1)
  const { data: allOrders } = await supabase.from('orders').select('id, external_order_id').gte('created_at', new Date(since * 1000).toISOString());
  const orderMap = new Map(allOrders?.map(o => [o.external_order_id, o.id]) || []);

  let grandProcessed = 0, grandSettled = 0, grandUnsettled = 0, grandWithdrawals = 0, hasError = false;
  let samplePayment: any = null;
  const logIds: string[] = [];

  for (const token of tokens) {
    const { data: logData } = await supabase.from('finance_sync_logs').insert({
      run_id: runId, store_id: token.store_id, platform_id: platformData.id,
      trigger_type: 'cron', sync_type: 'settlement', status: 'running',
    }).select('id').single();
    const logId = logData?.id || null;
    if (logId) logIds.push(logId);

    let processed = 0, hasShopError = false;
    const settledOrderIds = new Set<string>();
    const unsettledOrderIds = new Set<string>();
    let shopErrorMsg: string | null = null;

    try {
      const tokenData = await getValidTikTokToken(supabase, token.shop_id, appKey, appSecret);
      if (!tokenData?.access_token || !tokenData?.shop_cipher) throw new Error('Token tidak valid');

      const base = { app_key: appKey, shop_cipher: tokenData.shop_cipher };

      // ============================================================
      // BAGIAN 1: SETTLED (Statements + Transactions)
      // ============================================================
      const statements = await fetchAllPages(
        '/finance/202309/statements',
        { ...base, sort_field: 'statement_time', statement_time_ge: since.toString(), statement_time_lt: now.toString() },
        tokenData.access_token, appSecret, 'statements', '50'
      );

      for (const stmt of statements) {
        try {
          const txs = await fetchAllPages(
            `/finance/202309/statements/${stmt.statement_id}/transactions`,
            { ...base },
            tokenData.access_token, appSecret, 'statement_transactions', '100'
          );

          const orderTxMap = new Map<string, { gross: number, fee: number, net: number, settle_time: number }>();
          for (const tx of txs) {
            if (!tx.order_id) continue;
            const existing = orderTxMap.get(tx.order_id) || { gross: 0, fee: 0, net: 0, settle_time: stmt.settle_time };
            existing.gross += parseFloat(tx.gross_amount ?? '0');
            existing.fee += parseFloat(tx.service_fee_amount ?? '0');
            existing.net += parseFloat(tx.settlement_amount ?? '0');
            orderTxMap.set(tx.order_id, existing);
          }

          for (const [extOrderId, sums] of orderTxMap.entries()) {
            const internalOrderId = orderMap.get(extOrderId) || null;

            // [BARU] .select() supaya kita tahu apakah baris ini baru / belum masuk ledger
            const { data: upRow, error: upsertError } = await supabase.from('settlements').upsert({
              external_settlement_id: `${stmt.statement_id}-${extOrderId}`,
              order_id: internalOrderId,
              store_id: token.store_id,
              platform_id: platformData.id,
              shop_id: token.shop_id,
              gross_amount: sums.gross,
              platform_fee: sums.fee,
              net_amount: sums.net,
              status: 'SETTLED',
              settled_at: sums.settle_time ? new Date(sums.settle_time * 1000).toISOString() : null,
            }, { onConflict: 'external_settlement_id' }).select('id, ledger_posted, net_amount').maybeSingle();

            if (upsertError) { hasShopError = true; console.error(`Upsert ${extOrderId}:`, upsertError.message); }
            else {
              settledOrderIds.add(extOrderId);
              // FIX: Hapus baris estimasi UNSETTLED milik order ini (sudah naik kelas jadi SETTLED)
              await supabase.from('settlements').delete().eq('external_settlement_id', `unsettled-${extOrderId}`);

              // [BARU] Tulis ledger sekali saja: saldo platform + pendapatan net
              if (upRow && !upRow.ledger_posted) {
                try {
                  const wallet = await ensurePlatformWallet(supabase, token.store_id, 'tiktok', token.shop_id);
                  await postSettlementLedger(supabase, {
                    storeId: token.store_id,
                    settlementId: upRow.id,
                    walletId: wallet.id,
                    net: Number(upRow.net_amount),
                    description: `Settlement TikTok ${extOrderId} (net)`,
                  });
                } catch (ledErr: any) {
                  hasShopError = true;
                  console.error(`Ledger settlement ${extOrderId}:`, ledErr.message);
                }
              }
            }
            processed++;
          }
        } catch (stmtErr: any) { hasShopError = true; console.error(`Statement ${stmt.statement_id}:`, stmtErr.message); }
      }

      // ============================================================
      // BAGIAN 2: UNSETTLED (Get Unsettled Transactions)
      // ============================================================
      try {
        const unsettledTxs = await fetchAllPages(
          '/finance/202507/orders/unsettled',
          {
            ...base,
            sort_field: 'order_create_time',
            sort_order: 'DESC',
            search_time_ge: since.toString(),
            search_time_lt: now.toString(),
          },
          tokenData.access_token, appSecret, 'transactions', '100'
        );

        for (const tx of unsettledTxs) {
          if (!tx.order_id) continue;

          const internalOrderId = orderMap.get(tx.order_id) || null;
          if (internalOrderId) {
            const { data: alreadySettled } = await supabase
              .from('settlements')
              .select('id')
              .eq('order_id', internalOrderId)
              .eq('status', 'SETTLED')
              .limit(1);
            if (alreadySettled && alreadySettled.length > 0) continue;
          }

          const estimatedNet = parseFloat(
            tx.estimated_settlement_amount ??
            tx.estimated_net_amount ??
            tx.settlement_amount ??
            '0'
          );

          const { error: upsertError } = await supabase.from('settlements').upsert({
            external_settlement_id: `unsettled-${tx.order_id}`,
            order_id: internalOrderId,
            store_id: token.store_id,
            platform_id: platformData.id,
            shop_id: token.shop_id,
            gross_amount: estimatedNet,
            platform_fee: 0,
            net_amount: estimatedNet,
            status: 'UNSETTLED',
            settled_at: null,
          }, { onConflict: 'external_settlement_id' });

          if (upsertError) { hasShopError = true; console.error(`Upsert unsettled ${tx.order_id}:`, upsertError.message); }
          else { unsettledOrderIds.add(tx.order_id); processed++; }
        }
      } catch (unsettledErr: any) {
        hasShopError = true;
        console.error(`Unsettled fetch error:`, unsettledErr.message);
        if (!shopErrorMsg) shopErrorMsg = unsettledErr.message;
      }

      // ============================================================
      // BAGIAN 3: WITHDRAWALS (Get Payments)
      // ============================================================
      try {
        const payments = await fetchAllPages(
          '/finance/202605/payments',
          {
            ...base,
            sort_field: 'create_time',
            sort_order: 'DESC',
            create_time_ge: since.toString(),
            create_time_lt: now.toString(),
          },
          tokenData.access_token, appSecret, 'payments', '50'
        );

        for (const p of payments) {
          if (!samplePayment) samplePayment = p; // sampel untuk kunci nama field nanti

          const extId = p.payment_id ?? p.id;
          if (!extId) continue;

          const rawStatus = String(p.status ?? '').toUpperCase();
          let status: string | null = null;
          if (rawStatus === 'SUCCESS' || rawStatus === 'COMPLETED' || rawStatus === 'SETTLED') status = 'COMPLETED';
          else if (rawStatus === 'PROCESSING' || rawStatus === 'PENDING' || rawStatus === 'IN_PROCESS') status = 'PENDING';
          if (!status) {
            console.error(`Payment ${extId} status tidak dikenal: ${p.status}`);
            continue;
          }

          const amount = parseFloat(p.amount ?? p.payment_amount ?? p.withdraw_amount ?? '0');
          const createdAt = p.create_time ? new Date(Number(p.create_time) * 1000).toISOString() : new Date().toISOString();

          // [BARU] .select() supaya kita tahu status akhir & apakah sudah masuk ledger
          const { data: wdRow, error: wdError } = await supabase.from('withdrawals').upsert({
            external_withdrawal_id: String(extId),
            store_id: token.store_id,
            shop_id: token.shop_id,
            amount,
            status,
            created_at: createdAt,
          }, { onConflict: 'external_withdrawal_id' }).select('id, ledger_posted, status, amount').maybeSingle();

          if (wdError) { hasShopError = true; console.error(`Upsert payment ${extId}:`, wdError.message); }
          else {
            grandWithdrawals++; processed++;

            // [BARU] Saat COMPLETED (termasuk transisi PENDING→COMPLETED), pindahkan saldo platform → dompet tujuan
            if (wdRow && wdRow.status === 'COMPLETED' && !wdRow.ledger_posted) {
              try {
                const wallet = await ensurePlatformWallet(supabase, token.store_id, 'tiktok', token.shop_id);
                if (wallet.withdraw_target_id) {
                  await postWithdrawalLedger(supabase, {
                    storeId: token.store_id,
                    withdrawalId: wdRow.id,
                    walletId: wallet.id,
                    targetId: wallet.withdraw_target_id,
                    amount: Number(wdRow.amount),
                    description: `Withdraw TikTok ••••${String(token.shop_id).slice(-4)} ke dompet tujuan`,
                  });
                } else {
                  console.error(`Withdrawal ${extId} menunggu pasangan dompet tujuan di /keuangan.`);
                }
              } catch (ledErr: any) {
                hasShopError = true;
                console.error(`Ledger withdrawal ${extId}:`, ledErr.message);
              }
            }
          }
        }
      } catch (payErr: any) {
        hasShopError = true;
        console.error(`Payments fetch error:`, payErr.message);
        if (!shopErrorMsg) shopErrorMsg = payErr.message;
      }

    } catch (shopErr: any) {
      hasShopError = true;
      shopErrorMsg = shopErr.message;
      console.error(`Shop ${token.shop_id}:`, shopErr.message);
    }

    if (logId) {
      await supabase.from('finance_sync_logs').update({
        status: hasShopError ? 'partial' : 'success',
        total_processed: processed,
        total_settled: settledOrderIds.size,
        finished_at: new Date().toISOString(),
        error_message: shopErrorMsg,
      }).eq('id', logId);
    }

    grandProcessed += processed;
    grandSettled += settledOrderIds.size;
    grandUnsettled += unsettledOrderIds.size;
    if (hasShopError) hasError = true;
  }

  return NextResponse.json({
    success: !hasError,
    processed: grandProcessed,
    settled: grandSettled,
    unsettled: grandUnsettled,
    withdrawals: grandWithdrawals,
    hasError,
    logIds,
    since,
    samplePayment,
  });
}
