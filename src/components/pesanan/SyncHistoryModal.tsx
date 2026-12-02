"use client";

import { useState } from "react";

interface SyncHistoryModalProps {
  logs: any[];
}

export default function SyncHistoryModal({ logs }: SyncHistoryModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "—";
    const d = new Date(dateString);
    const parts = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value;
    return `${getPart("day")}-${getPart("month")}-${getPart("year")} ${getPart("hour")}:${getPart("minute")}:${getPart("second")}`;
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { bg: string; color: string }> = {
      success: { bg: "#d4edda", color: "#155724" },
      partial: { bg: "#fff3cd", color: "#856404" },
      error: { bg: "#f8d7da", color: "#721c24" },
      running: { bg: "#d1ecf1", color: "#0c5460" },
    };
    const config = statusConfig[status] || { bg: "#e2e3e5", color: "#383d41" };
    return (
      <span
        style={{
          padding: "4px 8px",
          borderRadius: "4px",
          fontSize: "11px",
          fontWeight: "bold",
          background: config.bg,
          color: config.color,
        }}
      >
        {status.toUpperCase()}
      </span>
    );
  };

  return (
    <>
      {/* Tombol Trigger */}
      <button
        onClick={() => setIsOpen(true)}
        style={{
          padding: "8px 16px",
          backgroundColor: "#6c757d",
          color: "white",
          border: "none",
          borderRadius: "6px",
          cursor: "pointer",
          fontSize: "13px",
          fontWeight: "bold",
          marginBottom: "15px",
        }}
      >
        🔄 Riwayat Sync
      </button>

      {/* Modal */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={() => setIsOpen(false)}
        >
          <div
            style={{
              backgroundColor: "white",
              borderRadius: "12px",
              padding: "30px",
              maxWidth: "90%",
              width: "1200px",
              maxHeight: "80vh",
              overflow: "auto",
              boxShadow: "0 10px 40px rgba(0,0,0,0.2)",
              position: "relative",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                marginBottom: "20px",
                borderBottom: "2px solid #eee",
                paddingBottom: "15px",
              }}
            >
              <h2 style={{ margin: 0, fontSize: "20px", color: "#333" }}>
                Riwayat Sinkronisasi Finance
              </h2>
              <p style={{ margin: "5px 0 0 0", color: "#666", fontSize: "13px" }}>
                Cron berjalan otomatis setiap 6 jam. Data menampilkan 100 eksekusi terakhir.
              </p>
            </div>

            {/* Info Box */}
            <div
              style={{
                background: "#e7f3ff",
                border: "1px solid #b3d7ff",
                padding: "10px",
                borderRadius: "6px",
                marginBottom: "15px",
                fontSize: "12px",
                color: "#004085",
              }}
            >
              <strong>ℹ️ Info:</strong> Kolom <b>Processed</b> = total baris yang diproses (settlement + unsettled + withdrawal). Kolom <b>Settled</b> = jumlah order yang berhasil di-settle.
            </div>

            {/* Tabel */}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                <thead>
                  <tr style={{ background: "#f5f5f5", borderBottom: "2px solid #ddd" }}>
                    <th style={{ padding: "10px", textAlign: "left" }}>Waktu Mulai</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Toko</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Platform</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Tipe</th>
                    <th style={{ padding: "10px", textAlign: "center" }}>Processed</th>
                    <th style={{ padding: "10px", textAlign: "center" }}>Settled</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Status</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Selesai</th>
                    <th style={{ padding: "10px", textAlign: "left" }}>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log: any) => {
                    const duration =
                      log.finished_at && log.created_at
                        ? Math.round(
                            (new Date(log.finished_at).getTime() -
                              new Date(log.created_at).getTime()) /
                              1000
                          )
                        : null;

                    return (
                      <tr key={log.id} style={{ borderBottom: "1px solid #eee" }}>
                        <td style={{ padding: "10px" }}>{formatDate(log.created_at)}</td>
                        <td style={{ padding: "10px" }}>{log.stores?.name || "—"}</td>
                        <td style={{ padding: "10px" }}>{log.platforms?.name || "—"}</td>
                        <td style={{ padding: "10px" }}>
                          <div>{log.sync_type}</div>
                          <div style={{ fontSize: "10px", color: "#666" }}>
                            {log.trigger_type}
                          </div>
                        </td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          {log.total_processed || 0}
                        </td>
                        <td style={{ padding: "10px", textAlign: "center" }}>
                          {log.total_settled || 0}
                        </td>
                        <td style={{ padding: "10px" }}>{getStatusBadge(log.status)}</td>
                        <td style={{ padding: "10px" }}>
                          {log.finished_at ? (
                            <div>
                              {formatDate(log.finished_at)}
                              {duration !== null && (
                                <div style={{ fontSize: "10px", color: "#666" }}>
                                  {duration}s
                                </div>
                              )}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          style={{
                            padding: "10px",
                            color: log.error_message ? "#721c24" : "#666",
                            maxWidth: "200px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={log.error_message || ""}
                        >
                          {log.error_message || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {logs.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  padding: "30px",
                  color: "#666",
                  background: "#f9f9f9",
                  borderRadius: "8px",
                }}
              >
                Tidak ada riwayat sinkronisasi.
              </div>
            )}

            {/* Close button */}
            <button
              onClick={() => setIsOpen(false)}
              style={{
                position: "absolute",
                top: "15px",
                right: "15px",
                background: "none",
                border: "none",
                fontSize: "24px",
                cursor: "pointer",
                color: "#999",
                lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
