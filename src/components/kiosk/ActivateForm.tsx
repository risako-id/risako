"use client";
import { useEffect, useState } from "react";

export default function ActivateForm() {
  const [origin, setOrigin] = useState("");
  const [token, setToken] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { setOrigin(window.location.origin); }, []);

  function go() {
    const t = token.trim();
    if (!t) { setErr("Masukkan token kiosk dari halaman Setup Kiosk (owner)."); return; }
    window.location.href = `${origin}/kiosk/activate?t=${encodeURIComponent(t)}`;
  }

  return (
    <div className="card kaf-card" style={{ maxWidth: 480, margin: "40px auto", padding: 24, textAlign: "center" }}>
      <style>{`
        .kaf-card { border-top:3px solid #4527a0; }
        .kaf-input { width:100%; padding:12px; border:1px solid #d8d5e0; border-radius:8px; font-size:0.9rem; text-align:center; letter-spacing:1px; outline:none; color:#241f31; }
        .kaf-input:focus { border-color:#4527a0; box-shadow:0 0 0 3px rgba(69,39,160,.15); }
        .kaf-btn { margin-top:12px; width:100%; padding:12px; border:none; border-radius:8px; background:linear-gradient(120deg,#4527a0,#283593); color:#fff; font-weight:800; cursor:pointer; }
        .kaf-err { background:#ffebee; color:#c62828; padding:10px; border-radius:8px; font-size:0.82rem; font-weight:600; margin-top:12px; }
        .kaf-hint { font-size:0.78rem; color:#6b6478; margin-top:14px; }
      `}</style>
      <h1 style={{ marginTop: 0 }}>Kiosk Belum Diaktivasi</h1>
      <p style={{ color: "#666", fontSize: "0.9rem" }}>
        Perangkat ini belum terikat ke toko. Masukkan token kiosk, atau scan QR dari halaman
        <strong> Setup Kiosk</strong> milik owner.
      </p>
      <input
        className="kaf-input"
        placeholder="Tempel token kiosk di sini"
        value={token}
        onChange={(e) => { setToken(e.target.value); setErr(""); }}
        onKeyDown={(e) => e.key === "Enter" && go()}
      />
      <button className="kaf-btn" onClick={go}>🔗 Aktifkan Perangkat Ini</button>
      {err && <p className="kaf-err">{err}</p>}
      <p className="kaf-hint">Owner: buka Karyawan → Setup Kiosk untuk melihat token & QR.</p>
    </div>
  );
}
