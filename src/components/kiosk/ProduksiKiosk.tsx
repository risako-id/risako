"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { getFaceApi, captureDescriptor } from "@/lib/face";
import { masukProduksi, getMenuProduksi, laporProduksiKiosk, selesaiSesi } from "@/app/kiosk/produksi/actions";

const IDLE_MS = 5 * 60 * 1000;
const SCRIPT_URL = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URLS = [
  "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights",
  "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights",
];

function tglID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function pilihModelUrl(): Promise<string> {
  for (const url of MODEL_URLS) {
    try {
      const r = await fetch(url + "/face_landmark_68_model-weights_manifest.json", { method: "HEAD" });
      if (r.ok) return url;
    } catch {}
  }
  return MODEL_URLS[0];
}

function muatScriptFaceApi(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).faceapi) return resolve((window as any).faceapi);
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.onload = () => resolve((window as any).faceapi);
    script.onerror = () => reject(new Error("Gagal memuat script face-api.js"));
    document.head.appendChild(script);
  });
}

// ===== STYLES =====
const container: CSSProperties = { minHeight: "100vh", background: "#0f172a", color: "#e2e8f0", fontFamily: "system-ui, -apple-system, sans-serif", padding: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 };
const card: CSSProperties = { background: "#1e293b", borderRadius: 16, padding: 20, border: "1px solid #334155", boxShadow: "0 4px 6px rgba(0,0,0,0.1)" };
const input: CSSProperties = { padding: "12px 14px", borderRadius: 8, border: "1px solid #475569", background: "#0f172a", color: "#e2e8f0", fontSize: "0.95rem", outline: "none", transition: "border-color 0.2s" };
const tombolAktif: CSSProperties = { padding: "14px 24px", borderRadius: 8, border: "none", background: "linear-gradient(135deg, #22c55e, #16a34a)", color: "#fff", fontWeight: 700, fontSize: "1rem", cursor: "pointer", boxShadow: "0 4px 12px rgba(34,197,94,0.3)", transition: "transform 0.1s, filter 0.2s" };
const tombolNonaktif: CSSProperties = { ...tombolAktif, background: "#475569", cursor: "not-allowed", boxShadow: "none" };
const tombolMerah: CSSProperties = { ...tombolAktif, background: "linear-gradient(135deg, #dc2626, #b91c1c)", boxShadow: "0 4px 12px rgba(220,38,38,0.3)" };

