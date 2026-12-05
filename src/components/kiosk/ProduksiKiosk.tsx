"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getFaceApi, captureDescriptor } from "@/lib/face";
import { masukProduksi, getMenuProduksi, laporProduksiKiosk, selesaiSesi } from "@/app/kiosk/produksi/actions";

const IDLE_MS = 5 * 60 * 1000;

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function ProduksiKiosk() {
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
  const [skus, setSkus] = useState<any[]>([]);
  const [raws, setRaws] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loadErr, setLoadErr] = useState("");

  const [skuId, setSkuId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);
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
    const res = await getMenuProduksi(tk);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setToken(""); setWho(null); setPhase("gate"); setGateErr(res.message); }
      else setLoadErr(res.message);
      return;
    }
    setWho({ name: res.name ?? "", label: res.label ?? "" });
    setSkus(res.skus ?? []);
    setRaws(res.raws ?? []);
    setHistory(res.history ?? []);
    setLoadErr("");
  }

  async function enter() {
    if (!fa || !videoRef.current) return;
    setBusy(true); setGateErr("");
    try {
      const det = await captureDescriptor(fa, videoRef.current);
      if (!det) { setGateErr("Wajah tidak terdeteksi. Hadapkan wajah & cukup cahaya."); }
      else {
        const res = await masukProduksi(Array.from(det.descriptor));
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

  async function submit() {
    if (!skuId) { setSubmitMsg({ ok: false, text: "Pilih produk dulu." }); return; }
    const q = Number(qty);
    if (!q || q <= 0) { setSubmitMsg({ ok: false, text: "Jumlah harus lebih dari 0." }); return; }
    setBusy(true); setSubmitMsg(null);
    const res = await laporProduksiKiosk(token, skuId, q, note.trim());
    setBusy(false);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setToken(""); setWho(null); setPhase("gate"); setGateErr(res.message); return; }
      setSubmitMsg({ ok: false, text: res.message });
      return;
    }
    setSubmitMsg({ ok: true, text: "Laporan produksi terkirim. Menunggu validasi QC." });
    setQty(""); setNote("");
    setToast("Laporan produksi tersimpan.");
    router.refresh();
    await loadMenu(token);
  }

  async function finish() {
    await selesaiSesi(token);
    setToken(""); setWho(null); setPhase("gate");
    setGateStatus("Siap. Nyalakan kamera lalu verifikasi wajah.");
    setGateErr("");
  }

  if (phase === "gate") {
    return (
      <div className="card kpr-card" style={{ padding: 16, textAlign: "center", maxWidth: 560, margin: "0 auto" }}>
        <style>{KPR_CSS}</style>
        <h2 className="kpr-title">🍳 Menu Produksi</h2>
        <p className="kpr-sub">Verifikasi wajah untuk masuk. Hanya divisi produksi yang masih dalam shift.</p>
        <p className="kpr-status">{gateStatus}</p>
        <video ref={videoRef} muted playsInline className="kpr-video" />
        <div className="kpr-col">
          <button className="kpr-btn info" onClick={startCamera}>🎥 Nyalakan Kamera</button>
          <button className="kpr-btn primary" disabled={!fa || busy} onClick={enter}>
            {busy ? "Memverifikasi…" : "🔐 Masuk (Wajah)"}
          </button>
        </div>
        {gateErr && <p className="kpr-err">{gateErr}</p>}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      <style>{KPR_CSS}</style>
      <div className="kpr-banner">
        <div>
          <span className="kpr-dot" /> Aktif: <strong>{who?.name}</strong> · {who?.label}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="kpr-btn ghost" onClick={() => loadMenu(token)}>🔄 Muat Ulang</button>
          <button className="kpr-btn del" onClick={finish}>⏹ Selesai / Ganti Orang</button>
        </div>
      </div>

      <div className="card kpr-card" style={{ padding: 16, marginTop: 14 }}>
        <h3 className="kpr-h">Lapor Hasil Produksi</h3>
        <div className="kpr-form">
          <select value={skuId} onChange={(e) => setSkuId(e.target.value)}>
            <option value="">-- Pilih Produk Jadi --</option>
            {skus.map((s) => <option key={s.id} value={s.id}>{s.products?.name} ({s.sku_code})</option>)}
          </select>
          <input type="number" min={1} placeholder="Jumlah (pcs)" value={qty} onChange={(e) => setQty(e.target.value)} />
          <input placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="kpr-btn primary" disabled={busy} onClick={submit}>{busy ? "Mengirim…" : "✅ Lapor Produksi"}</button>
        </div>
        {submitMsg && <p className={submitMsg.ok ? "kpr-ok" : "kpr-err"}>{submitMsg.text}</p>}
      </div>

      <div className="kpr-grid">
        <div className="card kpr-card" style={{ padding: 0, overflow: "hidden" }}>
          <h3 className="kpr-h" style={{ padding: "12px 16px", margin: 0, background: "#fff8f1", borderBottom: "1px solid #f3e3d3" }}>Stok Bahan Baku</h3>
          <div className="kpr-scroll">
            <table className="kpr-table">
              <thead><tr><th>Bahan</th><th>Stok</th><th>Min</th></tr></thead>
              <tbody>
                {raws.map((r) => (
                  <tr key={r.id} className={Number(r.stock_qty) <= Number(r.min_stock) ? "low" : ""}>
                    <td>{r.name}</td>
                    <td>{r.stock_qty} {r.unit}</td>
                    <td>{r.min_stock}</td>
                  </tr>
                ))}
                {raws.length === 0 && <tr><td colSpan={3} className="kpr-empty">Belum ada bahan.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card kpr-card" style={{ padding: 0, overflow: "hidden" }}>
          <h3 className="kpr-h" style={{ padding: "12px 16px", margin: 0, background: "#fff8f1", borderBottom: "1px solid #f3e3d3" }}>Riwayat Produksi</h3>
          <div className="kpr-scroll">
            <table className="kpr-table">
              <thead><tr><th>Waktu</th><th>Produk</th><th>Qty</th><th>Status</th><th>Oleh</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{tglID(h.created_at)}</td>
                    <td>{h.products?.name}</td>
                    <td>{h.qty_produced}</td>
                    <td>{h.status === "pending" ? "⏳ QC" : "✅ Valid"}</td>
                    <td>{h.employees?.name}</td>
                  </tr>
                ))}
                {history.length === 0 && <tr><td colSpan={5} className="kpr-empty">Belum ada riwayat.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {loadErr && <p className="kpr-err">{loadErr}</p>}
      {toast && <div className="kpr-toast">{toast}</div>}
    </div>
  );
}

