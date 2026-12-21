import React from 'react';
import {
  Activity,
  AlertOctagon,
  BellRing,
  CheckCircle2,
  DoorOpen,
  Fan,
  LogOut,
  Power,
  QrCode,
  RefreshCw,
  Thermometer,
  Zap,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID } from '../lib/api';
import { IotDevice, StorageRecord, User } from '../types';
import { EmptyState, IotHistoryChart, LoadingState, StatusText } from './ui';

interface Props {
  user: User;
  onOpenTrace: (token: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function IotMonitoringView({ user, onOpenTrace, onToast }: Props) {
  const [devices, setDevices] = React.useState<IotDevice[]>([]);
  const [selectedId, setSelectedId] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [autoSim, setAutoSim] = React.useState(false);

  const loadDevices = React.useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await apiRequest<IotDevice[]>('/api/iot/devices');
      setDevices(list);
      if (list.length > 0 && selectedId === null) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      if (!silent) onToast('error', err instanceof Error ? err.message : 'Gagal memuat perangkat IoT.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedId]);

  React.useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  // Real-time simulation tick when enabled by warehouse manager
  React.useEffect(() => {
    if (!autoSim || !selectedId || user.role !== 'pengelola_gudang') return;
    const timer = setInterval(() => {
      apiRequest(`/api/iot/${selectedId}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ scenario: 'auto_tick' }),
      })
        .then(() => loadDevices(true))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [autoSim, selectedId, user.role, loadDevices]);

  const runScenario = async (deviceId: number, scenario: 'normal' | 'suhu_naik' | 'pintu_terbuka' | 'offline' | 'auto_tick') => {
    try {
      await apiRequest(`/api/iot/${deviceId}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      onToast('success', `Skenario simulasi "${scenario}" dijalankan oleh engine AKSI–MONITOR–AKSI.`);
      loadDevices(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menjalankan simulasi.');
    }
  };

  const toggleActuator = async (deviceId: number, payload: Record<string, unknown>) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/iot/${deviceId}/control`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onToast('success', res.message);
      loadDevices(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengontrol aktuator.');
    }
  };

  const resolveAlert = async (alertId: number) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/iot/alerts/${alertId}/resolve`, { method: 'PATCH' });
      onToast('success', res.message);
      loadDevices(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyelesaikan alarm.');
    }
  };

  if (loading) return <LoadingState label="Menghubungkan ke telemetry ESP32..." />;
  if (devices.length === 0) {
    return <EmptyState title="Belum ada perangkat IoT" description="Daftarkan node ESP32 pada gudang untuk memulai pemantauan." />;
  }

  const activeDevice = devices.find((d) => d.id === selectedId) || devices[0];
  const latest = activeDevice.readings[activeDevice.readings.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">IoT Smart Cold Storage — AKSI · MONITOR · AKSI</h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            Pemantauan real-time ESP32 (SHT31, DS18B20, Reed Switch, PZEM-004T) dengan kontrol pendingin hysteresis &amp; proteksi contactor.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user.role === 'pengelola_gudang' && (
            <button
              onClick={() => setAutoSim((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded border cursor-pointer ${
                autoSim ? 'bg-[#189056] text-white border-[#189056]' : 'bg-white text-[#263B32] border-[#263B32]/20'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>{autoSim ? 'Simulasi Otomatis: Aktif (5d)' : 'Aktifkan Simulasi Otomatis'}</span>
            </button>
          )}
          <button
            onClick={() => loadDevices(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Device Tabs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {devices.map((d) => {
          const r = d.readings[d.readings.length - 1];
          const isSelected = d.id === activeDevice.id;
          return (
            <button
              key={d.id}
              onClick={() => setSelectedId(d.id)}
              className={`text-left bg-white border rounded-md p-4 transition-colors cursor-pointer ${
                isSelected ? 'border-[#189056] ring-1 ring-[#189056]' : 'border-[#263B32]/12 hover:border-[#263B32]/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#1785B0]">{d.device_code}</span>
                <StatusText status={d.connection_status} />
              </div>
              <div className="mt-1.5 font-bold text-sm text-[#263B32]">{d.warehouse_name}</div>
              <div className="text-xs text-[#263B32]/70">{d.commodity_profile}</div>
              <div className="mt-3 pt-2 border-t border-[#263B32]/10 flex justify-between font-mono text-xs tabular-nums">
                <span>Udara: {r ? `${r.ambient_temp_c}°C` : '-'}</span>
                <span>RH: {r ? `${r.humidity_pct}%` : '-'}</span>
                <span>{r ? `${formatNumberID(r.power_watts)} W` : '-'}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Real-time Sensor Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#263B32]/65">
            <Thermometer className="w-3.5 h-3.5 text-[#189056]" />
            <span>Suhu Ruang (SHT31)</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#263B32]">
            {latest ? `${latest.ambient_temp_c}°C` : '-'}
          </div>
          <div className="text-[11px] text-[#263B32]/60 font-mono mt-1">
            Target: {activeDevice.target_temp_min}°C s/d {activeDevice.target_temp_max}°C
          </div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#263B32]/65">
            <Thermometer className="w-3.5 h-3.5 text-[#1785B0]" />
            <span>Suhu Produk (DS18B20)</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#1785B0]">
            {latest ? `${latest.product_temp_c}°C` : '-'}
          </div>
          <div className="text-[11px] text-[#263B32]/60 font-mono mt-1">
            Hysteresis: ±{activeDevice.hysteresis_delta}°C
          </div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Kelembapan SHT31</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#1B5738]">
            {latest ? `${latest.humidity_pct}%` : '-'}
          </div>
          <div className="text-[11px] text-[#263B32]/60 font-mono mt-1">
            Ideal: {activeDevice.target_humidity_min}%–{activeDevice.target_humidity_max}%
          </div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#263B32]/65">
            <DoorOpen className="w-3.5 h-3.5" />
            <span>Pintu (Reed Switch)</span>
          </div>
          <div className={`mt-1.5 text-lg font-bold ${activeDevice.door_open ? 'text-amber-700' : 'text-[#1B5738]'}`}>
            {activeDevice.door_open ? 'Terbuka' : 'Tertutup Rapat'}
          </div>
          <div className="text-[11px] text-[#263B32]/60 mt-1">
            Buzzer: {activeDevice.buzzer_active ? 'AKTIF (Alarm)' : 'Siaga'}
          </div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center gap-1.5 text-xs text-[#263B32]/65">
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Daya (PZEM-004T)</span>
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#263B32]">
            {latest ? `${formatNumberID(latest.power_watts)} W` : '-'}
          </div>
          <div className="text-[11px] text-[#263B32]/60 font-mono mt-1">
            Tegangan: {latest ? `${latest.voltage_v} V` : '-'}
          </div>
        </div>
      </div>

      {/* Chart + AKSI-MONITOR-AKSI Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-[#263B32]">Grafik Historis: {activeDevice.device_name}</h2>
              <div className="text-xs font-mono text-[#263B32]/60 mt-0.5">Topik MQTT: {activeDevice.mqtt_topic}</div>
            </div>
            <StatusText status={activeDevice.connection_status} />
          </div>
          <IotHistoryChart readings={activeDevice.readings} />
        </div>

        <div className="lg:col-span-5 bg-white border border-[#263B32]/12 rounded-md p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#263B32]">Kontrol Aktuator &amp; Proteksi Contactor</h2>
            <p className="text-xs text-[#263B32]/70 mt-1">
              Pendingin dikendalikan melalui contactor (bukan relay kecil langsung) dengan jeda pelindung minimal 10 detik.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div className={`p-3 rounded border ${activeDevice.cooling_active ? 'bg-[#DDF0E2] border-[#189056]/30' : 'bg-[#EEF7F5] border-[#263B32]/10'}`}>
                <Power className="w-4 h-4 mb-1 text-[#1B5738]" />
                <div className="font-semibold">Contactor Pendingin</div>
                <div className="font-mono mt-0.5">{activeDevice.cooling_active ? 'ON' : 'OFF'}</div>
              </div>
              <div className={`p-3 rounded border ${activeDevice.exhaust_fan_active ? 'bg-[#DDF0E2] border-[#189056]/30' : 'bg-[#EEF7F5] border-[#263B32]/10'}`}>
                <Fan className="w-4 h-4 mb-1 text-[#1785B0]" />
                <div className="font-semibold">Exhaust Fan</div>
                <div className="font-mono mt-0.5">{activeDevice.exhaust_fan_active ? 'ON' : 'OFF'}</div>
              </div>
              <div className={`p-3 rounded border ${activeDevice.buzzer_active ? 'bg-red-50 border-red-300 text-red-800' : 'bg-[#EEF7F5] border-[#263B32]/10'}`}>
                <BellRing className="w-4 h-4 mb-1" />
                <div className="font-semibold">Buzzer Alarm</div>
                <div className="font-mono mt-0.5">{activeDevice.buzzer_active ? 'BUNYI' : 'MATI'}</div>
              </div>
            </div>
          </div>

          {user.role === 'pengelola_gudang' && (
            <>
              <div className="pt-3 border-t border-[#263B32]/10 space-y-2">
                <div className="text-xs font-semibold text-[#263B32]">Kendali Manual (Proteksi Contactor Aktif)</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => toggleActuator(activeDevice.id, { cooling_active: !activeDevice.cooling_active })}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#1B5738] text-white rounded cursor-pointer"
                  >
                    {activeDevice.cooling_active ? 'Matikan Contactor' : 'Nyalakan Contactor'}
                  </button>
                  <button
                    onClick={() => toggleActuator(activeDevice.id, { exhaust_fan_active: !activeDevice.exhaust_fan_active })}
                    className="px-3 py-1.5 text-xs font-semibold border border-[#1785B0] text-[#1785B0] rounded cursor-pointer"
                  >
                    {activeDevice.exhaust_fan_active ? 'Matikan Exhaust' : 'Nyalakan Exhaust'}
                  </button>
                  {activeDevice.buzzer_active === 1 && (
                    <button
                      onClick={() => toggleActuator(activeDevice.id, { buzzer_active: false })}
                      className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded cursor-pointer"
                    >
                      Matikan Buzzer
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#263B32]/10 space-y-2">
                <div className="text-xs font-semibold text-[#263B32]">Uji Skenario Simulasi ESP32 (Mode Simulasi)</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => runScenario(activeDevice.id, 'normal')}
                    className="px-3 py-2 text-xs font-medium bg-[#EEF7F5] border border-[#263B32]/15 rounded hover:bg-[#DDF0E2] cursor-pointer"
                  >
                    Kondisi Normal
                  </button>
                  <button
                    onClick={() => runScenario(activeDevice.id, 'suhu_naik')}
                    className="px-3 py-2 text-xs font-medium bg-red-50 border border-red-200 text-red-800 rounded hover:bg-red-100 cursor-pointer"
                  >
                    Simulasi Suhu Naik
                  </button>
                  <button
                    onClick={() => runScenario(activeDevice.id, 'pintu_terbuka')}
                    className="px-3 py-2 text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 rounded hover:bg-amber-100 cursor-pointer"
                  >
                    Pintu Terbuka Lama
                  </button>
                  <button
                    onClick={() => runScenario(activeDevice.id, 'offline')}
                    className="px-3 py-2 text-xs font-medium bg-slate-100 border border-slate-300 text-slate-800 rounded hover:bg-slate-200 cursor-pointer"
                  >
                    Simulasi Offline
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Alert History */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-5">
        <div className="flex items-center gap-2 mb-3">
          <AlertOctagon className="w-4 h-4 text-amber-700" />
          <h2 className="text-base font-bold text-[#263B32]">Riwayat Alarm &amp; Tindakan Korektif Otomatis</h2>
        </div>
        {activeDevice.alerts.length === 0 ? (
          <p className="text-sm text-[#263B32]/65">Belum ada catatan gangguan pada perangkat ini.</p>
        ) : (
          <div className="divide-y divide-[#263B32]/10">
            {activeDevice.alerts.map((al) => (
              <div key={al.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusText status={al.severity} />
                    <span className="font-semibold text-sm text-[#263B32]">{al.alert_type}</span>
                    <span className="text-xs font-mono text-[#263B32]/55">{formatDateID(al.created_at)}</span>
                  </div>
                  <p className="text-xs text-[#263B32]/80 mt-1">{al.message}</p>
                  <p className="text-xs text-[#1B5738] mt-0.5">Tindakan: {al.corrective_action}</p>
                </div>
                {al.resolved ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#189056]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terselesaikan
                  </span>
                ) : (
                  user.role === 'pengelola_gudang' && (
                    <button
                      onClick={() => resolveAlert(al.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#189056] text-white rounded cursor-pointer whitespace-nowrap"
                    >
                      Selesaikan &amp; Matikan Alarm
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function StorageAndQrView({ user, onOpenTrace, onToast }: Props) {
  const [records, setRecords] = React.useState<StorageRecord[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    setLoading(true);
    apiRequest<StorageRecord[]>('/api/storage-records')
      .then(setRecords)
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat catatan penyimpanan.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const confirmExit = async (id: number) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/storage-records/${id}/exit`, { method: 'PATCH' });
      onToast('success', res.message);
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengonfirmasi keluar gudang.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#263B32]">Penyimpanan Gudang &amp; QR Traceability</h1>
        <p className="text-sm text-[#263B32]/70 mt-0.5">
          Setiap komoditas yang masuk memperoleh QR Code unik untuk pelacakan asal, inspeksi kualitas, dan riwayat suhu.
        </p>
      </div>

      {loading ? (
        <LoadingState />
      ) : records.length === 0 ? (
        <EmptyState
          title="Belum ada batch tersimpan"
          description="Setelah booking disetujui dan komoditas masuk ke ruang pendingin, QR Traceability akan muncul otomatis di sini."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {records.map((r) => (
            <div key={r.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 flex flex-col sm:flex-row gap-5">
              {r.qr_token && (
                <div className="flex flex-col items-center shrink-0">
                  <img
                    src={`/api/qr/${encodeURIComponent(r.qr_token)}/svg`}
                    alt={`QR ${r.commodity_name}`}
                    className="w-28 h-28 border border-[#263B32]/10 rounded p-1 bg-white"
                  />
                  <span className="text-[11px] font-mono text-[#263B32]/60 mt-1">{formatNumberID(r.scan_count)}x pindai</span>
                </div>
              )}

              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1785B0]">{r.warehouse_name}</span>
                    <StatusText status={r.status} />
                  </div>
                  <h3 className="text-base font-bold text-[#263B32] mt-1">{r.commodity_name}</h3>
                  <div className="mt-2 text-xs text-[#263B32]/75 space-y-1 font-mono tabular-nums">
                    <div>Zona: {r.zone_label}</div>
                    <div>Berat: {formatNumberID(r.stored_weight_kg)} kg</div>
                    <div>Masuk: {formatDateID(r.entry_date)}</div>
                    {r.exit_date && <div>Keluar: {formatDateID(r.exit_date)}</div>}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#263B32]/10 flex flex-wrap items-center gap-2">
                  {r.qr_token && (
                    <button
                      onClick={() => onOpenTrace(r.qr_token!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#1785B0] text-[#1785B0] rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" /> Buka Halaman QR Publik
                    </button>
                  )}
                  {user.role === 'pengelola_gudang' && r.status === 'Disimpan' && (
                    <button
                      onClick={() => confirmExit(r.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Konfirmasi Keluar Gudang
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
