"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { simpanWajah, hapusWajah } from "@/app/enroll/actions";

type Emp = { id: string; name: string; role: string; hasFace: boolean };
type Toast = { msg: string; type: "ok" | "err"; undo?: { id: string; embedding: number[] } } | null;

const FACEAPI_CDN = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js";
const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights";

let facePromise: Promise<any> | null = null;
function getFaceApi(): Promise<any> {
  if (facePromise) return facePromise;
  facePromise = new Promise((resolve, reject) => {
    if ((window as any).faceapi) return resolve((window as any).faceapi);
    const s = document.createElement("script");
    s.src = FACEAPI_CDN;
    s.onload = async () => {
      try {
        const fa = (window as any).faceapi;
        await Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          fa.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          fa.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        resolve(fa);
      } catch (e) {
        facePromise = null;
        reject(e);
      }
    };
    s.onerror = () => {
      facePromise = null;
      reject(new Error("Gagal memuat face-api dari CDN (cek internet)."));
    };
    document.head.appendChild(s);
  });
  return facePromise;
}

const ROLE_LABEL: Record<string, string> = {
  produksi: "Produksi",
  penjualan: "Penjualan",
  owner: "Owner",
};

function EnrollModal({
  emp,
  onClose,
  onSaved,
}: {
  emp: Emp;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [fa, setFa] = useState<any>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [err, setErr] = useState("");
  const [samples, setSamples] = useState<{ desc: number[]; thumb: string }[]>([]);
  const [busy, setBusy] = useState(false);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPhase("ready");
      setErr("");
    } catch {
      setPhase("error");
      setErr("Kamera tidak bisa diakses. Izinkan kamera & pastikan halaman HTTPS.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lib = await getFaceApi();
        if (cancelled) return;
        setFa(lib);
        await startCamera();
      } catch (e: any) {
        if (!cancelled) {
          setPhase("error");
          setErr(e.message);
        }
      }
    })();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      stopCamera();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  async function capture() {
    if (!fa || !videoRef.current || phase !== "ready") return;
    setBusy(true);
    setErr("");
    try {
      const det = await fa
        .detectSingleFace(
          videoRef.current,
          new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
        )
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!det) {
        setErr("Wajah tidak terdeteksi. Hadapkan wajah ke tengah & cukup cahaya.");
      } else {
        const c = document.createElement("canvas");
        c.width = 120;
        c.height = 90;
        c.getContext("2d")?.drawImage(videoRef.current, 0, 0, 120, 90);
        setSamples((s) => [...s, { desc: Array.from(det.descriptor), thumb: c.toDataURL("image/jpeg", 0.6) }]);
      }
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  }

  async function save() {
    if (samples.length === 0) return;
    setBusy(true);
    setErr("");
    const n = samples[0].desc.length;
    const avg = Array.from({ length: n }, (_, i) => samples.reduce((s, x) => s + x.desc[i], 0) / samples.length);
    const res = await simpanWajah(emp.id, avg);
    setBusy(false);
    if (res?.error) {
      setErr(res.error);
      return;
    }
    onSaved(emp.name);
    onClose();
  }

  return (
    <div className="enr-backdrop" onClick={onClose}>
      <div className="enr-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <h3 style={{ margin: 0, color: "#241f31" }}>
            {emp.hasFace ? "Perbarui Wajah" : "Daftarkan Wajah"} — {emp.name}
          </h3>
          <button className="enr-btn ghost" onClick={onClose} aria-label="Tutup">✕</button>
        </div>
        <p style={{ margin: "0 0 14px", fontSize: "0.8rem", color: "#7a7488" }}>
          Ambil 3 sampel dari sudut sedikit berbeda untuk hasil terbaik. Foto tidak disimpan.
        </p>

        <video ref={videoRef} muted playsInline className="enr-video" />

        {phase === "loading" && <p className="enr-note warn">Memuat library & model wajah…</p>}
        {phase === "error" && (
          <div>
            <p className="enr-note err">{err}</p>
            <button className="enr-btn info" onClick={startCamera}>Coba Nyalakan Kamera Lagi</button>
          </div>
        )}

        <div className="enr-strip">
          {samples.map((s, i) => (
            <div key={i} className="enr-thumb">
              <img src={s.thumb} alt={`Sampel ${i + 1}`} />
              <button className="enr-thumb-x" onClick={() => setSamples((x) => x.filter((_, j) => j !== i))} aria-label="Hapus sampel">✕</button>
            </div>
          ))}
          {samples.length === 0 && <span className="enr-strip-empty">Belum ada sampel</span>}
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "10px 0", fontSize: "0.8rem", color: "#4527a0", fontWeight: 700 }}>
          <span>Sampel: {samples.length}/3</span>
          <span className="enr-dots">
            {[0, 1, 2].map((i) => (
              <i key={i} className={i < samples.length ? "on" : ""} />
            ))}
          </span>
        </div>

        {err && phase === "ready" && <p className="enr-note err">{err}</p>}

        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button className="enr-btn info" style={{ flex: 1, padding: 11 }} disabled={phase !== "ready" || busy} onClick={capture}>
            📸 Ambil Sampel
          </button>
          <button className="enr-btn save" style={{ flex: 1, padding: 11 }} disabled={samples.length === 0 || busy} onClick={save}>
            {busy ? "Menyimpan…" : "💾 Simpan Wajah"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EnrollPanel({ employees }: { employees: Emp[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [modalEmp, setModalEmp] = useState<Emp | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = useMemo(() => {
    let list = employees.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));
    if (roleFilter) list = list.filter((e) => e.role === roleFilter);
    if (statusFilter === "yes") list = list.filter((e) => e.hasFace);
    if (statusFilter === "no") list = list.filter((e) => !e.hasFace);
    list = [...list];
    if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "name_desc") list.sort((a, b) => b.name.localeCompare(a.name));
    if (sortBy === "status") list.sort((a, b) => Number(b.hasFace) - Number(a.hasFace) || a.name.localeCompare(b.name));
    if (sortBy === "role") list.sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
    return list;
  }, [employees, query, roleFilter, statusFilter, sortBy]);

  const enrolledCount = employees.filter((e) => e.hasFace).length;

  async function doDelete(e: Emp) {
    setDeletingId(e.id);
    const res = await hapusWajah(e.id);
    setDeletingId(null);
    setConfirmId(null);
    if (res?.error) {
      setToast({ msg: res.error, type: "err" });
      return;
    }
    setToast({
      msg: `Wajah ${e.name} dihapus.`,
      type: "ok",
      undo: res.previous ? { id: e.id, embedding: res.previous } : undefined,
    });
    router.refresh();
  }

  async function doUndo() {
    if (!toast?.undo) return;
    const { id, embedding } = toast.undo;
    setToast(null);
    const res = await simpanWajah(id, embedding);
    if (res?.error) setToast({ msg: res.error, type: "err" });
    else setToast({ msg: "Penghapusan diurungkan.", type: "ok" });
    router.refresh();
  }

  const inputStyle: CSSProperties = {
    padding: "8px 10px", border: "1px solid #d8d5e0", borderRadius: 6,
    fontSize: "0.85rem", background: "#fff", color: "#241f31", outline: "none",
  };

  return (
    <div className="card enr-card" style={{ padding: 0, overflow: "hidden" }}>
      <style>{`
        .enr-card { border-top: 3px solid #4527a0; }
        .enr-toolbar { display:flex; gap:10px; flex-wrap:wrap; padding:14px 16px; background:linear-gradient(90deg,#ede7f6,#e8eaf6,#f3e5f5); border-bottom:1px solid #e4def0; }
        .enr-toolbar input, .enr-toolbar select { padding:8px 10px; border:1px solid #d8d5e0; border-radius:6px; font-size:0.85rem; background:#fff; color:#241f31; outline:none; transition:border-color .15s, box-shadow .15s; }
        .enr-toolbar input:focus, .enr-toolbar select:focus { border-color:#4527a0; box-shadow:0 0 0 3px rgba(69,39,160,.15); }
        .enr-toolbar input { flex:1; min-width:160px; }
        .enr-count { align-self:center; font-size:0.78rem; color:#4527a0; font-weight:700; background:#e5defc; padding:4px 10px; border-radius:999px; }
        .enr-scroll { overflow-x:auto; }
        .enr-scroll::-webkit-scrollbar { height:8px; width:8px; }
        .enr-scroll::-webkit-scrollbar-track { background:#efeaf6; }
        .enr-scroll::-webkit-scrollbar-thumb { background:#9575cd; border-radius:8px; }
        .enr-scroll::-webkit-scrollbar-thumb:hover { background:#4527a0; }
        .enr-table { width:100%; border-collapse:collapse; font-size:0.88rem; }
        .enr-table th { text-align:left; padding:10px 16px; font-size:0.72rem; letter-spacing:.6px; text-transform:uppercase; color:#7a7488; background:#faf8fd; border-bottom:1px solid #ece8f3; }
        .enr-table td { padding:12px 16px; border-bottom:1px solid #f2eff7; vertical-align:middle; }
        .enr-table tbody tr { transition:background .12s; }
        .enr-table tbody tr:hover { background:#f6f2fc; }
        .enr-badge { display:inline-block; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:700; }
        .enr-badge.produksi { background:#e8f5e9; color:#2e7d32; }
        .enr-badge.penjualan { background:#e3f2fd; color:#1565c0; }
        .enr-badge.owner { background:#ede7f6; color:#4527a0; }
        .enr-badge.yes { background:#e8f5e9; color:#2e7d32; }
        .enr-badge.no { background:#fff3e0; color:#e65100; }
        .enr-btn { padding:6px 12px; font-size:0.78rem; font-weight:600; border:none; border-radius:6px; cursor:pointer; color:#fff; transition:filter .12s, transform .06s; }
        .enr-btn:hover { filter:brightness(1.12); }
        .enr-btn:active { transform:scale(.97); }
        .enr-btn:disabled { opacity:.55; cursor:not-allowed; }
        .enr-btn.primary { background:#4527a0; }
        .enr-btn.info { background:#1565c0; }
        .enr-btn.del { background:#c62828; }
        .enr-btn.save { background:#2e7d32; }
        .enr-btn.ghost { background:#e5e1ea; color:#3a3444; }
        .enr-backdrop { position:fixed; inset:0; background:rgba(20,14,28,.55); backdrop-filter:blur(2px); display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; animation:enrFade .15s ease; }
        .enr-modal { background:#fff; border-radius:12px; width:100%; max-width:520px; max-height:92vh; overflow-y:auto; padding:24px; box-shadow:0 20px 60px rgba(20,14,28,.35); animation:enrPop .18s ease; border-top:4px solid #4527a0; }
        .enr-modal::-webkit-scrollbar { width:8px; }
        .enr-modal::-webkit-scrollbar-track { background:#efeaf6; }
        .enr-modal::-webkit-scrollbar-thumb { background:#9575cd; border-radius:8px; }
        .enr-video { width:100%; background:#000; border-radius:8px; aspect-ratio:4/3; object-fit:cover; }
        .enr-note { font-size:0.82rem; font-weight:600; padding:10px 12px; border-radius:6px; margin:10px 0; }
        .enr-note.warn { background:#fff3e0; color:#e65100; }
        .enr-note.err { background:#ffebee; color:#c62828; }
        .enr-strip { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; min-height:64px; align-items:center; }
        .enr-strip-empty { font-size:0.8rem; color:#9a94a8; }
        .enr-thumb { position:relative; width:80px; height:60px; border-radius:6px; overflow:hidden; border:2px solid #4527a0; }
        .enr-thumb img { width:100%; height:100%; object-fit:cover; display:block; }
        .enr-thumb-x { position:absolute; top:2px; right:2px; width:18px; height:18px; border:none; border-radius:4px; background:rgba(198,40,40,.9); color:#fff; font-size:10px; cursor:pointer; line-height:1; }
        .enr-dots { display:inline-flex; gap:4px; }
        .enr-dots i { width:10px; height:10px; border-radius:50%; background:#d8d5e0; display:inline-block; }
        .enr-dots i.on { background:#2e7d32; }
        .enr-toast { position:fixed; right:16px; bottom:16px; z-index:10000; padding:12px 18px; border-radius:8px; color:#fff; font-weight:600; font-size:0.85rem; box-shadow:0 8px 24px rgba(0,0,0,.25); animation:enrSlide .2s ease; max-width:min(90vw,400px); display:flex; gap:12px; align-items:center; }
        .enr-toast.ok { background:#2e7d32; }
        .enr-toast.err { background:#c62828; }
        .enr-toast button { background:rgba(255,255,255,.22); border:none; color:#fff; font-weight:700; padding:5px 10px; border-radius:6px; cursor:pointer; }
        @keyframes enrFade { from { opacity:0; } to { opacity:1; } }
        @keyframes enrPop { from { opacity:0; transform:translateY(10px) scale(.98); } to { opacity:1; transform:none; } }
        @keyframes enrSlide { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }
        @media (max-width:640px) {
          .enr-table th, .enr-table td { padding:9px 10px; font-size:0.78rem; }
          .enr-toolbar { padding:10px; }
        }
      `}</style>

      <div className="enr-toolbar">
        <input placeholder="Cari nama karyawan…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Cari karyawan" />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter divisi">
          <option value="">Semua divisi</option>
          <option value="produksi">Produksi</option>
          <option value="penjualan">Penjualan</option>
          <option value="owner">Owner</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status wajah">
          <option value="">Semua status</option>
          <option value="yes">Sudah terdaftar</option>
          <option value="no">Belum terdaftar</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan">
          <option value="name">Nama A–Z</option>
          <option value="name_desc">Nama Z–A</option>
          <option value="status">Status wajah</option>
          <option value="role">Divisi</option>
        </select>
        <span className="enr-count">{enrolledCount}/{employees.length} terdaftar</span>
      </div>

      <div className="enr-scroll">
        <table className="enr-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Divisi</th>
              <th>Status Wajah</th>
              <th style={{ width: 220 }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.id}>
                <td><strong>{e.name}</strong></td>
                <td><span className={`enr-badge ${e.role}`}>{ROLE_LABEL[e.role] || e.role}</span></td>
                <td>
                  <span className={`enr-badge ${e.hasFace ? "yes" : "no"}`}>
                    {e.hasFace ? "✅ Terdaftar" : "⚠️ Belum"}
                  </span>
                </td>
                <td>
                  {confirmId === e.id ? (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span style={{ fontSize: "0.75rem", color: "#c62828", fontWeight: 700 }}>Hapus wajah?</span>
                      <button className="enr-btn del" disabled={deletingId === e.id} onClick={() => doDelete(e)}>
                        {deletingId === e.id ? "…" : "Ya"}
                      </button>
                      <button className="enr-btn ghost" onClick={() => setConfirmId(null)}>Batal</button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="enr-btn primary" onClick={() => setModalEmp(e)}>
                        {e.hasFace ? "🔄 Perbarui" : "📷 Daftarkan"}
                      </button>
                      {e.hasFace && (
                        <button className="enr-btn del" onClick={() => setConfirmId(e.id)}>Hapus</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: 28, color: "#8a8496" }}>
                  {employees.length === 0 ? "Belum ada karyawan." : "Tidak ada karyawan yang cocok dengan filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalEmp && (
        <EnrollModal
          emp={modalEmp}
          onClose={() => setModalEmp(null)}
          onSaved={(name) => {
            setToast({ msg: `Wajah ${name} tersimpan.`, type: "ok" });
            router.refresh();
          }}
        />
      )}

      {toast && (
        <div className={`enr-toast ${toast.type}`}>
          <span>{toast.msg}</span>
          {toast.undo && <button onClick={doUndo}>Urungkan</button>}
        </div>
      )}
    </div>
  );
}
