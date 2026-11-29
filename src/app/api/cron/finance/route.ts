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
  const debugErrors: string[] = [];

  // Ambil Platform
  const { data: platformData, error: platformError } = await supabase
    .from('platforms')
    .select('id')
    .eq('name', 'tiktok')
    .single();

  if (platformError || !platformData) {
    return NextResponse.json({ error: 'Platform TikTok tidak ditemukan', detail: platformError?.message }, { status: 500 });
  }

  // Ambil Tokens
  const { data: tokens, error: tokenError } = await supabase
    .from('tiktok_tokens')
    .select('*')
    .not('store_id', 'is', null)
    .not('shop_cipher', 'is', null);

  if (tokenError || !tokens || tokens.length === 0) {
    return NextResponse.json({ message: 'No active tokens found', detail: tokenError?.message });
  }

  const tokenInfo = tokens.map(t => ({ shop_id: t.shop_id, store_id: t.store_id }));

  // Insert Log Awal
  let logId: string | null = null;
  let logInsertError: any = null;
  try {
    const { data: logData, error: logError } = await supabase
      .from('finance_sync_logs')
      .insert({
        run_id: runId,
        store_id: tokens[0].store_id,
        platform_id: platformData.id,
        trigger_type: 'cron',
        sync_type: 'settlement',
        status: 'running',
        total_processed: 0,
        total_settled: 0,
      })
      .select('id')
      .single();

    if (logError) {
      logInsertError = logError;
      debugErrors.push(`Log insert error: ${logError.message}`);
    } else {
      logId = logData?.id || null;
    }
  } catch (logErr: any) {
    logInsertError = logErr;
    debugErrors.push(`Log insert exception: ${logErr.message}`);
  }

  // Logic Utama
  let totalProcessed = 0;
  let totalSettled = 0;
  let hasError = false;

  for (const token of tokens) {
    try {
      const tokenData = await getValidTikTokToken(
        supabase,
        token.shop_id,
        appKey,
        appSecret
      );

      const now = Math.floor(Date.now() / 1000);
      const sevenDaysAgo = now - (7 * 24 * 60 * 60);

      const path = '/finance/202309/statements';
      const timestamp = Math.floor(Date.now() / 1000).toString();
      
      // PARAMETER YANG BENAR (sesuai API Testing Tool)
      const params: Record<string, string> = {
        app_key: appKey,
        timestamp: timestamp,
        shop_cipher: tokenData.shop_cipher,
        statement_time_ge: sevenDaysAgo.toString(), // ← PERBAIKAN
        statement_time_lt: now.toString(),          // ← PERBAIKAN
        sort_field: 'statement_time',               // ← WAJIB
        page_size: '50',
      };

      const sign = generateTikTokSignature(path, params, appSecret);
      params.sign = sign;

      const url = `https://open-api.tiktokglobalshop.com${path}?${new URLSearchParams(params).toString()}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: { 'x-tts-access-token': tokenData.access_token }
      });

      if (!response.ok) {
        const errText = await response.text();
        debugErrors.push(`Shop ${token.shop_id} API HTTP ${response.status}: ${errText.substring(0, 200)}`);
        hasError = true;
        continue;
      }
      
      const result = await response.json();

      if (result.code !== 0) {
        debugErrors.push(`Shop ${token.shop_id} API code ${result.code}: ${result.message}`);
        hasError = true;
        continue;
      }

      const statements = result.data?.statements || [];

      for (const stmt of statements) {
        const { error: upsertError } = await supabase
          .from('settlements')
          .upsert({
            external_settlement_id: stmt.statement_id,
            store_id: tokenData.store_id,
            platform_id: platformData.id,
            shop_id: token.shop_id,
            gross_amount: parseFloat(stmt.gross_amount || '0'),
            platform_fee: parseFloat(stmt.service_fee_amount || '0'),
            net_amount: parseFloat(stmt.settlement_amount || '0'),
            status: 'SETTLED',
            settled_at: stmt.settle_time ? new Date(stmt.settle_time * 1000).toISOString() : null,
          }, {
            onConflict: 'external_settlement_id'
          });

        if (upsertError) {
          debugErrors.push(`Upsert settlement ${stmt.statement_id}: ${upsertError.message}`);
          hasError = true;
        } else {
          totalSettled++;
        }
      }
      totalProcessed += statements.length;

    } catch (shopErr: any) {
      debugErrors.push(`Shop ${token.shop_id} exception: ${shopErr.message}`);
      hasError = true;
    }
  }

  // Update Log
  let logUpdateError: any = null;
  if (logId) {
    try {
      const { error: updateError } = await supabase
        .from('finance_sync_logs')
        .update({
          status: hasError ? 'partial' : 'success',
          total_processed: totalProcessed,
          total_settled: totalSettled,
          finished_at: new Date().toISOString(),
        })
        .eq('id', logId);

      if (updateError) {
        logUpdateError = updateError;
        debugErrors.push(`Log update error: ${updateError.message}`);
      }
    } catch (updateErr: any) {
      logUpdateError = updateErr;
      debugErrors.push(`Log update exception: ${updateErr.message}`);
    }
  }

  return NextResponse.json({ 
    success: !hasError,
    settled: totalSettled,
    processed: totalProcessed,
    hasError,
    logId,
    tokenInfo,
    debugErrors,
    logInsertError: logInsertError ? { message: logInsertError.message, code: logInsertError.code } : null,
    logUpdateError: logUpdateError ? { message: logUpdateError.message, code: logUpdateError.code } : null,
  });
}
