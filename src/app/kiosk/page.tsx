import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase-server";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function KioskHome() {
  const cs = await cookies();
  const storeId = cs.get("kiosk_store")?.value;

  let store: any = null;
  if (storeId) {
    const { data } = await supabaseServer.from("stores").select("id, name").eq("id", storeId).maybeSingle();
    store = data;
  }

  if (!store) {
    return (
      <div style={{ maxWidth: 560, margin: "40px auto", padding: "0 16px", textAlign: "center" }}>
        <h1>Kiosk Belum Diaktivasi</h1>
        <p style={{ color: "#666" }}>
          Perangkat ini belum terikat ke toko. Owner: buka sekali link aktivasi berikut di perangkat ini
          (ganti <code>TOKEN</code> dengan kiosk_token toko):
        </p>
        <code style={{ display: "block", background: "#eee", padding: 12, borderRadius: 6, wordBreak: "break-all" }}>
          {`https://<domain-kamu>/kiosk/activate?t=TOKEN`}
        </code>
      </div>
    );
  }

  const tile = (href: string | null, emoji: string, label: string, sub: string) =>
    href ? (
      <Link href={href} style={{ textDecoration: "none", color: "inherit", flex: 1, minWidth: 150 }}>
        <div className="card" style={{ padding: 24, textAlign: "center", cursor: "pointer" }}>
          <div style={{ fontSize: "3rem" }}>{emoji}</div>
          <div style={{ fontWeight: "bold", fontSize: "1.1rem", marginTop: 8 }}>{label}</div>
          <div style={{ color: "#666", fontSize: "0.8rem" }}>{sub}</div>
        </div>
      </Link>
    ) : (
      <div style={{ flex: 1, minWidth: 150, opacity: 0.45 }}>
        <div className="card" style={{ padding: 24, textAlign: "center" }}>
          <div style={{ fontSize: "3rem" }}>{emoji}</div>
          <div style={{ fontWeight: "bold", fontSize: "1.1rem", marginTop: 8 }}>{label}</div>
          <div style={{ color: "#666", fontSize: "0.8rem" }}>{sub}</div>
        </div>
      </div>
    );

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px" }}>
      <h1 style={{ textAlign: "center" }}>Kiosk — {store.name}</h1>
      <p style={{ textAlign: "center", color: "#666" }}>Pilih menu. Identitas diverifikasi lewat wajah.</p>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 24 }}>
        {tile("/kiosk/absen", "🕐", "Absen", "Wajah saja")}
        {tile("/kiosk/produksi", "🍳", "Produksi", "Lapor & stok bahan")}
        {tile(null, "📦", "Packing", "Segera (Fase C)")}
      </div>
    </div>
  );
}
