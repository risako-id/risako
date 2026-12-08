"use client";
import { useState } from "react";

function rp(n: number) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }

export default function SettledTable({ settlements }: { settlements: any[] }) {
  const [sel, setSel] = useState<any | null>(null);

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "—";
    const d = new Date(dateString);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(d);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value;
    return `${getPart("day")}-${getPart("month")}-${getPart("year")} ${getPart("hour")}:${getPart("minute")}`;
  };

  const badge = (status: string) => {
    if (status === "SETTLED") return { bg: "#e8f5e9", color: "#2e7d32", label: "SETTLED" };
    if (status === "UNSETTLED") return { bg: "#fff3e0", color: "#ef6c00", label: "UNSETTLED" };
    return { bg: "#eeeeee", color: "#666", label: status };
  };

  return (
    <div className="card" style={{ padding: 0 }}>
      <table>
        <thead>
          <tr><th>Waktu Settle</th><th>ID Pesanan</th><th>Toko / Channel</th><th>Harga Jual Riil (Net)</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {settlements?.map((s: any) => {
            const b = badge(s.status);
            return (
              <tr key={s.id} style={{ cursor: "pointer" }} onClick={() => setSel(s)}>
                <td>{formatDate(s.settled_at)}</td>
                <td>{s.orders?.external_order_id || s.external_settlement_id}</td>
                <td>{(s.orders?.stores as any)?.name || (s.shop_id ? `TikTok ••••${String(s.shop_id).slice(-4)}` : "-")}</td>
                <td style={{ color: "#2e7d32", fontWeight: "bold" }}>{rp(Number(s.net_amount))}</td>
                <td><span style={{ background: b.bg, color: b.color, padding: "4px 8px", borderRadius: "4px", fontSize: "0.8rem", fontWeight: "bold" }}>{b.label}</span></td>
                <td style={{ color: "#1565c0", fontSize: "0.8rem", fontWeight: "bold" }}>detail ›</td>
              </tr>
            );
          })}
          {settlements.length === 0 && (
            <tr><td colSpan={6} style={{ textAlign: "center", color: "#888", padding: "20px" }}>Belum ada data pesanan terbayar (settle).</td></tr>
          )}
        </tbody>
      </table>

      {sel && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1200, padding: 16 }} onClick={() => setSel(null)}>
          <div style={{ background: "#fff", borderRadius: 12, padding: 24, width: "100%", maxWidth: 420, boxShadow: "0 10px 40px rgba(0,0,0,0.25)", color: "#241f31" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 4px" }}>Harga Jual Riil Pesanan</h3>
            <p style={{ margin: "0 0 14px", color: "#666", fontSize: "0.82rem" }}>{sel.orders?.external_order_id || sel.external_settlement_id} · {formatDate(sel.settled_at)}</p>

            <div style={{ background: "#e8f5e9", border: "1px solid #c8e6c9", borderRadius: 10, padding: "12px 14px", marginBottom: 12 }}>
              <small style={{ display: "block", fontSize: ".68rem", letterSpacing: ".6px", textTransform: "uppercase", color: "#2e7d32", fontWeight: 700 }}>Uang riil masuk (acuan harga jual)</small>
              <strong style={{ fontSize: "1.35rem", color: "#2e7d32" }}>{rp(Number(sel.net_amount))}</strong>
            </div>

            {(Number(sel.gross_amount) > 0 || Number(sel.platform_fee) > 0 || Number(sel.discount_amount) > 0 || Number(sel.other_amount) > 0) && (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                <tbody>
                  <tr><td style={{ padding: "5px 0", color: "#666" }}>Gross (dari platform)</td><td style={{ padding: "5px 0", textAlign: "right" }}>{rp(Number(sel.gross_amount || 0))}</td></tr>
                  {Number(sel.platform_fee) > 0 && <tr><td style={{ padding: "5px 0", color: "#666" }}>Komisi/fee</td><td style={{ padding: "5px 0", textAlign: "right", color: "#c62828" }}>− {rp(Number(sel.platform_fee))}</td></tr>}
                  {Number(sel.discount_amount) > 0 && <tr><td style={{ padding: "5px 0", color: "#666" }}>Voucher/diskon</td><td style={{ padding: "5px 0", textAlign: "right", color: "#c62828" }}>− {rp(Number(sel.discount_amount))}</td></tr>}
                  {Number(sel.other_amount) > 0 && <tr><td style={{ padding: "5px 0", color: "#666" }}>Penyesuaian lain</td><td style={{ padding: "5px 0", textAlign: "right", color: "#c62828" }}>− {rp(Number(sel.other_amount))}</td></tr>}
                </tbody>
              </table>
            )}

            <p style={{ margin: "10px 0 0", fontSize: "0.78rem", color: "#94a3b8" }}>
              Status ledger: <strong style={{ color: sel.ledger_posted ? "#2e7d32" : "#ef6c00" }}>{sel.ledger_posted ? "masuk buku" : "menunggu"}</strong> · Rincian di atas baca-sola dari API, bukan input manual.
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <button onClick={() => setSel(null)} style={{ padding: "9px 16px", border: "none", borderRadius: 8, background: "#e5e1ea", color: "#3a3444", fontWeight: 700, cursor: "pointer" }}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
