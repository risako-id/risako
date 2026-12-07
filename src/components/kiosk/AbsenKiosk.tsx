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
          <p className="ab-count">Kembali ke home kiosk dalam {countdown ?? 0} detik…</p>
          <div className="ab-result-btns">
            <button className="ab-btn ghost" onClick={() => router.push("/kiosk")}>← Home sekarang</button>
            <button className="ab-btn primary" onClick={nextPerson}>👤 Absen orang berikutnya</button>
          </div>
        </div>
      )}
    </div>
  );
}

const CSS = `
  .ab-card{background:#fff;border:1px solid #e2dcec;border-top:3px solid #6a1b9a;border-radius:14px;box-shadow:0 2px 10px rgba(36,31,49,.08);padding:22px;text-align:center}
  .ab-head{display:flex;gap:12px;align-items:center;text-align:left;margin-bottom:16px;flex-wrap:wrap}
  .ab-ico{font-size:2rem;background:linear-gradient(120deg,#f3e5f5,#ede7f6);border-radius:12px;padding:10px}
  .ab-head h1{margin:0;font-size:1.35rem;color:#6a1b9a}
  .ab-head p{margin:2px 0 0;color:#6b6478;font-size:.83rem}
  .ab-clock{margin-left:auto;text-align:right}
  .ab-clock strong{display:block;font-family:ui-monospace,monospace;font-size:1.3rem;color:#241f31}
  .ab-clock small{color:#6b6478;font-size:.72rem}
  .ab-video-box{position:relative;width:100%;aspect-ratio:4/3;border:3px solid #6a1b9a;border-radius:12px;overflow:hidden;background:#000}
  .ab-video-box video,.ab-video-box canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .ab-live{position:absolute;top:10px;left:10px;font-size:.68rem;font-weight:800;letter-spacing:1px;padding:5px 10px;border-radius:999px;background:rgba(198,40,40,.85);color:#fff}
  .ab-live.on{background:rgba(46,125,50,.9)}
  .ab-status{margin:14px 0 8px;font-weight:700;color:#6a1b9a;font-size:.9rem}
  .ab-facebar{height:6px;background:#e2dcec;border-radius:999px;overflow:hidden}
  .ab-facebar i{display:block;height:100%;background:linear-gradient(90deg,#8e24aa,#2e7d32);transition:width .3s}
  .ab-err{background:#ffebee;color:#c62828;padding:10px 12px;border-radius:8px;font-weight:600;font-size:.83rem;margin:12px 0 0}
  .ab-hint{color:#94a3b8;font-size:.75rem;margin:12px 0 0}
  .ab-result{padding:10px 0}
  .ab-result-emoji{font-size:3rem}
  .ab-result h2{margin:6px 0 2px;color:#241f31}
  .ab-result-label{margin:0 0 12px;color:#6b6478;font-size:.85rem}
  .ab-result-type{display:inline-block;padding:10px 22px;border-radius:999px;font-weight:900;letter-spacing:1px;font-size:1rem}
  .ab-result-type.in{background:#e8f5e9;color:#2e7d32;border:1px solid #c8e6c9}
  .ab-result-type.out{background:#fff3e0;color:#e65100;border:1px solid #ffe0b2}
  .ab-count{color:#6b6478;font-size:.8rem;margin:14px 0}
  .ab-result-btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
  .ab-btn{padding:11px 18px;border:none;border-radius:8px;cursor:pointer;color:#fff;font-weight:700;font-size:.85rem;transition:filter .12s,transform .06s}
  .ab-btn:hover{filter:brightness(1.1)} .ab-btn:active{transform:scale(.97)}
  .ab-btn.primary{background:linear-gradient(120deg,#6a1b9a,#4527a0);box-shadow:0 4px 12px rgba(106,27,154,.25)}
  .ab-btn.ghost{background:#e5e1ea;color:#3a3444}
  @media(max-width:560px){.ab-clock{margin-left:0;text-align:left;width:100%}}
`;
