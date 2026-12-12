import { supabaseServer } from "@/lib/supabase-server";
import { getValidTikTokToken, tiktokApiBase } from "@/lib/tiktok";
import { setPackingWorkers } from "./packing-workers";
import crypto from "crypto";

function sign(path: string, params: Record<string, string>, secret: string) {
  const keys = Object.keys(params).sort();
  let s = secret + path;
  for (const k of keys) s += k + params[k];
  s += secret;
  return crypto.createHmac("sha256", secret).update(s).digest("hex");
}

async function fetchPackage(shopId: string, orderId: string) {
  const appKey = process.env.TIKTOK_APP_KEY!;
  const appSecret = process.env.TIKTOK_APP_SECRET!;
  const t = await getValidTikTokToken(supabaseServer, shopId, appKey, appSecret);
  const ts = Math.floor(Date.now() / 1000).toString();

  const build = (path: string, extra: Record<string, string> = {}) => {
    const p: Record<string, string> = { app_key: appKey, timestamp: ts, shop_cipher: t.shop_cipher, ...extra };
    p.sign = sign(path, p, appSecret);
    return `${tiktokApiBase()}${path}?${new URLSearchParams(p).toString()}`;
  };
  const hdr = { "x-tts-access-token": t.access_token };
  const pick = (pk: any) => pk?.package_id ?? pk?.id ?? null;

  // 1) Endpoint khusus package
  try {
    const p1 = `/order/202309/orders/${orderId}/packages`;
    const r1 = await fetch(build(p1), { headers: hdr });
    const j1 = await r1.json();
    const pk = j1?.data?.packages?.[0];
    const id = pick(pk);
    if (id) return { packageId: id, tracking: pk?.tracking_number ?? null, token: t, debug: null };
  } catch {}

  // 2) Fallback: detail order
  try {
    const p2 = "/order/202507/orders";
    const r2 = await fetch(build(p2, { ids: orderId }), { headers: hdr });
    const j2 = await r2.json();
    const o = j2?.data?.orders?.[0];
    const pk2 = o?.packages?.[0];
    const id2 = pick(pk2);
    if (id2) return { packageId: id2, tracking: pk2?.tracking_number ?? null, token: t, debug: null };
    // DUMP isi mentah packages supaya kelihatan strukturnya
    return {
      packageId: null,
      tracking: null,
      token: t,
      debug: "packages=" + JSON.stringify(o?.packages ?? null).substring(0, 200),
    };
  } catch (e: any) {
    return { packageId: null, tracking: null, token: t, debug: "ERR:" + String(e.message).substring(0, 60) };
  }
}

async function tryShip(shopId: string, orderId: string) {
  const appKey = process.env.TIKTOK_APP_KEY!;
  const appSecret = process.env.TIKTOK_APP_SECRET!;
  try {
    const { packageId, tracking, token, debug } = await fetchPackage(shopId, orderId);
    if (!packageId) {
      return { orderId, ok: false, code: "NO_PACKAGE_ID", message: `package_id tidak ditemukan. ${debug}` };
    }
    const path = `/order/202309/orders/${orderId}/packages/${packageId}/ship`;
    const ts = Math.floor(Date.now() / 1000).toString();
    const p: Record<string, string> = { app_key: appKey, timestamp: ts, shop_cipher: token.shop_cipher };
    p.sign = sign(path, p, appSecret);
    const url = `${tiktokApiBase()}${path}?${new URLSearchParams(p).toString()}`;
    const body: any = {};
    if (tracking) body.tracking_number = tracking;
    const r = await fetch(url, {
      method: "POST",
      headers: { "x-tts-access-token": token.access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    return { orderId, ok: j?.code === 0, code: j?.code, message: j?.message };
  } catch (e: any) {
    return { orderId, ok: false, code: "EXCEPTION", message: String(e.message).substring(0, 120) };
  }
}

export async function createShippingBatch(
  storeId: string, orderIds: string[], actorId: string | null, workerIds: string[]
) {
  if (orderIds.length === 0) throw new Error("Pilih minimal 1 order.");

  let rate = 700;
  if (workerIds.length > 0) {
    const { data: emp } = await supabaseServer
      .from("employees").select("divisions(commission_rate)").eq("id", workerIds[0]).single();
    if (emp && (emp as any)?.divisions?.commission_rate)
      rate = Number((emp as any).divisions.commission_rate);
  }

  const totalOrders = orderIds.length;
  const totalFee = totalOrders * rate;

  const { data: batch, error: errBatch } = await supabaseServer
    .from("shipping_batches")
    .insert({ store_id: storeId, created_by: actorId, total_orders: totalOrders, total_fee: totalFee, status: "printed" })
    .select("id").single();
  if (errBatch) throw new Error(errBatch.message);

  // Metadata internal saja. STATUS TIDAK DISENTUH (murni webhook).
  const { error: errOrders } = await supabaseServer
    .from("orders")
    .update({ shipping_batch_id: batch.id, label_printed_at: new Date().toISOString() })
    .in("id", orderIds);
  if (errOrders) throw new Error(errOrders.message);

  await setPackingWorkers(storeId, batch.id, workerIds);

  const { data: shopRows } = await supabaseServer
    .from("orders").select("external_order_id, shop_id").in("id", orderIds);
  const syncResults: any[] = [];
  for (const row of shopRows || []) {
    if (row.shop_id) syncResults.push(await tryShip(row.shop_id, row.external_order_id));
  }
  await supabaseServer.from("shipping_batches")
    .update({ tiktok_sync_results: syncResults }).eq("id", batch.id);

  return { batchId: batch.id, totalOrders, totalFee, workerCount: workerIds.length, rate, syncResults };
}
