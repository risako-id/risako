"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getFaceApi, captureDescriptor } from "@/lib/face";
import { masukPacking, getMenuPacking, validasiKiosk, eksekusiBatchKiosk, selesaiSesiPacking } from "@/app/kiosk/packing/actions";
import LabelPrinter from "./LabelPrinter";

const IDLE_MS = 5 * 60 * 1000;

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function KioskPackingPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faRef = useRef<any>(null);
  const gateActive = useRef(false);
  const entering = useRef(false);
  const cooldown = useRef(0);
  const lastAction = useRef(Date.now());

  const [phase, setPhase] = useState<"gate" | "menu">("gate");
  const [status, setStatus] = useState("Menyiapkan kamera…");
  const [faces, setFaces] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState("");
  const [token, setToken] = useState("");
  const [who, setWho] = useState<{ name: string; label: string } | null>(null);
  const [pending, setPending] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);
  const [kemasan, setKemasan] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [pilih, setPilih] = useState("");
  const [wasteQty, setWasteQty] = useState("0");
  const [wasteReason, setWasteReason] = useState("");
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printOrders, setPrintOrders] = useState<any[]>([]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function loadMenu(tk: string) {
    const res = await getMenuPacking(tk);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { router.push("/kiosk"); return; }
      setPesan(res.message);
      return;
    }
    setWho({ name: res.name ?? "", label: res.label ?? "" });
    setPending(res.pending ?? []);
    setSkus(res.skus ?? []);
    setKemasan(res.kemasan ?? []);
    setOrders(res.orders ?? []);
    setSelectedOrderIds([]);
    setPesan("");
  }

  useEffect(() => {
    let cancelled = false;
    let iv: ReturnType<typeof setInterval> | null = null;
    (async () => {
      try {
        const fa = await getFaceApi();
        if (cancelled) return;
        faRef.current = fa;
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
        gateActive.current = true;
        setStatus("Arahkan wajah — masuk otomatis saat terdeteksi.");
        iv = setInterval(async () => {
          const video = videoRef.current, canvas = canvasRef.current, fa2 = faRef.current;
          if (!video || !canvas || !fa2 || video.readyState !== 4) return;
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          const det = await fa2.detectAllFaces(video, new fa2.TinyFaceDetectorOptions());
          const ctx = canvas.getContext("2d");
          if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); fa2.draw.drawDetections(canvas, det); }
          setFaces(det.length);
          if (gateActive.current && !entering.current && det.length > 0 && Date.now() > cooldown.current) {
            entering.current = true; setBusy(true); setPesan("");
            try {
              const d = await captureDescriptor(fa2, video);
              if (!d) { cooldown.current = Date.now() + 1500; setPesan("Wajah kurang jelas, coba lagi…"); }
              else {
                const res = await masukPacking(Array.from(d.descriptor));
                if (res.ok && res.token) {
                  gateActive.current = false; stopCamera();
                  setToken(res.token); setPhase("menu"); lastAction.current = Date.now();
                  await loadMenu(res.token);
                } else { cooldown.current = Date.now() + 2500; setPesan(res.message); }
              }
            } catch (e: any) { cooldown.current = Date.now() + 2500; setPesan(e.message); }
            finally { entering.current = false; setBusy(false); }
          }
        }, 150);
      } catch (e: any) {
        if (!cancelled) setStatus("Gagal: " + e.message);
      }
    })();
    return () => { cancelled = true; gateActive.current = false; if (iv) clearInterval(iv); stopCamera(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (phase !== "menu") return;
    const iv = setInterval(() => {
      if (Date.now() - lastAction.current > IDLE_MS) router.push("/kiosk");
    }, 5000);
    return () => clearInterval(iv);
  }, [phase]);

  async function submitValidasi() {
    if (!pilih) { setSubmitMsg({ ok: false, text: "Pilih produksi pending dulu." }); return; }
    const w = Number(wasteQty) || 0;
    if (w < 0) { setSubmitMsg({ ok: false, text: "Waste tidak boleh negatif." }); return; }
    setBusy(true); setSubmitMsg(null);
    const res = await validasiKiosk(token, pilih, w, wasteReason.trim());
    setBusy(false); lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { router.push("/kiosk"); return; }
      setSubmitMsg({ ok: false, text: res.message }); return;
    }
    setSubmitMsg({ ok: true, text: "Validasi tersimpan. Stok bahan terpotong & barang jadi bertambah." });
    setPilih(""); setWasteQty("0"); setWasteReason("");
    setToast("Produksi divalidasi.");
    await loadMenu(token);
  }

  const toggleOrder = (id: string) => {
    setSelectedOrderIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const selectAllOrders = () => {
    if (selectedOrderIds.length === orders.length) setSelectedOrderIds([]);
    else setSelectedOrderIds(orders.map(o => o.id));
  };

  async function handleCetakResi() {
    if (selectedOrderIds.length === 0) {
      setToast("Pilih minimal 1 order untuk dicetak.");
      return;
    }
    setBusy(true);
    const res = await eksekusiBatchKiosk(token, selectedOrderIds);
    setBusy(false);
    if (!res.ok) {
      setToast(res.message);
      return;
    }
    setToast(res.message);
    setPrintOrders(orders.filter(o => selectedOrderIds.includes(o.id)));
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        setPrinting(false);
        setPrintOrders([]);
        setSelectedOrderIds([]);
        loadMenu(token);
      }, 500);
    }, 300);
  }

  async function finish() {
    await selesaiSesiPacking(token);
    router.push("/kiosk");
  }

  if (phase === "gate") {
    return (
      <div className="pk-wrap">
        <style>{CSS}</style>
        <div className="pk-card pk-gate">
          <div className="pk-gate-head">
            <span className="pk-ico">📦</span>
            <div>
              <h1>Kiosk Packing</h1>
              <p>Kamera aktif otomatis. Masuk otomatis saat wajah terdeteksi.</p>
            </div>
          </div>
          <div className="pk-video-box">
            <video ref={videoRef} muted playsInline />
            <canvas ref={canvasRef} />
            <span className={`pk-live ${faces > 0 ? "on" : ""}`}>{faces > 0 ? "WAJAH TERDETEKSI" : "MENCARI WAJAH…"}</span>
          </div>
          <p className="pk-status">{busy ? "Memverifikasi wajah…" : status}</p>
          <div className="pk-facebar"><i style={{ width: faces > 0 ? "100%" : "12%" }} /></div>
          {pesan && <p className="pk-err">{pesan}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="pk-wrap">
      <style>{CSS}</style>
      <div className="pk-banner">
        <div><span className="pk-dot" /> Aktif: <strong>{who?.name}</strong> · {who?.label}</div>
        <div className="pk-banner-btns">
          <button className="pk-btn ghost" onClick={() => loadMenu(token)}>🔄 Muat Ulang</button>
          <button className="pk-btn del" onClick={finish}>⏹ Akhiri Sesi</button>
        </div>
      </div>

      <div className="pk-grid">
        <div className="pk-card">
          <h2 className="pk-h teal">🧾 Menunggu Validasi QC ({pending.length})</h2>
          <div className="pk-scroll pk-pending">
            {pending.length === 0 && <p className="pk-empty">Tidak ada produksi pending.</p>}
            {pending.map((p) => (
              <label key={p.id} className={`pk-row ${pilih === p.id ? "sel" : ""}`}>
                <input type="radio" name="po" checked={pilih === p.id} onChange={() => setPilih(p.id)} />
                <span className="pk-row-main">
                  <strong>{p.products?.name}</strong>
                  <small>{tglID(p.created_at)} · oleh {p.employees?.name}{p.note ? ` · ${p.note}` : ""}</small>
                </span>
                <span className="pk-qty">{p.qty_produced} pcs</span>
              </label>
            ))}
          </div>
          <div className="pk-form">
            <input type="number" min={0} value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} placeholder="Waste" />
            <input value={wasteReason} onChange={(e) => setWasteReason(e.target.value)} placeholder="Alasan waste (opsional)" />
            <button className="pk-btn primary" disabled={busy || !pilih} onClick={submitValidasi}>{busy ? "Menyimpan…" : "✅ Validasi"}</button>
          </div>
          {submitMsg && <p className={submitMsg.ok ? "pk-ok" : "pk-err"}>{submitMsg.text}</p>}
        </div>

        <div className="pk-card">
          <h2 className="pk-h violet">🏷️ Stok Barang Jadi</h2>
          <div className="pk-scroll">
            {skus.length === 0 && <p className="pk-empty">Belum ada produk.</p>}
            {skus.map((s) => (
              <div key={s.id} className={`pk-stock ${Number(s.stock_qty) <= Number(s.min_stock) ? "low" : ""}`}>
                <span>{s.product_name} <small>({s.sku_code})</small></span>
                <strong>{s.stock_qty} <small>/ min {s.min_stock}</small></strong>
              </div>
            ))}
          </div>
        </div>

        <div className="pk-card">
          <h2 className="pk-h amber">📦 Stok Kemasan</h2>
          <div className="pk-scroll">
            {kemasan.length === 0 && <p className="pk-empty">Belum ada data kemasan.</p>}
            {kemasan.map((k) => (
              <div key={k.id} className={`pk-stock ${k.stock_qty <= k.min_stock ? "low" : ""}`}>
                <span>{k.name}</span>
                <strong>{k.stock_qty} {k.unit} <small>/ min {k.min_stock}</small></strong>
              </div>
            ))}
          </div>
        </div>

        <div className="pk-card pk-wide">
          <h2 className="pk-h orange">🖨️ Cetak Resi ({orders.length} siap)</h2>
          <div className="pk-toolbar">
            <button className="pk-btn ghost" onClick={selectAllOrders}>
              {selectedOrderIds.length === orders.length && orders.length > 0 ? "Batal Semua" : "Pilih Semua"}
            </button>
            <span className="pk-selected">{selectedOrderIds.length} dipilih</span>
          </div>
          <div className="pk-scroll">
            {orders.length === 0 && <p className="pk-empty">Tidak ada order siap cetak.</p>}
            {orders.map(order => (
              <div
                key={order.id}
                className={`pk-order ${selectedOrderIds.includes(order.id) ? "sel" : ""}`}
                onClick={() => toggleOrder(order.id)}
              >
                <div className="pk-check">{selectedOrderIds.includes(order.id) ? "✅" : "⬜"}</div>
                <div className="pk-order-info">
                  <div className="pk-oid">{order.external_order_id}</div>
                  <div className="pk-platform">{order.platforms?.name || "Channel"}</div>
                  <div className="pk-items">
                    {order.order_items?.map((item: any, i: number) => (
                      <span key={i}>{item.skus?.products?.name || item.skus?.sku_code} ×{item.quantity} | </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {selectedOrderIds.length > 0 && (
            <div className="pk-fab">
              <button className="pk-btn primary" onClick={handleCetakResi} disabled={busy}>
                🖨️ CETAK {selectedOrderIds.length} RESI
              </button>
            </div>
          )}
        </div>
      </div>

      {printing && <LabelPrinter orders={printOrders} />}
      {toast && <div className="pk-toast">{toast}</div>}
    </div>
  );
}

const CSS = `
  .pk-wrap{min-height:100vh;background:#f6f4fa;color:#241f31;font-family:system-ui,-apple-system,sans-serif;padding:20px;display:flex;flex-direction:column;align-items:center;gap:16px}
  .pk-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #00695c;border-radius:14px;box-shadow:0 2px 10px rgba(36,31,49,.08);width:100%;overflow:hidden}
  .pk-gate{max-width:620px;padding:22px;text-align:center}
  .pk-gate-head{display:flex;gap:12px;align-items:center;text-align:left;margin-bottom:16px}
  .pk-ico{font-size:2rem;background:linear-gradient(120deg,#e0f2f1,#e8f5e9);border-radius:12px;padding:10px}
  .pk-gate-head h1{margin:0;font-size:1.4rem;color:#00695c}
  .pk-gate-head p{margin:2px 0 0;color:#6b6478;font-size:.85rem}
  .pk-video-box{position:relative;width:100%;aspect-ratio:4/3;border:3px solid #00695c;border-radius:12px;overflow:hidden;background:#000}
  .pk-video-box video,.pk-video-box canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .pk-live{position:absolute;top:10px;left:10px;font-size:.68rem;font-weight:800;letter-spacing:1px;padding:5px 10px;border-radius:999px;background:rgba(198,40,40,.85);color:#fff}
  .pk-live.on{background:rgba(46,125,50,.9)}
  .pk-status{margin:14px 0 8px;font-weight:700;color:#00695c;font-size:.9rem}
  .pk-facebar{height:6px;background:#e2dcec;border-radius:999px;overflow:hidden}
  .pk-facebar i{display:block;height:100%;background:linear-gradient(90deg,#00897b,#2e7d32);transition:width .3s}
  .pk-err{background:#ffebee;color:#c62828;padding:10px 12px;border-radius:8px;font-weight:600;font-size:.83rem;margin:12px 0 0}
  .pk-ok{background:#e8f5e9;color:#2e7d32;padding:10px 12px;border-radius:8px;font-weight:600;font-size:.83rem;margin:12px 16px 16px}
  .pk-banner{width:100%;max-width:980px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px;border-radius:12px;background:linear-gradient(120deg,#e0f2f1,#e8f5e9);border:1px solid #cfe8e5;font-size:.9rem}
  .pk-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#2e7d32;margin-right:6px;animation:pkPulse 1.6s infinite}
  @keyframes pkPulse{0%,100%{opacity:1}50%{opacity:.35}}
  .pk-banner-btns{display:flex;gap:8px}
  .pk-btn{padding:9px 14px;border:none;border-radius:8px;cursor:pointer;color:#fff;font-weight:700;font-size:.82rem;transition:filter .12s,transform .06s}
  .pk-btn:hover{filter:brightness(1.1)} .pk-btn:active{transform:scale(.97)} .pk-btn:disabled{opacity:.55;cursor:not-allowed}
  .pk-btn.primary{background:linear-gradient(120deg,#00695c,#00838f);box-shadow:0 4px 12px rgba(0,105,92,.25)}
  .pk-btn.del{background:#c62828}
  .pk-btn.ghost{background:#e5e1ea;color:#3a3444}
  .pk-grid{width:100%;max-width:980px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .pk-grid .pk-card:first-child{grid-column:1/-1}
  .pk-wide{grid-column:1/-1}
  .pk-h{margin:0;padding:12px 16px;font-size:1rem;border-bottom:1px solid #e2dcec}
  .pk-h.teal{color:#00695c;background:linear-gradient(90deg,#e0f2f1,#fff)}
  .pk-h.violet{color:#6a1b9a;background:linear-gradient(90deg,#f3e5f5,#fff)}
  .pk-h.amber{color:#e65100;background:linear-gradient(90deg,#fff3e0,#fff)}
  .pk-h.orange{color:#e65100;background:linear-gradient(90deg,#fff3e0,#fff)}
  .pk-toolbar{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;background:#faf8fd;border-bottom:1px solid #e2dcec}
  .pk-selected{font-size:.85rem;font-weight:700;color:#e65100}
  .pk-scroll{max-height:300px;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:8px}
  .pk-scroll::-webkit-scrollbar{width:8px}
  .pk-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .pk-scroll::-webkit-scrollbar-thumb{background:#80cbc4;border-radius:8px}
  .pk-scroll::-webkit-scrollbar-thumb:hover{background:#00695c}
  .pk-empty{color:#94a3b8;text-align:center;padding:16px}
  .pk-row{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid #e2dcec;border-radius:10px;cursor:pointer;transition:background .12s,border-color .12s}
  .pk-row:hover{background:#f4fbf9}
  .pk-row.sel{background:#e0f2f1;border-color:#00695c}
  .pk-row-main{flex:1;display:flex;flex-direction:column}
  .pk-row-main small{color:#6b6478;font-size:.75rem}
  .pk-qty{font-weight:800;color:#00695c}
  .pk-form{display:flex;gap:8px;flex-wrap:wrap;padding:0 16px 16px}
  .pk-form input{flex:1;min-width:120px;padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.88rem;outline:none}
  .pk-form input:focus{border-color:#00695c;box-shadow:0 0 0 3px rgba(0,105,92,.15)}
  .pk-stock{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px;font-size:.86rem}
  .pk-stock small{color:#6b6478}
  .pk-stock.low{background:#ffebee;border-color:#ffcdd2;color:#c62828}
  .pk-stock.low small{color:#c62828}
  .pk-order{display:flex;gap:10px;align-items:center;padding:10px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px;cursor:pointer;transition:all .15s}
  .pk-order:hover{background:#fff3e0}
  .pk-order.sel{background:#fff3e0;border-color:#e65100}
  .pk-check{font-size:1.2rem}
  .pk-order-info{flex:1}
  .pk-oid{font-weight:bold;font-size:.95rem}
  .pk-platform{color:#666;font-size:.8rem;margin-bottom:4px}
  .pk-items{font-size:.8rem;color:#333}
  .pk-fab{position:sticky;bottom:0;padding:12px 16px;background:#fff3e0;border-top:1px solid #ffe0b2;display:flex;justify-content:center}
  .pk-toast{position:fixed;right:16px;bottom:16px;background:#2e7d32;color:#fff;font-weight:700;padding:12px 18px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:9999}
  @media(max-width:760px){.pk-grid{grid-template-columns:1fr}}
`;
