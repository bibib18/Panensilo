import React from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  HelpCircle,
  MapPin,
  Truck,
  X,
} from 'lucide-react';
import { formatDateID } from '../lib/api';
import { Order } from '../types';
import { ShipmentTrackingMap } from './ShipmentTrackingMap';

interface Props {
  order: Order;
  onClose: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

interface TimelineCheckpoint {
  status: string;
  timestamp: string;
  note: string;
}

function formatCheckpointTime(raw: string): string {
  if (!raw) return '-';
  // Convert YYYY-MM-DD HH:mm(:ss) to DD-MM-YYYY HH:mm (matching clean Indonesian tracking timeline style)
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (match) {
    const [, yyyy, mm, dd, hhmm] = match;
    return hhmm ? `${dd}-${mm}-${yyyy} ${hhmm}` : `${dd}-${mm}-${yyyy}`;
  }
  return raw;
}

export function ShipmentStatusModal({ order, onClose, onToast }: Props) {
  const [copied, setCopied] = React.useState(false);
  const [showHelp, setShowHelp] = React.useState(false);
  const [showMap, setShowMap] = React.useState(true);

  const timelineItems = React.useMemo<TimelineCheckpoint[]>(() => {
    let parsed: TimelineCheckpoint[] = [];
    if (order.status_history_json) {
      try {
        const raw = JSON.parse(order.status_history_json);
        if (Array.isArray(raw)) {
          parsed = raw.filter((item) => item && (item.status || item.note));
        }
      } catch {
        parsed = [];
      }
    }

    if (parsed.length === 0) {
      parsed = [
        {
          status: order.status || 'Pesanan Dibuat',
          timestamp: order.created_at,
          note: 'Pesanan Dibuat',
        },
      ];
    }

    // Reverse chronological order: newest status checkpoint at the very top
    return [...parsed].reverse();
  }, [order]);

  const handleCopyResi = async () => {
    const code = (order.tracking_code || '').trim();
    if (!code) {
      onToast('error', 'Nomor resi belum tersedia untuk pesanan ini.');
      return;
    }

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const input = document.createElement('textarea');
        input.value = code;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.focus();
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      onToast('success', `Nomor resi ${code} berhasil disalin.`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Gagal menyalin nomor resi ke clipboard.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Status Pengiriman"
    >
      <div className="bg-white border border-[#263B32]/15 rounded-md max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Top Navigation Header */}
        <div className="px-4 py-3.5 bg-white border-b border-[#263B32]/12 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1 text-[#263B32] hover:bg-[#EEF7F5] rounded cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#263B32] leading-tight">
                Status Pengiriman
              </h2>
              <div className="text-xs font-mono text-[#263B32]/60 truncate">
                {order.order_number} · {formatDateID(order.created_at)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHelp((prev) => !prev)}
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                showHelp
                  ? 'bg-[#EEF7F5] text-[#189056]'
                  : 'text-[#263B32]/60 hover:text-[#263B32] hover:bg-[#EEF7F5]'
              }`}
              aria-label="Bantuan status pengiriman"
              title="Informasi Pelacakan Rantai Dingin"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#263B32]/60 hover:text-[#263B32] hover:bg-[#EEF7F5] rounded cursor-pointer"
              aria-label="Tutup status pengiriman"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Courier & Resi Banner */}
          <div className="bg-[#189056] text-white px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                <Truck className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm sm:text-base font-bold tracking-tight truncate">
                  {order.carrier_name || 'Armada Cold-Chain PanenSilo'}
                </div>
                <div className="text-xs sm:text-sm text-white/95 font-mono truncate">
                  No. Resi: <span className="font-bold">{order.tracking_code || '-'}</span>
                </div>
                <div className="text-xs text-white/80">
                  Estimasi Tiba: <span className="font-semibold text-white">{order.estimated_arrival || '-'}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyResi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold tracking-wider uppercase rounded bg-white/15 hover:bg-white/25 text-white border border-white/25 shrink-0 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" /> TERSALIN
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> SALIN
                </>
              )}
            </button>
          </div>

          {/* Optional Help Box */}
          {showHelp && (
            <div className="bg-[#EEF7F5] border-b border-[#263B32]/12 px-5 py-3 text-xs text-[#263B32]/85 space-y-1">
              <div className="font-bold text-[#1B5738]">Panduan Status Pengiriman PanenSilo</div>
              <p>
                Linimasa <strong>Lacak Pesanan</strong> menampilkan pembaruan terbaru di baris paling atas, mulai dari
                pesanan dibuat, verifikasi pembayaran, pemindaian QR keluar cold storage, hingga armada berpendingin tiba
                di lokasi pembeli (mode simulasi B2B).
              </p>
            </div>
          )}

          {/* Origin & Destination Summary Strip */}
          <div className="bg-[#EEF7F5]/65 border-b border-[#263B32]/10 px-5 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[#263B32]/60 block">Asal Gudang / Pemasok</span>
              <span className="font-semibold text-[#263B32]">{order.origin_location || '-'}</span>
            </div>
            <div>
              <span className="text-[#263B32]/60 block">Tujuan Pengiriman</span>
              <span className="font-semibold text-[#263B32]">{order.destination_address || order.shipping_address}</span>
            </div>
          </div>

          {/* Lacak Pesanan Section */}
          <div className="px-5 py-4 bg-white">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#263B32]/10">
              <h3 className="text-sm font-bold text-[#263B32]">Lacak Pesanan</h3>
              <button
                type="button"
                onClick={() => setShowMap((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-[#1785B0]/35 text-[#1785B0] bg-[#EEF7F5]/60 rounded hover:bg-[#EEF7F5] cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                {showMap ? 'Sembunyikan Peta Rute' : 'Tampilkan Peta Rute'}
              </button>
            </div>

            {/* Vertical Reverse-Chronological Timeline */}
            <div className="pt-4">
              {timelineItems.map((item, idx) => {
                const isLatest = idx === 0;
                const isLast = idx === timelineItems.length - 1;
                const primaryLabel = item.note?.trim() ? item.note : item.status;
                const showSubStatus = Boolean(item.status && item.note && item.note.trim() !== item.status.trim());

                return (
                  <div key={`${item.status}-${item.timestamp}-${idx}`} className="relative flex gap-4">
                    {/* Left Dot + Connecting Rail */}
                    <div className="relative flex flex-col items-center w-5 shrink-0 pt-1">
                      <span
                        className={`relative z-10 rounded-full shrink-0 ${
                          isLatest
                            ? 'w-3 h-3 bg-[#189056] ring-4 ring-[#DDF0E2]'
                            : 'w-2.5 h-2.5 bg-[#263B32]/25 mt-0.5'
                        }`}
                      />
                      {!isLast && <span className="w-[1.5px] flex-1 bg-[#263B32]/15 mt-1" />}
                    </div>

                    {/* Right Content */}
                    <div
                      className={`flex-1 min-w-0 pb-4 ${
                        !isLast ? 'mb-3 border-b border-[#263B32]/10' : 'pb-1'
                      }`}
                    >
                      <div
                        className={`text-sm leading-snug ${
                          isLatest ? 'font-semibold text-[#189056]' : 'font-normal text-[#263B32]/75'
                        }`}
                      >
                        {primaryLabel}
                      </div>
                      {showSubStatus && (
                        <div
                          className={`text-xs mt-0.5 ${
                            isLatest ? 'font-semibold text-[#1B5738]' : 'font-medium text-[#263B32]/55'
                          }`}
                        >
                          Status: {item.status}
                        </div>
                      )}
                      <div
                        className={`text-xs font-mono mt-1 ${
                          isLatest ? 'text-[#189056]/85' : 'text-[#263B32]/50'
                        }`}
                      >
                        {formatCheckpointTime(item.timestamp)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Google Maps Route & Tracking View */}
          {showMap && (
            <div className="px-5 pb-5 pt-2 border-t border-[#263B32]/10 bg-[#EEF7F5]/35">
              <div className="text-xs font-semibold text-[#263B32]/70 mb-2">
                Peta Rute Armada Berpendingin (Mode DEMO)
              </div>
              <ShipmentTrackingMap order={order} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
