"use client";

import { useMemo, useState } from "react";
import { ambilRiwayatStok, type RiwayatKind, type RiwayatRow } from "@/lib/actions/riwayat";
import { InvModal, InvEmpty, type Accent } from "./InventoryUI";

const TYPE_META: Record<string, { label: string; icon: string }> = {
  in: { label: "Stok Masuk", icon: "📥" },
  out: { label: "Stok Keluar", icon: "📤" },
  sale: { label: "Penjualan", icon: "🛒" },
  used: { label: "Terpakai", icon: "📦" },
  adjustment: { label: "Koreksi Fisik", icon: "⚙️" },
  production: { label: "Produksi", icon: "🏭" },
  purchase: { label: "Pembelian", icon: "🧾" },
  return: { label: "Retur", icon: "↩️" },
  waste: { label: "Susut / Rusak", icon: "🗑️" },
};

function meta(type: string) {
  return TYPE_META[type] || { label: type.replace(/_/g, " "), icon: "📋" };
}

function fmtTime(iso: string) {
  const p = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value;
  return `${g("day")} ${g("month")} ${g("year")} ${g("hour")}:${g("minute")}`;
}

function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Baru saja";
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  return `${Math.floor(d / 30)} bln lalu`;
}

function dateKey(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(iso));
}

// Persingkat UUID jadi 8 karakter pertama
function shortId(id: string | null | undefined) {
  if (!id) return null;
  return id.length > 8 ? id.slice(0, 8) : id;
}