const KPR_CSS = `
  .kpr-card { border-top:3px solid #e65100; }
  .kpr-title { margin:0 0 4px; color:#241f31; }
  .kpr-sub { color:#7a7488; font-size:0.85rem; margin:0 0 12px; }
  .kpr-status { font-weight:700; color:#e65100; font-size:0.85rem; }
  .kpr-video { width:100%; max-width:480px; background:#000; border-radius:10px; margin:12px auto; display:block; }
  .kpr-col { display:flex; flex-direction:column; gap:10px; max-width:320px; margin:0 auto; }
  .kpr-btn { padding:11px 14px; border:none; border-radius:8px; cursor:pointer; color:#fff; font-weight:700; font-size:0.9rem; transition:filter .12s, transform .06s; }
  .kpr-btn:hover { filter:brightness(1.1); }
  .kpr-btn:active { transform:scale(.98); }
  .kpr-btn:disabled { opacity:.55; cursor:not-allowed; }
  .kpr-btn.primary { background:linear-gradient(120deg,#e65100,#bf360c); box-shadow:0 6px 16px rgba(230,81,0,.3); }
  .kpr-btn.info { background:#1565c0; }
  .kpr-btn.del { background:#c62828; }
  .kpr-btn.ghost { background:#e5e1ea; color:#3a3444; }
  .kpr-err { background:#ffebee; color:#c62828; padding:10px 12px; border-radius:8px; font-weight:600; font-size:0.85rem; margin:12px 0 0; }
  .kpr-ok { background:#e8f5e9; color:#2e7d32; padding:10px 12px; border-radius:8px; font-weight:600; font-size:0.85rem; margin:12px 0 0; }
  .kpr-banner { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding:12px 16px; border-radius:12px; background:linear-gradient(120deg,#fff3e0,#ffe0b2); border:1px solid #f3d9b8; font-size:0.9rem; color:#5d4037; }
  .kpr-dot { display:inline-block; width:9px; height:9px; border-radius:50%; background:#2e7d32; margin-right:6px; animation:kprPulse 1.6s infinite; }
  @keyframes kprPulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }
  .kpr-h { color:#bf360c; font-size:0.98rem; }
  .kpr-form { display:grid; grid-template-columns:2fr 1fr 2fr auto; gap:10px; }
  .kpr-form select,.kpr-form input { padding:10px; border:1px solid #e0d5c8; border-radius:8px; font-size:0.88rem; background:#fff; color:#241f31; outline:none; }
  .kpr-form select:focus,.kpr-form input:focus { border-color:#e65100; box-shadow:0 0 0 3px rgba(230,81,0,.15); }
  .kpr-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:14px; }
  .kpr-scroll { overflow:auto; max-height:320px; }
  .kpr-scroll::-webkit-scrollbar { width:8px; height:8px; }
  .kpr-scroll::-webkit-scrollbar-track { background:#fdf6ee; }
  .kpr-scroll::-webkit-scrollbar-thumb { background:#ffb74d; border-radius:8px; }
  .kpr-scroll::-webkit-scrollbar-thumb:hover { background:#e65100; }
  .kpr-table { width:100%; border-collapse:collapse; font-size:0.82rem; }
  .kpr-table th { text-align:left; padding:8px 14px; font-size:0.7rem; letter-spacing:.5px; text-transform:uppercase; color:#8d6e63; background:#fffaf4; border-bottom:1px solid #f3e3d3; position:sticky; top:0; }
  .kpr-table td { padding:9px 14px; border-bottom:1px solid #faf1e7; }
  .kpr-table tr.low td { background:#ffebee; color:#c62828; font-weight:700; }
  .kpr-empty { text-align:center; color:#a1887f; padding:20px !important; }
  .kpr-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; background:#2e7d32; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); }
  @media (max-width:760px){ .kpr-grid { grid-template-columns:1fr; } .kpr-form { grid-template-columns:1fr; } }
`;
