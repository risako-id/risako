import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getValidTikTokToken } from '@/lib/tiktok';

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

  // FIX #3: Rentang dinamis
  const now = Math.floor(Date.now() / 1000);
  const { data: lastLog } = await supabase.from('finance_sync_logs').select('started_at').in('status', ['success', 'partial']).order('started_at', { ascending: false }).limit(1);
  let since = now - 30 * 24 * 3600;
  if (lastLog && lastLog[0]?.started_at) {
    const t = Math.floor(new Date(lastLog[0].started_at).getTime() / 1000) - 24 * 3600;
    since = Math.max(t, now - 90 * 24 * 3600);
  }

  // FIX N+1: Pre-fetch Orders ke dalam Map (Hanya 1x Query)
  const { data: allOrders } = await supabase.from('orders').select('id, external_order_id').gte('created_at', new Date(since * 1000).toISOString());
  const orderMap = new Map(allOrders?.map(o => [o.external_order_id, o.id]));

  let grandProcessed = 0, grandSettled = 0, hasError = false;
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
    let shopErrorMsg: string | null = null;

    try {
      const tokenData = await getValidTikTokToken(supabase, token.shop_id, appKey, appSecret);
      if (!tokenData?.access_token || !tokenData?.shop_cipher) throw new Error('Token tidak valid');

      const base = { app_key: appKey, shop_cipher: tokenData.shop_cipher, sort_field: 'statement_time' };
      const statements = await fetchAllPages('/finance/202309/statements', { ...base, statement_time_ge: since.toString(), statement_time_lt: now.toString() }, tokenData.access_token, appSecret, 'statements', '50');

      for (const stmt of statements) {
        try {
          const txs = await fetchAllPages(`/finance/202309/statements/${stmt.statement_id}/transactions`, { ...base }, tokenData.access_token, appSecret, 'statement_transactions', '100');

          // FIX BUG KRITIS: Grouping transaksi per order_id agar tidak saling menimpa
          const orderTxMap = new Map<string, { gross: number, fee: number, net: number, settle_time: number }>();
          
          for (const tx of txs) {
            if (!tx.order_id) continue;
            const existing = orderTxMap.get(tx.order_id) || { gross: 0, fee: 0, net: 0, settle_time: stmt.settle_time };
            existing.gross += parseFloat(tx.gross_amount ?? '0');
            existing.fee += parseFloat(tx.service_fee_amount ?? '0');
            existing.net += parseFloat(tx.settlement_amount ?? '0');
            orderTxMap.set(tx.order_id, existing);
          }

          // Simpan hasil grouping ke database
          for (const [extOrderId, sums] of orderTxMap.entries()) {
            const internalOrderId = orderMap.get(extOrderId) || null;

            const { error: upsertError } = await supabase.from('settlements').upsert({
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
            }, { onConflict: 'external_settlement_id' });

            if (upsertError) { hasShopError = true; console.error(`Upsert ${extOrderId}:`, upsertError.message); }
            else settledOrderIds.add(extOrderId);
            processed++;
          }
        } catch (stmtErr: any) { hasShopError = true; console.error(`Statement ${stmt.statement_id}:`, stmtErr.message); }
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
    if (hasShopError) hasError = true;
  }

  return NextResponse.json({ success: !hasError, processed: grandProcessed, settled: grandSettled, hasError, logIds, since });
}
