"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getFaceApi, captureDescriptor } from "@/lib/face";
import { masukPacking, getMenuPacking, validasiKiosk, selesaiSesiPacking } from "@/app/kiosk/packing/actions";

const IDLE_MS = 5 * 60 * 1000;

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function PackingKiosk() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastAction = useRef<number>(Date.now());

  const [phase, setPhase] = useState<"gate" | "menu">("gate");
  const [fa, setFa] = useState<any>(null);
  const [gateStatus, setGateStatus] = useState("Memuat library wajah…");
  const [gateErr, setGateErr] = useState("");
  const [busy, setBusy] = useState(false);

  const [token, setToken] = useState("");
  const [who, setWho] = useState<{ name: string; label: string } | null>(null);
  const [pending, setPending] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [loadErr, setLoadErr] = useState("");

  const [valItem, setValItem] = useState<any | null>(null);
  const [wasteQty, setWasteQty] = useState("0");
  const [wasteReason, setWasteReason] = useState("");
  const [valMsg, setValMsg] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lib = await getFaceApi();
        if (!cancelled) { setFa(lib); setGateStatus("Siap. Nyalakan kamera lalu verifikasi wajah."); }
      } catch (e: any) {
        if (!cancelled) setGateStatus("Gagal memuat face-api: " + e.message);
      }
    })();
    return () => { cancelled = true; stopCamera(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (phase !== "menu") return;
    const iv = setInterval(() => {
      if (Date.now() - lastAction.current > IDLE_MS) {
        setToken(""); setWho(null); setPhase("gate");
        setGateErr("Sesi berakhir karena tidak ada aktivitas. Verifikasi wajah lagi.");
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [phase]);

  useEffect(() => {
    if (!valItem) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setValItem(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [valItem]);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setGateStatus("Kamera aktif. Hadapkan wajah lalu tekan Masuk.");
      setGateErr("");
    } catch {
      setGateStatus("Kamera tidak bisa diakses. Izinkan kamera & pakai HTTPS.");
    }
  }

  async function loadMenu(tk: string) {
    const res = await getMenuPacking(tk);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setToken(""); setWho(null); setPhase("gate"); setGateErr(res.message); }
      else setLoadErr(res.message);
      return;
    }
    setWho({ name: res.name ?? "", label: res.label ?? "" });
    setPending(res.pending ?? []);
    setSkus(res.skus ?? []);
    setLoadErr("");
  }

  async function enter() {
    if (!fa || !videoRef.current) return;
    setBusy(true); setGateErr("");
    try {
      const det = await captureDescriptor(fa, videoRef.current);
      if (!det) { setGateErr("Wajah tidak terdeteksi. Hadapkan wajah & cukup cahaya."); }
      else {
        const res = await masukPacking(Array.from(det.descriptor));
        if (!res.ok) { setGateErr(res.message); }
        else {
          const tk = res.token ?? "";
          stopCamera();
          setToken(tk);
          setPhase("menu");
          lastAction.current = Date.now();
          await loadMenu(tk);
        }
      }
    } catch (e: any) { setGateErr(e.message); }
    setBusy(false);
  }

  function openValidasi(p: any) {
    setValItem(p); setWasteQty("0"); setWasteReason(""); setValMsg("");
  }

  async function submitValidasi() {
    if (!valItem) return;
    const w = Number(wasteQty) || 0;
    if (w < 0) { setValMsg("Waste tidak boleh negatif."); return; }
    if (w > valItem.qty_produced) { setValMsg("Waste tidak boleh melebihi qty produksi."); return; }
    setBusy(true); setValMsg("");
    const res = await validasiKiosk(token, valItem.id, w, wasteReason.trim());
    setBusy(false);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setValItem(null); setToken(""); setWho(null); setPhase("gate"); setGateErr(res.message); return; }
      setValMsg(res.message);
      return;
    }
    setValItem(null);
    setToast("Produksi divalidasi. Stok bahan terpotong & stok jadi bertambah.");
    router.refresh();
    await loadMenu(token);
  }

  async function finish() {
    await selesaiSesiPacking(token);
    setToken(""); setWho(null); setPhase("gate");
    setGateStatus("Siap. Nyalakan kamera lalu verifikasi wajah.");
    setGateErr("");
  }

  if (phase === "gate") {
    return (
      <div className="card kpk-card" style={{ padding: 16, textAlign: "center", maxWidth: 560, margin: "0 auto" }}>
        <style>{KPK_CSS}</style>
        <h2 className="kpk-title">📦 Menu Packing</h2>
        <p className="kpk-sub">Verifikasi wajah untuk masuk. Hanya divisi penjualan/packing yang masih dalam shift.</p>
        <p className="kpk-status">{gateStatus}</p>
        <video ref={videoRef} muted playsInline className="kpk-video" />
        <div className="kpk-col">
          <button className="kpk-btn info" onClick={startCamera}>🎥 Nyalakan Kamera</button>
          <button className="kpk-btn primary" disabled={!fa || busy} onClick={enter}>
            {busy ? "Memverifikasi…" : "🔐 Masuk (Wajah)"}
          </button>
        </div>
        {gateErr && <p className="kpk-err">{gateErr}</p>}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 960, margin: "0 auto" }}>
      <style>{KPK_CSS}</style>
      <div className="kpk-banner">
        <div><span className="kpk-dot" /> Aktif: <strong>{who?.name}</strong> · {who?.label}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="kpk-btn ghost" onClick={() => loadMenu(token)}>🔄 Muat Ulang</button>
          <button className="kpk-btn ghost" disabled title="Modul resi menyusul">🖨 Cetak Resi (segera)</button>
          <button className="kpk-btn del" onClick={finish}>⏹ Selesai / Ganti Orang</button>
        </div>
      </div>

      <div className="card kpk-card" style={{ padding: 0, overflow: "hidden", marginTop: 14 }}>
        <h3 className="kpk-h" style={{ padding: "12px 16px", margin: 0, background: "#f1f8f6", borderBottom: "1px solid #dfece9" }}>
          Menunggu Validasi QC ({pending.length})
        </h3>
        <div className="kpk-scroll">
          <table className="kpk-table">
            <thead><tr><th>Waktu</th><th>Produk</th><th>Qty</th><th>Oleh</th><th>Catatan</th><th style={{ width: 130 }}>Aksi</th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.id}>
                  <td>{tglID(p.created_at)}</td>
                  <td><strong>{p.products?.name}</strong></td>
                  <td>{p.qty_produced} pcs</td>
                  <td>{p.employees?.name}</td>
                  <td>{p.note || "-"}</td>
                  <td><button className="kpk-btn primary" onClick={() => openValidasi(p)}>✅ Validasi</button></td>
                </tr>
              ))}
              {pending.length === 0 && <tr><td colSpan={6} className="kpk-empty">Tidak ada produksi menunggu validasi. Semua sudah di-QC.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card kpk-card" style={{ padding: 0, overflow: "hidden", marginTop: 14 }}>
        <h3 className="kpk-h" style={{ padding: "12px 16px", margin: 0, background: "#f1f8f6", borderBottom: "1px solid #dfece9" }}>Stok Barang Jadi</h3>
        <div className="kpk-scroll">
          <table className="kpk-table">
            <thead><tr><th>Produk</th><th>SKU</th><th>Stok</th><th>Min</th></tr></thead>
            <tbody>
              {skus.map((s) => (
                <tr key={s.id} className={Number(s.stock_qty) <= Number(s.min_stock) ? "low" : ""}>
                  <td>{s.products?.name}</td>
                  <td>{s.sku_code}</td>
                  <td>{s.stock_qty} pcs</td>
                  <td>{s.min_stock}</td>
                </tr>
              ))}
              {skus.length === 0 && <tr><td colSpan={4} className="kpk-empty">Belum ada produk.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {loadErr && <p className="kpk-err">{loadErr}</p>}

      {valItem && (
        <div className="kpk-backdrop" onClick={() => setValItem(null)}>
          <div className="kpk-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 style={{ margin: "0 0 4px", color: "#241f31" }}>Validasi & Packing</h3>
            <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "#7a7488" }}>
              <strong>{valItem.products?.name}</strong> · {valItem.qty_produced} pcs · oleh {valItem.employees?.name}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label className="kpk-label">Jumlah Waste / Rusak (pcs)</label>
                <input className="kpk-input" type="number" min={0} max={valItem.qty_produced} value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} />
              </div>
              <div>
                <label className="kpk-label">Alasan Waste (bila ada)</label>
                <input className="kpk-input" placeholder="ex: kemasan bocor" value={wasteReason} onChange={(e) => setWasteReason(e.target.value)} />
              </div>
            </div>
            <p style={{ fontSize: "0.78rem", color: "#7a7488", margin: "12px 0 0" }}>
              Validasi memotong stok bahan sesuai resep dan menambah stok barang jadi (dikurangi waste).
            </p>
            {valMsg && <p className="kpk-err">{valMsg}</p>}
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button className="kpk-btn ghost" style={{ flex: 1, padding: 11 }} onClick={() => setValItem(null)}>Batal</button>
              <button className="kpk-btn primary" style={{ flex: 1, padding: 11 }} disabled={busy} onClick={submitValidasi}>
                {busy ? "Memproses…" : "✅ Konfirmasi Validasi"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="kpk-toast">{toast}</div>}
    </div>
  );
}

