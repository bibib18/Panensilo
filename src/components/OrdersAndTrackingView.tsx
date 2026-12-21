import React from 'react';
import { CheckCircle2, CreditCard, MessageCircle, QrCode, Star, Truck } from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah } from '../lib/api';
import { Order, User } from '../types';
import { EmptyState, LoadingState, StatusText } from './ui';
import { ShipmentStatusModal } from './ShipmentStatusModal';

interface Props {
  user: User;
  onOpenTrace: (token: string) => void;
  onStartChat?: (order: Order) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function OrdersAndTrackingView({ user, onOpenTrace, onStartChat, onToast }: Props) {
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [trackingOrder, setTrackingOrder] = React.useState<Order | null>(null);
  const [reviewOrder, setReviewOrder] = React.useState<Order | null>(null);
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState('');

  const load = React.useCallback(() => {
    setLoading(true);
    apiRequest<Order[]>('/api/orders')
      .then((list) => {
        setOrders(list);
        if (trackingOrder) {
          const updated = list.find((o) => o.id === trackingOrder.id) || null;
          setTrackingOrder(updated);
        }
      })
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat pesanan.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handlePaySimulation = async (orderId: number) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/orders/${orderId}/pay`, { method: 'POST' });
      onToast('success', res.message);
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.');
    }
  };

  const handleUpdateStatus = async (orderId: number, status: string) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast('success', res.message);
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder || reviewOrder.items.length === 0) return;
    try {
      const res = await apiRequest<{ message: string }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          order_id: reviewOrder.id,
          product_id: reviewOrder.items[0].product_id,
          rating,
          comment,
        }),
      });
      onToast('success', res.message);
      setReviewOrder(null);
      setComment('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#263B32]">Transaksi B2B &amp; Pelacakan Distribusi</h1>
        <p className="text-sm text-[#263B32]/70 mt-0.5">
          {user.role === 'pembeli'
            ? 'Kelola pembayaran simulasi, konfirmasi penerimaan barang, dan pantau perjalanan armada pengiriman.'
            : 'Proses pesanan masuk dari pembeli B2B dan perbarui status distribusi dari gudang pendingin.'}
        </p>
      </div>

      {loading ? (
        <LoadingState />
      ) : orders.length === 0 ? (
        <EmptyState
          title="Belum ada transaksi B2B"
          description={
            user.role === 'pembeli'
              ? 'Jelajahi Marketplace B2B untuk memesan komoditas pertanian dan perikanan berkualitas.'
              : 'Pesanan dari pembeli B2B akan muncul di sini setelah produk Anda dipesan.'
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#263B32]/10">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#263B32]/65">
                    <span className="font-mono font-bold text-[#1B5738]">{o.order_number}</span>
                    <span>·</span>
                    <span>{formatDateID(o.created_at)}</span>
                    <span>·</span>
                    <span>
                      {user.role === 'pembeli' ? `Penjual: ${o.seller_name}` : `Pembeli: ${o.buyer_name}`}
                    </span>
                  </div>
                </div>
                <StatusText status={o.status} />
              </div>

              <div className="space-y-2">
                {o.items.map((it) => (
                  <div key={it.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#263B32]">{it.product_title}</span>
                      <span className="text-xs font-mono tabular-nums text-[#263B32]/70">
                        {formatNumberID(it.quantity_kg)} kg × {formatRupiah(it.unit_price)}
                      </span>
                      {it.qr_token && (
                        <button
                          onClick={() => onOpenTrace(it.qr_token!)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" /> QR Trace
                        </button>
                      )}
                    </div>
                    <div className="font-mono font-bold text-[#1B5738] tabular-nums">{formatRupiah(it.subtotal)}</div>
                  </div>
                ))}
              </div>

              <div className="bg-[#EEF7F5] rounded p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[#263B32]/65 block">Pembayaran ({o.payment_method})</span>
                  <span className="font-semibold text-[#263B32]">
                    {o.payment_status} · <span className="font-mono">{o.payment_reference}</span>
                  </span>
                </div>
                <div>
                  <span className="text-[#263B32]/65 block">Alamat Pengiriman</span>
                  <span className="font-medium text-[#263B32]">{o.shipping_address}</span>
                </div>
                <div>
                  <span className="text-[#263B32]/65 block">Nomor Resi &amp; Total Tagihan</span>
                  <button
                    type="button"
                    onClick={() => setTrackingOrder(o)}
                    className="font-mono font-semibold text-[#1785B0] hover:underline text-left cursor-pointer"
                  >
                    {o.tracking_code} · {o.estimated_arrival}
                  </button>
                  <div className="mt-0.5 font-mono font-bold text-[#1B5738] tabular-nums">
                    {formatRupiah(o.total_amount)}
                    {Number(o.discount_amount || 0) > 0 && (
                      <span className="ml-1.5 text-[11px] font-sans font-semibold text-[#189056]">
                        (Hemat {formatRupiah(Number(o.discount_amount))} · {o.voucher_code})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTrackingOrder(o)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#1785B0] text-[#1785B0] rounded hover:bg-[#EEF7F5] cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" /> Status Pengiriman &amp; Lacak
                  </button>
                  {onStartChat && (
                    <button
                      type="button"
                      onClick={() => onStartChat(o)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#189056]/40 text-[#1B5738] bg-[#EEF7F5] rounded hover:bg-[#DDF0E2] cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />{' '}
                      {user.role === 'pembeli' ? 'Chat Penjual' : 'Chat Pembeli'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {/* Pembeli actions */}
                  {user.role === 'pembeli' && (o.status === 'Menunggu Pembayaran' || o.status === 'Pesanan Dibuat') && (
                    <button
                      onClick={() => handlePaySimulation(o.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Bayar &amp; Verifikasi (Simulasi)
                    </button>
                  )}
                  {user.role === 'pembeli' && o.status === 'Dalam Pengiriman' && (
                    <button
                      onClick={() => handleUpdateStatus(o.id, 'Diterima')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Konfirmasi Diterima
                    </button>
                  )}
                  {user.role === 'pembeli' && o.status === 'Diterima' && (
                    <button
                      onClick={() => handleUpdateStatus(o.id, 'Selesai')}
                      className="px-4 py-2 text-xs font-semibold bg-[#1B5738] text-white rounded cursor-pointer"
                    >
                      Selesaikan Transaksi
                    </button>
                  )}
                  {user.role === 'pembeli' && o.status === 'Selesai' && (
                    <button
                      onClick={() => setReviewOrder(o)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-500" /> Beri Ulasan
                    </button>
                  )}

                  {/* Penjual actions */}
                  {user.role !== 'pembeli' && o.status === 'Pembayaran Terverifikasi' && (
                    <button
                      onClick={() => handleUpdateStatus(o.id, 'Diproses')}
                      className="px-4 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                    >
                      Konfirmasi &amp; Proses Pesanan
                    </button>
                  )}
                  {user.role !== 'pembeli' && o.status === 'Diproses' && (
                    <button
                      onClick={() => handleUpdateStatus(o.id, 'Dalam Pengiriman')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1785B0] text-white rounded cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" /> Kirim Pesanan
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Status Pengiriman & Lacak Pesanan */}
      {trackingOrder && (
        <ShipmentStatusModal
          order={trackingOrder}
          onClose={() => setTrackingOrder(null)}
          onToast={onToast}
        />
      )}

      {/* Modal: Review */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReview} className="bg-white border border-[#263B32]/15 rounded-md max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#263B32]">Ulasan Transaksi {reviewOrder.order_number}</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Rating Kualitas (1–5)</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {[5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    {v} Bintang
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Komentar Ulasan</label>
              <textarea
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Bagaimana kesegaran komoditas saat tiba dan ketepatan pengiriman?"
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewOrder(null)} className="px-4 py-2 text-sm border rounded">
                Batal
              </button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer">
                Kirim Ulasan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
