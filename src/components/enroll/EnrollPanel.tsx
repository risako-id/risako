"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { simpanEnroll } from "@/app/enroll/actions";

const FACEAPI_CDN = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights";

type Emp = { id: string; name: string; role: string; hasFace: boolean; hasPin: boolean };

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

export default function EnrollPanel({ employees }: { employees: Emp[] }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [faceapi, setFaceapi] = useState<any>(null);
  const [status, setStatus] = useState("Memuat library wajah...");
  const [empId, setEmpId] = useState("");
  const [samples, setSamples] = useState<number[][]>([]);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop());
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
        setStatus("Siap. Pilih karyawan, nyalakan kamera, ambil 3 sampel wajah.");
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
      setStatus("Kamera aktif. Arahkan wajah ke tengah lalu klik Ambil Sampel.");
    } catch {
      setStatus("Kamera tidak bisa diakses. Pastikan izin kamera diberikan dan halaman dibuka via HTTPS.");
    }
  }

  async function capture() {
    if (!faceapi || !videoRef.current) return;
    setBusy(true); setMsg("");
    try {
      const det = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!det) {
        setMsg("Wajah tidak terdeteksi. Pastikan wajah terlihat jelas & cahaya cukup.");
      } else {
        setSamples(s => [...s, Array.from(det.descriptor)]);
        setMsg(`Sampel terkumpul: ${samples.length + 1} (ideal 3)`);
      }
    } catch (e: any) {
      setMsg("Error: " + e.message);
    }
    setBusy(false);
  }

  async function save() {
    if (!empId) { setMsg("Pilih karyawan dulu."); return; }
    if (samples.length === 0) { setMsg("Ambil minimal 1 sampel wajah."); return; }
    if (!/^\d{4,6}$/.test(pin)) { setMsg("PIN harus 4-6 digit angka."); return; }
    if (pin !== pin2) { setMsg("Konfirmasi PIN tidak sama."); return; }

    const n = samples[0].length;
    const avg = Array.from({ length: n }, (_, i) => samples.reduce((s, d) => s + d[i], 0) / samples.length);

    setBusy(true); setMsg("Menyimpan...");
    try {
      await simpanEnroll(empId, avg, pin);
      setMsg("✅ Tersimpan! Wajah & PIN karyawan sudah terdaftar.");
      setSamples([]); setPin(""); setPin2("");
      router.refresh();
    } catch (e: any) {
      setMsg("Gagal: " + e.message);
    }
    setBusy(false);
  }

  return (
    <div className="card" style={{ padding: 16 }}>
      <p style={{ fontWeight: 'bold', color: faceapi ? '#2e7d32' : '#f57c00' }}>{status}</p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <select value={empId} onChange={e => { setEmpId(e.target.value); setSamples([]); }} style={{ padding: 10 }}>
          <option value="">-- Pilih Karyawan --</option>
          {employees.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
        </select>

        <video ref={videoRef} muted playsInline style={{ width: '100%', maxWidth: 480, background: '#000', borderRadius: 8 }} />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={startCamera} style={{ padding: '10px 14px', background: '#1565c0', color: '#fff', border: 'none', borderRadius: 4 }}>🎥 Nyalakan Kamera</button>
          <button type="button" onClick={capture} disabled={!faceapi || busy} style={{ padding: '10px 14px', background: '#555', color: '#fff', border: 'none', borderRadius: 4 }}>📸 Ambil Sampel ({samples.length})</button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input type="password" inputMode="numeric" placeholder="PIN (4-6 digit)" value={pin} onChange={e => setPin(e.target.value)} style={{ flex: 1, padding: 10 }} />
          <input type="password" inputMode="numeric" placeholder="Ulangi PIN" value={pin2} onChange={e => setPin2(e.target.value)} style={{ flex: 1, padding: 10 }} />
        </div>

        <button type="button" onClick={save} disabled={busy} style={{ padding: 12, background: '#2e7d32', color: '#fff', border: 'none', borderRadius: 4, fontWeight: 'bold' }}>
          💾 Simpan Wajah & PIN
        </button>

        {msg && <p style={{ color: msg.startsWith('✅') ? '#2e7d32' : '#c62828', fontWeight: 'bold' }}>{msg}</p>}
      </div>

      <h3 style={{ marginTop: 24 }}>Status Enrollment</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #ddd' }}>
            <th style={{ textAlign: 'left', padding: 8 }}>Nama</th>
            <th style={{ textAlign: 'left', padding: 8 }}>Divisi</th>
            <th style={{ textAlign: 'center', padding: 8 }}>Wajah</th>
            <th style={{ textAlign: 'center', padding: 8 }}>PIN</th>
          </tr>
        </thead>
        <tbody>
          {employees.map(e => (
            <tr key={e.id} style={{ borderBottom: '1px solid #eee' }}>
              <td style={{ padding: 8 }}>{e.name}</td>
              <td style={{ padding: 8 }}>{e.role}</td>
              <td style={{ padding: 8, textAlign: 'center' }}>{e.hasFace ? '✅' : '❌'}</td>
              <td style={{ padding: 8, textAlign: 'center' }}>{e.hasPin ? '✅' : '❌'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
