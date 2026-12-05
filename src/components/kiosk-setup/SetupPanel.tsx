"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { regenerateKioskToken } from "@/app/kiosk-setup/actions";

type Store = { id: string; name: string; kiosk_token: string };

const QR_CDN = "https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js";
let qrPromise: Promise<any> | null = null;
function getQR(): Promise<any> {
  if (qrPromise) return qrPromise;
  qrPromise = new Promise((resolve, reject) => {
    if ((window as any).QRCode) return resolve((window as any).QRCode);
    const s = document.createElement("script");
    s.src = QR_CDN;
    s.onload = () => resolve((window as any).QRCode);
    s.onerror = () => { qrPromise = null; reject(new Error("Gagal memuat pembuat QR.")); };
    document.head.appendChild(s);
  });
  return qrPromise;
}

export default function SetupPanel({ store }: { store: Store }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [origin, setOrigin] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [qrErr, setQrErr] = useState("");
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null);

  const activateUrl = origin ? `${origin}/kiosk/activate?t=${store.kiosk_token}` : "";

  useEffect(() => { setOrigin(window.location.origin); }, []);

  useEffect(() => {
    if (!activateUrl || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const QR = await getQR();
        if (cancelled || !canvasRef.current) return;
        await QR.toCanvas(canvasRef.current, activateUrl, {
          width: 200, margin: 1,
          color: { dark: "#241f31", light: "#ffffff" },
        });
        setQrErr("");
      } catch (e: any) {
        if (!cancelled) setQrErr(e.message);
      }
    })();
    return () => { cancelled = true; };
  }, [activateUrl]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(activateUrl);
      setToast({ msg: "Link aktivasi disalin.", type: "ok" });
    } catch {
      setToast({ msg: "Tidak bisa menyalin otomatis. Salin manual dari kotak link.", type: "err" });
    }
  }

  async function regen() {
    setBusy(true);
    const res = await regenerateKioskToken();
    setBusy(false);
    setConfirmRegen(false);
    if (res?.error) { setToast({ msg: res.error, type: "err" }); return; }
    setToast({ msg: "Token baru dibuat. Perangkat lama tetap terikat; pakai token baru untuk perangkat baru.", type: "ok" });
    router.refresh();
  }

  return (
    <div className="card kss-card" style={{ padding: 0, overflow: "hidden" }}>
      <style>{KSS_CSS}</style>
      <div className="kss-head">
        <div>
          <div className="kss-store">{store.name}</div>
          <div className="kss-sub">Token kiosk & link aktivasi perangkat</div>
        </div>
        <span className="kss-badge">Login-less</span>
      </div>

      <div className="kss-body">
        <div className="kss-qr">
          <canvas ref={canvasRef} className="kss-canvas" />
          {qrErr && <p className="kss-err">{qrErr} Gunakan link di samping.</p>}
          <p className="kss-qrhint">Scan dengan kamera perangkat kiosk</p>
        </div>

        <div className="kss-right">
          <label className="kss-label">Link aktivasi (buka sekali di perangkat kiosk)</label>
          <div className="kss-urlrow">
            <code className="kss-url">{activateUrl || "…"}</code>
            <button className="kss-btn info" onClick={copy} disabled={!activateUrl}>Salin</button>
          </div>

          <label className="kss-label" style={{ marginTop: 14 }}>Token toko</label>
          <div className="kss-urlrow">
            <code className="kss-url">{showToken ? store.kiosk_token : "•".repeat(Math.min(store.kiosk_token.length, 32))}</code>
            <button className="kss-btn ghost" onClick={() => setShowToken((v) => !v)}>{showToken ? "Sembunyikan" : "Lihat"}</button>
          </div>

          <div className="kss-steps">
            <div className="kss-step"><span>1</span> Buka link / scan QR di perangkat kiosk (HP/tablet dapur).</div>
            <div className="kss-step"><span>2</span> Perangkat terikat ke toko & otomatis masuk home kiosk.</div>
            <div className="kss-step"><span>3</span> Tambahkan ke layar utama agar terasa seperti aplikasi.</div>
            <div className="kss-step"><span>4</span> Staf memakai Absen / Produksi / Packing dengan verifikasi wajah.</div>
          </div>

          <div className="kss-regen">
            {confirmRegen ? (
              <>
                <span className="kss-warn">Ganti token? Perangkat lama tetap terikat.</span>
                <button className="kss-btn del" disabled={busy} onClick={regen}>{busy ? "…" : "Ya, ganti"}</button>
                <button className="kss-btn ghost" onClick={() => setConfirmRegen(false)}>Batal</button>
              </>
            ) : (
              <button className="kss-btn ghost" onClick={() => setConfirmRegen(true)}>🔄 Buat token baru</button>
            )}
          </div>
        </div>
      </div>

      {toast && <div className={`kss-toast ${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}

const KSS_CSS = `
  .kss-card { border-top:3px solid #4527a0; }
  .kss-head { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:16px 20px; background:linear-gradient(120deg,#ede7f6,#e8eaf6,#e0f7fa); border-bottom:1px solid #e2dcec; }
  .kss-store { font-weight:800; font-size:1.15rem; color:#241f31; }
  .kss-sub { font-size:0.8rem; color:#6b6478; }
  .kss-badge { font-size:0.7rem; font-weight:800; letter-spacing:.6px; text-transform:uppercase; color:#4527a0; background:#e5defc; padding:5px 12px; border-radius:999px; }
  .kss-body { display:grid; grid-template-columns:auto 1fr; gap:24px; padding:20px; }
  .kss-qr { text-align:center; }
  .kss-canvas { border-radius:12px; border:1px solid #e2dcec; box-shadow:0 8px 24px rgba(36,31,49,.12); background:#fff; }
  .kss-qrhint { font-size:0.75rem; color:#6b6478; margin:8px 0 0; }
  .kss-label { display:block; font-size:0.75rem; font-weight:700; letter-spacing:.4px; text-transform:uppercase; color:#4527a0; margin-bottom:6px; }
  .kss-urlrow { display:flex; gap:8px; align-items:stretch; }
  .kss-url { flex:1; background:#f6f2fb; border:1px solid #e2dcec; border-radius:8px; padding:10px 12px; font-size:0.78rem; color:#3a3444; word-break:break-all; overflow:auto; max-height:64px; }
  .kss-url::-webkit-scrollbar { height:6px; width:6px; }
  .kss-url::-webkit-scrollbar-track { background:#efeaf6; }
  .kss-url::-webkit-scrollbar-thumb { background:#9575cd; border-radius:6px; }
  .kss-btn { padding:9px 14px; border:none; border-radius:8px; cursor:pointer; color:#fff; font-weight:700; font-size:0.8rem; transition:filter .12s, transform .06s; white-space:nowrap; }
  .kss-btn:hover { filter:brightness(1.1); }
  .kss-btn:active { transform:scale(.97); }
  .kss-btn:disabled { opacity:.55; cursor:not-allowed; }
  .kss-btn.info { background:#1565c0; }
  .kss-btn.del { background:#c62828; }
  .kss-btn.ghost { background:#e5e1ea; color:#3a3444; }
  .kss-steps { margin-top:18px; display:flex; flex-direction:column; gap:8px; }
  .kss-step { display:flex; gap:10px; align-items:flex-start; font-size:0.85rem; color:#3a3444; }
  .kss-step span { flex:0 0 22px; height:22px; border-radius:50%; background:linear-gradient(120deg,#4527a0,#283593); color:#fff; font-weight:800; font-size:0.75rem; display:flex; align-items:center; justify-content:center; }
  .kss-regen { margin-top:18px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .kss-warn { font-size:0.78rem; color:#e65100; font-weight:700; }
  .kss-err { background:#ffebee; color:#c62828; padding:8px 10px; border-radius:8px; font-size:0.78rem; font-weight:600; }
  .kss-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); max-width:min(90vw,420px); }
  .kss-toast.ok { background:#2e7d32; }
  .kss-toast.err { background:#c62828; }
  @media (max-width:700px){ .kss-body { grid-template-columns:1fr; } .kss-qr { order:-1; } }
`;
