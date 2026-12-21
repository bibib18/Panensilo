import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Leaf,
  PackageOpen,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

export function StatusText({ status }: { status: string }) {
  const s = status.toLowerCase();
  let tone = 'text-[#263B32] border-[#263B32]/15 bg-[#EEF7F5]';
  let Icon = Info;

  if (
    s.includes('sangat baik') ||
    s.includes('normal') ||
    s.includes('selesai') ||
    s.includes('berhasil') ||
    s.includes('terverifikasi') ||
    s.includes('disetujui') ||
    s.includes('disepakati') ||
    s.includes('aktif') ||
    s.includes('operasional') ||
    s.includes('disimpan') ||
    s.includes('diterima')
  ) {
    tone = 'text-[#1B5738] border-[#189056]/25 bg-[#DDF0E2]';
    Icon = CheckCircle2;
  } else if (
    s.includes('warning') ||
    s.includes('perlu perhatian') ||
    s.includes('menunggu') ||
    s.includes('revisi') ||
    s.includes('sedang') ||
    s.includes('diproses') ||
    s.includes('dalam pengiriman') ||
    s.includes('terbuka')
  ) {
    tone = 'text-amber-800 border-amber-300 bg-amber-50';
    Icon = s.includes('menunggu') ? Clock : AlertTriangle;
  } else if (s.includes('critical') || s.includes('tinggi') || s.includes('ditolak') || s.includes('dibatalkan')) {
    tone = 'text-red-800 border-red-300 bg-red-50';
    Icon = s.includes('ditolak') || s.includes('dibatalkan') ? XCircle : ShieldAlert;
  } else if (s.includes('offline')) {
    tone = 'text-slate-700 border-slate-300 bg-slate-100';
    Icon = WifiOff;
  } else if (s.includes('perikanan')) {
    tone = 'text-[#1785B0] border-[#1785B0]/25 bg-[#AFD4DE]/30';
    Icon = Info;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium border rounded whitespace-nowrap shrink-0 ${tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  sector = 'Pertanian',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  sector?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#DDF0E2] text-[#276356] border border-[#1B5738]/10 p-4 text-center ${className}`}
      >
        <Leaf className="w-7 h-7 mb-1.5 opacity-70" />
        <span className="text-xs font-medium line-clamp-2">{alt || sector}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-[#263B32]/12 rounded-md p-10 text-center">
      <div className="mx-auto w-11 h-11 rounded-md bg-[#EEF7F5] text-[#276356] flex items-center justify-center mb-4">
        <PackageOpen className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-[#263B32]">{title}</h3>
      <p className="text-sm text-[#263B32]/70 max-w-md mx-auto mt-1.5">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 px-4 py-2 text-sm font-medium bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="bg-white border border-[#263B32]/12 rounded-md p-8">
      <div className="animate-pulse space-y-3">
        <div className="h-4 bg-[#EEF7F5] rounded w-1/3" />
        <div className="h-10 bg-[#EEF7F5] rounded w-full" />
        <div className="h-10 bg-[#EEF7F5] rounded w-5/6" />
      </div>
      <p className="text-xs text-[#263B32]/60 mt-4">{label}</p>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Hapus',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white border border-[#263B32]/15 rounded-md max-w-md w-full p-6">
        <h3 className="text-lg font-semibold text-[#263B32]">{title}</h3>
        <p className="text-sm text-[#263B32]/75 mt-2">{message}</p>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium border border-[#263B32]/20 text-[#263B32] rounded hover:bg-[#EEF7F5] transition-colors"
          >
            Batal
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 text-sm font-medium bg-red-700 text-white rounded hover:bg-red-800 transition-colors"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastBanner({
  toast,
  onClose,
}: {
  toast: { type: 'success' | 'error'; message: string } | null;
  onClose: () => void;
}) {
  if (!toast) return null;
  const isErr = toast.type === 'error';
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 max-w-md flex items-start gap-3 px-4 py-3 rounded-md border bg-white ${
        isErr ? 'border-red-300 text-red-900' : 'border-[#189056]/40 text-[#1B5738]'
      }`}
    >
      {isErr ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
      <p className="text-sm font-medium leading-snug">{toast.message}</p>
      <button onClick={onClose} className="text-xs opacity-60 hover:opacity-100 ml-2 whitespace-nowrap">
        Tutup
      </button>
    </div>
  );
}

export function IotHistoryChart({
  readings,
  title = 'Riwayat Suhu & Kelembapan',
}: {
  readings: Array<{ ambient_temp_c: number; product_temp_c: number; humidity_pct: number; recorded_at: string }>;
  title?: string;
}) {
  if (!readings || readings.length === 0) {
    return <p className="text-sm text-[#263B32]/60 py-6 text-center">Belum ada data pembacaan sensor.</p>;
  }

  const labels = readings.map((r) => r.recorded_at.slice(11, 16) || r.recorded_at);
  const data = {
    labels,
    datasets: [
      {
        label: 'Suhu Udara SHT31 (°C)',
        data: readings.map((r) => r.ambient_temp_c),
        borderColor: '#189056',
        backgroundColor: 'rgba(24, 144, 86, 0.1)',
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Suhu Produk DS18B20 (°C)',
        data: readings.map((r) => r.product_temp_c),
        borderColor: '#1785B0',
        backgroundColor: 'rgba(23, 133, 176, 0.08)',
        tension: 0.3,
      },
      {
        label: 'Kelembapan (%)',
        data: readings.map((r) => r.humidity_pct),
        borderColor: '#5F9766',
        borderDash: [4, 4],
        tension: 0.3,
        yAxisID: 'y1',
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { position: 'bottom' as const, labels: { boxWidth: 12, font: { size: 11 } } },
      title: { display: false, text: title },
    },
    scales: {
      y: { type: 'linear' as const, position: 'left' as const, title: { display: true, text: '°C' } },
      y1: {
        type: 'linear' as const,
        position: 'right' as const,
        min: 40,
        max: 100,
        grid: { drawOnChartArea: false },
        title: { display: true, text: '%' },
      },
    },
  };

  return (
    <div className="h-64 w-full">
      <Line data={data} options={options} />
    </div>
  );
}

export function PriceTrendChart({
  prices,
}: {
  prices: Array<{ commodity_type: string; price_per_kg: number; recorded_date: string }>;
}) {
  if (!prices || prices.length === 0) {
    return <p className="text-sm text-[#263B32]/60 py-6 text-center">Belum ada data harga pasar DEMO.</p>;
  }

  const dates = Array.from(new Set(prices.map((p) => p.recorded_date)));
  const types = Array.from(new Set(prices.map((p) => p.commodity_type)));
  const palette = ['#189056', '#1785B0', '#276356', '#5F9766'];

  const datasets = types.map((t, idx) => ({
    label: `${t} (Rp/kg — DEMO)`,
    data: dates.map((d) => prices.find((p) => p.commodity_type === t && p.recorded_date === d)?.price_per_kg ?? null),
    borderColor: palette[idx % palette.length],
    backgroundColor: 'transparent',
    tension: 0.25,
  }));

  return (
    <div className="h-64 w-full">
      <Line
        data={{ labels: dates.map((d) => d.slice(5)), datasets }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
        }}
      />
    </div>
  );
}
