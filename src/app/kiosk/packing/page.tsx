"use client";

// =====================================================
// File: src/app/kiosk/packing/page.tsx
// TIMPA seluruh isi lama dengan kode ini.
// JANGAN ada "export" selain "export default" di file ini!
// Semua server action tetap di actions.ts.
// =====================================================

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { masukPacking, getMenuPacking, validasiKiosk, selesaiSesiPacking } from "./actions";
// ^ kalau file actions kamu bukan di folder ini, sesuaikan path import-nya

const SCRIPT_URL = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";

const MODEL_URLS = [
  "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights",
  "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights",
];

async function pilihModelUrl(): Promise<string> {
  for (const url of MODEL_URLS) {
    try {
      const r = await fetch(url + "/face_landmark_68_model-weights_manifest.json", { method: "HEAD" });
      if (r.ok) return url;
    } catch {}
  }
  return MODEL_URLS[0];
}

const kartu: CSSProperties = { background: "#1e293b", borderRadius: 12, padding: 16, display: "flex", flexDirection: "column", gap: 8 };
const input: CSSProperties = { padding: "10px 12px", borderRadius: 8, border: "1px solid #475569", background: "#0f172a", color: "#fff" };
const tombol: CSSProperties = { padding: "12px 20px", borderRadius: 8, border: "none", background: "#22c55e", color: "#fff", fontWeight: 700, cursor: "pointer" };
const tombolNonaktif: CSSProperties = { ...tombol, background: "#475569", cursor: "not-allowed" };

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

export default function PageKioskPacking() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceapiRef = useRef<any>(null);

  const [status, setStatus] = useState("Menyiapkan kamera...");
  const [jumlahWajah, setJumlahWajah] = useState(0);
  const [pesan, setPesan] = useState("");
  const [busy, setBusy] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [label, setLabel] = useState("");
  const [pending, setPending] = useState<any[]>([]);
  const [skus, setSkus] = useState<any[]>([]);

  const [pilihProduksi, setPilihProduksi] = useState("");
  const [wasteQty, setWasteQty] = useState("0");
  const [wasteReason, setWasteReason] = useState("");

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
        setStatus("Arahkan wajah ke kamera, lalu tekan tombol verifikasi.");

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

  const muatMenu = useCallback(async (t: string) => {
    const res = await getMenuPacking(t);
    if (!res.ok) {
      setToken(null);
      setPesan(res.message);
      return;
    }
    setNama(res.name || "");
    setLabel(res.label || "");
    setPending(res.pending || []);
    setSkus(res.skus || []);
  }, []);

  async function verifikasiWajah() {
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
      const res = await masukPacking(descriptor);
      if (!res.ok || !res.token) {
        setPesan(res.message || "Verifikasi gagal.");
        return;
      }
      setToken(res.token);
      await muatMenu(res.token);
    } catch (err) {
      setPesan("Gagal verifikasi: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  async function kirimValidasi() {
    if (!token) return;
    setBusy(true);
    setPesan("");
    try {
      const res = await validasiKiosk(token, pilihProduksi, Number(wasteQty || "0"), wasteReason);
      if (res.ok) {
        setPesan("Validasi berhasil disimpan.");
        setPilihProduksi("");
        setWasteQty("0");
        setWasteReason("");
        await muatMenu(token);
      } else {
        setPesan(res.message);
        if (res.expired) setToken(null);
      }
    } finally {
      setBusy(false);
    }
  }

  async function akhiriSesi() {
    if (token) await selesaiSesiPacking(token);
    setToken(null);
    setPending([]);
    setSkus([]);
    setPesan("");
  }

  return (
    <main style={{ minHeight: "100vh", background: "#0f172a", color: "#fff", fontFamily: "sans-serif", padding: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <h1 style={{ margin: 0 }}>Kiosk Packing</h1>

      {!token ? (
        <>
          <div style={{ position: "relative", width: 640, maxWidth: "90vw", aspectRatio: "4 / 3", border: "3px solid #38bdf8", borderRadius: 12, overflow: "hidden", transform: "scaleX(-1)", background: "#000" }}>
            <video ref={videoRef} muted playsInline style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
          </div>
          <p style={{ margin: 0 }}>{status}</p>
          <p style={{ margin: 0, fontWeight: 700, color: jumlahWajah > 0 ? "#4ade80" : "#f87171" }}>
            {jumlahWajah > 0 ? `Wajah terdeteksi: ${jumlahWajah}` : "Belum ada wajah terdeteksi"}
          </p>
          <button onClick={verifikasiWajah} disabled={busy || jumlahWajah === 0} style={busy || jumlahWajah === 0 ? tombolNonaktif : tombol}>
            {busy ? "Memverifikasi..." : "Verifikasi Wajah & Masuk Packing"}
          </button>
        </>
      ) : (
        <div style={{ width: "100%", maxWidth: 900, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>Halo, {nama} ({label})</h2>
            <button onClick={akhiriSesi} style={{ ...tombol, background: "#dc2626" }}>Akhiri Sesi</button>
          </div>

          <section style={kartu}>
            <h3 style={{ margin: 0 }}>Produksi Pending</h3>
            {pending.length === 0 && <p style={{ margin: 0 }}>Tidak ada produksi pending.</p>}
            {pending.map((p: any) => (
              <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: 8, border: "1px solid #334155", borderRadius: 8, cursor: "pointer", background: pilihProduksi === p.id ? "#1e3a8a" : "transparent" }}>
                <input type="radio" name="produksi" value={p.id} checked={pilihProduksi === p.id} onChange={() => setPilihProduksi(p.id)} />
                <span>
                  {p.products?.name} — qty {p.qty_produced}
                  {p.note ? ` (${p.note})` : ""} — oleh {p.employees?.name}
                </span>
              </label>
            ))}
          </section>

          <section style={kartu}>
            <h3 style={{ margin: 0 }}>Validasi Packing</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input type="number" min={0} value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} style={{ ...input, width: 110 }} />
              <input value={wasteReason} onChange={(e) => setWasteReason(e.target.value)} placeholder="Alasan waste (opsional)" style={{ ...input, flex: 1, minWidth: 200 }} />
              <button onClick={kirimValidasi} disabled={busy || !pilihProduksi} style={busy || !pilihProduksi ? tombolNonaktif : tombol}>
                {busy ? "Menyimpan..." : "Validasi"}
              </button>
            </div>
          </section>

          <section style={kartu}>
            <h3 style={{ margin: 0 }}>Stok SKU</h3>
            <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
              {skus.map((s: any) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #334155", padding: "4px 0" }}>
                  <span>{s.sku_code} — {s.products?.name}</span>
                  <span style={{ color: s.stock_qty <= s.min_stock ? "#f87171" : "#4ade80" }}>
                    {s.stock_qty} (min {s.min_stock})
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {pesan && <p style={{ background: "#334155", padding: "10px 16px", borderRadius: 8 }}>{pesan}</p>}
    </main>
  );
}
