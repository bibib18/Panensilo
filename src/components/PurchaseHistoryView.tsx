import React from 'react';
import {
  FileText,
  MessageCircle,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah } from '../lib/api';
import { Order, User } from '../types';
import { ShipmentStatusModal } from './ShipmentStatusModal';
import { EmptyState, LoadingState, SafeImage, StatusText } from './ui';

type StatusFilter = 'Semua' | 'Menunggu Pembayaran' | 'Proses & Pengiriman' | 'Selesai' | 'Dibatalkan';

interface Props {
  user: User;
  onOpenTrace: (token: string) => void;
  onOpenOrderTracking: () => void;
  onStartChatFromOrder: (order: Order) => void;
  onExploreMarketplace: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function PurchaseHistoryView({
  user,
  onOpenTrace,
  onOpenOrderTracking,
  onStartChatFromOrder,
  onExploreMarketplace,
  onToast,
}: Props) {
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('Semua');
  const [search, setSearch] = React.useState('');
  const [invoiceOrder, setInvoiceOrder] = React.useState<Order | null>(null);
  const [trackingOrder, setTrackingOrder] = React.useState<Order | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<Order[]>('/api/orders');
      setOrders(list);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat riwayat pembelian.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const stats = React.useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
    const totalSpend = validOrders.reduce((acc, o) => acc + (o.total_amount || 0), 0);
    const totalKg = validOrders.reduce(
      (acc, o) => acc + o.items.reduce((s, it) => s + Number(it.quantity_kg || 0), 0),
      0
    );
    const completedCount = orders.filter((o) => o.status === 'Selesai' || o.status === 'Diterima').length;
    return {
      totalOrders: orders.length,
      totalSpend,
      totalKg,
      completedCount,
    };
  }, [orders]);

  const filteredOrders = React.useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === 'Menunggu Pembayaran') {
        if (o.status !== 'Pesanan Dibuat' && o.status !== 'Menunggu Pembayaran') return false;
      } else if (statusFilter === 'Proses & Pengiriman') {
        if (!['Pembayaran Terverifikasi', 'Diproses', 'Dalam Pengiriman'].includes(o.status)) return false;
      } else if (statusFilter === 'Selesai') {
        if (o.status !== 'Selesai' && o.status !== 'Diterima') return false;
      } else if (statusFilter === 'Dibatalkan') {
        if (o.status !== 'Dibatalkan') return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesMeta =
          o.order_number.toLowerCase().includes(q) ||
          o.seller_name.toLowerCase().includes(q) ||
          (o.tracking_code || '').toLowerCase().includes(q) ||
          (o.payment_reference || '').toLowerCase().includes(q);
        const matchesItem = o.items.some((it) => it.product_title.toLowerCase().includes(q));
        if (!matchesMeta && !matchesItem) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const FILTER_TABS: StatusFilter[] = [
    'Semua',
    'Menunggu Pembayaran',
    'Proses & Pengiriman',
    'Selesai',
    'Dibatalkan',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">Riwayat Pembelian B2B</h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            Rekapitulasi transaksi pembelian, bukti pembayaran simulasi, sertifikat QR Traceability, dan akses langsung chat penjual.
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreMarketplace}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] whitespace-nowrap cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Belanja Komoditas Lagi</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Total Transaksi</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#263B32]">{formatNumberID(stats.totalOrders)} Pesanan</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Total Nilai Pembelian</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#1B5738]">{formatRupiah(stats.totalSpend)}</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Total Volume Komoditas</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#1785B0]">
            {formatNumberID(stats.totalKg)} kg
          </div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Pesanan Diterima / Selesai</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#189056]">
            {formatNumberID(stats.completedCount)} Selesai
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                statusFilter === tab
                  ? 'bg-[#1B5738] border-[#1B5738] text-white'
                  : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32]/80 hover:bg-[#EEF7F5]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor pesanan (ORD-...), nama komoditas, penjual, atau nomor resi..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#263B32]/20 rounded"
          />
        </div>
      </div>

      {/* Purchase History List */}
      {loading ? (
        <LoadingState label="Memuat riwayat pembelian..." />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          title="Tidak ada riwayat pembelian yang sesuai"
          description="Coba ubah filter status atau mulai memesan komoditas pertanian dan perikanan dari Marketplace B2B."
          actionLabel="Buka Marketplace B2B"
          onAction={onExploreMarketplace}
        />
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((o) => {
            const totalOrderKg = o.items.reduce((acc, it) => acc + Number(it.quantity_kg || 0), 0);
            return (
              <div key={o.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#263B32]/10">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#263B32]/70">
                    <Receipt className="w-4 h-4 text-[#1B5738]" />
                    <span className="font-mono font-bold text-[#1B5738]">{o.order_number}</span>
                    <span>·</span>
                    <span className="font-mono">{formatDateID(o.created_at)}</span>
                    <span>·</span>
                    <span>
                      Penjual: <strong className="text-[#263B32]">{o.seller_name}</strong>
                    </span>
                  </div>
                  <StatusText status={o.status} />
                </div>

                {/* Items */}
                <div className="divide-y divide-[#263B32]/10">
                  {o.items.map((it) => (
                    <div key={it.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="w-16 h-12 rounded overflow-hidden bg-[#EEF7F5] border border-[#263B32]/10 shrink-0">
                          <SafeImage src={it.image_url} alt={it.product_title} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-[#263B32]">{it.product_title}</div>
                          <div className="text-xs font-mono tabular-nums text-[#263B32]/70 mt-0.5">
                            {formatNumberID(it.quantity_kg)} kg × {formatRupiah(it.unit_price)}/kg
                          </div>
                          {it.qr_token && (
                            <button
                              type="button"
                              onClick={() => onOpenTrace(it.qr_token!)}
                              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" /> Lihat QR Traceability
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-[#263B32]/60">Subtotal Item</div>
                        <div className="font-mono font-bold text-[#1B5738] tabular-nums">{formatRupiah(it.subtotal)}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Metadata strip */}
                <div className="bg-[#EEF7F5] rounded p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[#263B32]/65 block">Status Pembayaran</span>
                    <span className="font-semibold text-[#263B32]">
                      {o.payment_status} · <span className="font-mono">{o.payment_reference}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/65 block">Pengiriman &amp; Resi</span>
                    <button
                      type="button"
                      onClick={() => setTrackingOrder(o)}
                      className="font-mono font-semibold text-[#1785B0] hover:underline cursor-pointer text-left"
                    >
                      {o.tracking_code || '-'}
                    </button>
                    <span className="text-[#263B32]/70 block truncate">{o.shipping_address}</span>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[#263B32]/65 block">Total ({formatNumberID(totalOrderKg)} kg)</span>
                    <span className="font-mono font-bold text-base text-[#1B5738] tabular-nums">{formatRupiah(o.total_amount)}</span>
                    {Number(o.discount_amount || 0) > 0 && (
                      <span className="block text-[11px] font-semibold text-[#189056]">
                        Hemat {formatRupiah(Number(o.discount_amount))} ({o.voucher_code})
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrackingOrder(o)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#189056] text-[#1B5738] bg-[#EEF7F5] rounded hover:bg-[#DDF0E2] cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" /> Status Pengiriman
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(o)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#263B32]/20 bg-white text-[#263B32] rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Detail &amp; Bukti Transaksi
                    </button>
                    <button
                      type="button"
                      onClick={onOpenOrderTracking}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#1785B0]/50 text-[#1785B0] bg-white rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      Kelola Pesanan
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartChatFromOrder(o)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Chat Penjual
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* B2B Receipt / Invoice Modal */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#263B32]/15 rounded-md max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#263B32]/12">
              <div className="flex items-center gap-2.5">
                <img src="/assets/aistudio/image_963e3d71.png" alt="Logo PanenSilo" className="h-9 w-9 object-contain" />
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-[#189056] font-semibold">
                    Bukti Transaksi B2B PanenSilo
                  </div>
                  <h2 className="text-lg font-bold font-mono text-[#263B32]">{invoiceOrder.order_number}</h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak Bukti
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="p-1.5 text-[#263B32]/65 hover:text-[#263B32] cursor-pointer"
                  aria-label="Tutup modal bukti transaksi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#EEF7F5] p-4 rounded">
              <div className="space-y-1">
                <div className="text-[#263B32]/60 font-semibold uppercase">Pembeli B2B</div>
                <div className="font-bold text-sm text-[#263B32]">{invoiceOrder.buyer_name || user.name}</div>
                <div className="text-[#263B32]/80">Alamat Tujuan: {invoiceOrder.shipping_address}</div>
                {invoiceOrder.buyer_phone && <div className="font-mono text-[#263B32]/75">Telp: {invoiceOrder.buyer_phone}</div>}
              </div>
              <div className="space-y-1">
                <div className="text-[#263B32]/60 font-semibold uppercase">Penjual / Pemasok</div>
                <div className="font-bold text-sm text-[#263B32]">{invoiceOrder.seller_name}</div>
                <div className="text-[#263B32]/80">Asal: {invoiceOrder.origin_location}</div>
                {invoiceOrder.seller_phone && <div className="font-mono text-[#263B32]/75">Telp: {invoiceOrder.seller_phone}</div>}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#263B32]/15 text-[#263B32]/65">
                    <th className="py-2 pr-3">Komoditas</th>
                    <th className="py-2 pr-3 text-right">Volume</th>
                    <th className="py-2 pr-3 text-right">Harga Satuan</th>
                    <th className="py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263B32]/10">
                  {invoiceOrder.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#263B32]">{it.product_title}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumberID(it.quantity_kg)} kg</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatRupiah(it.unit_price)}</td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(it.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-[#263B32]/12 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 text-[#263B32]/80">
                <div>
                  Metode Pembayaran: <strong>{invoiceOrder.payment_method}</strong> ({invoiceOrder.payment_status})
                </div>
                <div>
                  Referensi Pembayaran: <span className="font-mono">{invoiceOrder.payment_reference}</span> · Resi:{' '}
                  <span className="font-mono text-[#1785B0]">{invoiceOrder.tracking_code}</span>
                </div>
                {invoiceOrder.notes && <div>Catatan Pembeli: {invoiceOrder.notes}</div>}
              </div>
              <div className="text-right space-y-0.5">
                {Number(invoiceOrder.discount_amount || 0) > 0 && (
                  <>
                    <div className="text-xs text-[#263B32]/70 font-mono">
                      Subtotal: {formatRupiah(Number(invoiceOrder.subtotal_amount || invoiceOrder.total_amount + Number(invoiceOrder.discount_amount)))}
                    </div>
                    <div className="text-xs font-semibold text-[#189056] font-mono">
                      Diskon ({invoiceOrder.voucher_code}): - {formatRupiah(Number(invoiceOrder.discount_amount))}
                    </div>
                  </>
                )}
                <div className="text-[#263B32]/65">Total Pembayaran</div>
                <div className="text-xl font-bold font-mono tabular-nums text-[#1B5738]">
                  {formatRupiah(invoiceOrder.total_amount)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status Pengiriman & Lacak Pesanan Modal */}
      {trackingOrder && (
        <ShipmentStatusModal
          order={trackingOrder}
          onClose={() => setTrackingOrder(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
