"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";

type GroupKey = "inventori" | "produksi" | "penjualan" | "karyawan" | "keuangan";

type Item = { href: string; label: string; ownerOnly?: boolean; show?: boolean };
type Group = {
  key: GroupKey;
  icon: string;
  label: string;
  paths: string[];
  items: Item[];
  visible: boolean;
};

export default function Sidebar({
  role,
  storeName,
}: {
  role: string | null;
  storeName: string | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openMenus, setOpenMenus] = useState<GroupKey[]>([]);
  const pathname = usePathname();

  const isOwner = role === "owner";
  const isProduksi = role === "produksi";
  const isPenjualan = role === "penjualan";

  const groups: Group[] = [
    {
      key: "inventori",
      icon: "📦",
      label: "Inventori",
      visible: isOwner || isProduksi || isPenjualan,
      paths: ["/produk", "/bahan-baku", "/kemasan", "/pembelian", "/supplier"],
      items: [
        { href: "/produk", label: "Produk Jadi" },
        { href: "/bahan-baku", label: "Bahan Baku" },
        { href: "/kemasan", label: "Kemasan" },
        { href: "/supplier", label: "Supplier", ownerOnly: true },
        { href: "/pembelian", label: "Pembelian", ownerOnly: true },
      ],
    },
    {
      key: "produksi",
      icon: "👨‍🍳",
      label: "Produksi",
      visible: isOwner || isProduksi,
      paths: ["/resep", "/produksi", "/validasi"],
      items: [
        { href: "/resep", label: "Resep (BOM)" },
        { href: "/produksi", label: "Lapor Produksi" },
        { href: "/validasi", label: "Validasi QC", show: isOwner || isPenjualan },
      ],
    },
    {
      key: "penjualan",
      icon: "🛒",
      label: "Penjualan",
      visible: isOwner || isPenjualan,
      paths: ["/kasir", "/pesanan"],
      items: [
        { href: "/pesanan", label: "Pesanan Online" },
        { href: "/kasir", label: "Kasir Offline" },
      ],
    },
    {
      key: "karyawan",
      icon: "👥",
      label: "Karyawan",
      visible: isOwner,
      paths: ["/karyawan", "/enroll", "/rekap-absen", "/kiosk-setup", "/kiosk"],
      items: [
        { href: "/karyawan", label: "Daftar Karyawan" },
        { href: "/enroll", label: "Enrollment Wajah" },
        { href: "/rekap-absen", label: "Rekap Absensi" },
        { href: "/kiosk-setup", label: "Setup Kiosk" },
        { href: "/kiosk", label: "Buka Kiosk" },
      ],
    },
    {
      key: "keuangan",
      icon: "💰",
      label: "Keuangan",
      visible: isOwner,
      paths: ["/keuangan", "/payroll", "/laporan", "/dompet", "/hutang"],
      items: [
        { href: "/dompet", label: "Dompet & Bank" },
        { href: "/keuangan", label: "Arus Kas" },
        { href: "/hutang", label: "Hutang Supplier" },
        { href: "/payroll", label: "Rekap Upah" },
        { href: "/laporan", label: "Laporan Laba" },
      ],
    },
  ];

  // Tutup drawer setiap pindah halaman
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Buka otomatis grup yang memuat halaman aktif
  useEffect(() => {
    const g = groups.find((gr) => gr.paths.some((p) => pathname.startsWith(p)));
    if (g) setOpenMenus((prev) => (prev.includes(g.key) ? prev : [...prev, g.key]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Escape menutup drawer; resize ke desktop menutup drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 768) setIsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Kunci scroll body saat drawer terbuka
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Mode collapsed (desktop): sidebar "masuk", konten melebar
  useEffect(() => {
    document.documentElement.classList.toggle("rsk-collapsed", collapsed);
    return () => {
      document.documentElement.classList.remove("rsk-collapsed");
    };
  }, [collapsed]);

  if (pathname === "/login") return null;

  const toggleMenu = (menu: GroupKey) =>
    setOpenMenus((prev) =>
      prev.includes(menu) ? prev.filter((m) => m !== menu) : [...prev, menu]
    );

  const isActive = (path: string) => pathname === path;
  const isGroupActive = (paths: string[]) => paths.some((p) => pathname.startsWith(p));

  const openDrawer = () => {
    setCollapsed(false);
    setIsOpen(true);
  };

  const linkStyle = (path: string): React.CSSProperties => ({
    display: "block",
    padding: "10px 15px",
    color: isActive(path) ? "#fff" : "#b9b4c4",
    textDecoration: "none",
    background: isActive(path) ? "#333" : "transparent",
    borderRadius: "6px",
    marginBottom: "4px",
    position: "relative",
    transition: "background .15s ease, color .15s ease",
  });

  const subLinkStyle = (path: string): React.CSSProperties => ({
    ...linkStyle(path),
    paddingLeft: "30px",
    fontSize: "0.9rem",
  });

  const groupTitleStyle = (paths: string[]): React.CSSProperties => ({
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    padding: "10px 15px",
    color: isGroupActive(paths) ? "#fff" : "#b9b4c4",
    cursor: "pointer",
    borderRadius: "6px",
    marginBottom: "4px",
    background: isGroupActive(paths) ? "#2a2a2a" : "transparent",
    border: "none",
    font: "inherit",
    textAlign: "left",
    transition: "background .15s ease, color .15s ease",
  });

  return (
    <>
      <style>{CSS}</style>

      {/* Overlay: klik di luar sidebar untuk menutup */}
      <div
        className={`rsk-overlay ${isOpen ? "show" : ""}`}
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />

      {/* Tombol mengambang untuk membuka kembali sidebar yang di-collapse */}
      <button
        type="button"
        className="rsk-reopen"
        onClick={() => {
          setCollapsed(false);
          if (window.innerWidth <= 768) setIsOpen(true);
        }}
        aria-label="Buka menu navigasi"
      >
        <span aria-hidden="true">☰</span> Menu
      </button>

      <div className="mobile-header">
        <button
          onClick={() => (isOpen ? setIsOpen(false) : openDrawer())}
          className="hamburger-btn"
          aria-label={isOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={isOpen}
        >
          ☰
        </button>
        <h2 style={{ color: "#fff", margin: 0, fontSize: "1.2rem" }}>Risako ERP</h2>
      </div>

      <aside
        className={`sidebar ${isOpen ? "open" : ""}`}
        style={{ display: "flex", flexDirection: "column" }}
        aria-label="Navigasi utama"
      >
        <div className="rsk-topbar">
          <h2 style={{ color: "white", margin: 0, fontSize: "1.25rem", letterSpacing: ".3px" }}>
            Risako <span style={{ color: "#4caf50" }}>ERP</span>
          </h2>
          <div style={{ display: "flex", gap: 6 }}>
            {/* Tutup drawer (mobile) */}
            <button
              type="button"
              className="rsk-iconbtn"
              style={{ display: isOpen ? "flex" : "none" }}
              onClick={() => setIsOpen(false)}
              aria-label="Tutup menu"
            >
              ✕
            </button>
            {/* Collapse sidebar (desktop) */}
            <button
              type="button"
              className="rsk-iconbtn rsk-collapse"
              onClick={() => {
                setCollapsed(true);
                setIsOpen(false);
              }}
              aria-label="Sembunyikan sidebar"
              title="Sembunyikan sidebar"
            >
              «
            </button>
          </div>
        </div>

        {storeName && (
          <div
            style={{
              padding: "10px 15px",
              background: "linear-gradient(135deg,#2a2a2a,#232028)",
              borderRadius: "8px",
              marginBottom: "20px",
              fontSize: "0.85rem",
              borderLeft: "3px solid #4caf50",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.04)",
            }}
          >
            <div style={{ color: "#8f8a9c", marginBottom: "4px", fontSize: "0.72rem", letterSpacing: ".8px" }}>
              TOKO AKTIF
            </div>
            <div style={{ color: "#fff", fontWeight: "bold" }}>{storeName}</div>
          </div>
        )}

        <nav style={{ display: "flex", flexDirection: "column", flex: 1 }} className="rsk-nav">
          <Link href="/" style={linkStyle("/")} className={`rsk-link ${isActive("/") ? "active" : ""}`} onClick={() => setIsOpen(false)}>
            📊 Dashboard
          </Link>

          {groups
            .filter((g) => g.visible)
            .map((g) => {
              const open = openMenus.includes(g.key);
              const items = g.items.filter((it) => (it.ownerOnly ? isOwner : true) && (it.show ?? true));
              return (
                <div key={g.key}>
                  <button
                    type="button"
                    onClick={() => toggleMenu(g.key)}
                    style={groupTitleStyle(g.paths)}
                    className="rsk-group"
                    aria-expanded={open}
                    aria-controls={`rsk-sub-${g.key}`}
                  >
                    <span>
                      {g.icon} {g.label}
                    </span>
                    <span className={`rsk-chev ${open ? "open" : ""}`} aria-hidden="true">
                      ▶
                    </span>
                  </button>
                  <div id={`rsk-sub-${g.key}`} className={`rsk-sub ${open ? "open" : ""}`}>
                    <div>
                      <div style={{ marginBottom: "5px" }}>
                        {items.map((it) => (
                          <Link
                            key={it.href}
                            href={it.href}
                            style={subLinkStyle(it.href)}
                            className={`rsk-link ${isActive(it.href) ? "active" : ""}`}
                            onClick={() => setIsOpen(false)}
                          >
                            {it.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
        </nav>

        <div style={{ marginTop: "20px", paddingTop: "20px", borderTop: "1px solid #333" }}>
          <Link
            href="/profil"
            onClick={() => setIsOpen(false)}
            style={{
              display: "block",
              padding: "10px",
              color: "#fff",
              textDecoration: "none",
              background: "#444",
              borderRadius: "6px",
              marginBottom: "10px",
              textAlign: "center",
              fontWeight: "bold",
            }}
          >
            👤 Profil Saya
          </Link>
          <form action={logout}>
            <button type="submit" style={{ width: "100%", background: "#c62828", color: "white" }}>
              Logout
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}

const CSS = `
.sidebar{
  z-index:1000!important;
  transition:transform .32s cubic-bezier(.4,0,.2,1)!important;
  scrollbar-width:thin;
  scrollbar-color:#4a4458 #1c1a22;
}
.sidebar::-webkit-scrollbar{width:8px}
.sidebar::-webkit-scrollbar-track{background:#1c1a22}
.sidebar::-webkit-scrollbar-thumb{background:#4a4458;border-radius:8px}
.sidebar::-webkit-scrollbar-thumb:hover{background:#4caf50}
.mobile-header{z-index:900!important}
.main-content{transition:margin-left .32s cubic-bezier(.4,0,.2,1)}

.rsk-overlay{
  position:fixed;inset:0;background:rgba(8,6,12,.6);
  backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);
  z-index:999;opacity:0;pointer-events:none;transition:opacity .28s ease;
}
.rsk-overlay.show{opacity:1;pointer-events:auto}

.rsk-topbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:18px}
.rsk-iconbtn{
  align-items:center;justify-content:center;width:32px;height:32px;
  border:1px solid #3a3644;border-radius:8px;background:#26232e;color:#cfcadb;
  cursor:pointer;font-size:.9rem;line-height:1;transition:background .15s,color .15s,border-color .15s;
}
.rsk-iconbtn:hover{background:#332f3d;color:#fff;border-color:#4caf50}
.rsk-iconbtn:focus-visible{outline:2px solid #4caf50;outline-offset:2px}
@media(max-width:768px){.rsk-collapse{display:none!important}}

.rsk-reopen{
  position:fixed;top:12px;left:12px;z-index:950;display:none;align-items:center;gap:8px;
  padding:10px 16px;border:1px solid #3a3644;border-radius:10px;
  background:linear-gradient(135deg,#2a2438,#1c1a22);color:#fff;font-weight:700;font-size:.85rem;
  cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:filter .15s,transform .06s;
}
.rsk-reopen:hover{filter:brightness(1.2)}
.rsk-reopen:active{transform:scale(.97)}
html.rsk-collapsed .rsk-reopen{display:flex}
html.rsk-collapsed .sidebar{transform:translateX(-100%)!important}
html.rsk-collapsed .main-content{margin-left:0!important}

.rsk-nav{scrollbar-width:thin;scrollbar-color:#4a4458 transparent}
.rsk-group:hover{background:#2f2c36!important;color:#fff!important}
.rsk-group:focus-visible{outline:2px solid #4caf50;outline-offset:2px}
.rsk-chev{font-size:.65rem;transition:transform .25s ease;display:inline-block;color:#8f8a9c}
.rsk-chev.open{transform:rotate(90deg);color:#4caf50}

.rsk-sub{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s ease}
.rsk-sub.open{grid-template-rows:1fr}
.rsk-sub>div{overflow:hidden}

.rsk-link:hover{background:#2f2c36!important;color:#fff!important}
.rsk-link:focus-visible{outline:2px solid #4caf50;outline-offset:2px}
.rsk-link.active::before{
  content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;
  border-radius:3px;background:#4caf50;
}
`;
