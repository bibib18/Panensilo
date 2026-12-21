import React from 'react';
import { apiRequest, ROLE_LABELS } from '../lib/api';
import { User } from '../types';
import { LoadingState } from './ui';

interface ProfileViewProps {
  user: User;
  onUpdated: (user: User) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ProfileView({ user, onUpdated, onToast }: ProfileViewProps) {
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState(user.name);
  const [phone, setPhone] = React.useState(user.phone);
  const [extra, setExtra] = React.useState<Record<string, string | number>>({});

  React.useEffect(() => {
    setLoading(true);
    apiRequest<{ user: User; profile: Record<string, string | number> | null }>('/api/profile')
      .then((res) => {
        setName(res.user.name);
        setPhone(res.user.phone);
        setExtra(res.profile || {});
      })
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat profil.'))
      .finally(() => setLoading(false));
  }, [user.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string; user: User }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, phone, ...extra }),
      });
      onUpdated(res.user);
      onToast('success', res.message);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Memuat data profil akun..." />;

  const setField = (key: string, val: string | number) => setExtra((prev) => ({ ...prev, [key]: val }));

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-[#263B32]">Profil &amp; Lokasi {ROLE_LABELS[user.role]}</h2>
        <p className="text-sm text-[#263B32]/70 mt-1">
          Lengkapi informasi operasional akun agar pencarian gudang, traceability QR, dan transaksi B2B akurat.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[#263B32] mb-1">Nama Lengkap</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#263B32] mb-1">Nomor HP / WhatsApp</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
            />
          </div>
        </div>

        {user.role === 'petani' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#263B32]/10">
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Nama Kelompok Tani / Kebun</label>
              <input
                type="text"
                required
                value={String(extra.farm_name ?? '')}
                onChange={(e) => setField('farm_name', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Luas Lahan (Hektar)</label>
              <input
                type="number"
                step="0.1"
                required
                value={String(extra.land_area_ha ?? '')}
                onChange={(e) => setField('land_area_ha', Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#263B32] mb-1">Lokasi Lahan</label>
              <input
                type="text"
                required
                value={String(extra.farm_location ?? '')}
                onChange={(e) => setField('farm_location', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#263B32] mb-1">Komoditas Pertanian Utama</label>
              <input
                type="text"
                required
                value={String(extra.main_crops ?? '')}
                onChange={(e) => setField('main_crops', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>
        )}

        {user.role === 'nelayan' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#263B32]/10">
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Nama Kapal / Armada</label>
              <input
                type="text"
                required
                value={String(extra.vessel_name ?? '')}
                onChange={(e) => setField('vessel_name', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Pelabuhan Pangkalan</label>
              <input
                type="text"
                required
                value={String(extra.fishing_port ?? '')}
                onChange={(e) => setField('fishing_port', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#263B32] mb-1">Zona Penangkapan (WPP / Wilayah)</label>
              <input
                type="text"
                required
                value={String(extra.fishing_zone ?? '')}
                onChange={(e) => setField('fishing_zone', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#263B32] mb-1">Jenis Tangkapan Unggulan</label>
              <input
                type="text"
                required
                value={String(extra.catch_specialty ?? '')}
                onChange={(e) => setField('catch_specialty', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>
        )}

        {user.role === 'pengelola_gudang' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#263B32]/10">
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Nama Badan Usaha / Operator</label>
              <input
                type="text"
                required
                value={String(extra.company_name ?? '')}
                onChange={(e) => setField('company_name', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Nomor Izin Operasional</label>
              <input
                type="text"
                required
                value={String(extra.operational_license ?? '')}
                onChange={(e) => setField('operational_license', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Penanggung Jawab (PIC)</label>
              <input
                type="text"
                required
                value={String(extra.pic_name ?? '')}
                onChange={(e) => setField('pic_name', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Alamat Kantor Operasional</label>
              <input
                type="text"
                required
                value={String(extra.office_address ?? '')}
                onChange={(e) => setField('office_address', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>
        )}

        {user.role === 'pembeli' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#263B32]/10">
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Nama Perusahaan / Usaha</label>
              <input
                type="text"
                required
                value={String(extra.business_name ?? '')}
                onChange={(e) => setField('business_name', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Jenis Usaha B2B</label>
              <input
                type="text"
                required
                value={String(extra.business_type ?? '')}
                onChange={(e) => setField('business_type', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Kota Tujuan</label>
              <input
                type="text"
                required
                value={String(extra.city ?? '')}
                onChange={(e) => setField('city', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#263B32] mb-1">Alamat Pengiriman Utama</label>
              <input
                type="text"
                required
                value={String(extra.delivery_address ?? '')}
                onChange={(e) => setField('delivery_address', e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>
    </div>
  );
}
