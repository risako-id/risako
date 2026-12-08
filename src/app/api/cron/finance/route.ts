import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { runTikTokFinanceSync } from "@/lib/tiktok-finance-sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_FINANCE_SECRET;
  const secret = new URL(request.url).searchParams.get("secret");
  if (!cronSecret || secret !== cronSecret) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) return NextResponse.json({ error: "Missing env variables" }, { status: 500 });

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const summary = await runTikTokFinanceSync(supabase);
  return NextResponse.json(summary);
}
