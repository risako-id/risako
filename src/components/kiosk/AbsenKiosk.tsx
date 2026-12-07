"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getFaceApi, captureDescriptor } from "@/lib/face";
import { absenKiosk } from "@/app/kiosk/absen/actions";

function jamID(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function AbsenKiosk() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faRef = useRef<any>(null);
  const gateActive = useRef(false);
  const entering = useRef(false);
  const cooldown = useRef(0);

  const [status, setStatus] = useState("Menyiapkan kamera…");
  const [faces, setFaces] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState("");
  const [result, setResult] = useState<any>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      gateActive.current = true;
      setStatus("Arahkan wajah — absen otomatis saat terdeteksi.");
      setPesan("");
    } catch {
      setStatus("Kamera tidak bisa diakses. Izinkan kamera & pakai HTTPS.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    let iv: ReturnType<typeof setInterval> | null = null;
    (async () => {
      try {
        const fa = await getFaceApi();
        if (cancelled) return;
        faRef.current = fa;
        await startCamera();
        iv = setInterval(async () => {
          const video = videoRef.current, canvas = canvasRef.current, fa2 = faRef.current;
          if (!video || !canvas || !fa2 || video.readyState !== 4) return;
          canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          const det = await fa2.detectAllFaces(video, new fa2.TinyFaceDetectorOptions());
          const ctx = canvas.getContext("2d");
          if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); fa2.draw.drawDetections(canvas, det); }
          setFaces(det.length);
          if (gateActive.current && !entering.current && !result && det.length > 0 && Date.now() > cooldown.current) {
            entering.current = true; setBusy(true); setPesan("");
            try {
              const d = await captureDescriptor(fa2, video);
              if (!d) { cooldown.current = Date.now() + 1500; setPesan("Wajah kurang jelas, coba lagi…"); }
              else {
                const res = await absenKiosk(Array.from(d.descriptor));
                if (res.ok) {
                  gateActive.current = false; stopCamera();
                  setResult(res); setCountdown(5);
                } else {
                  cooldown.current = Date.now() + 3000;
                  setPesan(res.message ?? "Absen gagal. Coba lagi.");
                }
              }
            } catch (e: any) { cooldown.current = Date.now() + 3000; setPesan(e?.message ?? "Terjadi kesalahan."); }
            finally { entering.current = false; setBusy(false); }
          }
        }, 150);
      } catch (e: any) {
        if (!cancelled) setStatus("Gagal: " + (e?.message ?? String(e)));
      }
    })();
    return () => { cancelled = true; gateActive.current = false; if (iv) clearInterval(iv); stopCamera(); };
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { router.push("/kiosk"); return; }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  function nextPerson() {
    setResult(null); setCountdown(null); setPesan(""); setFaces(0);
    startCamera();
  }

  return (
    <div className="ab-card">
      <style>{CSS}</style>
      <div className="ab-head">
        <span className="ab-ico">🕐</span>
        <div>
          <h1>Absensi Karyawan</h1>
          <p>Kamera aktif otomatis. Absen otomatis saat wajah terdeteksi.</p>
        </div>
        <div className="ab-clock">
          <strong>{clock.toLocaleTimeString("id-ID")}</strong>
          <small>{clock.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</small>
        </div>
      </div>

      {!result ? (
        <>
          <div className="ab-video-box">
            <video ref={videoRef} muted playsInline />
            <canvas ref={canvasRef} />
            <span className={`ab-live ${faces > 0 ? "on" : ""}`}>{faces > 0 ? "WAJAH TERDETEKSI" : "MENCARI WAJAH…"}</span>
          </div>
          <p className="ab-status">{busy ? "Memproses absen…" : status}</p>
          <div className="ab-facebar"><i style={{ width: faces > 0 ? "100%" : "12%" }} /></div>
          {pesan && <p className="ab-err">{pesan}</p>}
          <p className="ab-hint">Klik pertama = Clock IN · klik berikutnya = Clock OUT (dilindungi jeda 1 menit).</p>
        </>
      ) : (
        <div className="ab-result">
          <div className="ab-result-emoji">{result.type === "in" ? "👋" : "🏠"}</div>
          <h2>Halo, {result.name}!</h2>
          <p className="ab-result-label">{result.label}</p>
          <div className={`ab-result-type ${result.type}`}>
            {result.type === "in" ? "CLOCK IN" : "CLOCK OUT"} · {jamID(result.time)}
          </div>
         
