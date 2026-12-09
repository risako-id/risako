"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { accVars, invCss, useToast, InvToast, InvModal, InvEmpty, type Accent } from "./InventoryUI";
import RiwayatStokModal from "./RiwayatStokModal";
import type { RiwayatKind } from "@/lib/actions/riwayat";

export type InvRow = {
  id: string; name: string; sub?: string | null; unit: string;
  stock_qty: number; min_stock: number; price: number; cost?: number;
};

type ActionResult = { error?: string; success?: boolean } | void;

export default function TabelInventori({ kind, rows, accent, entityLabel, initialStock, actions }: {
  kind: RiwayatKind;
  rows: InvRow[];
  accent: Accent;
  entityLabel: string;
  initialStock?: string;
  actions: {
    tambah: (fd: FormData) => Promise<ActionResult>;
    edit: (fd: FormData) => Promise<ActionResult>;
    hapus: (id: string) => Promise<ActionResult>;
    koreksi?: (fd: FormData) => Promise<ActionResult>;
  };
}) {
  const router = useRouter();
  const { toast, show } = useToast();
  const [query, setQuery] = useState("");
  const [stockFilter, setStockFilter] = useState(initialStock || "");
  const [sortBy, setSortBy] = useState("name");
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<InvRow | null>(null);
  const [koreksiItem, setKoreksiItem] = useState<InvRow | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");

  const isProduk = kind === "produk";
  const rp = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

  const visible = useMemo(() => {
    let list = rows.filter((r) =>
      `${r.name} ${r.sub || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
    if (stockFilter === "menipis") list = list.filter((r) => r.stock_qty > 0 && r.stock_qty <= r.min_stock);
    if (stockFilter === "habis") list = list.filter((r) => r.stock_qty <= 0);
    if (stockFilter === "aman") list = list.filter((r) => r.stock_qty > r.min_stock);
    list = [...list];
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "name_desc") list.sort((a, b) => b.name.localeCompare(a.name));
    if (sortBy === "stock_asc") list.sort((a, b) => a.stock_qty - b.stock_qty);
    if (sortBy === "stock_desc") list.sort((a, b) => b.stock_qty - a.stock_qty);
    return list;
  }, [rows, query, stockFilter, sortBy]);

  async function run(fn: () => Promise<ActionResult>, okMsg: string, close: () => void) {
    setBusy(true); setFormErr("");
    try {
      const res = await fn();
      if (res && res.error) { setFormErr(res.error); show(res.error, "err"); return; }
      close(); show(okMsg, "ok"); router.refresh();
    } catch (e: any) {
      const msg = e?.message || "Terjadi kesalahan.";
      setFormErr(msg); show(msg, "err");
    } finally { setBusy(false); }
  }

  const submitAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    run(() => actions.tambah(fd), `${entityLabel} baru ditambahkan.`, () => setAddOpen(false));
  };
  const submitEdit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    run(() => actions.edit(fd), "Perubahan disimpan.", () => setEditItem(null));
  };
  const submitKoreksi = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    run(() => actions.koreksi!(fd), "Koreksi stok dicatat ke riwayat.", () => setKoreksiItem(null));
  };
  const doDelete = (r: InvRow) =>
    run(() => actions.hapus(r.id), `${r.name} dihapus.`, () => setConfirmId(null));

  const stockBadge = (r: InvRow) =>
    r.stock_qty <= 0 ? <span className="inv-badge bad">Habis</span>
      : r.stock_qty <= r.min_stock ? <span className="inv-badge warn">Menipis</span>
      : <span className="inv-badge ok">Aman</span>;

  const stockColor = (r: InvRow) =>
    r.stock_qty <= 0 ? "#c62828" : r.stock_qty <= r.min_stock ? "#ef6c00" : "#2e7d32";

  const actionButtons = (r: InvRow) =>
    confirmId === r.id ? (
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: ".75rem", color: "#c62828", fontWeight: 700 }}>Yakin?</span>
        <button className="inv-btn del" disabled={busy} onClick={() => doDelete(r)}>{busy ? "…" : "Ya"}</button>
        <button className="inv-btn ghost" onClick={() => setConfirmId(null)}>Batal</button>
      </div>
    ) : (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <RiwayatStokModal kind={kind} id={r.id} name={r.name} unit={r.unit} accent={accent} />
        <button className="inv-btn edit" onClick={() => { setEditItem(r); setFormErr(""); }}>Edit</button>
        {!isProduk && actions.koreksi && (
          <button className="inv-btn warn" onClick={() => { setKoreksiItem(r); setFormErr(""); }}>Koreksi</button>
        )}
        <button className="inv-btn del" onClick={() => setConfirmId(r.id)}>Hapus</button>
      </div>
    );

  return (
    <div className="card inv-card" style={{ ...accVars(accent), padding: 0, overflow: "hidden" }}>
      <style>{invCss}</style>

      {/* Toolbar */}
      <div className="inv-toolbar">
        <input placeholder={`Cari ${entityLabel.toLowerCase()}…`} value={query}
          onChange={(e) => setQuery(e.target.value)} aria-label="Cari" />
        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} aria-label="Filter stok">
          <option value="">Semua stok</option>
          <option value="aman">Aman</option>
          <option value="menipis">Menipis</option>
          <option value="habis">Habis</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan">
          <option value="name">Nama A–Z</option>
          <option value="name_desc">Nama Z–A</option>
          <option value="stock_asc">Stok terendah</option>
          <option value="stock_desc">Stok tertinggi</option>
        </select>
        <span className="inv-count">{visible.length} / {rows.length}</span>
        <button className="inv-add" onClick={() => { setAddOpen(true); setFormErr(""); }}>＋ Tambah</button>
      </div>

      {/* Desktop */}
      <div className="inv-scroll inv-tablewrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Stok</th>
              <th>{isProduk ? "Harga Jual" : "Harga Rata-rata"}</th>
              <th style={{ width: 300 }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  {r.sub && <div style={{ fontSize: ".75rem", color: "#7a7488", marginTop: 2 }}>{r.sub}</div>}
                </td>
                <td>
                  <strong style={{ color: stockColor(r) }}>{r.stock_qty.toLocaleString("id-ID")} {r.unit}</strong>
                  <div style={{ marginTop: 3 }}>{stockBadge(r)} <span style={{ fontSize: ".7rem", color: "#9a94a8" }}>min {r.min_stock}</span></div>
                </td>
                <td>
                  {rp(r.price)}{!isProduk && <span style={{ color: "#7a7488", fontSize: ".78rem" }}> / {r.unit}</span>}
                  {isProduk && r.cost != null && <div style={{ fontSize: ".72rem", color: "#9a94a8" }}>HPP {rp(r.cost)}</div>}
                </td>
                <td>{actionButtons(r)}</td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={4}>
                <InvEmpty icon="📭" text={rows.length === 0 ? `Belum ada ${entityLabel.toLowerCase()}.` : "Tidak ada yang cocok dengan filter."} />
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <div className="inv-mcards">
        {visible.length === 0 ? (
          <InvEmpty icon="📭" text={rows.length === 0 ? `Belum ada ${entityLabel.toLowerCase()}.` : "Tidak ada yang cocok."} />
        ) : visible.map((r) => (
          <div key={r.id} className="inv-mcard">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
              <div style={{ minWidth: 0 }}>
                <strong>{r.name}</strong>
                {r.sub && <div style={{ fontSize: ".75rem", color: "#7a7488" }}>{r.sub}</div>}
              </div>
              {stockBadge(r)}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTop: "1px solid #f2eff7" }}>
              <div>
                <div style={{ fontSize: ".7rem", color: "#9a94a8" }}>Stok</div>
                <strong style={{ color: stockColor(r), fontSize: "1.05rem" }}>{r.stock_qty.toLocaleString("id-ID")} {r.unit}</strong>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: ".7rem", color: "#9a94a8" }}>{isProduk ? "Harga Jual" : "Harga Avg"}</div>
                <strong>{rp(r.price)}</strong>
              </div>
            </div>
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #f2eff7" }}>{actionButtons(r)}</div>
          </div>
        ))}
      </div>

      {/* Modal Tambah */}
      <InvModal open={addOpen} onClose={() => setAddOpen(false)} title={`Tambah ${entityLabel}`}
        subtitle={isProduk ? "Stok awal otomatis tercatat di riwayat." : "Harga rata-rata terisi otomatis saat pembelian."}>
        <form onSubmit={submitAdd}>
          <div className="inv-grid">
            <div className="inv-field"><label>Nama *</label><input name="name" required autoFocus placeholder={isProduk ? "ex: Puyuh Ungkep" : "ex: Daging Puyuh / Box Kecil"} /></div>
            {isProduk ? (
              <>
                <div className="inv-field"><label>Kode SKU *</label><input name="sku_code" required placeholder="ex: PYH-01" /></div>
                <div className="inv-field"><label>Variasi</label><input name="variant_name" placeholder="opsional" /></div>
                <div className="inv-field"><label>HPP *</label><input name="cost_price" type="number" required min={0} /></div>
                <div className="inv-field"><label>Harga Jual *</label><input name="sell_price" type="number" required min={0} /></div>
                <div className="inv-field"><label>Stok Awal *</label><input name="stock_qty" type="number" required min={0} /></div>
              </>
            ) : (
              <>
                <div className="inv-field"><label>Satuan *</label><input name="unit" required placeholder="ex: pcs, gram, kg" /></div>
                <div className="inv-field"><label>Stok Awal</label><input name="stock_qty" type="number" step="0.01" min={0} placeholder="Opsional" /></div>
              </>
            )}
            <div className="inv-field"><label>Batas Stok Menipis</label><input name="min_stock" type="number" step={isProduk ? "1" : "0.01"} min={0} /></div>
          </div>
          {formErr && <p className="inv-err">{formErr}</p>}
          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            <button type="button" className="inv-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setAddOpen(false)}>Batal</button>
            <button type="submit" className="inv-btn save" style={{ flex: 1, padding: 11 }} disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
          </div>
        </form>
      </InvModal>

      {/* Modal Edit */}
      <InvModal open={!!editItem} onClose={() => setEditItem(null)} title={`Edit ${entityLabel}`} subtitle={editItem?.name}>
        {editItem && (
          <form onSubmit={submitEdit} key={editItem.id}>
            <input type="hidden" name="id" value={editItem.id} />
            <div className="inv-grid">
              <div className="inv-field"><label>Nama *</label><input name="name" defaultValue={editItem.name} required /></div>
              {isProduk ? (
                <>
                  <div className="inv-field"><label>Kode SKU *</label><input name="sku_code" defaultValue={editItem.sub?.split(" • ")[0] || ""} required /></div>
                  <div className="inv-field"><label>Variasi</label><input name="variant_name" defaultValue={editItem.sub?.split(" • ")[1] || ""} /></div>
                  <div className="inv-field"><label>HPP *</label><input name="cost_price" type="number" defaultValue={editItem.cost ?? 0} required min={0} /></div>
                  <div className="inv-field"><label>Harga Jual *</label><input name="sell_price" type="number" defaultValue={editItem.price} required min={0} /></div>
                </>
              ) : (
                <div className="inv-field"><label>Satuan *</label><input name="unit" defaultValue={editItem.unit} required /></div>
              )}
              <div className="inv-field"><label>Batas Stok Menipis</label><input name="min_stock" type="number" step={isProduk ? "1" : "0.01"} defaultValue={editItem.min_stock} min={0} /></div>
            </div>
            {formErr && <p className="inv-err">{formErr}</p>}
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button type="button" className="inv-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setEditItem(null)}>Batal</button>
              <button type="submit" className="inv-btn save" style={{ flex: 1, padding: 11 }} disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
            </div>
          </form>
        )}
      </InvModal>

      {/* Modal Koreksi */}
      <InvModal open={!!koreksiItem} onClose={() => setKoreksiItem(null)} title="Koreksi Stok Fisik"
        subtitle={koreksiItem ? `${koreksiItem.name} • stok sistem: ${koreksiItem.stock_qty} ${koreksiItem.unit}` : undefined}>
        {koreksiItem && (
          <form onSubmit={submitKoreksi} key={koreksiItem.id}>
            <input type="hidden" name="id" value={koreksiItem.id} />
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="inv-field"><label>Stok Fisik di Gudang ({koreksiItem.unit}) *</label>
                <input name="qty_fisik" type="number" step="0.01" min={0} required autoFocus /></div>
              <div className="inv-field"><label>Alasan *</label>
                <input name="alasan" required placeholder="ex: Penyok, Hilang, Salah hitung" /></div>
            </div>
            <p style={{ fontSize: ".75rem", color: "#7a7488", margin: "10px 0 0" }}>
              Selisih otomatis dicatat sebagai mutasi <strong>adjustment</strong> lengkap dengan nama kamu di riwayat.
            </p>
            {formErr && <p className="inv-err">{formErr}</p>}
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button type="button" className="inv-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setKoreksiItem(null)}>Batal</button>
              <button type="submit" className="inv-btn warn" style={{ flex: 1, padding: 11 }} disabled={busy}>{busy ? "Menyimpan…" : "Simpan Koreksi"}</button>
            </div>
          </form>
        )}
      </InvModal>

      <InvToast toast={toast} />
    </div>
  );
}
