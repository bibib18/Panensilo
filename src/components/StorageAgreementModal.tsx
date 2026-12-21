import React from 'react';
import { CheckCircle2, Clock, Edit3, FileCheck2, Printer, RotateCcw, X } from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah, ROLE_LABELS } from '../lib/api';
import { StorageAgreement, User } from '../types';
import { LoadingState, StatusText } from './ui';

interface Props {
  bookingId: number;
  user: User;
  onClose: () => void;
  onUpdated: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

interface AgreementDraftResponse {
  exists: boolean;
  agreement?: StorageAgreement;
  draft?: {
    booking_id: number;
    booking_code: string;
    booking_type: string;
    booking_status: string;
    check_in_date: string;
    duration_days: number;
    commodity_name: string;
    category: string;
    warehouse_name: string;
    warehouse_city: string;
    producer_id: number;
    producer_name: string;
    producer_role: User['role'];
    manager_id: number;
    manager_name: string;
    agreed_weight_kg: number;
    initial_quality: 'Sangat Baik' | 'Baik' | 'Perlu Perhatian';
    target_temp_min: number;
    target_temp_max: number;
    target_humidity_pct: number;
    max_shrinkage_pct: number;
    agreed_rate_per_kg_day: number;
    handling_fee: number;
    sla_notes: string;
  };
}

export function StorageAgreementModal({ bookingId, user, onClose, onUpdated, onToast }: Props) {
  const [loading, setLoading] = React.useState(true);
  const [exists, setExists] = React.useState(false);
  const [agreement, setAgreement] = React.useState<StorageAgreement | null>(null);
  const [meta, setMeta] = React.useState<AgreementDraftResponse['draft'] | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [showRevisionBox, setShowRevisionBox] = React.useState(false);
  const [revisionReason, setRevisionReason] = React.useState('');

  const [form, setForm] = React.useState({
    agreed_weight_kg: '',
    initial_quality: 'Baik' as 'Sangat Baik' | 'Baik' | 'Perlu Perhatian',
    target_temp_min: '',
    target_temp_max: '',
    target_humidity_pct: '85',
    max_shrinkage_pct: '3.0',
    agreed_rate_per_kg_day: '',
    handling_fee: '0',
    sla_notes: '',
  });

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AgreementDraftResponse>(`/api/bookings/${bookingId}/agreement`);
      setExists(res.exists);
      if (res.exists && res.agreement) {
        const a = res.agreement;
        setAgreement(a);
        setMeta(null);
        setEditing(false);
        setForm({
          agreed_weight_kg: String(a.agreed_weight_kg),
          initial_quality: a.initial_quality,
          target_temp_min: String(a.target_temp_min),
          target_temp_max: String(a.target_temp_max),
          target_humidity_pct: String(a.target_humidity_pct),
          max_shrinkage_pct: String(a.max_shrinkage_pct),
          agreed_rate_per_kg_day: String(a.agreed_rate_per_kg_day),
          handling_fee: String(a.handling_fee),
          sla_notes: a.sla_notes,
        });
      } else if (res.draft) {
        const d = res.draft;
        setAgreement(null);
        setMeta(d);
        setEditing(true);
        setForm({
          agreed_weight_kg: String(d.agreed_weight_kg),
          initial_quality: d.initial_quality,
          target_temp_min: String(d.target_temp_min),
          target_temp_max: String(d.target_temp_max),
          target_humidity_pct: String(d.target_humidity_pct),
          max_shrinkage_pct: String(d.max_shrinkage_pct),
          agreed_rate_per_kg_day: String(d.agreed_rate_per_kg_day),
          handling_fee: String(d.handling_fee),
          sla_notes: d.sla_notes,
        });
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat dokumen kesepakatan.');
      onClose();
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSaveProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/bookings/${bookingId}/agreement`, {
        method: 'POST',
        body: JSON.stringify({
          agreed_weight_kg: Number(form.agreed_weight_kg),
          initial_quality: form.initial_quality,
          target_temp_min: Number(form.target_temp_min),
          target_temp_max: Number(form.target_temp_max),
          target_humidity_pct: Number(form.target_humidity_pct),
          max_shrinkage_pct: Number(form.max_shrinkage_pct),
          agreed_rate_per_kg_day: Number(form.agreed_rate_per_kg_day),
          handling_fee: Number(form.handling_fee),
          sla_notes: form.sla_notes,
        }),
      });
      onToast('success', res.message);
      setEditing(false);
      onUpdated();
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan draf kesepakatan.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!agreement) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/agreements/${agreement.id}/approve`, {
        method: 'POST',
      });
      onToast('success', res.message);
      onUpdated();
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyetujui kesepakatan.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreement) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/agreements/${agreement.id}/request-revision`, {
        method: 'POST',
        body: JSON.stringify({ reason: revisionReason }),
      });
      onToast('success', res.message);
      setShowRevisionBox(false);
      setRevisionReason('');
      onUpdated();
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengirim permintaan revisi.');
    } finally {
      setSaving(false);
    }
  };

  const info = agreement || meta;
  const isProducer = user.role === 'petani' || user.role === 'nelayan';
  const myApproved = agreement ? (isProducer ? agreement.producer_approved === 1 : agreement.manager_approved === 1) : false;
  const durationDays = info?.duration_days || 1;
  const estStorageCost = Number(form.agreed_weight_kg || 0) * durationDays * Number(form.agreed_rate_per_kg_day || 0);
  const estGrandTotal = estStorageCost + Number(form.handling_fee || 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#263B32]/15 rounded-md max-w-2xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        {loading || !info ? (
          <LoadingState label="Memuat surat kesepakatan sewa gudang..." />
        ) : (
          <>
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#263B32]/12">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded bg-[#DDF0E2] text-[#1B5738] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-mono text-[#1785B0] font-semibold">
                    {agreement ? agreement.agreement_code : 'Draf Baru Kesepakatan Sewa'} · {info.booking_code}
                  </div>
                  <h2 className="text-lg font-bold text-[#263B32]">Kesepakatan Sewa Gudang Dua Pihak</h2>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {agreement?.status === 'Disepakati Bersama' && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 text-[#263B32]/65 hover:text-[#263B32] cursor-pointer"
                  aria-label="Tutup modal kesepakatan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dual-party Approval Tracker */}
            {agreement && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className={`p-3.5 rounded border ${
                    agreement.producer_approved ? 'bg-[#DDF0E2]/70 border-[#189056]/35' : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#263B32]">
                      {ROLE_LABELS[agreement.producer_role]} ({agreement.producer_name})
                    </span>
                    {agreement.producer_approved ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#1B5738]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Disetujui
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                        <Clock className="w-3.5 h-3.5" /> Menunggu
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#263B32]/65 mt-1">
                    {agreement.producer_approved_at ? `Disetujui pada ${formatDateID(agreement.producer_approved_at)}` : 'Belum konfirmasi kesepakatan'}
                  </div>
                </div>

                <div
                  className={`p-3.5 rounded border ${
                    agreement.manager_approved ? 'bg-[#DDF0E2]/70 border-[#189056]/35' : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#263B32]">Pengelola Gudang ({agreement.manager_name})</span>
                    {agreement.manager_approved ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#1B5738]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Disetujui
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                        <Clock className="w-3.5 h-3.5" /> Menunggu
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#263B32]/65 mt-1">
                    {agreement.manager_approved_at ? `Disetujui pada ${formatDateID(agreement.manager_approved_at)}` : 'Belum konfirmasi kesepakatan'}
                  </div>
                </div>
              </div>
            )}

            {/* Revision Notice */}
            {agreement?.status === 'Revisi Diminta' && agreement.revision_reason && (
              <div className="bg-amber-50 border border-amber-300 rounded p-3.5 text-xs text-amber-950 space-y-1">
                <div className="font-bold">Revisi Diminta:</div>
                <p>{agreement.revision_reason}</p>
                <div className="text-[11px] text-amber-800">
                  Silakan ubah syarat sewa lalu simpan ulang agar kedua belah pihak dapat menyetujui kembali.
                </div>
              </div>
            )}

            {/* Commodity & Warehouse Context */}
            <div className="bg-[#EEF7F5] rounded p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[#263B32]/60 block">Komoditas</span>
                <span className="font-bold text-[#263B32]">{info.commodity_name}</span>
              </div>
              <div>
                <span className="text-[#263B32]/60 block">Gudang Pendingin</span>
                <span className="font-bold text-[#1B5738]">{info.warehouse_name}</span>
              </div>
              <div>
                <span className="text-[#263B32]/60 block">Jadwal &amp; Status</span>
                <span className="font-mono font-semibold text-[#263B32]">
                  {formatDateID(info.check_in_date)} · {info.duration_days} hr
                </span>
              </div>
            </div>

            {/* Terms View or Edit Form */}
            {editing ? (
              <form onSubmit={handleSaveProposal} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium mb-1">Berat Masuk Aktual (kg)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      required
                      value={form.agreed_weight_kg}
                      onChange={(e) => setForm({ ...form, agreed_weight_kg: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Mutu Awal Serah Terima</label>
                    <select
                      value={form.initial_quality}
                      onChange={(e) =>
                        setForm({ ...form, initial_quality: e.target.value as 'Sangat Baik' | 'Baik' | 'Perlu Perhatian' })
                      }
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                    >
                      <option value="Sangat Baik">Sangat Baik</option>
                      <option value="Baik">Baik</option>
                      <option value="Perlu Perhatian">Perlu Perhatian</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Batas Susut Maksimal (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="30"
                      required
                      value={form.max_shrinkage_pct}
                      onChange={(e) => setForm({ ...form, max_shrinkage_pct: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Suhu Min (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={form.target_temp_min}
                      onChange={(e) => setForm({ ...form, target_temp_min: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Suhu Maks (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={form.target_temp_max}
                      onChange={(e) => setForm({ ...form, target_temp_max: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Target Kelembapan (%)</label>
                    <input
                      type="number"
                      step="1"
                      min="30"
                      max="100"
                      required
                      value={form.target_humidity_pct}
                      onChange={(e) => setForm({ ...form, target_humidity_pct: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Tarif Sewa (Rp/kg/hari)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.agreed_rate_per_kg_day}
                      onChange={(e) => setForm({ ...form, agreed_rate_per_kg_day: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Biaya Tambahan Bongkar / Pre-cooling (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={form.handling_fee}
                      onChange={(e) => setForm({ ...form, handling_fee: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-medium mb-1">Ketentuan &amp; Catatan Tanggung Jawab Bersama</label>
                    <textarea
                      rows={2}
                      value={form.sla_notes}
                      onChange={(e) => setForm({ ...form, sla_notes: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                    />
                  </div>
                </div>

                <div className="p-3.5 bg-[#DDF0E2] rounded flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-medium text-[#1B5738]">Total Estimasi Nilai Kesepakatan ({durationDays} hari)</span>
                  <span className="font-mono font-bold text-[#1B5738] tabular-nums">{formatRupiah(estGrandTotal)}</span>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  {exists && (
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-4 py-2 text-xs font-semibold border border-[#263B32]/20 rounded cursor-pointer"
                    >
                      Batal Ubah
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Menyimpan...' : exists ? 'Simpan & Ajukan Ulang Persetujuan' : 'Ajukan & Setujui Draf Ini'}
                  </button>
                </div>
              </form>
            ) : agreement ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#263B32]/70">Rincian Kesepakatan Sewa Gudang</span>
                  <StatusText status={agreement.status} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border border-[#263B32]/12 rounded p-4">
                  <div>
                    <span className="text-[#263B32]/60 block">Berat Masuk Disepakati</span>
                    <span className="font-mono font-bold text-sm text-[#263B32]">{formatNumberID(agreement.agreed_weight_kg)} kg</span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/60 block">Mutu Awal Serah Terima</span>
                    <span className="font-bold text-sm text-[#1B5738]">{agreement.initial_quality}</span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/60 block">Toleransi Susut Maks.</span>
                    <span className="font-mono font-bold text-sm text-[#263B32]">{agreement.max_shrinkage_pct}%</span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/60 block">Rentang Suhu Target</span>
                    <span className="font-mono font-bold text-[#1785B0]">
                      {agreement.target_temp_min}°C s/d {agreement.target_temp_max}°C
                    </span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/60 block">Target Kelembapan</span>
                    <span className="font-mono font-bold text-[#1785B0]">{agreement.target_humidity_pct}% RH</span>
                  </div>
                  <div>
                    <span className="text-[#263B32]/60 block">Tarif + Biaya Layanan</span>
                    <span className="font-mono font-bold text-[#1B5738]">
                      {formatRupiah(agreement.agreed_rate_per_kg_day)}/kg/hr + {formatRupiah(agreement.handling_fee)}
                    </span>
                  </div>
                </div>

                {agreement.sla_notes && (
                  <div className="text-xs bg-[#EEF7F5] border border-[#263B32]/10 rounded p-3.5 text-[#263B32]/85 leading-relaxed">
                    <strong className="block mb-1 text-[#263B32]">Ketentuan Bersama:</strong>
                    {agreement.sla_notes}
                  </div>
                )}

                <div className="p-3.5 bg-[#DDF0E2] rounded flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-medium text-[#1B5738]">Total Nilai Biaya Sesuai Kesepakatan</span>
                  <span className="font-mono font-bold text-[#1B5738] tabular-nums">{formatRupiah(estGrandTotal)}</span>
                </div>

                {showRevisionBox && (
                  <form onSubmit={handleRequestRevision} className="bg-amber-50 border border-amber-200 rounded p-3.5 space-y-2.5">
                    <label className="block text-xs font-semibold text-amber-950">
                      Catatan Penyesuaian / Revisi yang Diminta
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={revisionReason}
                      onChange={(e) => setRevisionReason(e.target.value)}
                      placeholder="Mis. Timbangan aktual 435 kg dan mohon tanpa biaya tambahan peti es."
                      className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRevisionBox(false)}
                        className="px-3 py-1.5 text-xs border border-amber-300 rounded cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-amber-700 text-white rounded cursor-pointer"
                      >
                        Kirim Permintaan Revisi
                      </button>
                    </div>
                  </form>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#263B32]/10">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Ubah Syarat Sewa
                    </button>
                    {agreement.status !== 'Revisi Diminta' && (
                      <button
                        type="button"
                        onClick={() => setShowRevisionBox((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-amber-300 text-amber-900 rounded hover:bg-amber-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Minta Revisi
                      </button>
                    )}
                  </div>

                  {!myApproved && agreement.status !== 'Dibatalkan' ? (
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{saving ? 'Memproses...' : 'Setujui Kesepakatan Sekarang'}</span>
                    </button>
                  ) : agreement.status === 'Disepakati Bersama' ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#DDF0E2] text-[#1B5738] rounded">
                      <CheckCircle2 className="w-4 h-4" /> Sah Disepakati Kedua Belah Pihak
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                      <Clock className="w-4 h-4" /> Anda Sudah Menyetujui · Menunggu Mitra
                    </span>
                  )}
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
