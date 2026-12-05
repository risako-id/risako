"use client";
import { useState } from "react";
import type { CSSProperties } from "react";
import { tambahKaryawan } from "@/app/karyawan/actions";

type Division = { id: string; key: string; label: string };

export default function FormKaryawan({
  divisions,
  onDone,
}: {
  divisions: Division[];
  onDone: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const input: CSSProperties = {
    width: "100%", padding: "10px 12px", border: "1px solid #d8d5e0", borderRadius: 8,
    fontSize: "0.9rem", background: "#fff", color: "#241f31", outline: "none",
    transition: "border-color .15s, box-shadow .15s",
  };
  const label: CSSProperties = { display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#6a1b9a", marginBottom: 5, letterSpacing: 0.3 };

  async function submit() {
    if (!name.trim()) { setErr("Nama wajib diisi."); return; }
    if (!username.trim()) { setErr("Username wajib diisi."); return; }
    if (!role) { setErr("Pilih divisi."); return; }
    setBusy(true); setErr("");
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("username", username.trim().toLowerCase());
    fd.set("role", role);
    if (password) fd.set("password", password);
    try {
      await tambahKaryawan(fd);
      onDone(name.trim());
    } catch (e: any) {
      setErr(e.message || "Gagal membuat karyawan.");
      setBusy(false);
    }
  }

  return (
    <div>
      <p style={{ margin: "0 0 16px", fontSize: "0.8rem", color: "#7a7488" }}>
        Password default <strong>123456</strong> bila dikosongkan. Komisi mengikuti divisi.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <label style={label}>Nama Lengkap</label>
          <input style={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Lengkap Karyawan" autoFocus
            onFocus={(e) => { e.currentTarget.style.borderColor = "#6a1b9a"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(106,27,154,.15)"; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "#d8d5e0"; e.currentTarget.style.boxShadow = "none"; }} />
        </div>
        <div>
          <label style={label}>Username</label>
          <input style={input} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="tanpa spasi, ex: budi"
            onFocus={(e) => { e.currentTarget.style.borderColor = "#6a1b9a"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(106,27,154,.15)"; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "#d8d5e0"; e.currentTarget.style.boxShadow = "none"; }} />
        </div>
        <div>
          <label style={label}>Divisi</label>
          <select style={input} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">-- Pilih Divisi --</option>
            {divisions.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </div>
        <div>
          <label style={label}>Password Awal (opsional)</label>
          <input style={input} type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="default 123456"
            onFocus={(e) => { e.currentTarget.style.borderColor = "#6a1b9a"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(106,27,154,.15)"; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "#d8d5e0"; e.currentTarget.style.boxShadow = "none"; }} />
        </div>
      </div>
      {err && (
        <p style={{ margin: "14px 0 0", padding: "10px 12px", background: "#ffebee", color: "#c62828", borderRadius: 8, fontSize: "0.82rem", fontWeight: 600 }}>{err}</p>
      )}
      <button
        onClick={submit}
        disabled={busy}
        style={{
          marginTop: 20, width: "100%", padding: 12, border: "none", borderRadius: 8, cursor: busy ? "not-allowed" : "pointer",
          background: "linear-gradient(120deg,#6a1b9a,#4527a0)", color: "#fff", fontWeight: 800, fontSize: "0.95rem",
          boxShadow: "0 8px 20px rgba(106,27,154,.35)", opacity: busy ? 0.6 : 1, transition: "filter .12s, transform .06s",
        }}
      >
        {busy ? "Membuat akun…" : "＋ Buat Akun Karyawan"}
      </button>
    </div>
  );
}
