import { supabaseServer } from "@/lib/supabase-server";

// Dompet platform & transit = saldo marketplace "numpang lewat".
// Tidak pernah boleh dipakai sebagai sumber pembayaran apapun.
export const NON_SPENDABLE_KINDS = ["platform", "transit"];

export function isSpendable(a: {
  kind?: string | null;
  is_active?: boolean | null;
}): boolean {
  return !NON_SPENDABLE_KINDS.includes(a.kind || "") && (a.is_active ?? true);
}

export async function getSpendableAccounts(storeId: string) {
  const { data, error } = await supabaseServer
    .from("cash_accounts")
    .select("*")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error(error.message);
  return (data || []).filter(isSpendable);
}

export function assertSpendable(
  a: { kind?: string | null; is_active?: boolean | null; name?: string },
  label = "Sumber dana"
) {
  if (!isSpendable(a)) {
    throw new Error(
      `${label} "${a.name || ""}" adalah dompet platform/transit (saldo marketplace). ` +
      `Pilih kas/bank atau dompet utang/kredit.`
    );
  }
}
