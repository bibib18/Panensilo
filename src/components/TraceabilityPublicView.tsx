import React from 'react';
import { ArrowLeft, Calendar, MapPin, QrCode, ShieldCheck, Thermometer, Warehouse } from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID } from '../lib/api';
import { TraceabilityData } from '../types';
import { IotHistoryChart, LoadingState, SafeImage, StatusText } from './ui';

interface TraceabilityPublicViewProps {
  token: string;
  onBack: () => void;
}

export function TraceabilityPublicView({ token, onBack }: TraceabilityPublicViewProps) {
  const [data, setData] = React.useState<TraceabilityData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    setLoading(true);
    setError(null);
    apiRequest<TraceabilityData>(`/api/trace/${encodeURIComponent(token)}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'QR Traceability tidak ditemukan.'))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="min-h-screen bg-[#EEF7F5] py-8 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#1B5738] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="flex items-center gap-2">
            <img
              src="/assets/aistudio/image_963e3d71.png"
              alt="Logo PanenSilo"
              className="h-8 w-8 object-contain"
            />
            <span className="text-sm font-bold text-[#1B5738]">PanenSilo · QR Traceability Publik</span>
          </div>
        </div>

        {loading && <LoadingState label="Memverifikasi jejak rantai dingin QR..." />}

        {error && (
          <div className="bg-white border border-red-200 rounded-md p-8 text-center">
            <h2 className="text-lg font-bold text-red-800">Data Traceability Tidak Tersedia</h2>
            <p className="text-sm text-[#263B32]/75 mt-2">{error}</p>
          </div>
        )}

        {data && (
          <div className="space-y-6">
            {/* Header Identity Card */}
            <div className="bg-white border border-[#263B32]/12 rounded-md p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-3 aspect-[4/3] rounded overflow-hidden border border-[#263B32]/10">
                <SafeImage src={data.image_url} alt={data.commodity_name} className="w-full h-full object-cover" />
              </div>
              <div className="md:col-span-6 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#263B32]/65">
                  <span className="font-mono font-semibold text-[#1B5738]">ID #{data.commodity_id}</span>
                  <span>·</span>
                  <span>{data.category}</span>
                  <span>·</span>
                  <span className="font-mono">{data.qr_token}</span>
                </div>
                <h1 className="text-2xl font-bold text-[#263B32]">{data.commodity_name}</h1>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <StatusText status={data.quality_status} />
                  <StatusText status={data.storage_status} />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-3 text-sm text-[#263B32]/80">
                  <div>
                    <span className="text-xs text-[#263B32]/60 block">Pemilik Komoditas</span>
                    <span className="font-semibold">{data.owner_name}</span>
                  </div>
                  <div>
                    <span className="text-xs text-[#263B32]/60 block">Asal Komoditas</span>
                    <span className="font-semibold">{data.origin_location}</span>
                  </div>
                </div>
              </div>
              <div className="md:col-span-3 flex flex-col items-center justify-center border-t md:border-t-0 md:border-l border-[#263B32]/10 pt-4 md:pt-0 md:pl-4">
                <img
                  src={`/api/qr/${encodeURIComponent(data.qr_token)}/svg`}
                  alt={`QR Code ${data.qr_token}`}
                  className="w-36 h-36 border border-[#263B32]/10 rounded p-1 bg-white"
                />
                <span className="mt-2 text-xs text-[#263B32]/65 font-mono tabular-nums">
                  Dipindai {formatNumberID(data.scan_count)} kali
                </span>
              </div>
            </div>

            {/* Key Timeline & Warehouse Facts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
                <div className="flex items-center gap-2 text-xs text-[#263B32]/65">
                  <Calendar className="w-3.5 h-3.5 text-[#189056]" />
                  <span>Tanggal Panen / Tangkap</span>
                </div>
                <div className="mt-1.5 font-semibold text-[#263B32] tabular-nums">{formatDateID(data.harvest_date)}</div>
              </div>
              <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
                <div className="flex items-center gap-2 text-xs text-[#263B32]/65">
                  <QrCode className="w-3.5 h-3.5 text-[#189056]" />
                  <span>Tanggal Masuk Gudang</span>
                </div>
                <div className="mt-1.5 font-semibold text-[#263B32] tabular-nums">{formatDateID(data.entry_date)}</div>
              </div>
              <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
                <div className="flex items-center gap-2 text-xs text-[#263B32]/65">
                  <Warehouse className="w-3.5 h-3.5 text-[#1785B0]" />
                  <span>Lokasi Penyimpanan</span>
                </div>
                <div className="mt-1.5 font-semibold text-[#263B32]">{data.warehouse_name}</div>
                <div className="text-xs text-[#263B32]/65">{data.zone_label}</div>
              </div>
              <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
                <div className="flex items-center gap-2 text-xs text-[#263B32]/65">
                  <MapPin className="w-3.5 h-3.5 text-[#1785B0]" />
                  <span>Bobot Tersimpan</span>
                </div>
                <div className="mt-1.5 font-mono font-bold text-lg text-[#1B5738] tabular-nums">
                  {formatNumberID(data.stored_weight_kg)} kg
                </div>
              </div>
            </div>

            {/* IoT Temperature & Humidity Chart */}
            <div className="bg-white border border-[#263B32]/12 rounded-md p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-[#189056]" />
                  <h2 className="text-lg font-bold text-[#263B32]">Riwayat Suhu &amp; Kelembapan Penyimpanan</h2>
                </div>
                <span className="text-xs text-[#263B32]/65 font-mono">Sensor SHT31 &amp; DS18B20</span>
              </div>
              <IotHistoryChart readings={data.telemetryHistory} />
            </div>

            {/* Quality Inspections */}
            <div className="bg-white border border-[#263B32]/12 rounded-md p-6">
              <div className="flex items-center gap-2 mb-4">
                <ShieldCheck className="w-4 h-4 text-[#189056]" />
                <h2 className="text-lg font-bold text-[#263B32]">Hasil Pemeriksaan Kualitas Fisik</h2>
              </div>
              {data.inspections.length === 0 ? (
                <p className="text-sm text-[#263B32]/65">Belum ada catatan pemeriksaan kualitas fisik.</p>
              ) : (
                <div className="divide-y divide-[#263B32]/10">
                  {data.inspections.map((ins, i) => (
                    <div key={i} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusText status={ins.quality_level} />
                          <span className="text-xs text-[#263B32]/65 font-mono tabular-nums">
                            {formatDateID(ins.inspected_at)} · {formatNumberID(ins.checked_weight_kg)} kg
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#263B32] mt-1.5">{ins.inspection_result}</p>
                        {ins.notes && <p className="text-xs text-[#263B32]/70 mt-0.5">{ins.notes}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
