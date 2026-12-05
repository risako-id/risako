import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase-server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const t = url.searchParams.get("t");
  const base = url.origin;

  if (!t) return NextResponse.redirect(base + "/kiosk");

  const { data: store } = await supabaseServer
    .from("stores")
    .select("id")
    .eq("kiosk_token", t)
    .maybeSingle();

  if (!store) return NextResponse.redirect(base + "/kiosk?err=1");

  const cs = await cookies();
  cs.set("kiosk_store", store.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return NextResponse.redirect(base + "/kiosk");
}
