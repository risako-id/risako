"use server";

import { supabaseServer } from "@/lib/supabase-server";
import { getActiveStoreId } from "@/lib/auth/role";

export type RiwayatKind = "produk" | "bahan" | "kemasan";

export type RiwayatRow = {
  id: string;
  type: string;
  qty: number;
  note: string | null;
  at: string;
  actor: string | null;
  orderRef: string | null;
};

export async function ambilRiwayatStok(
  kind: RiwayatKind,
  id: string
): Promise<{ rows?: RiwayatRow[]; error?: string }> {
  try {
    const storeId = await getActiveStoreId();

    if (kind === "produk") {
      const { data: own } = await supabaseServer
        .from("skus").select("id").eq("id", id).eq("store_id", storeId).maybeSingle();
      if (!own) return { error: "Produk tidak ditemukan di toko aktif." };

      const base = "id, movement_type, qty_change, note, created_at, actor_name";
      let data: any[] | null = null;
      let error: any = null;

      ({ data, error } = await supabaseServer
        .from("stock_movements")
        .select(`${base}, order_items ( orders ( external_order_id ) )`)
        .eq("sku_id", id).order("created_at", { ascending: false }).limit(200));

      if (error) {
        ({ data, error } = await supabaseServer
          .from("stock_movements").select(base)
          .eq("sku_id", id).order("created_at", { ascending: false }).limit(200));
      }
      if (error) return { error: error.message };

      return {
        rows: (data || []).map((m: any) => ({
          id: m.id, type: String(m.movement_type), qty: Number(m.qty_change),
          note: m.note, at: m.created_at, actor: m.actor_name ?? null,
          orderRef: m.order_items?.orders?.external_order_id ?? null,
        })),
      };
    }

    if (kind === "bahan") {
      const { data: own } = await supabaseServer
        .from("raw_materials").select("id").eq("id", id).eq("store_id", storeId).maybeSingle();
      if (!own) return { error: "Bahan tidak ditemukan di toko aktif." };

      const { data, error } = await supabaseServer
        .from("raw_material_movements")
        .select("id, movement_type, qty_change, note, created_at, actor_name")
        .eq("raw_material_id", id).order("created_at", { ascending: false }).limit(200);
      if (error) return { error: error.message };

      return {
        rows: (data || []).map((m: any) => ({
          id: m.id, type: String(m.movement_type), qty: Number(m.qty_change),
          note: m.note, at: m.created_at, actor: m.actor_name ?? null, orderRef: null,
        })),
      };
    }

    // kemasan
    const { data: own } = await supabaseServer
      .from("packaging_materials").select("id").eq("id", id).eq("store_id", storeId).maybeSingle();
    if (!own) return { error: "Kemasan tidak ditemukan di toko aktif." };

    const base = "id, movement_type, qty_change, note, created_at, actor_name";
    let data: any[] | null = null;
    let error: any = null;

    ({ data, error } = await supabaseServer
      .from("packaging_movements")
      .select(`${base}, orders ( external_order_id )`)
      .eq("packaging_material_id", id).order("created_at", { ascending: false }).limit(200));

    if (error) {
      ({ data, error } = await supabaseServer
        .from("packaging_movements").select(base)
        .eq("packaging_material_id", id).order("created_at", { ascending: false }).limit(200));
    }
    if (error) return { error: error.message };

    return {
      rows: (data || []).map((m: any) => ({
        id: m.id, type: String(m.movement_type), qty: Number(m.qty_change),
        note: m.note, at: m.created_at, actor: m.actor_name ?? null,
        orderRef: m.orders?.external_order_id ?? null,
      })),
    };
  } catch (e: any) {
    return { error: e?.message || "Gagal memuat riwayat." };
  }
}