// Parse note untuk extract info terstruktur
function parseNote(note: string | null) {
  if (!note) return { main: "", workers: null, validator: null, orderId: null };
  
  // Pattern: "Hasil Produksi divalidasi: 10 pcs (order abc-123...) | Pekerja: A, B | Validator: C"
  const orderMatch = note.match(/\(order\s+([a-f0-9-]+)/i);
  const workerMatch = note.match(/\|?\s*Pekerja\s*:\s*([^-|]+?)(?:\s*\||$)/i);
  const validatorMatch = note.match(/\|?\s*Validator\s*:\s*([^-|]+?)(?:\s*\||$)/i);
  
  // Ambil teks sebelum pipe pertama atau sebelum "(order"
  let main = note;
  const pipeIdx = note.indexOf("|");
  if (pipeIdx > 0) main = note.slice(0, pipeIdx).trim();
  const orderIdx = main.indexOf("(order");
  if (orderIdx > 0) main = main.slice(0, orderIdx).trim();
  
  return {
    main,
    workers: workerMatch?.[1]?.trim() || null,
    validator: validatorMatch?.[1]?.trim() || null,
    orderId: orderMatch?.[1] || null,
  };
}

export default function RiwayatStokModal({ kind, id, name, unit, accent }: {
  kind: RiwayatKind; id: string; name: string; unit: string; accent: Accent;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<RiwayatRow[]>([]);
  const [error, setError] = useState("");
  const [group, setGroup] = useState<"all" | "in" | "out" | "adj">("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(30);

  async function load() {
    setLoading(true); setError("");
    const res = await ambilRiwayatStok(kind, id);
    setLoading(false);
    if (res.error) { setError(res.error); return; }
    setRows(res.rows || []);
  }

  function openModal() {
    setOpen(true); setGroup("all"); setQ(""); setFrom(""); setTo(""); setLimit(30);
    load();
  }

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (group === "adj" && r.type !== "adjustment") return false;
      if (group === "in" && !(r.qty > 0 && r.type !== "adjustment")) return false;
      if (group === "out" && !(r.qty < 0 && r.type !== "adjustment")) return false;
      if (from && dateKey(r.at) < from) return false;
      if (to && dateKey(r.at) > to) return false;
      if (q.trim()) {
        const s = q.trim().toLowerCase();
        const hay = `${r.note || ""} ${r.orderRef || ""} ${r.actor || ""} ${meta(r.type).label}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  }, [rows, group, q, from, to]);

  const totalIn = rows.filter((r) => r.qty > 0).reduce((s, r) => s + r.qty, 0);
  const totalOut = rows.filter((r) => r.qty < 0).reduce((s, r) => s + Math.abs(r.qty), 0);
  const visible = filtered.slice(0, limit);

  const pill = (key: typeof group, label: string) => (
    <button type="button" className="inv-btn"
      style={group === key
        ? { background: accent.acc, color: "#fff" }
        : { background: "#f3f0f7", color: "#5a5468" }}
      onClick={() => { setGroup(key); setLimit(30); }}>
      {label}
    </button>
  );

  return (
    <>
      <button type="button" className="inv-btn hist" onClick={openModal}>📜 Riwayat</button>

      <InvModal open={open} onClose={() => setOpen(false)} title="Riwayat Stok"
        subtitle={`${name} • satuan ${unit}`} maxWidth={620}>

        {/* Ringkasan */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <span className="inv-badge ok">📥 Masuk +{totalIn.toLocaleString("id-ID")}</span>
          <span className="inv-badge bad">📤 Keluar −{totalOut.toLocaleString("id-ID")}</span>
          <span className="inv-badge">{rows.length} mutasi</span>
        </div>

        {/* Filter */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          {pill("all", "Semua")}{pill("in", "Masuk")}{pill("out", "Keluar")}{pill("adj", "Koreksi")}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari catatan / order / user…"
            style={{ flex: 1, minWidth: 150, padding: "8px 10px", border: "1px solid #d8d5e0", borderRadius: 6, fontSize: ".85rem", outline: "none" }} />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal"
            style={{ padding: "8px 10px", border: "1px solid #d8d5e0", borderRadius: 6, fontSize: ".85rem" }} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal"
            style={{ padding: "8px 10px", border: "1px solid #d8d5e0", borderRadius: 6, fontSize: ".85rem" }} />
        </div>

        {/* Isi */}
        {loading ? (
          <InvEmpty icon="⏳" text="Memuat riwayat…" />
        ) : error ? (
          <div className="inv-err">{error}</div>
        ) : visible.length === 0 ? (
          <InvEmpty icon="📭" text="Tidak ada riwayat yang cocok" sub={rows.length === 0 ? "Belum ada pergerakan stok untuk item ini." : "Coba ubah filter di atas."} />
        ) : (
          <div>
            {visible.map((r) => {
              const m = meta(r.type);
              const isAdj = r.type === "adjustment";
              const positive = r.qty > 0;
              const icBg = isAdj ? "#fff3e0" : positive ? "#e8f5e9" : "#ffebee";
              const qtyColor = isAdj ? "#ef6c00" : positive ? "#2e7d32" : "#c62828";
              const parsed = parseNote(r.note);
              const actor = r.actor || "Sistem";

              return (
                <div key={r.id} className="inv-tl">
                  <div className="inv-tl-ic" style={{ background: icBg }}>{m.icon}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Header: tipe + qty */}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 4 }}>
                      <span className="inv-chip" style={isAdj ? { background: "#fff3e0", color: "#ef6c00" } : undefined}>{m.label}</span>
                      <strong style={{ color: qtyColor, fontSize: "1rem" }}>
                        {positive ? "+" : ""}{r.qty.toLocaleString("id-ID")} {unit}
                      </strong>
                    </div>

                    {/* Deskripsi utama */}
                    {parsed.main && (
                      <p style={{ margin: "4px 0 0", fontSize: ".85rem", color: "#241f31", lineHeight: 1.45, fontWeight: 500 }}>
                        {parsed.main}
                        {parsed.orderId && (
                          <span style={{ color: "#6b6478", fontWeight: 400 }}>
                            {" "}<code style={{ background: "#f3f0f7", padding: "1px 5px", borderRadius: 4, fontSize: ".75rem" }}>
                              #{shortId(parsed.orderId)}
                            </code>
                          </span>
                        )}
                      </p>
                    )}

                    {/* Meta info: actor, pekerja, validator */}
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, fontSize: ".75rem" }}>
                      <span className="inv-chip" style={{ background: "#e3f2fd", color: "#1565c0" }}>
                        📝 {actor}
                      </span>
                      {parsed.workers && parsed.workers !== "-" && (
                        <span className="inv-chip" style={{ background: "#f3e5f5", color: "#6a1b9a" }}>
                          👷 {parsed.workers}
                        </span>
                      )}
                      {parsed.validator && parsed.validator !== "-" && (
                        <span className="inv-chip" style={{ background: "#e8f5e9", color: "#2e7d32" }}>
                          ✅ {parsed.validator}
                        </span>
                      )}
                      {r.orderRef && (
                        <span className="inv-chip">
                          🧾 {shortId(r.orderRef)}
                        </span>
                      )}
                    </div>

                    {/* Waktu */}
                    <div style={{ fontSize: ".72rem", color: "#9a94a8", marginTop: 6 }}>
                      🕒 {fmtTime(r.at)} • {relTime(r.at)}
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length > limit && (
              <button type="button" className="inv-btn ghost" style={{ width: "100%", padding: 10 }}
                onClick={() => setLimit((l) => l + 30)}>
                Muat lebih banyak ({filtered.length - limit} tersisa)
              </button>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: "1px solid #f0edf5", fontSize: ".78rem", color: "#7a7488" }}>
          <span>{filtered.length} dari {rows.length} riwayat (maks 200 terbaru)</span>
          <button type="button" className="inv-btn save" onClick={load} disabled={loading}>🔄 Refresh</button>
        </div>
      </InvModal>
    </>
  );
}
