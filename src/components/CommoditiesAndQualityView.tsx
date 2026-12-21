import React from 'react';
import { Edit2, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID } from '../lib/api';
import { Commodity, QualityInspection, User, Warehouse } from '../types';
import { ConfirmModal, EmptyState, LoadingState, SafeImage, StatusText } from './ui';

interface CommoditiesProps {
  user: User;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function CommoditiesView({ user, onToast }: CommoditiesProps) {
  const [items, setItems] = React.useState<Commodity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [showForm, setShowForm] = React.useState(false);
  const [editing, setEditing] = React.useState<Commodity | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Commodity | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const defaultCategory = user.role === 'nelayan' ? 'Perikanan' : 'Pertanian';
  const [form, setForm] = React.useState({
    name: '',
    category: defaultCategory as 'Pertanian' | 'Perikanan',
    commodity_type: user.role === 'nelayan' ? 'Ikan Tuna' : 'Cabai',
    quantity: '',
    unit: 'kg',
    harvest_date: new Date().toISOString().slice(0, 10),
    origin_location: '',
    catch_zone: '',
    description: '',
    image_url: '',
  });

  const load = React.useCallback(() => {
    setLoading(true);
    apiRequest<Commodity[]>('/api/commodities')
      .then(setItems)
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat komoditas.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm({
      name: '',
      category: defaultCategory,
      commodity_type: user.role === 'nelayan' ? 'Ikan Tuna' : 'Cabai',
      quantity: '',
      unit: 'kg',
      harvest_date: new Date().toISOString().slice(0, 10),
      origin_location: '',
      catch_zone: '',
      description: '',
      image_url: '',
    });
    setEditing(null);
  };

  const handleOpenEdit = (c: Commodity) => {
    setEditing(c);
    setForm({
      name: c.name,
      category: c.category,
      commodity_type: c.commodity_type,
      quantity: String(c.quantity),
      unit: c.unit,
      harvest_date: c.harvest_date,
      origin_location: c.origin_location,
      catch_zone: c.catch_zone || '',
      description: c.description || '',
      image_url: c.image_url || '',
    });
    setShowForm(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest<{ url: string }>('/api/upload', { method: 'POST', body: fd });
      setForm((prev) => ({ ...prev, image_url: res.url }));
      onToast('success', 'Foto komoditas berhasil diunggah.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/api/commodities/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...form, quantity: Number(form.quantity) }),
        });
        onToast('success', 'Data komoditas berhasil diperbarui.');
      } else {
        await apiRequest('/api/commodities', {
          method: 'POST',
          body: JSON.stringify({ ...form, quantity: Number(form.quantity) }),
        });
        onToast('success', 'Komoditas baru berhasil dicatat.');
      }
      setShowForm(false);
      resetForm();
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan komoditas.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/commodities/${deleteTarget.id}`, { method: 'DELETE' });
      onToast('success', 'Komoditas telah dihapus.');
      setDeleteTarget(null);
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus komoditas.');
    }
  };

  const typeOptions =
    form.category === 'Perikanan'
      ? ['Ikan Tuna', 'Ikan Nila', 'Ikan Bandeng', 'Udang', 'Kepiting', 'Komoditas Perikanan Lainnya']
      : ['Cabai', 'Tomat', 'Bawang', 'Sayuran', 'Buah-buahan', 'Komoditas Pertanian Lainnya'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">
            {user.role === 'nelayan' ? 'Data Hasil Tangkapan Perikanan' : 'Data Komoditas Hasil Panen'}
          </h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            Kelola catatan panen atau hasil tangkapan beserta foto dan status pemeriksaan kualitas pra-simpan.
          </p>
        </div>
        {(user.role === 'petani' || user.role === 'nelayan') && (
          <button
            onClick={() => {
              resetForm();
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Tutup Formulir' : user.role === 'nelayan' ? 'Tambah Hasil Tangkapan' : 'Tambah Komoditas'}</span>
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#263B32]">
            {editing ? 'Edit Komoditas' : user.role === 'nelayan' ? 'Catat Hasil Tangkapan Baru' : 'Catat Komoditas Baru'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Nama Komoditas</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={user.role === 'nelayan' ? 'Mis. Ikan Tuna Sirip Kuning' : 'Mis. Cabai Merah Keriting Grade A'}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Kategori Sektor</label>
              {user.role === 'petani' || user.role === 'nelayan' ? (
                <div className="w-full px-3 py-2 text-sm font-semibold border border-[#263B32]/20 rounded bg-[#EEF7F5] text-[#1B5738]">
                  {defaultCategory} (Sesuai Peran Akun)
                </div>
              ) : (
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as 'Pertanian' | 'Perikanan' })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                >
                  <option value="Pertanian">Pertanian</option>
                  <option value="Perikanan">Perikanan</option>
                </select>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Jenis Komoditas</label>
              <select
                value={form.commodity_type}
                onChange={(e) => setForm({ ...form, commodity_type: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {typeOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Jumlah / Berat</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="flex-1 px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
                <input
                  type="text"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-16 px-2 py-2 text-sm border border-[#263B32]/20 rounded text-center"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">
                {form.category === 'Perikanan' ? 'Tanggal Penangkapan' : 'Tanggal Panen'}
              </label>
              <input
                type="date"
                required
                value={form.harvest_date}
                onChange={(e) => setForm({ ...form, harvest_date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">
                {form.category === 'Perikanan' ? 'Pelabuhan / Asal Pendaratan' : 'Lokasi Lahan Asal'}
              </label>
              <input
                type="text"
                required
                value={form.origin_location}
                onChange={(e) => setForm({ ...form, origin_location: e.target.value })}
                placeholder="Mis. Lembang / Pelabuhan Cilacap"
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            {form.category === 'Perikanan' && (
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#263B32] mb-1">Lokasi Zona Penangkapan (WPP / Koordinat)</label>
                <input
                  type="text"
                  value={form.catch_zone}
                  onChange={(e) => setForm({ ...form, catch_zone: e.target.value })}
                  placeholder="Mis. WPP-573 Samudra Hindia Selatan Jawa"
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#263B32] mb-1">Deskripsi &amp; Kondisi Awal</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Unggah Foto Komoditas</label>
              <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-dashed border-[#263B32]/30 rounded cursor-pointer hover:bg-[#EEF7F5]">
                <Upload className="w-4 h-4 text-[#189056]" />
                <span>{uploading ? 'Mengunggah...' : form.image_url ? 'Foto Tersimpan (Ganti)' : 'Pilih Berkas JPG/PNG'}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleUploadImage} />
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 text-sm border border-[#263B32]/20 rounded hover:bg-[#EEF7F5]"
            >
              Batal
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer">
              {editing ? 'Simpan Perubahan' : 'Simpan Komoditas'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada data komoditas"
          description="Catat hasil panen atau hasil tangkapan laut Anda untuk memulai pemeriksaan kualitas dan pemesanan gudang pendingin."
          actionLabel="Tambah Komoditas Pertama"
          onAction={() => setShowForm(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((c) => (
            <div key={c.id} className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#EEF7F5]">
                <SafeImage src={c.image_url} alt={c.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#263B32]/65">
                    <span>
                      {c.category} · {c.commodity_type}
                    </span>
                    <StatusText status={c.quality_status} />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#263B32]">{c.name}</h3>
                  <div className="mt-2 text-xs text-[#263B32]/75 space-y-1">
                    <div className="font-mono font-semibold text-[#1B5738] tabular-nums">
                      Stok: {formatNumberID(c.quantity)} {c.unit}
                    </div>
                    <div>
                      {c.category === 'Perikanan' ? 'Tanggal Tangkap' : 'Tanggal Panen'}: {formatDateID(c.harvest_date)}
                    </div>
                    <div>Asal: {c.origin_location}</div>
                    {c.catch_zone && <div>Zona Tangkap: {c.catch_zone}</div>}
                  </div>
                  {c.description && <p className="mt-2 text-xs text-[#263B32]/70 line-clamp-2">{c.description}</p>}
                </div>

                {(user.role === 'petani' || user.role === 'nelayan') && (
                  <div className="mt-4 pt-3 border-t border-[#263B32]/10 flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleOpenEdit(c)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => setDeleteTarget(c)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Komoditas"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name}"? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function QualityInspectionView({ user, onToast }: CommoditiesProps) {
  const [inspections, setInspections] = React.useState<QualityInspection[]>([]);
  const [commodities, setCommodities] = React.useState<Commodity[]>([]);
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [commodityId, setCommodityId] = React.useState('');
  const [warehouseId, setWarehouseId] = React.useState('');
  const [qualityLevel, setQualityLevel] = React.useState<'Sangat Baik' | 'Baik' | 'Perlu Perhatian'>('Sangat Baik');
  const [resultText, setResultText] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [weight, setWeight] = React.useState('');

  const load = React.useCallback(() => {
    setLoading(true);
    Promise.all([
      apiRequest<QualityInspection[]>('/api/inspections'),
      apiRequest<Commodity[]>('/api/commodities'),
      apiRequest<Warehouse[]>('/api/warehouses'),
    ])
      .then(([ins, coms, whs]) => {
        setInspections(ins);
        setCommodities(coms);
        setWarehouses(whs);
        if (coms.length > 0 && !commodityId) setCommodityId(String(coms[0].id));
        if (whs.length > 0 && !warehouseId) setWarehouseId(String(whs[0].id));
      })
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Gagal memuat inspeksi kualitas.'))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/inspections', {
        method: 'POST',
        body: JSON.stringify({
          commodity_id: Number(commodityId),
          warehouse_id: warehouseId ? Number(warehouseId) : null,
          quality_level: qualityLevel,
          inspection_result: resultText,
          notes,
          checked_weight_kg: Number(weight || 0),
        }),
      });
      onToast('success', 'Hasil pemeriksaan kualitas fisik berhasil disimpan.');
      setResultText('');
      setNotes('');
      setWeight('');
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mencatat pemeriksaan.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#263B32]">Pemeriksaan Kualitas Komoditas</h1>
        <p className="text-sm text-[#263B32]/70 mt-1">
          Catatan pemeriksaan fisik pra-simpan oleh petugas gudang. Penilaian mutu dilakukan melalui uji visual, bobot, dan organoleptik—bukan semata dari suhu dan kelembapan.
        </p>
      </div>

      {user.role === 'pengelola_gudang' && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#189056]" />
            <h2 className="text-lg font-bold text-[#263B32]">Input Hasil Pemeriksaan Baru</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Komoditas</label>
              <select
                value={commodityId}
                onChange={(e) => setCommodityId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.owner_name || 'Pemilik'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Gudang Pemeriksaan</label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Tingkat Kualitas</label>
              <select
                value={qualityLevel}
                onChange={(e) => setQualityLevel(e.target.value as 'Sangat Baik' | 'Baik' | 'Perlu Perhatian')}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                <option value="Sangat Baik">Sangat Baik</option>
                <option value="Baik">Baik</option>
                <option value="Perlu Perhatian">Perlu Perhatian</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">Berat Diperiksa (kg)</label>
              <input
                type="number"
                min="1"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Otomatis ikuti stok jika kosong"
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#263B32] mb-1">Ringkasan Hasil Pemeriksaan</label>
              <input
                type="text"
                required
                value={resultText}
                onChange={(e) => setResultText(e.target.value)}
                placeholder="Mis. Lolos Uji Fisik — Warna cerah, tekstur padat, bebas cacat mekanis."
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#263B32] mb-1">Catatan Tambahan Petugas</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Rekomendasi zona suhu atau perlakuan pengemasan"
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer">
              Simpan Hasil Pemeriksaan
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : inspections.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat pemeriksaan kualitas"
          description="Hasil pemeriksaan kualitas fisik akan muncul di sini setelah petugas gudang melakukan inspeksi pra-simpan."
        />
      ) : (
        <div className="space-y-4">
          {inspections.map((ins) => (
            <div key={ins.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 flex flex-col sm:flex-row gap-5">
              <div className="w-full sm:w-40 aspect-[4/3] rounded overflow-hidden border border-[#263B32]/10 shrink-0">
                <SafeImage src={ins.image_url} alt={ins.commodity_name} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#263B32]">{ins.commodity_name}</h3>
                    <StatusText status={ins.quality_level} />
                  </div>
                  <div className="text-xs text-[#263B32]/65 mt-1 font-mono tabular-nums">
                    Berat diperiksa: {formatNumberID(ins.checked_weight_kg)} {ins.unit} · Tanggal: {formatDateID(ins.inspected_at)}
                    {ins.warehouse_name ? ` · ${ins.warehouse_name}` : ''}
                  </div>
                  <p className="text-sm font-medium text-[#263B32] mt-2.5">{ins.inspection_result}</p>
                  {ins.notes && <p className="text-xs text-[#263B32]/75 mt-1">{ins.notes}</p>}
                </div>
                <div className="text-xs text-[#263B32]/60 mt-3 pt-2 border-t border-[#263B32]/10">
                  Pemeriksa: {ins.inspector_name || 'Petugas Gudang'} · Pemilik: {ins.owner_name}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
