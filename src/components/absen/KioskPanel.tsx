"use client";
import { useEffect, useRef, useState } from "react";
import { absen } from "@/app/absen/actions";

const FACEAPI_CDN = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights";

function loadFaceApi(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).faceapi) return resolve((window as any).faceapi);
    const s = document.createElement("script");
    s.src = FACEAPI_CDN;
    s.onload = () => resolve((window as any).faceapi);
    s.onerror = () => reject(new Error("Gagal memuat face-api dari CDN (cek internet)."));
    document.head.appendChild(s);
  });
}

export default function KioskPanel() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [faceapi, setFaceapi] = useState<any>(null);
  const [status, setStatus] = useState("Memuat library wajah...");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach(tr => tr.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const fa = await loadFaceApi();
        setStatus("Memuat model wajah...");
        await Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          fa.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          fa.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        if (cancelled) return;
        setFaceapi(fa);
        setStatus("Siap. Nyalakan kamera, lalu Absen.");
      } catch (e: any) {
        setStatus("Gagal memuat face-api: " + e.message);
      }
    })();
    return () => { cancelled = true; stopCamera(); };
  }, []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus("Kamera aktif. Hadapkan wajah lalu tekan Absen.");
    } catch {
      setStatus("Kamera tidak bisa diakses. Izinkan kamera & pakai HTTPS.");
    }
  }

  async function doAbsen() {
    if (!faceapi || !videoRef.current) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setResult({ ok: false, message: "PIN harus 4-6 digit angka." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const det = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!det) {
        setResult({ ok: false, message: "Wajah tidak terdeteksi. Hadapkan wajah ke tengah & cukup cahaya." });
      } else {
        const res = await absen(Array.from(det.descriptor), pin);
        setResult(res as any);
        if ((res as any).ok) setPin("");
      }
    } catch (e: any) {
      setResult({ ok: false, message: "Error: " + e.message });
    }
    setBusy(false);
  }

  return (
    <div className="card" style={{ padding: 16, textAlign: 'center' }}>
      <div style={{ fontSize: '2rem', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {clock.toLocaleTimeString('id-ID')}
      </div>
      <div style={{ color: '#666', marginBottom: 12 }}>
        {clock.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </div>

      <p style={{ fontWeight: 'bold', color: faceapi ? '#2e7d32' : '#f57c00' }}>{status}</p>

      <video ref={videoRef} muted playsInline style={{ width: '100%', maxWidth: 480, background: '#000', borderRadius: 8, margin: '12px auto' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320, margin: '0 auto' }}>
        <input
          type="password"
          inputMode="numeric"
          placeholder="PIN pribadi"
          value={pin}
          onChange={e => setPin(e.target.value)}
          style={{ padding: 12, fontSize: '1.1rem', textAlign: 'center', letterSpacing: 4 }}
        />
        <button type="button" onClick={startCamera} style={{ padding: 12, background: '#1565c0', color: '#fff', border: 'none', borderRadius: 4 }}>
          🎥 Nyalakan Kamera
        </button>
        <button type="button" onClick={doAbsen} disabled={!faceapi || busy} style={{ padding: 14, background: '#2e7d32', color: '#fff', border: 'none', borderRadius: 4, fontSize: '1.1rem', fontWeight: 'bold' }}>
          {busy ? "Memproses..." : "✅ ABSEN (Wajah + PIN)"}
        </button>
      </div>

      {result && (
        <div style={{
          marginTop: 16, padding: 14, borderRadius: 8, fontWeight: 'bold',
          background: result.ok ? '#e8f5e9' : '#ffebee',
          color: result.ok ? '#2e7d32' : '#c62828',
        }}>
          {result.ok
            ? `👋 Halo ${(result as any).name}! ${(result as any).type === 'in' ? 'Clock IN' : 'Clock OUT'} pukul ${new Date((result as any).time).toLocaleTimeString('id-ID')}`
            : result.message}
        </div>
      )}
    </div>
  );
}
