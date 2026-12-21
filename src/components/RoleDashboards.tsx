import React from 'react';
import { ArrowRight, Bell, CloudSun, QrCode, Sparkles, Thermometer, Wallet, Waves } from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah } from '../lib/api';
import { User } from '../types';
import { IotHistoryChart, LoadingState, PriceTrendChart, SafeImage, StatusText } from './ui';

interface DashboardProps {
  user: User;
  onNavigate: (tab: string) => void;
  onOpenTrace: (token: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function RoleDashboards({ user, onNavigate, onOpenTrace, onToast }: DashboardProps) {
  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    setLoading(true);
    apiRequest<any>('/api/dashboard')
      .then(setData)
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat dashboard.'))
      .finally(() => setLoading(false));
  }, [user.id]);

  React.useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      load();
    } catch {
      // ignore
    }
  };

  if (loading || !data) return <LoadingState label="Menyiapkan ringkasan operasional..." />;

  const isFisherman = user.role === 'nelayan';
  const accentColor = isFisherman ? 'text-[#1785B0]' : 'text-[#189056]';

  if (user.role === 'petani' || user.role === 'nelayan') {
    const s = data.stats;
    const statsCards = [
      { label: 'Total Komoditas', value: `${formatNumberID(s.totalCommodities)} Batch` },
      { label: 'Total Stok', value: `${formatNumberID(s.totalStock)} kg` },
      { label: 'Booking Aktif', value: `${formatNumberID(s.activeBookings)} Ruang` },
      { label: 'Kapasitas Tersimpan', value: `${formatNumberID(s.storedWeight)} kg` },
      { label: 'Total Penjualan', value: `${formatNumberID(s.totalSales)} Transaksi` },
      { label: 'Pendapatan B2B', value: formatRupiah(s.revenue) },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#263B32]">
              Dashboard {isFisherman ? 'Nelayan & Maritim' : 'Petani & Agritech'}
            </h1>
            <p className="text-sm text-[#263B32]/70 mt-0.5">
              Pantau stok {isFisherman ? 'hasil tangkapan laut' : 'hasil panen'}, kondisi gudang pendingin, dan rekomendasi penjualan AI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('withdrawals')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold border border-[#189056]/40 bg-[#DDF0E2] text-[#1B5738] rounded hover:bg-[#189056] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Penarikan ({formatRupiah(Number(s.availableBalance || 0))})</span>
            </button>
            <button
              onClick={() => onNavigate('commodities')}
              className={`px-4 py-2 text-sm font-semibold text-white rounded transition-colors whitespace-nowrap cursor-pointer ${
                isFisherman ? 'bg-[#1785B0] hover:bg-[#136a8d]' : 'bg-[#189056] hover:bg-[#1B5738]'
              }`}
            >
              {isFisherman ? '+ Catat Tangkapan' : '+ Catat Panen'}
            </button>
            <button
              onClick={() => onNavigate('warehouses')}
              className="px-4 py-2 text-sm font-semibold border border-[#263B32]/20 bg-white text-[#263B32] rounded hover:bg-[#EEF7F5] whitespace-nowrap cursor-pointer"
            >
              Booking Gudang
            </button>
          </div>
        </div>

        {/* 6 Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {statsCards.map((c) => (
            <div key={c.label} className="bg-white border border-[#263B32]/12 rounded-md p-4">
              <div className="text-xs text-[#263B32]/65">{c.label}</div>
              <div className={`mt-1.5 text-lg font-bold font-mono tabular-nums ${accentColor}`}>{c.value}</div>
            </div>
          ))}
        </div>

        {/* Price Chart + Weather */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#263B32]/12 rounded-md p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#263B32]">Grafik Tren Harga Pasar (DEMO)</h2>
                <p className="text-xs text-[#263B32]/65">
                  Data simulasi pasar untuk referensi komoditas {isFisherman ? 'perikanan' : 'pertanian'}.
                </p>
              </div>
              <button onClick={() => onNavigate('ai')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
                Analisis AI →
              </button>
            </div>
            <PriceTrendChart prices={data.priceTrends} />
          </div>

          <div className="lg:col-span-4 bg-white border border-[#263B32]/12 rounded-md p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#263B32]/65">Kondisi Cuaca Lapangan</span>
                {isFisherman ? <Waves className="w-5 h-5 text-[#1785B0]" /> : <CloudSun className="w-5 h-5 text-[#189056]" />}
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono tabular-nums text-[#263B32]">{data.weather.temp_c}°C</span>
                <span className="text-xs text-[#263B32]/70">
                  {isFisherman ? `Angin ${data.weather.wind_knots} knot` : `Kelembapan ${data.weather.humidity_pct}%`}
                </span>
              </div>
              <div className="mt-2 text-sm font-semibold text-[#263B32]">{data.weather.location}</div>
              <div className="text-xs text-[#263B32]/75 mt-1">{data.weather.condition}</div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#263B32]/10 text-xs text-[#263B32]/80 leading-relaxed">
              {data.weather.advisory}
            </div>
          </div>
        </div>

        {/* Active Storage + AI Recommendations */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-[#263B32]/12 rounded-md p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#263B32]">Status Penyimpanan Aktif</h2>
              <button onClick={() => onNavigate('bookings')} className="text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer">
                Lihat Semua
              </button>
            </div>
            {data.activeStorages.length === 0 ? (
              <p className="text-sm text-[#263B32]/65 py-6">Belum ada komoditas yang sedang aktif disimpan di gudang pendingin.</p>
            ) : (
              <div className="divide-y divide-[#263B32]/10">
                {data.activeStorages.map((sr: any) => (
                  <div key={sr.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#263B32]">{sr.commodity_name}</div>
                      <div className="text-xs text-[#263B32]/70 mt-0.5">
                        {sr.warehouse_name} · {sr.zone_label} · <span className="font-mono tabular-nums">{formatNumberID(sr.stored_weight_kg)} kg</span>
                      </div>
                      <div className="text-xs text-[#1B5738] font-mono tabular-nums mt-1">
                        Suhu: {sr.latest_temp ?? '-'}°C · RH: {sr.latest_humidity ?? '-'}%
                      </div>
                    </div>
                    {sr.qr_token && (
                      <button
                        onClick={() => onOpenTrace(sr.qr_token)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] whitespace-nowrap cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR Trace</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-[#263B32]/12 rounded-md p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#189056]" />
                <h2 className="text-base font-bold text-[#263B32]">Rekomendasi AI Smart Sell</h2>
              </div>
              <button onClick={() => onNavigate('ai')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
                Kelola Rekomendasi →
              </button>
            </div>
            {data.aiRecommendations.length === 0 ? (
              <p className="text-sm text-[#263B32]/65 py-6">Belum ada rekomendasi AI. Buka menu Rekomendasi AI untuk membuat analisis.</p>
            ) : (
              <div className="space-y-3">
                {data.aiRecommendations.map((rec: any) => (
                  <div key={rec.id} className="p-3.5 bg-[#EEF7F5] border border-[#263B32]/10 rounded">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#263B32]">{rec.commodity_name}</span>
                      <StatusText status={rec.urgency_level} />
                    </div>
                    <div className="text-xs font-semibold text-[#1B5738] mt-1">{rec.recommended_action}</div>
                    <p className="text-xs text-[#263B32]/75 mt-1 line-clamp-2">{rec.rationale}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Notifications */}
        <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#276356]" />
              <h2 className="text-base font-bold text-[#263B32]">Aktivitas &amp; Notifikasi Terbaru</h2>
            </div>
            <button onClick={markAllRead} className="text-xs text-[#1785B0] hover:underline cursor-pointer">
              Tandai semua dibaca
            </button>
          </div>
          <div className="divide-y divide-[#263B32]/10">
            {data.notifications.length === 0 ? (
              <p className="text-sm text-[#263B32]/60 py-3">Tidak ada aktivitas terbaru.</p>
            ) : (
              data.notifications.slice(0, 5).map((n: any) => (
                <div key={n.id} className="py-2.5 flex items-start justify-between gap-4 text-sm">
                  <div>
                    <span className={`font-semibold ${n.is_read ? 'text-[#263B32]/70' : 'text-[#263B32]'}`}>{n.title}</span>
                    <p className="text-xs text-[#263B32]/70 mt-0.5">{n.message}</p>
                  </div>
                  <span className="text-xs text-[#263B32]/50 font-mono whitespace-nowrap">{formatDateID(n.created_at)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'pengelola_gudang') {
    const s = data.stats;
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#263B32]">Pusat Operasi Pengelola Gudang</h1>
            <p className="text-sm text-[#263B32]/70 mt-0.5">
              Pantau kapasitas pendingin, permintaan booking masuk, inspeksi kualitas, dan kontrol IoT ESP32 secara real-time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('withdrawals')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold border border-[#189056]/40 bg-[#DDF0E2] text-[#1B5738] rounded hover:bg-[#189056] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Penarikan ({formatRupiah(Number(s.availableBalance || 0))})</span>
            </button>
            <button
              onClick={() => onNavigate('iot')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] whitespace-nowrap cursor-pointer"
            >
              <Thermometer className="w-4 h-4" />
              <span>Buka Konsol IoT AKSI–MONITOR</span>
            </button>
          </div>
        </div>

        {/* 5 Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
            <div className="text-xs text-[#263B32]/65">Total Kapasitas</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#263B32]">
              {formatNumberID(s.totalCapacity)} kg
            </div>
          </div>
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
            <div className="text-xs text-[#263B32]/65">Kapasitas Terpakai</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#1785B0]">
              {formatNumberID(s.usedCapacity)} kg
            </div>
          </div>
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
            <div className="text-xs text-[#263B32]/65">Kapasitas Tersedia</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#189056]">
              {formatNumberID(s.availableCapacity)} kg
            </div>
          </div>
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
            <div className="text-xs text-[#263B32]/65">Booking Menunggu</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-amber-700">{formatNumberID(s.incomingBookings)}</div>
          </div>
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
            <div className="text-xs text-[#263B32]/65">Batch Tersimpan</div>
            <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-[#1B5738]">{formatNumberID(s.storedItemsCount)} Batch</div>
          </div>
        </div>

        {/* IoT Chart + Devices Status */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#263B32]/12 rounded-md p-5">
            <h2 className="text-base font-bold text-[#263B32] mb-3">Grafik Suhu &amp; Kelembapan Gabungan</h2>
            <IotHistoryChart readings={data.recentReadings} />
          </div>

          <div className="lg:col-span-5 bg-white border border-[#263B32]/12 rounded-md p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#263B32]">Status Perangkat ESP32</h2>
              <button onClick={() => onNavigate('iot')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
                Kontrol &amp; Simulasi →
              </button>
            </div>
            <div className="space-y-3">
              {data.devices.map((d: any) => (
                <div key={d.id} className="p-3 bg-[#EEF7F5] border border-[#263B32]/10 rounded flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#263B32]">{d.device_name}</div>
                    <div className="text-xs text-[#263B32]/70 font-mono tabular-nums mt-0.5">
                      {d.warehouse_name} · Udara {d.ambient_temp_c ?? '-'}°C · RH {d.humidity_pct ?? '-'}%
                    </div>
                  </div>
                  <StatusText status={d.connection_status} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Incoming Bookings */}
        <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#263B32]">Permintaan Booking Terbaru</h2>
            <button onClick={() => onNavigate('bookings')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
              Kelola Semua Booking →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#263B32]/12 text-xs text-[#263B32]/65">
                  <th className="py-2.5 pr-4">Kode</th>
                  <th className="py-2.5 pr-4">Pemilik</th>
                  <th className="py-2.5 pr-4">Komoditas</th>
                  <th className="py-2.5 pr-4">Gudang</th>
                  <th className="py-2.5 pr-4 text-right">Bobot</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263B32]/10">
                {data.recentBookings.map((b: any) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs font-semibold">{b.booking_code}</td>
                    <td className="py-2.5 pr-4">{b.owner_name}</td>
                    <td className="py-2.5 pr-4">{b.commodity_name}</td>
                    <td className="py-2.5 pr-4">{b.warehouse_name}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatNumberID(b.quantity_kg)} kg</td>
                    <td className="py-2.5">
                      <StatusText status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Pembeli Dashboard
  const s = data.stats;
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">Dashboard Pembeli B2B</h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            Temukan komoditas pertanian dan perikanan terverifikasi rantai dingin, kelola pesanan, dan lacak pengiriman.
          </p>
        </div>
        <button
          onClick={() => onNavigate('marketplace')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] whitespace-nowrap cursor-pointer"
        >
          <span>Jelajahi Marketplace</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="text-xs text-[#263B32]/65">Total Pesanan B2B</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#263B32]">{formatNumberID(s.totalOrders)}</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="text-xs text-[#263B32]/65">Pesanan Aktif</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#1785B0]">{formatNumberID(s.activeOrders)}</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="text-xs text-[#263B32]/65">Transaksi Selesai</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#189056]">{formatNumberID(s.completedOrders)}</div>
        </div>
      </div>

      {/* Recommended Commodities */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#263B32]">Komoditas Terverifikasi Terbaru</h2>
          <button onClick={() => onNavigate('marketplace')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
            Semua Produk →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {data.recommendedProducts.map((p: any) => (
            <div key={p.id} className="border border-[#263B32]/12 rounded overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#EEF7F5]">
                <SafeImage src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs text-[#263B32]/65">
                    {p.sector} · {p.category_name} · {p.quality_status}
                  </div>
                  <h3 className="font-semibold text-[#263B32] mt-1">{p.title}</h3>
                  <div className="mt-2 font-mono font-bold text-[#1B5738] tabular-nums">
                    {formatRupiah(p.price_per_kg)} / kg
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[#263B32]/10 flex items-center justify-between text-xs">
                  <span className="font-mono tabular-nums">Stok: {formatNumberID(p.stock_kg)} kg</span>
                  {p.qr_token && (
                    <button onClick={() => onOpenTrace(p.qr_token)} className="text-[#1785B0] font-semibold hover:underline cursor-pointer">
                      QR Trace
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Order History */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-[#263B32]">Riwayat Pesanan Terbaru</h2>
          <div className="flex items-center gap-4">
            <button onClick={() => onNavigate('history')} className="text-xs font-semibold text-[#189056] hover:underline cursor-pointer">
              Riwayat Pembelian →
            </button>
            <button onClick={() => onNavigate('orders')} className="text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer">
              Kelola &amp; Lacak →
            </button>
          </div>
        </div>
        {data.orderHistory.length === 0 ? (
          <p className="text-sm text-[#263B32]/65">Belum ada pesanan.</p>
        ) : (
          <div className="divide-y divide-[#263B32]/10">
            {data.orderHistory.map((o: any) => (
              <div key={o.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <div className="font-semibold text-[#263B32]">
                    {o.main_product} <span className="font-mono text-xs text-[#263B32]/65">({o.order_number})</span>
                  </div>
                  <div className="text-xs text-[#263B32]/70">Penjual: {o.seller_name}</div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono font-semibold tabular-nums">{formatRupiah(o.total_amount)}</span>
                  <StatusText status={o.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