const KPK_CSS = `
  .kpk-card { border-top:3px solid #00695c; }
  .kpk-title { margin:0 0 4px; color:#241f31; }
  .kpk-sub { color:#7a7488; font-size:0.85rem; margin:0 0 12px; }
  .kpk-status { font-weight:700; color:#00695c; font-size:0.85rem; }
  .kpk-video { width:100%; max-width:480px; background:#000; border-radius:10px; margin:12px auto; display:block; }
  .kpk-col { display:flex; flex-direction:column; gap:10px; max-width:320px; margin:0 auto; }
  .kpk-btn { padding:9px 14px; border:none; border-radius:8px; cursor:pointer; color:#fff; font-weight:700; font-size:0.85rem; transition:filter .12s, transform .06s; }
  .kpk-btn:hover { filter:brightness(1.1); }
  .kpk-btn:active { transform:scale(.98); }
  .kpk-btn:disabled { opacity:.55; cursor:not-allowed; }
  .kpk-btn.primary { background:linear-gradient(120deg,#00695c,#00838f); box-shadow:0 6px 16px rgba(0,105,92,.3); }
  .kpk-btn.info { background:#1565c0; }
  .kpk-btn.del { background:#c62828; }
  .kpk-btn.ghost { background:#e5e1ea; color:#3a3444; }
  .kpk-err { background:#ffebee; color:#c62828; padding:10px 12px; border-radius:8px; font-weight:600; font-size:0.85rem; margin:12px 0 0; }
  .kpk-banner { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding:12px 16px; border-radius:12px; background:linear-gradient(120deg,#e0f2f1,#e0f7fa); border:1px solid #cfe8e5; font-size:0.9rem; color:#37474f; }
  .kpk-dot { display:inline-block; width:9px; height:9px; border-radius:50%; background:#2e7d32; margin-right:6px; animation:kpkPulse 1.6s infinite; }
  @keyframes kpkPulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }
  .kpk-h { color:#00695c; font-size:0.98rem; }
  .kpk-scroll { overflow:auto; max-height:340px; }
  .kpk-scroll::-webkit-scrollbar { width:8px; height:8px; }
  .kpk-scroll::-webkit-scrollbar-track { background:#eef9f7; }
  .kpk-scroll::-webkit-scrollbar-thumb { background:#80cbc4; border-radius:8px; }
  .kpk-scroll::-webkit-scrollbar-thumb:hover { background:#00695c; }
  .kpk-table { width:100%; border-collapse:collapse; font-size:0.84rem; }
  .kpk-table th { text-align:left; padding:9px 14px; font-size:0.7rem; letter-spacing:.5px; text-transform:uppercase; color:#607d8b; background:#f7fcfb; border-bottom:1px solid #dfece9; position:sticky; top:0; }
  .kpk-table td { padding:10px 14px; border-bottom:1px solid #eef6f4; }
  .kpk-table tr.low td { background:#ffebee; color:#c62828; font-weight:700; }
  .kpk-empty { text-align:center; color:#90a4ae; padding:22px !important; }
  .kpk-backdrop { position:fixed; inset:0; background:rgba(20,14,28,.55); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; }
  .kpk-modal { background:#fff; border-radius:14px; width:100%; max-width:440px; max-height:92vh; overflow-y:auto; padding:24px; border-top:4px solid #00695c; box-shadow:0 24px 70px rgba(20,14,28,.4); }
  .kpk-modal::-webkit-scrollbar { width:8px; }
  .kpk-modal::-webkit-scrollbar-thumb { background:#80cbc4; border-radius:8px; }
  .kpk-label { display:block; font-size:0.78rem; font-weight:700; color:#00695c; margin-bottom:5px; }
  .kpk-input { width:100%; padding:10px 12px; border:1px solid #cfd8dc; border-radius:8px; font-size:0.9rem; background:#fff; color:#241f31; outline:none; }
  .kpk-input:focus { border-color:#00695c; box-shadow:0 0 0 3px rgba(0,105,92,.15); }
  .kpk-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; background:#2e7d32; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); max-width:min(90vw,420px); }
  @media (max-width:760px){ .kpk-banner { flex-direction:column; align-items:flex-start; } }
`;
