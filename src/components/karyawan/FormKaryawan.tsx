"use client";

type Division = { id: string; key: string; label: string };

export default function FormKaryawan({ action, divisions }: { action: (fd: FormData) => void; divisions: Division[] }) {
  return (
    <form action={action} className="card" style={{ borderLeft: "4px solid #6a1b9a" }}>
      <h2 style={{ marginTop: 0 }}>Tambah Karyawan & Akun Login</h2>
      <p style={{ fontSize: "0.8rem", color: "#666", marginTop: -10 }}>
        Password default: <strong>123456</strong>. Komisi mengikuti divisi yang dipilih.
      </p>
      <div className="grid-form">
        <input name="name" placeholder="Nama Lengkap Karyawan" required />
        <input name="username" placeholder="Username (tanpa spasi, ex: budi)" required />
        <select name="role" required defaultValue="">
          <option value="" disabled>-- Pilih Divisi --</option>
          {divisions.map((d) => (
            <option key={d.key} value={d.key}>{d.label}</option>
          ))}
        </select>
        <input name="password" type="text" placeholder="Password Awal (opsional, default 123456)" />
      </div>
      <div style={{ marginTop: 15 }}>
        <button type="submit" style={{ background: "#6a1b9a", padding: "10px 20px", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}>
          Buat Akun Karyawan
        </button>
      </div>
    </form>
  );
}