export default function ProduksiKiosk() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceapiRef = useRef<any>(null);
  const lastAction = useRef<number>(Date.now());

  const [phase, setPhase] = useState<"gate" | "menu">("gate");
  const [status, setStatus] = useState("Menyiapkan kamera...");
  const [jumlahWajah, setJumlahWajah] = useState(0);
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

  // ===== INIT: auto-start kamera + load model =====
  useEffect(() => {
    let berhenti = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    async function mulai() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (berhenti || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        setStatus("Memuat model AI...");
        const faceapi = await muatScriptFaceApi();
        const MODEL_URL = await pilihModelUrl();
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        if (berhenti) return;
        faceapiRef.current = faceapi;
        setStatus("Arahkan wajah ke kamera...");

        intervalId = setInterval(async () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState !== 4 || !faceapiRef.current) return;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const deteksi = await faceapiRef.current.detectAllFaces(
            video,
            new faceapiRef.current.TinyFaceDetectorOptions()
          );
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            faceapiRef.current.draw.drawDetections(canvas, deteksi);
          }
          setJumlahWajah(deteksi.length);
        }, 150);
      } catch (err) {
        setStatus("Gagal: " + (err instanceof Error ? err.message : String(err)));
      }
    }

    mulai();
    return () => {
      berhenti = true;
      if (intervalId !== null) clearInterval(intervalId);
      (videoRef.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // ===== TOAST TIMER =====
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // ===== IDLE TIMER =====
  useEffect(() => {
    if (phase !== "menu") return;
    const iv = setInterval(() => {
      if (Date.now() - lastAction.current > IDLE_MS) {
        setToken(""); setWho(null); setPhase("gate");
        setStatus("Sesi berakhir. Arahkan wajah lagi...");
        setPesan("");
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [phase]);

  // ===== LOAD MENU =====
  async function loadMenu(tk: string) {
    const res = await getMenuProduksi(tk);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setToken(""); setWho(null); setPhase("gate"); setPesan(res.message); }
      else setPesan(res.message);
      return;
    }
    setWho({ name: res.name ?? "", label: res.label ?? "" });
    setSkus(res.skus ?? []);
    setRaws(res.raws ?? []);
    setHistory(res.history ?? []);
    setPesan("");
  }

  // ===== VERIFIKASI WAJAH =====
  async function verifikasi() {
    if (!faceapiRef.current || !videoRef.current) return;
    setBusy(true);
    setPesan("");
    try {
      const det = await faceapiRef.current
        .detectSingleFace(videoRef.current, new faceapiRef.current.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!det) {
        setPesan("Wajah tidak terlihat jelas. Coba lagi.");
        return;
      }
      const descriptor: number[] = Array.from(det.descriptor as Float32Array);
      const res = await masukProduksi(descriptor);
      if (!res.ok || !res.token) {
        setPesan(res.message || "Verifikasi gagal.");
        return;
      }
      const tk = res.token ?? "";
      setToken(tk);
      setPhase("menu");
      lastAction.current = Date.now();
      await loadMenu(tk);
    } catch (err) {
      setPesan("Gagal verifikasi: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  // ===== LAPOR PRODUKSI =====
  async function submit() {
    if (!skuId) { setSubmitMsg({ ok: false, text: "Pilih produk dulu." }); return; }
    const q = Number(qty);
    if (!q || q <= 0) { setSubmitMsg({ ok: false, text: "Jumlah harus lebih dari 0." }); return; }
    setBusy(true);
    setSubmitMsg(null);
    const res = await laporProduksiKiosk(token, skuId, q, note.trim());
    setBusy(false);
    lastAction.current = Date.now();
    if (!res.ok) {
      if (res.expired) { setToken(""); setWho(null); setPhase("gate"); setPesan(res.message); return; }
      setSubmitMsg({ ok: false, text: res.message });
      return;
    }
    setSubmitMsg({ ok: true, text: "Laporan produksi terkirim. Menunggu validasi QC." });
    setQty(""); setNote("");
    setToast("Laporan produksi tersimpan.");
    router.refresh();
    await loadMenu(token);
  }

  // ===== AKHIRI SESI =====
  async function finish() {
    await selesaiSesi(token);
    setToken(""); setWho(null); setPhase("gate");
    setStatus("Arahkan wajah ke kamera...");
    setPesan("");
  }

  // ===== RENDER: FASE VERIFIKASI =====
  if (phase === "gate") {
    return (
      <div style={container}>
        <h1 style={{ margin: 0, fontSize: "1.8rem", fontWeight: 800 }}>🍳 Menu Produksi</h1>
        <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.95rem" }}>Verifikasi wajah untuk masuk. Hanya divisi produksi yang masih dalam shift.</p>

        <div style={{ ...card, padding: 24, width: "100%", maxWidth: 640, textAlign: "center" }}>
          <div style={{ position: "relative", width: "100%", aspectRatio: "4 / 3", border: "3px solid #38bdf8", borderRadius: 12, overflow: "hidden", background: "#000" }}>
            <video ref={videoRef} muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
          </div>

          <p style={{ margin: "16px 0 8px", fontSize: "1rem", fontWeight: 600 }}>{status}</p>
          <p style={{ margin: 0, fontWeight: 700, fontSize: "1.1rem", color: jumlahWajah > 0 ? "#4ade80" : "#f87171" }}>
            {jumlahWajah > 0 ? `✓ Wajah terdeteksi: ${jumlahWajah}` : "Belum ada wajah terdeteksi"}
          </p>

          <button
            onClick={verifikasi}
            disabled={busy || jumlahWajah === 0}
            style={busy || jumlahWajah === 0 ? tombolNonaktif : tombolAktif}
          >
            {busy ? "Memverifikasi..." : "Verifikasi Wajah & Masuk Produksi"}
          </button>

          {pesan && <p style={{ marginTop: 16, padding: "12px 16px", background: "#7f1d1d", color: "#fecaca", borderRadius: 8, fontWeight: 600 }}>{pesan}</p>}
        </div>
      </div>
    );
  }

  // ===== RENDER: FASE MENU =====
  return (
    <div style={container}>
      {/* HEADER */}
      <div style={{ width: "100%", maxWidth: 960, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.6rem", fontWeight: 800 }}>🍳 Menu Produksi</h1>
          <p style={{ margin: "4px 0 0", color: "#94a3b8", fontSize: "0.9rem" }}>Halo, <strong style={{ color: "#e2e8f0" }}>{who?.name}</strong> · {who?.label}</p>
        </div>
        <button onClick={finish} style={tombolMerah}>⏹ Akhiri Sesi</button>
      </div>

      {/* GRID DASHBOARD */}
      <div style={{ width: "100%", maxWidth: 960, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: 20 }}>
        {/* KARTU: LAPOR PRODUKSI */}
        <div style={card}>
          <h2 style={{ margin: "0 0 16px", fontSize: "1.2rem", fontWeight: 700, color: "#22c55e" }}>📝 Lapor Hasil Produksi</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <select value={skuId} onChange={(e) => setSkuId(e.target.value)} style={input}>
              <option value="">-- Pilih Produk Jadi --</option>
              {skus.map((s) => <option key={s.id} value={s.id}>{s.products?.name} ({s.sku_code})</option>)}
            </select>
            <input type="number" min={1} placeholder="Jumlah (pcs)" value={qty} onChange={(e) => setQty(e.target.value)} style={input} />
            <input placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} style={input} />
            <button onClick={submit} disabled={busy} style={busy ? tombolNonaktif : tombolAktif}>
              {busy ? "Mengirim..." : "✅ Lapor Produksi"}
            </button>
          </div>
          {submitMsg && (
            <p style={{ marginTop: 12, padding: "10px 14px", background: submitMsg.ok ? "#14532d" : "#7f1d1d", color: submitMsg.ok ? "#bbf7d0" : "#fecaca", borderRadius: 8, fontWeight: 600 }}>
              {submitMsg.text}
            </p>
          )}
        </div>

        {/* KARTU: STOK BAHAN BAKU */}
        <div style={card}>
          <h2 style={{ margin: "0 0 16px", fontSize: "1.2rem", fontWeight: 700, color: "#f59e0b" }}>📦 Stok Bahan Baku</h2>
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {raws.length === 0 ? (
              <p style={{ color: "#64748b", textAlign: "center", padding: 20 }}>Belum ada bahan.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {raws.map((r) => (
                  <div key={r.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", background: Number(r.stock_qty) <= Number(r.min_stock) ? "#7f1d1d" : "#0f172a", borderRadius: 8, border: "1px solid #334155" }}>
                    <span style={{ fontWeight: 600 }}>{r.name}</span>
                    <span style={{ color: Number(r.stock_qty) <= Number(r.min_stock) ? "#fca5a5" : "#4ade80", fontWeight: 700 }}>
                      {r.stock_qty} {r.unit} <span style={{ color: "#64748b", fontSize: "0.85rem" }}>(min: {r.min_stock})</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* KARTU: RIWAYAT PRODUKSI */}
        <div style={{ ...card, gridColumn: "1 / -1" }}>
          <h2 style={{ margin: "0 0 16px", fontSize: "1.2rem", fontWeight: 700, color: "#3b82f6" }}>📋 Riwayat Produksi</h2>
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {history.length === 0 ? (
              <p style={{ color: "#64748b", textAlign: "center", padding: 20 }}>Belum ada riwayat.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {history.map((h) => (
                  <div key={h.id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: 12, padding: "10px 12px", background: "#0f172a", borderRadius: 8, border: "1px solid #334155", alignItems: "center" }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{h.products?.name}</div>
                      <div style={{ fontSize: "0.85rem", color: "#64748b" }}>{tglID(h.created_at)} · oleh {h.employees?.name}</div>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>{h.qty_produced} pcs</div>
                    <div style={{ padding: "4px 10px", borderRadius: 6, background: h.status === "pending" ? "#78350f" : "#14532d", color: h.status === "pending" ? "#fcd34d" : "#86efac", fontSize: "0.85rem", fontWeight: 700 }}>
                      {h.status === "pending" ? "⏳ QC" : "✅ Valid"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div style={{ position: "fixed", right: 16, bottom: 16, padding: "14px 20px", background: "#22c55e", color: "#fff", borderRadius: 10, fontWeight: 700, boxShadow: "0 8px 24px rgba(0,0,0,0.3)", zIndex: 10000 }}>
          {toast}
        </div>
      )}
    </div>
  );
}
