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
  const [skus, setSkus] = useState<any[]>([]);
  const [raws, setRaws] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [skuId, setSkuId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function loadMenu(tk: string) {
    const res = await getMenuProduksi(tk);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { router.push("/kiosk"); return; }
      setPesan(res.message); return;
    }
    setWho({ name: res.name ?? "", label: res.label ?? "" });
    setSkus(res.skus ?? []); setRaws(res.raws ?? []); setHistory(res.history ?? []);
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
                const res = await masukProduksi(Array.from(d.descriptor));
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

  async function submit() {
    if (!skuId) { setSubmitMsg({ ok: false, text: "Pilih produk dulu." }); return; }
    const q = Number(qty);
    if (!q || q <= 0) { setSubmitMsg({ ok: false, text: "Jumlah harus lebih dari 0." }); return; }
    setBusy(true); setSubmitMsg(null);
    const res = await laporProduksiKiosk(token, skuId, q, note.trim());
    setBusy(false); lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { router.push("/kiosk"); return; }
      setSubmitMsg({ ok: false, text: res.message }); return;
    }
    setSubmitMsg({ ok: true, text: "Laporan produksi terkirim. Menunggu validasi QC." });
    setQty(""); setNote("");
    setToast("Laporan produksi tersimpan.");
    router.refresh();
    await loadMenu(token);
  }

  async function finish() {
    await selesaiSesi(token);
    router.push("/kiosk");
  }

  if (phase === "gate") {
    return (
      <div className="pr-wrap">
        <style>{CSS}</style>
        <div className="pr-card pr-gate">
          <div className="pr-gate-head">
            <span className="pr-ico">🍳</span>
            <div>
              <h1>Kiosk Produksi</h1>
              <p>Kamera aktif otomatis. Masuk otomatis saat wajah terdeteksi.</p>
            </div>
          </div>
          <div className="pr-video-box">
            <video ref={videoRef} muted playsInline />
            <canvas ref={canvasRef} />
            <span className={`pr-live ${faces > 0 ? "on" : ""}`}>{faces > 0 ? "WAJAH TERDETEKSI" : "MENCARI WAJAH…"}</span>
          </div>
          <p className="pr-status">{busy ? "Memverifikasi wajah…" : status}</p>
          <div className="pr-facebar"><i style={{ width: faces > 0 ? "100%" : "12%" }} /></div>
          {pesan && <p className="pr-err">{pesan}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="pr-wrap">
      <style>{CSS}</style>
      <div className="pr-banner">
        <div><span className="pr-dot" /> Aktif: <strong>{who?.name}</strong> · {who?.label}</div>
        <div className="pr-banner-btns">
          <button className="pr-btn ghost" onClick={() => loadMenu(token)}>🔄 Muat Ulang</button>
          <button className="pr-btn del" onClick={finish}>⏹ Akhiri Sesi</button>
        </div>
      </div>

      <div className="pr-grid">
        <div className="pr-card">
          <h2 className="pr-h orange">📝 Lapor Hasil Produksi</h2>
          <div className="pr-form">
            <select value={skuId} onChange={(e) => setSkuId(e.target.value)}>
              <option value="">-- Pilih Produk Jadi --</option>
              {skus.map((s) => <option key={s.id} value={s.id}>{s.products?.name} ({s.sku_code})</option>)}
            </select>
            <input type="number" min={1} placeholder="Jumlah (pcs)" value={qty} onChange={(e) => setQty(e.target.value)} />
            <input placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="pr-btn primary" disabled={busy} onClick={submit}>{busy ? "Mengirim…" : "✅ Lapor Produksi"}</button>
          </div>
          {submitMsg && <p className={submitMsg.ok ? "pr-ok" : "pr-err"} style={{ margin: "0 16px 16px" }}>{submitMsg.text}</p>}
        </div>

        <div className="pr-card">
          <h2 className="pr-h amber">📦 Stok Bahan Baku</h2>
          <div className="pr-scroll">
            {raws.length === 0 && <p className="pr-empty">Belum ada bahan.</p>}
            {raws.map((r) => (
              <div key={r.id} className={`pr-stock ${Number(r.stock_qty) <= Number(r.min_stock) ? "low" : ""}`}>
                <span>{r.name}</span>
                <strong>{r.stock_qty} {r.unit} <small>/ min {r.min_stock}</small></strong>
              </div>
            ))}
          </div>
        </div>

        <div className="pr-card pr-wide">
          <h2 className="pr-h blue">📋 Riwayat Produksi</h2>
          <div className="pr-scroll">
            {history.length === 0 && (
              <div className="pr-empty-state">
                <div style={{ fontSize: "2.5rem", marginBottom: 8 }}>📭</div>
                <p style={{ margin: 0, fontWeight: 600 }}>Belum ada riwayat produksi.</p>
                <p style={{ margin: "4px 0 0", fontSize: ".8rem", color: "#6b6478" }}>
                  Laporan produksi akan muncul di sini setelah kamu lapor.
                </p>
              </div>
            )}
            {history.map((h) => {
              const workers = (h as any).workers || [];
              let workerNames = workers.map((w: any) => w.employees?.name).filter(Boolean).join(", ");
              // Fallback: kalau workers kosong (order lama), gunakan submitter sebagai pekerja tunggal
              if (!workerNames && h.employees?.name) {
                workerNames = h.employees.name;
              }
              return (
                <div key={h.id} className="pr-hist">
                  <div className="pr-hist-main">
                    <strong>{h.products?.name || "Produk tidak diketahui"}</strong>
                    <small>
                      {tglID(h.created_at)} · Oleh {h.employees?.name || "-"}
                      {h.validator?.name ? ` · QC: ${h.validator.name}` : ""}
                    </small>
                    {workerNames && (
                      <small style={{ color: "#6a1b9a", fontWeight: 600, marginTop: 2, display: "block" }}>
                        👷 {workerNames}
                      </small>
                    )}
                  </div>
                  <span className="pr-qty">{h.qty_produced} pcs</span>
                  <span className={`pr-badge ${h.status === "pending" ? "wait" : "done"}`}>
                    {h.status === "pending" ? "⏳ QC" : "✅ Valid"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {toast && <div className="pr-toast">{toast}</div>}
    </div>
  );
}

const CSS = `
  .pr-wrap{min-height:100vh;background:#f6f4fa;color:#241f31;font-family:system-ui,-apple-system,sans-serif;padding:20px;display:flex;flex-direction:column;align-items:center;gap:16px}
  .pr-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #e65100;border-radius:14px;box-shadow:0 2px 10px rgba(36,31,49,.08);width:100%;overflow:hidden}
  .pr-gate{max-width:620px;padding:22px;text-align:center}
  .pr-gate-head{display:flex;gap:12px;align-items:center;text-align:left;margin-bottom:16px}
  .pr-ico{font-size:2rem;background:linear-gradient(120deg,#fff3e0,#ffe0b2);border-radius:12px;padding:10px}
  .pr-gate-head h1{margin:0;font-size:1.4rem;color:#bf360c}
  .pr-gate-head p{margin:2px 0 0;color:#6b6478;font-size:.85rem}
  .pr-video-box{position:relative;width:100%;aspect-ratio:4/3;border:3px solid #e65100;border-radius:12px;overflow:hidden;background:#000}
  .pr-video-box video,.pr-video-box canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .pr-live{position:absolute;top:10px;left:10px;font-size:.68rem;font-weight:800;letter-spacing:1px;padding:5px 10px;border-radius:999px;background:rgba(198,40,40,.85);color:#fff}
  .pr-live.on{background:rgba(46,125,50,.9)}
  .pr-status{margin:14px 0 8px;font-weight:700;color:#e65100;font-size:.9rem}
  .pr-facebar{height:6px;background:#e2dcec;border-radius:999px;overflow:hidden}
  .pr-facebar i{display:block;height:100%;background:linear-gradient(90deg,#ef6c00,#2e7d32);transition:width .3s}
  .pr-err{background:#ffebee;color:#c62828;padding:10px 12px;border-radius:8px;font-weight:600;font-size:.83rem;margin:12px 0 0}
  .pr-ok{background:#e8f5e9;color:#2e7d32;padding:10px 12px;border-radius:8px;font-weight:600;font-size:.83rem}
  .pr-banner{width:100%;max-width:980px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px;border-radius:12px;background:linear-gradient(120deg,#fff3e0,#ffe0b2);border:1px solid #f3d9b8;font-size:.9rem}
  .pr-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#2e7d32;margin-right:6px;animation:prPulse 1.6s infinite}
  @keyframes prPulse{0%,100%{opacity:1}50%{opacity:.35}}
  .pr-banner-btns{display:flex;gap:8px}
  .pr-btn{padding:9px 14px;border:none;border-radius:8px;cursor:pointer;color:#fff;font-weight:700;font-size:.82rem;transition:filter .12s,transform .06s}
  .pr-btn:hover{filter:brightness(1.1)} .pr-btn:active{transform:scale(.97)} .pr-btn:disabled{opacity:.55;cursor:not-allowed}
  .pr-btn.primary{background:linear-gradient(120deg,#e65100,#bf360c);box-shadow:0 4px 12px rgba(230,81,0,.25)}
  .pr-btn.del{background:#c62828}
  .pr-btn.ghost{background:#e5e1ea;color:#3a3444}
  .pr-grid{width:100%;max-width:980px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
  .pr-wide{grid-column:1/-1}
  .pr-h{margin:0;padding:12px 16px;font-size:1rem;border-bottom:1px solid #e2dcec}
  .pr-h.orange{color:#bf360c;background:linear-gradient(90deg,#fff3e0,#fff)}
  .pr-h.amber{color:#e65100;background:linear-gradient(90deg,#fff8e1,#fff)}
  .pr-h.blue{color:#1565c0;background:linear-gradient(90deg,#e3f2fd,#fff)}
  .pr-form{display:grid;grid-template-columns:2fr 1fr 2fr auto;gap:10px;padding:16px}
  .pr-form select,.pr-form input{padding:10px;border:1px solid #d8d5e0;border-radius:8px;font-size:.88rem;outline:none;background:#fff}
  .pr-form select:focus,.pr-form input:focus{border-color:#e65100;box-shadow:0 0 0 3px rgba(230,81,0,.15)}
  .pr-scroll{max-height:300px;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:8px}
  .pr-scroll::-webkit-scrollbar{width:8px}
  .pr-scroll::-webkit-scrollbar-track{background:#efeaf6}
  .pr-scroll::-webkit-scrollbar-thumb{background:#ffb74d;border-radius:8px}
  .pr-scroll::-webkit-scrollbar-thumb:hover{background:#e65100}
  .pr-empty{color:#94a3b8;text-align:center;padding:16px}
  .pr-empty-state{text-align:center;padding:24px 16px;color:#6b6478}
  .pr-stock{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px;font-size:.86rem}
  .pr-stock small{color:#6b6478}
  .pr-stock.low{background:#ffebee;border-color:#ffcdd2;color:#c62828}
  .pr-stock.low small{color:#c62828}
  .pr-hist{display:flex;gap:10px;align-items:center;padding:10px 12px;background:#faf8fd;border:1px solid #e2dcec;border-radius:10px;font-size:.86rem}
  .pr-hist-main{flex:1;display:flex;flex-direction:column}
  .pr-hist-main small{color:#6b6478;font-size:.75rem}
  .pr-qty{font-weight:800;color:#bf360c}
  .pr-badge{padding:4px 10px;border-radius:6px;font-size:.75rem;font-weight:800}
  .pr-badge.wait{background:#fff3e0;color:#e65100}
  .pr-badge.done{background:#e8f5e9;color:#2e7d32}
  .pr-toast{position:fixed;right:16px;bottom:16px;background:#2e7d32;color:#fff;font-weight:700;padding:12px 18px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:9999}
  @media(max-width:760px){.pr-grid{grid-template-columns:1fr}.pr-form{grid-template-columns:1fr}}
`;
