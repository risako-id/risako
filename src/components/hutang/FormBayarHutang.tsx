"use client";
import { useState } from "react";

export default function FormBayarHutang({ action, debt, cashAccounts }: {
  action: (fd: FormData) => void,
  debt: any,
  cashAccounts: any[]   // { id, name, type }
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState(Number(debt.remaining_amount));

  const kas = cashAccounts.filter(a => a.type !== "liability");
  const kredit = cashAccounts.filter(a => a.type === "liability");

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} style={{ padding: '5px 10px', fontSize: '0.8rem', background: '#2e7d32', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
        Bayar
      </button>

      {isOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, padding: '20px' }} onClick={() => setIsOpen(false)}>
          <div style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '420px', maxHeight: '90vh', overflowY: 'auto', padding: '24px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, marginBottom: '16px' }}>Bayar Hutang</h3>
            <p style={{ fontSize: '0.9rem', color: '#666' }}>Sisa Hutang: <strong>Rp {Number(debt.remaining_amount).toLocaleString('id-ID')}</strong></p>

            <form action={action} onSubmit={() => setIsOpen(false)}>
              <input type="hidden" name="debt_id" value={debt.id} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Nominal Bayar (Rp)</label>
                  <input name="amount" type="number" min={1} max={debt.remaining_amount} value={amount} onChange={(e) => setAmount(Number(e.target.value))} required style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }} />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Sumber Dana Pembayaran</label>
                  <select name="cash_account_id" required style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }}>
                    <option value="">-- Pilih Dompet --</option>
                    <optgroup label="💵 Kas & Bank (saldo berkurang)">
                      {kas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </optgroup>
                    <optgroup label="💳 Kredit & Utang (utang bertambah)">
                      {kredit.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '4px', color: '#666' }}>Catatan (Opsional)</label>
                  <input name="note" placeholder="ex: Bayar cicilan 1" style={{ width: '100%', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }} />
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <button type="button" onClick={() => setIsOpen(false)} style={{ flex: 1, padding: '10px', background: '#ccc', color: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Batal</button>
                  <button type="submit" style={{ flex: 1, padding: '10px', background: '#2e7d32', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Konfirmasi</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
