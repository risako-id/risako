"use client";

import { useState } from 'react';

interface Store {
  id: string;
  name: string;
}

interface ChannelWizardProps {
  stores: Store[];
}

export default function ChannelWizard({ stores }: ChannelWizardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [platform, setPlatform] = useState<'tiktok' | 'shopee' | 'lazada' | null>(null);
  const [selectedStore, setSelectedStore] = useState<string>('');

  const openWizard = () => {
    setIsOpen(true);
    setStep(1);
    setPlatform(null);
    setSelectedStore('');
  };

  const closeWizard = () => {
    setIsOpen(false);
    setStep(1);
    setPlatform(null);
    setSelectedStore('');
  };

  const handleConnect = () => {
    if (platform === 'tiktok' && selectedStore) {
      window.location.href = `/api/auth/tiktok/start?store_id=${selectedStore}`;
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={openWizard}
        style={{
          padding: '10px 20px',
          backgroundColor: '#007bff',
          color: 'white',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          fontWeight: 'bold',
          fontSize: '14px',
        }}
      >
        + Kelola Channel
      </button>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={closeWizard}
    >
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          padding: '30px',
          maxWidth: '500px',
          width: '90%',
          boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ marginBottom: '20px', borderBottom: '2px solid #eee', paddingBottom: '15px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', color: '#333' }}>Hubungkan Channel Marketplace</h2>
          <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '14px' }}>
            Langkah {step} dari 3
          </p>
        </div>

        {/* Step 1: Pilih Platform */}
        {step === 1 && (
          <div>
            <h3 style={{ marginBottom: '15px', color: '#333', fontSize: '16px' }}>Pilih Platform</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                onClick={() => {
                  setPlatform('tiktok');
                  setStep(2);
                }}
                style={{
                  padding: '15px',
                  border: '2px solid #000',
                  borderRadius: '8px',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '16px',
                  fontWeight: 'bold',
                  color: '#000',
                }}
              >
                TikTok Shop
              </button>
              <button
                disabled
                style={{
                  padding: '15px',
                  border: '2px solid #ddd',
                  borderRadius: '8px',
                  backgroundColor: '#f9f9f9',
                  cursor: 'not-allowed',
                  textAlign: 'left',
                  fontSize: '16px',
                  fontWeight: 'bold',
                  color: '#999',
                }}
              >
                Shopee <span style={{ fontSize: '12px', fontStyle: 'italic', fontWeight: 'normal' }}>(segera)</span>
              </button>
              <button
                disabled
                style={{
                  padding: '15px',
                  border: '2px solid #ddd',
                  borderRadius: '8px',
                  backgroundColor: '#f9f9f9',
                  cursor: 'not-allowed',
                  textAlign: 'left',
                  fontSize: '16px',
                  fontWeight: 'bold',
                  color: '#999',
                }}
              >
                Lazada <span style={{ fontSize: '12px', fontStyle: 'italic', fontWeight: 'normal' }}>(segera)</span>
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Pilih Store */}
        {step === 2 && (
          <div>
            <h3 style={{ marginBottom: '15px', color: '#333', fontSize: '16px' }}>Pilih Toko ERP</h3>
            <p style={{ marginBottom: '15px', color: '#666', fontSize: '14px' }}>
              Toko mana yang akan dihubungkan dengan channel TikTok ini?
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {stores.map((store) => (
                <button
                  key={store.id}
                  onClick={() => setSelectedStore(store.id)}
                  style={{
                    padding: '12px',
                    border: selectedStore === store.id ? '2px solid #007bff' : '2px solid #ddd',
                    borderRadius: '8px',
                    backgroundColor: selectedStore === store.id ? '#e7f1ff' : 'white',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '15px',
                    fontWeight: 'bold',
                    color: '#333',
                  }}
                >
                  {store.name}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button
                onClick={() => setStep(1)}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  color: '#333',
                  fontWeight: 'bold',
                }}
              >
                Kembali
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!selectedStore}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: 'none',
                  borderRadius: '6px',
                  backgroundColor: selectedStore ? '#007bff' : '#ddd',
                  color: 'white',
                  cursor: selectedStore ? 'pointer' : 'not-allowed',
                  fontWeight: 'bold',
                }}
              >
                Lanjut
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Konfirmasi */}
        {step === 3 && (
          <div>
            <h3 style={{ marginBottom: '15px', color: '#333', fontSize: '16px' }}>Konfirmasi</h3>
            <div
              style={{
                padding: '15px',
                backgroundColor: '#f9f9f9',
                borderRadius: '8px',
                marginBottom: '20px',
              }}
            >
              <p style={{ margin: '5px 0', color: '#333' }}>
                <strong>Platform:</strong> TikTok Shop
              </p>
              <p style={{ margin: '5px 0', color: '#333' }}>
                <strong>Toko ERP:</strong>{' '}
                {stores.find((s) => s.id === selectedStore)?.name}
              </p>
            </div>
            <p style={{ fontSize: '14px', color: '#666', marginBottom: '20px' }}>
              Kamu akan diarahkan ke halaman otorisasi TikTok untuk memberikan akses.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setStep(2)}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: '1px solid #ddd',
                  borderRadius: '6px',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  color: '#333',
                  fontWeight: 'bold',
                }}
              >
                Kembali
              </button>
              <button
                onClick={handleConnect}
                style={{
                  flex: 1,
                  padding: '10px',
                  border: 'none',
                  borderRadius: '6px',
                  backgroundColor: '#28a745',
                  color: 'white',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                Hubungkan Sekarang
              </button>
            </div>
          </div>
        )}

        {/* Close button */}
        <button
          onClick={closeWizard}
          style={{
            position: 'absolute',
            top: '15px',
            right: '15px',
            background: 'none',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            color: '#999',
            lineHeight: 1,
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
