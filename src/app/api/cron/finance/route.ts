import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getValidTikTokToken } from '@/lib/tiktok';

export const dynamic = 'force-dynamic';

function generateTikTokSignature(
  path: string,
  params: Record<string, string>,
  appSecret: string
): string {
  const sortedKeys = Object.keys(params).sort();
  let signString = appSecret + path;
  for (const key of sortedKeys) {
    signString += key + params[key];
  }
  signString += appSecret;
  return crypto.createHmac('sha256', appSecret).update(signString).digest('hex');
}

export async function GET(request: Request) {
  const appKey = process.env.TIKTOK_APP_KEY;
  const appSecret = process.env.TIKTOK_APP_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cronSecret = process.env.CRON_FINANCE_SECRET;

  // 1. Security Gate
  const { searchParams } = new URL(request.url);
  const secret = searchParams.get('secret');

  if (!cronSecret || secret !== cronSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!appKey || !appSecret || !supabaseUrl || !supabaseServiceKey) {
    return NextResponse.json({ error: 'Missing env variables' }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const runId = crypto.randomUUID();

  try {
    // 2. Ambil Platform ID TikTok
    const { data: platformData } = await supabase
      .from('platforms')
      .select('id')
      .eq('name', 'tiktok')
      .single();

    if (!platformData) throw new Error('Platform TikTok tidak ditemukan');

    // 3. Ambil semua token TikTok yang valid (punya store_id & cipher)
    const { data: tokens, error: tokenError } = await supabase
      .from('tiktok_tokens')
      .select('*')
      .not('store_id', 'is', null)
      .not('shop_cipher', 'is', null);

    if (tokenError || !tokens || tokens.length === 0) {
      return NextResponse.json({ message: 'No active tokens found' });
    }

    let totalProcessed = 0;
    let totalSettled = 0;
    let hasError = false;

    // 4. Loop per Shop
    for (const token of tokens) {
      try {
        const tokenData = await getValidTikTokToken(
          supabase,
          token.shop_id,
          appKey,
          appSecret
        );

        // Hitung rentang waktu 7 hari terakhir (Unix Timestamp)
        const now = Math.floor(Date.now() / 1000);
        const sevenDaysAgo = now - (7 * 24 * 60 * 60);

        const path = '/finance/202309/statements';
        const timestamp = Math.floor(Date.now() / 1000).toString();
        
        const params: Record<string, string> = {
          app_key: appKey,
          timestamp: timestamp,
          shop_cipher: tokenData.shop_cipher,
          create_time_ge: sevenDaysAgo.toString(),
          create_time_le: now.toString(),
          page_size: '50',
        };

        const sign = generateTikTokSignature(path, params, appSecret);
        params.sign = sign;

        const url = `https://open-api.tiktokglobalshop.com${path}?${new URLSearchParams(params).toString()}`;

        const response = await fetch(url, {
          method: 'GET',
          headers: { 'x-tts-access-token': tokenData.access_token }
        });

        if (!response.ok) throw new Error(`API Error: ${response.status}`);
        
        const result = await response.json();
        if (result.code !== 0) throw new Error(result.message);

        const statements = result.data?.statements || [];

        // 5. Upsert ke tabel settlements
        for (const stmt of statements) {
          const { error: upsertError } = await supabase
            .from('settlements')
            .upsert({
              external_settlement_id: stmt.statement_id,
              store_id: tokenData.store_id,
              platform_id: platformData.id,
              shop_id: token.shop_id, // Kolom baru yang kita tambahkan
              gross_amount: parseFloat(stmt.gross_amount || '0'),
              platform_fee: parseFloat(stmt.service_fee_amount || '0'), // Sesuaikan nama field jika beda
              net_amount: parseFloat(stmt.settlement_amount || '0'),
              status: 'SETTLED',
              settled_at: stmt.settle_time ? new Date(stmt.settle_time * 1000).toISOString() : null,
            }, {
              onConflict: 'external_settlement_id'
            });

          if (upsertError) {
            console.error(`Gagal simpan statement ${stmt.statement_id}:`, upsertError.message);
            hasError = true;
          } else {
            totalSettled++;
          }
        }
        totalProcessed += statements.length;

      } catch (err: any) {
        console.error(`Error processing shop ${token.shop_id}:`, err.message);
        hasError = true;
      }
    }

    // 6. Catat Log
    await supabase.from('finance_sync_logs').insert({
      run_id: runId,
      store_id: tokens[0].store_id, // Simplifikasi log
      platform_id: platformData.id,
      trigger_type: 'cron',
      sync_type: 'settlement',
      status: hasError ? 'partial' : 'success',
      total_processed: totalProcessed,
      total_settled: totalSettled,
    });

    return NextResponse.json({ success: true, settled: totalSettled });

  } catch (err: any) {
    console.error('Cron Finance Fatal Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
