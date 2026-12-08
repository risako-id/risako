"use client";
import { useState } from "react";
import { prepareChannel } from "@/app/pesanan/actions";

interface ChannelWizardProps {
  activeStoreId: string;
  activeStoreName: string;
  cashAccounts: any[];
}

export default function ChannelWizard({ activeStoreId, activeStoreName, cashAccounts }: ChannelWizardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [platform, setPlatform] = useState<"tiktok" | null>(null);
  const [targetWallet, setTargetWallet] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const cashBank = cashAccounts.filter((a) => a.type !== "liability" && a.kind !== "platform" && a.kind !== "transit");

  const openWizard = () => { setIsOpen(true); setStep(1); setPlatform(null); setTargetWallet(""); setErr(""); };
  const closeWizard = () => { setIsOpen(false); setStep(1); setPlatform(null); setTargetWallet(""); setErr(""); };

  async function handleConnect() {
    if (!platform || !targetWallet) return;
    setBusy(true); setErr("");
    try {
      const fd = new FormData();
      fd.set("platform", platform);
      fd.set("target_account_id", targetWallet);
      await prepareChannel(fd);
      window.location.href = `/api/auth/tiktok/start?store_id=${activeStoreId}`;
    } catch (e: any) {
      setErr(e.message || "Gagal menyiapkan channel.");
      setBusy(false);
    }
  }

  if (!isOpen) {
    return (
      <button onClick={openWizard} style={{ padding: "10px 20px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold", fontSize: "14px" }}>
        + Kelola Channel
      </button>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={closeWizard}>
      <div style={{ backgroundColor: "white", borderRadius: "12px", padding: "30px", maxWidth: "520px", width: "90%", boxShadow: "0 10px 40px rgba(0,0,0,0.2)", position: "relative", maxHeight: "85vh", overflowY: "auto", color: "#241f31" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ marginBottom: "20px", borderBottom: "2px solid #eee", paddingBottom: "15px" }}>
          <h2 style={{ margin: 0, fontSize: "20px", color: "#241f31" }}>Hubungkan Channel Marketplace</h2>
          <p style={{ margin: "5px 0 0 0", color: "#666", fontSize: "14px" }}>Langkah {step} dari 3 · Toko aktif: <strong>{activeStoreName}</strong></p>
        </div>

        {step === 1 && (
          <div>
            <h3 style={{ marginBottom: "15px", color: "#241f31", fontSize: "16px" }}>Pilih Platform</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <button onClick={() => { setPlatform("tiktok"); setStep(2); }} style={{ padding: "15px", border: "2px solid #000", borderRadius: "8px", backgroundColor: "white", cursor: "pointer", textAlign: "left", fontSize: "16px", fontWeight: "bold", color: "#111" }}>TikTok Shop</button>
              <button disabled style={{ padding: "15px", border: "2px solid #ddd", borderRadius: "8px", backgroundColor: "#f9f9f9", cursor: "not-allowed", textAlign: "left", fontSize: "16px", fontWeight: "bold", color: "#999" }}>Shopee <span style={{ fontSize: "12px", fontStyle: "italic", fontWeight: "normal" }}>(segera)</span></button>
              <button disabled style={{ padding: "15px", border: "2px solid #ddd", borderRadius: "8px", backgroundColor: "#f9f9f9", cursor: "not-allowed", textAlign: "left", fontSize: "16px", fontWeight: "bold", color: "#999" }}>Lazada <span style={{ fontSize: "12px", fontStyle: "italic", fontWeight: "normal" }}>(segera)</span></button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h3 style={{ marginBottom: "8px", color: "#241f31", fontSize: "16px" }}>Dompet Tujuan Withdraw</h3>
            <p style={{ margin: "0 0 12px 0", color: "#666", fontSize: "13px" }}>
              Saldo marketplace yang cair akan otomatis ditarik ke dompet ini. Bisa diubah kapan saja per channel di panel Uang Marketplace.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {cashBank.map((a) => (
                <button key={a.id} onClick={() => setTargetWallet(a.id)} style={{ padding: "12px", border: targetWallet === a.id ? "2px solid #007bff" : "2px solid #ddd", borderRadius: "8px", backgroundColor: targetWallet === a.id ? "#e7f1ff" : "white", cursor: "pointer", textAlign: "left", fontSize: "14px", fontWeight: "bold", color: "#111" }}>
                  {a.name}
                </button>
              ))}
              {cashBank.length === 0 && <p style={{ color: "#c62828", fontSize: "13px" }}>Belum ada dompet kas/bank di toko aktif. Buat dulu di Dompet & Bank.</p>}
            </div>
            <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
              <button onClick={() => setStep(1)} style={{ flex: 1, padding: "10px", border: "1px solid #ddd", borderRadius: "6px", backgroundColor: "white", cursor: "pointer", fontWeight: "bold", color: "#111" }}>Kembali</button>
              <button onClick={() => setStep(3)} disabled={!targetWallet} style={{ flex: 1, padding: "10px", border: "none", borderRadius: "6px", backgroundColor: targetWallet ? "#007bff" : "#ddd", color: "white", cursor: targetWallet ? "pointer" : "not-allowed", fontWeight: "bold" }}>Lanjut</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h3 style={{ marginBottom: "15px", color: "#241f31", fontSize: "16px" }}>Konfirmasi</h3>
            <div style={{ padding: "15px", backgroundColor: "#f9f9f9", borderRadius: "8px", marginBottom: "15px", fontSize: "14px", color: "#241f31" }}>
              <p style={{ margin: "5px 0" }}><strong>Platform:</strong> TikTok Shop</p>
              <p style={{ margin: "5px 0" }}><strong>Toko ERP:</strong> {activeStoreName} (otomatis)</p>
              <p style={{ margin: "5px 0" }}><strong>Tujuan withdraw:</strong> {cashBank.find((a) => a.id === targetWallet)?.name}</p>
            </div>
            <p style={{ fontSize: "13px", color: "#666", marginBottom: "15px" }}>
              Dompet saldo platform & pasangan withdraw disiapkan sekarang; setelah itu kamu diarahkan ke otorisasi TikTok.
            </p>
            {err && <p style={{ background: "#ffebee", color: "#c62828", padding: "10px", borderRadius: "6px", fontSize: "13px", marginBottom: "12px" }}>{err}</p>}
            <div style={{ display: "flex", gap: "10px" }}>
              <button onClick={() => setStep(2)} style={{ flex: 1, padding: "10px", border: "1px solid #ddd", borderRadius: "6px", backgroundColor: "white", cursor: "pointer", fontWeight: "bold", color: "#111" }}>Kembali</button>
              <button onClick={handleConnect} disabled={busy} style={{ flex: 1, padding: "10px", border: "none", borderRadius: "6px", backgroundColor: busy ? "#999" : "#28a745", color: "white", cursor: busy ? "not-allowed" : "pointer", fontWeight: "bold" }}>{busy ? "Menyiapkan…" : "Hubungkan Sekarang"}</button>
            </div>
          </div>
        )}

        <button onClick={closeWizard} style={{ position: "absolute", top: "15px", right: "15px", background: "none", border: "none", fontSize: "24px", cursor: "pointer", color: "#999", lineHeight: 1 }}>×</button>
      </div>
    </div>
  );
}
