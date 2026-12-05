export default function KioskLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`
        .sidebar, .mobile-header { display: none !important; }
        .main-content {
          margin: 0 !important;
          padding: 0 !important;
          max-width: none !important;
          width: 100% !important;
        }
      `}</style>
      {children}
    </>
  );
}
