"use client";

export default function LabelPrinter({ orders }: { orders: any[] }) {
  return (
    <div className="print-container">
      {orders.map((order) => (
        <div key={order.id} className="label-page">
          <div className="label-header">
            <div className="store-name">RISAKO ERP</div>
            <div className="order-id">{order.external_order_id}</div>
          </div>
          
          <div className="barcode-area">
            <div className="tracking-text">||| {order.external_order_id} |||</div>
          </div>

          <div className="address-box">
            <div className="addr-label">Penerima:</div>
            <div className="addr-text">
              <strong>Customer Name</strong><br/>
              Jl. Contoh Alamat No. 123<br/>
              Kota, Kode Pos
            </div>
          </div>

          <div className="items-box">
            <div className="items-label">Isi Paket:</div>
            {order.order_items?.map((item: any, i: number) => (
              <div key={i} className="item-row">
                <span>{item.skus?.products?.name || item.skus?.sku_code}</span>
                <span className="item-qty">×{item.quantity}</span>
              </div>
            ))}
          </div>

          <div className="label-footer">
            <div className="footer-text">Dipacking oleh: Staff</div>
            <div className="footer-date">{new Date().toLocaleDateString('id-ID')}</div>
          </div>
        </div>
      ))}

      <style jsx global>{`
        @media print {
          @page {
            size: 80mm 100mm;
            margin: 0;
          }
          body * {
            visibility: hidden;
          }
          .print-container, .print-container * {
            visibility: visible;
          }
          .print-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 80mm;
          }
          .label-page {
            width: 80mm;
            height: 100mm;
            page-break-after: always;
            padding: 5mm;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            font-family: sans-serif;
            font-size: 12px;
          }
          .label-header {
            border-bottom: 2px solid #000;
            padding-bottom: 5px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
          }
          .store-name { font-weight: bold; font-size: 14px; }
          .barcode-area {
            text-align: center;
            margin: 10px 0;
            font-family: monospace;
            font-size: 16px;
            letter-spacing: 2px;
          }
          .address-box {
            border: 1px solid #000;
            padding: 5px;
            margin-bottom: 10px;
            flex-grow: 1;
          }
          .item-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 4px;
            border-bottom: 1px dotted #ccc;
          }
          .label-footer {
            margin-top: auto;
            text-align: center;
            font-size: 10px;
          }
        }
        
        @media screen {
          .print-container { display: none; }
        }
      `}</style>
    </div>
  );
}
