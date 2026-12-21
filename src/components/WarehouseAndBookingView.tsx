import React from 'react';
import {
  Anchor,
  Calendar,
  CheckCircle,
  Clock,
  FileCheck2,
  MapPin,
  Search,
  Sprout,
  Star,
  Users,
  Warehouse as WarehouseIcon,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah } from '../lib/api';
import { Booking, CollectiveGroup, Commodity, StorageAgreement, User, Warehouse } from '../types';
import { EmptyState, LoadingState, SafeImage, StatusText } from './ui';
import { ColdStorageMap } from './ColdStorageMap';
import { StorageAgreementModal } from './StorageAgreementModal';

interface Props {
  user: User;
  initialTab?: 'catalog' | 'bookings' | 'collective' | 'agreements';
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function WarehouseAndBookingView({ user, initialTab = 'catalog', onToast }: Props) {
  const [activeTab, setActiveTab] = React.useState<'catalog' | 'bookings' | 'collective' | 'agreements' | 'manage_wh'>(
    user.role === 'pengelola_gudang' && initialTab === 'catalog' ? 'manage_wh' : initialTab
  );

  React.useEffect(() => {
    setActiveTab(user.role === 'pengelola_gudang' && initialTab === 'catalog' ? 'manage_wh' : initialTab);
  }, [initialTab, user.role]);
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [commodities, setCommodities] = React.useState<Commodity[]>([]);
  const [bookings, setBookings] = React.useState<Booking[]>([]);
  const [groups, setGroups] = React.useState<CollectiveGroup[]>([]);
  const [agreements, setAgreements] = React.useState<StorageAgreement[]>([]);
  const [agreementBookingId, setAgreementBookingId] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);

  // Catalog & booking category filters (default to producer's sector so Pertanian & Perikanan never mix)
  const [search, setSearch] = React.useState('');
  const [sector, setSector] = React.useState(
    user.role === 'petani' ? 'Pertanian' : user.role === 'nelayan' ? 'Perikanan' : 'Semua'
  );
  const [city, setCity] = React.useState('Semua');
  const [maxRate, setMaxRate] = React.useState('');
  const [minCap, setMinCap] = React.useState('');
  const [showMap, setShowMap] = React.useState(true);

  // Selected warehouse detail / individual booking modal
  const [selectedWh, setSelectedWh] = React.useState<Warehouse | null>(null);
  const [indForm, setIndForm] = React.useState({
    commodity_id: '',
    check_in_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    duration_days: '14',
    quantity_kg: '250',
  });

  // Collective group creation form
  const [showCreateGroup, setShowCreateGroup] = React.useState(false);
  const [grpForm, setGrpForm] = React.useState({
    warehouse_id: '',
    commodity_id: '',
    group_name: '',
    target_capacity_kg: '1000',
    allocated_kg: '300',
    check_in_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    duration_days: '14',
    notes: '',
  });
  const [joinTarget, setJoinTarget] = React.useState<CollectiveGroup | null>(null);
  const [joinAllocKg, setJoinAllocKg] = React.useState('250');
  const [joinCommodityId, setJoinCommodityId] = React.useState('');

  // Warehouse manager edit form
  const [editingWh, setEditingWh] = React.useState<Warehouse | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (sector !== 'Semua') params.set('sector', sector);
      if (city !== 'Semua') params.set('city', city);
      if (maxRate) params.set('maxRate', maxRate);
      if (minCap) params.set('minCapacity', minCap);

      const [whs, bks, grps, agrs, coms] = await Promise.all([
        apiRequest<Warehouse[]>(`/api/warehouses?${params.toString()}`),
        apiRequest<Booking[]>('/api/bookings'),
        apiRequest<CollectiveGroup[]>('/api/collective-groups'),
        apiRequest<StorageAgreement[]>('/api/agreements'),
        user.role === 'petani' || user.role === 'nelayan'
          ? apiRequest<Commodity[]>('/api/commodities')
          : Promise.resolve([] as Commodity[]),
      ]);
      const userSector = user.role === 'petani' ? 'Pertanian' : user.role === 'nelayan' ? 'Perikanan' : null;
      const visibleWhs = userSector ? whs.filter((w) => w.sector === userSector || w.sector === 'Hibrida') : whs;
      setWarehouses(visibleWhs);
      setBookings(bks);
      setGroups(grps);
      setAgreements(agrs);
      setCommodities(coms);

      if (coms.length > 0) {
        if (!indForm.commodity_id) setIndForm((f) => ({ ...f, commodity_id: String(coms[0].id) }));
        if (!grpForm.commodity_id) setGrpForm((f) => ({ ...f, commodity_id: String(coms[0].id) }));
        if (!joinCommodityId) setJoinCommodityId(String(coms[0].id));
      }
      if (visibleWhs.length > 0 && !grpForm.warehouse_id) {
        setGrpForm((f) => ({ ...f, warehouse_id: String(visibleWhs[0].id) }));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat data gudang & booking.');
    } finally {
      setLoading(false);
    }
  }, [search, sector, city, maxRate, minCap, user.role]);

  React.useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleBookIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWh) return;
    try {
      const res = await apiRequest<{ booking_code: string }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          warehouse_id: selectedWh.id,
          commodity_id: Number(indForm.commodity_id),
          check_in_date: indForm.check_in_date,
          duration_days: Number(indForm.duration_days),
          quantity_kg: Number(indForm.quantity_kg),
        }),
      });
      onToast('success', `Pengajuan sewa satuan ${res.booking_code} berhasil dikirim ke ${selectedWh.name}.`);
      setSelectedWh(null);
      setActiveTab('bookings');
      loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengajukan sewa satuan.');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/collective-groups', {
        method: 'POST',
        body: JSON.stringify({
          ...grpForm,
          warehouse_id: Number(grpForm.warehouse_id),
          commodity_id: Number(grpForm.commodity_id),
          target_capacity_kg: Number(grpForm.target_capacity_kg),
          allocated_kg: Number(grpForm.allocated_kg),
          duration_days: Number(grpForm.duration_days),
        }),
      });
      onToast('success', 'Grup Sewa Bareng berhasil dibuka.');
      setShowCreateGroup(false);
      loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membuat grup sewa bareng.');
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTarget) return;
    try {
      await apiRequest(`/api/collective-groups/${joinTarget.id}/join`, {
        method: 'POST',
        body: JSON.stringify({
          commodity_id: Number(joinCommodityId),
          allocated_kg: Number(joinAllocKg),
        }),
      });
      onToast('success', `Berhasil bergabung ke grup Sewa Bareng "${joinTarget.group_name}".`);
      setJoinTarget(null);
      loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal bergabung ke grup sewa bareng.');
    }
  };

  const updateBookingStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/bookings/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast('success', `Status booking diubah menjadi ${status}.`);
      loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah status booking.');
    }
  };

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWh) return;
    try {
      await apiRequest(`/api/warehouses/${editingWh.id}`, {
        method: 'PUT',
        body: JSON.stringify(editingWh),
      });
      onToast('success', 'Profil & kapasitas gudang berhasil diperbarui.');
      setEditingWh(null);
      loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memperbarui gudang.');
    }
  };

  const cities = ['Semua', 'Bandung Barat', 'Jakarta Utara', 'Brebes'];
  const isProducer = user.role === 'petani' || user.role === 'nelayan';
  const userSector = user.role === 'petani' ? 'Pertanian' : user.role === 'nelayan' ? 'Perikanan' : null;

  const activeCategoryFilter = userSector
    ? userSector
    : sector === 'Hibrida' && activeTab !== 'catalog' && activeTab !== 'manage_wh'
    ? 'Semua'
    : sector;

  const filteredBookings = React.useMemo(() => {
    if (activeCategoryFilter === 'Semua') return bookings;
    return bookings.filter((b) => b.category === activeCategoryFilter);
  }, [bookings, activeCategoryFilter]);

  const filteredGroups = React.useMemo(() => {
    if (activeCategoryFilter === 'Semua') return groups;
    return groups.filter(
      (g) => (g.category || g.warehouse_sector) === activeCategoryFilter
    );
  }, [groups, activeCategoryFilter]);

  const filteredAgreements = React.useMemo(() => {
    if (activeCategoryFilter === 'Semua') return agreements;
    return agreements.filter((a) => a.category === activeCategoryFilter);
  }, [agreements, activeCategoryFilter]);

  const getCommoditiesForSector = React.useCallback(
    (whSector?: string) => {
      if (!whSector || whSector === 'Hibrida') return commodities;
      return commodities.filter((c) => c.category === whSector);
    },
    [commodities]
  );

  const openBookWarehouse = (wh: Warehouse) => {
    const matching = getCommoditiesForSector(wh.sector);
    setIndForm((f) => ({
      ...f,
      commodity_id: matching.length > 0 ? String(matching[0].id) : '',
    }));
    setSelectedWh(wh);
  };

  const renderCategoryBadge = (cat?: string) => {
    if (!cat) return null;
    const isMarine = cat === 'Perikanan';
    const isHybrid = cat === 'Hibrida';
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border ${
          isMarine
            ? 'bg-[#AFD4DE]/30 border-[#1785B0]/35 text-[#1785B0]'
            : isHybrid
            ? 'bg-[#EEF7F5] border-[#276356]/30 text-[#276356]'
            : 'bg-[#DDF0E2] border-[#189056]/30 text-[#1B5738]'
        }`}
      >
        {isMarine ? <Anchor className="w-3 h-3" /> : isHybrid ? <WarehouseIcon className="w-3 h-3" /> : <Sprout className="w-3 h-3" />}
        <span>{cat}</span>
      </span>
    );
  };

  const selectedGroupWarehouse = warehouses.find((w) => String(w.id) === grpForm.warehouse_id) || warehouses[0];
  const groupFormCommodities = getCommoditiesForSector(selectedGroupWarehouse?.sector);
  const modalIndividualCommodities = selectedWh ? getCommoditiesForSector(selectedWh.sector) : commodities;
  const joinGroupCommodities = joinTarget ? getCommoditiesForSector(joinTarget.category || joinTarget.warehouse_sector) : commodities;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">Gudang Pendingin &amp; Sewa Bareng</h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            {user.role === 'pengelola_gudang'
              ? 'Kelola kapasitas gudang, tarif harian, dan konfirmasi sewa satuan maupun sewa bareng per kategori komoditas.'
              : 'Temukan gudang pendingin terdekat sesuai kategori sektor, lalu ajukan sewa satuan atau gabung sewa bareng.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#263B32]/12 rounded self-start">
          {user.role === 'pengelola_gudang' && (
            <button
              onClick={() => setActiveTab('manage_wh')}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap cursor-pointer ${
                activeTab === 'manage_wh' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75 hover:bg-[#EEF7F5]'
              }`}
            >
              Kelola Gudang
            </button>
          )}
          <button
            onClick={() => setActiveTab('catalog')}
            className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap cursor-pointer ${
              activeTab === 'catalog' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75 hover:bg-[#EEF7F5]'
            }`}
          >
            Katalog Gudang
          </button>
          <button
            onClick={() => setActiveTab('collective')}
            className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap cursor-pointer ${
              activeTab === 'collective' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75 hover:bg-[#EEF7F5]'
            }`}
          >
            Sewa Bareng ({filteredGroups.length})
          </button>
          <button
            onClick={() => setActiveTab('bookings')}
            className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap cursor-pointer ${
              activeTab === 'bookings' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75 hover:bg-[#EEF7F5]'
            }`}
          >
            Daftar Booking ({filteredBookings.length})
          </button>
          <button
            onClick={() => setActiveTab('agreements')}
            className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap cursor-pointer ${
              activeTab === 'agreements' ? 'bg-[#1B5738] text-white' : 'text-[#263B32]/75 hover:bg-[#EEF7F5]'
            }`}
          >
            Kesepakatan Sewa ({filteredAgreements.length})
          </button>
        </div>
      </div>

      {/* Category Switcher Bar across Gudang & Booking so Pertanian & Perikanan stay cleanly separated */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {userSector ? (
          activeTab === 'catalog' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#263B32]/70 mr-1">Kategori Gudang:</span>
                <button
                  type="button"
                  onClick={() => setSector('Semua')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                    sector === 'Semua'
                      ? 'bg-[#263B32] border-[#263B32] text-white'
                      : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32] hover:bg-[#EEF7F5]'
                  }`}
                >
                  <WarehouseIcon className="w-3.5 h-3.5" />
                  <span>Semua Gudang {userSector}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSector(userSector)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                    sector === userSector
                      ? userSector === 'Perikanan'
                        ? 'bg-[#1785B0] border-[#1785B0] text-white'
                        : 'bg-[#189056] border-[#189056] text-white'
                      : userSector === 'Perikanan'
                      ? 'bg-[#AFD4DE]/30 border-[#1785B0]/30 text-[#1785B0] hover:bg-[#AFD4DE]/55'
                      : 'bg-[#DDF0E2]/50 border-[#189056]/25 text-[#1B5738] hover:bg-[#DDF0E2]'
                  }`}
                >
                  {userSector === 'Perikanan' ? <Anchor className="w-3.5 h-3.5" /> : <Sprout className="w-3.5 h-3.5" />}
                  <span>Khusus {userSector}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSector('Hibrida')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                    sector === 'Hibrida'
                      ? 'bg-[#276356] border-[#276356] text-white'
                      : 'bg-[#EEF7F5] border-[#276356]/25 text-[#276356] hover:bg-[#DDF0E2]'
                  }`}
                >
                  <WarehouseIcon className="w-3.5 h-3.5" />
                  <span>Gudang Hibrida</span>
                </button>
              </div>
              <div className="text-[11px] text-[#263B32]/65">
                Menampilkan gudang yang mendukung komoditas {userSector}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#263B32]/70">Kategori Aktif:</span>
                {renderCategoryBadge(userSector)}
              </div>
              <div className="text-[11px] text-[#263B32]/65">
                Hanya menampilkan data khusus sektor {userSector}
              </div>
            </>
          )
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#263B32]/70 mr-1">Kategori Komoditas:</span>
              <button
                type="button"
                onClick={() => setSector('Semua')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  activeCategoryFilter === 'Semua'
                    ? 'bg-[#263B32] border-[#263B32] text-white'
                    : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32] hover:bg-[#EEF7F5]'
                }`}
              >
                <WarehouseIcon className="w-3.5 h-3.5" />
                <span>Semua Kategori</span>
              </button>
              <button
                type="button"
                onClick={() => setSector('Pertanian')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  activeCategoryFilter === 'Pertanian'
                    ? 'bg-[#189056] border-[#189056] text-white'
                    : 'bg-[#DDF0E2]/50 border-[#189056]/25 text-[#1B5738] hover:bg-[#DDF0E2]'
                }`}
              >
                <Sprout className="w-3.5 h-3.5" />
                <span>Pertanian</span>
              </button>
              <button
                type="button"
                onClick={() => setSector('Perikanan')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  activeCategoryFilter === 'Perikanan'
                    ? 'bg-[#1785B0] border-[#1785B0] text-white'
                    : 'bg-[#AFD4DE]/30 border-[#1785B0]/30 text-[#1785B0] hover:bg-[#AFD4DE]/55'
                }`}
              >
                <Anchor className="w-3.5 h-3.5" />
                <span>Perikanan</span>
              </button>
              {(activeTab === 'catalog' || activeTab === 'manage_wh') && (
                <button
                  type="button"
                  onClick={() => setSector('Hibrida')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                    sector === 'Hibrida'
                      ? 'bg-[#276356] border-[#276356] text-white'
                      : 'bg-[#EEF7F5] border-[#276356]/25 text-[#276356] hover:bg-[#DDF0E2]'
                  }`}
                >
                  <WarehouseIcon className="w-3.5 h-3.5" />
                  <span>Hibrida (Gabungan)</span>
                </button>
              )}
            </div>
            <div className="text-[11px] text-[#263B32]/65">
              {activeCategoryFilter === 'Semua'
                ? 'Menampilkan kategori Pertanian & Perikanan secara terpisah'
                : `Tampilan khusus kategori ${activeCategoryFilter}`}
            </div>
          </>
        )}
      </div>

      {/* TAB: MANAGE WAREHOUSE (Pengelola Gudang) */}
      {activeTab === 'manage_wh' && user.role === 'pengelola_gudang' && (
        <div className="space-y-4">
          {editingWh && (
            <form onSubmit={handleSaveWarehouse} className="bg-white border border-[#189056]/40 rounded-md p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#263B32]">Ubah Konfigurasi: {editingWh.name}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Gudang</label>
                  <input
                    type="text"
                    required
                    value={editingWh.name}
                    onChange={(e) => setEditingWh({ ...editingWh, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kapasitas Total (kg)</label>
                  <input
                    type="number"
                    required
                    value={editingWh.total_capacity_kg}
                    onChange={(e) => setEditingWh({ ...editingWh, total_capacity_kg: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Tarif (Rp / kg / hari)</label>
                  <input
                    type="number"
                    required
                    value={editingWh.rate_per_kg_day}
                    onChange={(e) => setEditingWh({ ...editingWh, rate_per_kg_day: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status Operasional</label>
                  <select
                    value={editingWh.operational_status}
                    onChange={(e) => setEditingWh({ ...editingWh, operational_status: e.target.value as Warehouse['operational_status'] })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                  >
                    <option value="Operasional">Operasional</option>
                    <option value="Pemeliharaan">Pemeliharaan</option>
                    <option value="Penuh">Penuh</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Komoditas Diterima</label>
                  <input
                    type="text"
                    required
                    value={editingWh.accepted_commodities}
                    onChange={(e) => setEditingWh({ ...editingWh, accepted_commodities: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium mb-1">Fasilitas Pendukung</label>
                  <input
                    type="text"
                    required
                    value={editingWh.facilities}
                    onChange={(e) => setEditingWh({ ...editingWh, facilities: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setEditingWh(null)} className="px-4 py-2 text-sm border rounded">
                  Batal
                </button>
                <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer">
                  Simpan Pengaturan Gudang
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {warehouses
              .filter((w) => w.manager_id === user.id)
              .map((w) => (
                <div key={w.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1785B0]">{w.sector}</span>
                    <StatusText status={w.operational_status} />
                  </div>
                  <h3 className="text-lg font-bold text-[#263B32]">{w.name}</h3>
                  <p className="text-xs text-[#263B32]/70">{w.address}</p>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#263B32]/10 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-[#263B32]/60 block">Tersedia</span>
                      <span className="font-bold text-[#189056]">{formatNumberID(w.available_capacity_kg)} kg</span>
                    </div>
                    <div>
                      <span className="text-[#263B32]/60 block">Tarif</span>
                      <span className="font-bold">{formatRupiah(w.rate_per_kg_day)}/kg/hr</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingWh(w)}
                    className="w-full py-2 text-xs font-semibold border border-[#1B5738]/25 text-[#1B5738] rounded hover:bg-[#EEF7F5] cursor-pointer"
                  >
                    Ubah Kapasitas &amp; Tarif
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB: CATALOG */}
      {activeTab === 'catalog' && (
        <div className="space-y-5">
          {/* Filters */}
          <div className="bg-white border border-[#263B32]/12 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari gudang / komoditas..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
            <select value={sector} onChange={(e) => setSector(e.target.value)} className="px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white">
              {userSector === 'Pertanian' ? (
                <>
                  <option value="Semua">Semua Gudang Pertanian</option>
                  <option value="Pertanian">Pertanian</option>
                  <option value="Hibrida">Hibrida</option>
                </>
              ) : userSector === 'Perikanan' ? (
                <>
                  <option value="Semua">Semua Gudang Perikanan</option>
                  <option value="Perikanan">Perikanan</option>
                  <option value="Hibrida">Hibrida</option>
                </>
              ) : (
                <>
                  <option value="Semua">Semua Kategori</option>
                  <option value="Pertanian">Pertanian</option>
                  <option value="Perikanan">Perikanan</option>
                  <option value="Hibrida">Hibrida</option>
                </>
              )}
            </select>
            <select value={city} onChange={(e) => setCity(e.target.value)} className="px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white">
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c === 'Semua' ? 'Semua Lokasi' : c}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={minCap}
              onChange={(e) => setMinCap(e.target.value)}
              placeholder="Min. kapasitas (kg)"
              className="px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
            />
            <input
              type="number"
              value={maxRate}
              onChange={(e) => setMaxRate(e.target.value)}
              placeholder="Maks. tarif Rp/kg/hr"
              className="px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-[#263B32]/75">
              Peta Interaktif Cold Storage &amp; Pencarian Google Maps
            </div>
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold border border-[#1B5738]/25 text-[#1B5738] bg-white rounded hover:bg-[#EEF7F5] cursor-pointer"
            >
              {showMap ? 'Sembunyikan Peta' : 'Tampilkan Peta'}
            </button>
          </div>

          {showMap && (
            <ColdStorageMap
              warehouses={warehouses}
              isProducer={isProducer}
              lockedSector={userSector}
              onBookWarehouse={openBookWarehouse}
              onToast={onToast}
            />
          )}

          {loading ? (
            <LoadingState />
          ) : warehouses.length === 0 ? (
            <EmptyState title="Gudang tidak ditemukan" description="Coba longgarkan filter lokasi, kapasitas, atau tarif pencarian Anda." />
          ) : (
            <div className="space-y-6">
              {(user.role === 'petani'
                ? (['Pertanian', 'Hibrida'] as const)
                : user.role === 'nelayan'
                ? (['Perikanan', 'Hibrida'] as const)
                : (['Pertanian', 'Perikanan', 'Hibrida'] as const)
              ).map((sec) => {
                const secWarehouses = warehouses.filter((w) => w.sector === sec);
                if (secWarehouses.length === 0) return null;
                return (
                  <div key={sec} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#263B32]/12 pb-2">
                      <div className="flex items-center gap-2">
                        {renderCategoryBadge(sec)}
                        <h3 className="text-sm font-bold text-[#263B32]">
                          {sec === 'Pertanian'
                            ? 'Gudang Pendingin Sektor Pertanian'
                            : sec === 'Perikanan'
                            ? 'Gudang Beku Sektor Perikanan'
                            : userSector
                            ? `Gudang Hibrida (Mendukung ${userSector})`
                            : 'Gudang Hibrida (Pertanian & Perikanan)'}
                        </h3>
                      </div>
                      <span className="text-xs font-mono text-[#263B32]/60">{secWarehouses.length} gudang</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {secWarehouses.map((w) => (
                        <div key={w.id} className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden flex flex-col">
                          <div className="aspect-[4/3] bg-[#EEF7F5]">
                            <SafeImage src={w.photo_url} alt={w.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="p-5 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {renderCategoryBadge(w.sector)}
                                  <span className="text-xs text-[#263B32]/65 font-mono">{w.distance_km} km</span>
                                </div>
                                <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold">
                                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> {w.rating}
                                </span>
                              </div>
                              <h3 className="mt-2 text-lg font-bold text-[#263B32]">{w.name}</h3>
                              <div className="mt-1 flex items-start gap-1.5 text-xs text-[#263B32]/70">
                                <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                <span>
                                  {w.address}, {w.city}
                                </span>
                              </div>
                              <div className="mt-3 text-xs text-[#263B32]/80 space-y-1">
                                <div>
                                  <span className="text-[#263B32]/60">Komoditas:</span> {w.accepted_commodities}
                                </div>
                                <div>
                                  <span className="text-[#263B32]/60">Fasilitas:</span> {w.facilities}
                                </div>
                                <div className="font-mono tabular-nums pt-1">
                                  Suhu Ruang: {w.target_temp_min}°C s/d {w.target_temp_max}°C
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 pt-3 border-t border-[#263B32]/10 space-y-3">
                              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                                <span>
                                  Tersedia <strong className="text-[#1B5738]">{formatNumberID(w.available_capacity_kg)}</strong> /{' '}
                                  {formatNumberID(w.total_capacity_kg)} kg
                                </span>
                                <span className="font-bold text-[#1B5738]">{formatRupiah(w.rate_per_kg_day)}/kg/hr</span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <StatusText status={w.operational_status} />
                                {isProducer && (
                                  <button
                                    onClick={() => openBookWarehouse(w)}
                                    className="px-4 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer whitespace-nowrap"
                                  >
                                    Sewa Satuan
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: SEWA BARENG */}
      {activeTab === 'collective' && (
        <div className="space-y-5">
          <div className="bg-[#DDF0E2] border border-[#1B5738]/15 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1B5738]">
                <Users className="w-4 h-4" />
                <span>Sewa Bareng (Patungan Kapasitas Gudang)</span>
              </div>
              <p className="text-xs text-[#263B32]/80 mt-1 max-w-2xl">
                {user.role === 'petani'
                  ? 'Gabungkan volume hasil panen bersama petani lain di kategori Pertanian agar lebih hemat biaya sewa gudang pendingin.'
                  : user.role === 'nelayan'
                  ? 'Gabungkan volume hasil tangkapan bersama nelayan lain di kategori Perikanan agar lebih hemat biaya sewa gudang pendingin.'
                  : 'Gabungkan volume hasil panen atau tangkapan bersama petani atau nelayan lain sesuai kategori komoditas agar lebih hemat biaya sewa gudang pendingin.'}
              </p>
            </div>
            {isProducer && (
              <button
                onClick={() => setShowCreateGroup((v) => !v)}
                className="px-4 py-2 text-sm font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] whitespace-nowrap cursor-pointer"
              >
                {showCreateGroup ? 'Tutup Form' : '+ Buat Grup Sewa Bareng'}
              </button>
            )}
          </div>

          {showCreateGroup && isProducer && (
            <form onSubmit={handleCreateGroup} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-4">
              <h3 className="text-base font-bold text-[#263B32]">Buat Grup Sewa Bareng Baru</h3>
              {commodities.length === 0 ? (
                <p className="text-sm text-amber-800">Anda perlu mencatat minimal 1 komoditas terlebih dahulu sebelum membuka grup sewa bareng.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nama Grup Sewa Bareng</label>
                      <input
                        type="text"
                        required
                        value={grpForm.group_name}
                        onChange={(e) => setGrpForm({ ...grpForm, group_name: e.target.value })}
                        placeholder="Mis. Patungan Cabai Lembang — Batch 2"
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Gudang Tujuan</label>
                      <select
                        value={grpForm.warehouse_id}
                        onChange={(e) => {
                          const wh = warehouses.find((w) => String(w.id) === e.target.value);
                          const matchingComs = getCommoditiesForSector(wh?.sector);
                          setGrpForm({
                            ...grpForm,
                            warehouse_id: e.target.value,
                            commodity_id: matchingComs.length > 0 ? String(matchingComs[0].id) : '',
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            [{w.sector}] {w.name} ({formatRupiah(w.rate_per_kg_day)}/kg/hr)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Komoditas Anda ({selectedGroupWarehouse?.sector || 'Semua'})</label>
                      <select
                        value={grpForm.commodity_id}
                        onChange={(e) => setGrpForm({ ...grpForm, commodity_id: e.target.value })}
                        required
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                      >
                        {groupFormCommodities.length === 0 ? (
                          <option value="">Tidak ada komoditas kategori {selectedGroupWarehouse?.sector}</option>
                        ) : (
                          groupFormCommodities.map((c) => (
                            <option key={c.id} value={c.id}>
                              [{c.category}] {c.name} ({formatNumberID(c.quantity)} kg)
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Target Kapasitas Bersama (kg)</label>
                      <input
                        type="number"
                        min="100"
                        required
                        value={grpForm.target_capacity_kg}
                        onChange={(e) => setGrpForm({ ...grpForm, target_capacity_kg: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Alokasi Berat Anda (kg)</label>
                      <input
                        type="number"
                        min="10"
                        required
                        value={grpForm.allocated_kg}
                        onChange={(e) => setGrpForm({ ...grpForm, allocated_kg: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium mb-1">Tanggal Masuk</label>
                        <input
                          type="date"
                          required
                          value={grpForm.check_in_date}
                          onChange={(e) => setGrpForm({ ...grpForm, check_in_date: e.target.value })}
                          className="w-full px-2 py-2 text-sm border border-[#263B32]/20 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Durasi (Hari)</label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={grpForm.duration_days}
                          onChange={(e) => setGrpForm({ ...grpForm, duration_days: e.target.value })}
                          className="w-full px-2 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium mb-1">Catatan &amp; Syarat Gabung Grup (Opsional)</label>
                      <input
                        type="text"
                        value={grpForm.notes}
                        onChange={(e) => setGrpForm({ ...grpForm, notes: e.target.value })}
                        placeholder="Mis. Khusus komoditas grade A dengan kemasan peti berventilasi, bongkar muat pukul 06.00 WIB"
                        className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={groupFormCommodities.length === 0}
                      className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer disabled:opacity-50"
                    >
                      Buka Grup Sewa Bareng
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {filteredGroups.length === 0 ? (
            <EmptyState
              title="Belum ada grup Sewa Bareng di kategori ini"
              description="Buat grup Sewa Bareng baru atau pilih kategori komoditas lain di atas."
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {filteredGroups.map((g) => {
                const pct = Math.min(100, Math.round((g.current_capacity_kg / g.target_capacity_kg) * 100));
                const remainingKg = Math.max(0, g.target_capacity_kg - g.current_capacity_kg);
                const totalGroupCost = g.current_capacity_kg * g.duration_days * g.rate_per_kg_day;
                const estPer100Kg = 100 * g.duration_days * g.rate_per_kg_day;
                const grpCategory = g.category || g.warehouse_sector || 'Pertanian';
                return (
                  <div key={g.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {renderCategoryBadge(grpCategory)}
                            <span className="text-xs text-[#263B32]/65">
                              Dibuka oleh <strong className="text-[#263B32]">{g.creator_name}</strong>
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-[#263B32] mt-1.5 leading-snug">{g.group_name}</h3>
                        </div>
                        <div className="shrink-0">
                          <StatusText status={g.status} />
                        </div>
                      </div>

                      {/* Rincian Gudang, Jadwal & Tarif */}
                      <div className="bg-[#EEF7F5]/75 border border-[#263B32]/10 rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-[#263B32]/60 block">Gudang Tujuan</span>
                          <div className="font-bold text-[#263B32] mt-0.5 truncate" title={g.warehouse_name}>
                            {g.warehouse_name}
                          </div>
                          <div className="text-[11px] text-[#263B32]/70 truncate" title={g.warehouse_address || g.warehouse_city}>
                            {g.warehouse_city}
                            {g.warehouse_address ? ` · ${g.warehouse_address}` : ''}
                          </div>
                        </div>
                        <div>
                          <span className="text-[11px] font-medium text-[#263B32]/60 block">Jadwal &amp; Durasi</span>
                          <div className="font-semibold text-[#263B32] mt-0.5">Masuk {formatDateID(g.check_in_date)}</div>
                          <div className="text-[11px] font-mono text-[#263B32]/75 tabular-nums">
                            {formatNumberID(g.duration_days)} hari penyimpanan
                          </div>
                        </div>
                        <div>
                          <span className="text-[11px] font-medium text-[#263B32]/60 block">Tarif &amp; Suhu Ruang</span>
                          <div className="font-mono font-bold text-[#1B5738] mt-0.5 tabular-nums">
                            {formatRupiah(g.rate_per_kg_day)}/kg/hari
                          </div>
                          <div className="text-[11px] font-mono text-[#1785B0] tabular-nums">
                            Suhu {g.target_temp_min ?? '-'}°C s/d {g.target_temp_max ?? '-'}°C
                          </div>
                        </div>
                      </div>

                      {/* Kapasitas & Sisa Kuota */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums mb-1.5">
                          <span className="text-[#263B32]/85">
                            Terisi: <strong className="text-[#263B32]">{formatNumberID(g.current_capacity_kg)} kg</strong> /{' '}
                            {formatNumberID(g.target_capacity_kg)} kg
                          </span>
                          <span className="font-bold text-[#189056]">
                            Sisa kuota: {formatNumberID(remainingKg)} kg ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 bg-[#EEF7F5] rounded-full overflow-hidden border border-[#263B32]/10">
                          <div className="h-full bg-[#189056] transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      {/* Catatan Grup */}
                      {g.notes && (
                        <div className="text-xs text-[#263B32]/80 bg-amber-50/60 border border-amber-200/70 rounded px-3 py-2 leading-relaxed">
                          <span className="font-semibold text-[#263B32]">Catatan Grup:</span> {g.notes}
                        </div>
                      )}

                      {/* Anggota Grup Rinci */}
                      <div className="bg-[#EEF7F5] border border-[#263B32]/10 rounded-md p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#263B32]">Anggota Grup ({g.members.length} orang)</span>
                          <span className="text-[11px] font-medium text-[#263B32]/65">Alokasi &amp; Estimasi Biaya</span>
                        </div>
                        <div className="bg-white border border-[#263B32]/10 rounded divide-y divide-[#263B32]/10">
                          {g.members.map((m) => {
                            const memberPct = g.target_capacity_kg > 0 ? Math.round((m.allocated_kg / g.target_capacity_kg) * 100) : 0;
                            const isLeader = m.user_id === g.creator_id;
                            return (
                              <div key={m.id} className="p-2.5 flex items-start justify-between gap-3 text-xs">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-[#263B32]">{m.member_name}</span>
                                    {isLeader && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#DDF0E2] text-[#1B5738] rounded">
                                        Ketua Grup
                                      </span>
                                    )}
                                    {m.member_role && (
                                      <span className="text-[11px] text-[#263B32]/60">
                                        · {m.member_role === 'petani' ? 'Petani' : m.member_role === 'nelayan' ? 'Nelayan' : m.member_role}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#263B32]/75 leading-snug">
                                    {m.commodity_name}
                                    {m.commodity_type ? ` (${m.commodity_type})` : ''}
                                    {m.quality_status ? ` · Mutu: ${m.quality_status}` : ''}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 font-mono tabular-nums space-y-0.5">
                                  <div className="font-bold text-[#263B32]">
                                    {formatNumberID(m.allocated_kg)} kg{' '}
                                    <span className="text-[11px] font-normal text-[#263B32]/60">({memberPct}%)</span>
                                  </div>
                                  <div className="text-[11px] font-semibold text-[#1B5738]">
                                    {formatRupiah(m.estimated_share_cost)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="pt-3 border-t border-[#263B32]/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs space-y-0.5">
                        <div className="text-[#263B32]/70">
                          Total Estimasi Biaya Bersama:{' '}
                          <strong className="font-mono text-sm text-[#1B5738] tabular-nums">{formatRupiah(totalGroupCost)}</strong>
                        </div>
                        <div className="text-[11px] text-[#263B32]/60 font-mono tabular-nums">
                          Simulasi per 100 kg ({g.duration_days} hr): {formatRupiah(estPer100Kg)}
                        </div>
                      </div>
                      {isProducer && g.status === 'Terbuka' && remainingKg > 0 && (
                        <button
                          onClick={() => {
                            const matching = getCommoditiesForSector(grpCategory);
                            setJoinCommodityId(matching.length > 0 ? String(matching[0].id) : '');
                            setJoinTarget(g);
                            setJoinAllocKg(String(Math.min(250, remainingKg)));
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Gabung Sewa Bareng
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: BOOKING LIST */}
      {activeTab === 'bookings' && (
        <div className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden">
          {filteredBookings.length === 0 ? (
            <EmptyState
              title="Belum ada pengajuan sewa di kategori ini"
              description="Ajukan sewa satuan atau gabung sewa bareng dari katalog gudang untuk mulai menyimpan komoditas Anda."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#EEF7F5] border-b border-[#263B32]/12 text-xs text-[#263B32]/70">
                    <th className="py-3 px-4">Kode</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Tipe</th>
                    <th className="py-3 px-4">Komoditas</th>
                    <th className="py-3 px-4">Gudang</th>
                    <th className="py-3 px-4">Jadwal</th>
                    <th className="py-3 px-4 text-right">Berat</th>
                    <th className="py-3 px-4 text-right">Estimasi Biaya</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Kesepakatan Sewa</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263B32]/10">
                  {filteredBookings.map((b) => {
                    const needsMyApproval =
                      b.agreement_status === 'Menunggu Persetujuan' &&
                      ((isProducer && !b.producer_approved) || (user.role === 'pengelola_gudang' && !b.manager_approved));
                    return (
                      <tr key={b.id} className="hover:bg-[#EEF7F5]/50">
                        <td className="py-3 px-4 font-mono text-xs font-semibold">{b.booking_code}</td>
                        <td className="py-3 px-4">{renderCategoryBadge(b.category)}</td>
                        <td className="py-3 px-4 text-xs">
                          {b.booking_type === 'Kolektif' ? 'Sewa Bareng' : 'Sewa Satuan'}
                          {b.group_name && <div className="text-[11px] text-[#263B32]/65">{b.group_name}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#263B32]">{b.commodity_name}</div>
                          <div className="text-xs text-[#263B32]/65">Pemilik: {b.owner_name}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">{b.warehouse_name}</td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums">
                          {formatDateID(b.check_in_date)} · {b.duration_days} hr
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{formatNumberID(b.quantity_kg)} kg</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatRupiah(b.estimated_cost)}</td>
                        <td className="py-3 px-4">
                          <StatusText status={b.status} />
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setAgreementBookingId(b.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                              b.agreement_status === 'Disepakati Bersama'
                                ? 'bg-[#DDF0E2] border-[#189056]/40 text-[#1B5738]'
                                : needsMyApproval || b.agreement_status === 'Revisi Diminta'
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-[#1785B0]/40 text-[#1785B0] hover:bg-[#EEF7F5]'
                            }`}
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>
                              {b.agreement_status === 'Disepakati Bersama'
                                ? 'Disepakati'
                                : needsMyApproval
                                ? 'Perlu Setujui'
                                : b.agreement_status === 'Revisi Diminta'
                                ? 'Revisi Sewa'
                                : b.agreement_id
                                ? 'Menunggu Mitra'
                                : 'Buat Kesepakatan'}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {user.role === 'pengelola_gudang' && b.status === 'Menunggu' && (
                            <div className="inline-flex gap-1.5">
                              <button
                                onClick={() => updateBookingStatus(b.id, 'Aktif')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#189056] text-white rounded cursor-pointer"
                              >
                                <CheckCircle className="w-3.5 h-3.5" /> Terima &amp; Simpan
                              </button>
                              <button
                                onClick={() => updateBookingStatus(b.id, 'Ditolak')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-red-300 text-red-700 rounded cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Tolak
                              </button>
                            </div>
                          )}
                          {isProducer && b.status === 'Menunggu' && (
                            <button
                              onClick={() => updateBookingStatus(b.id, 'Dibatalkan')}
                              className="px-2.5 py-1 text-xs font-medium border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                            >
                              Batalkan
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: KESEPAKATAN SEWA DUA PIHAK */}
      {activeTab === 'agreements' && (
        <div className="space-y-5">
          <div className="bg-[#EEF7F5] border border-[#1B5738]/15 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1B5738]">
                <FileCheck2 className="w-4 h-4" />
                <span>Kesepakatan Sewa Gudang Dua Pihak</span>
              </div>
              <p className="text-xs text-[#263B32]/80 mt-1 max-w-2xl">
                Petani/nelayan dan pengelola gudang menyepakati berat masuk aktual, mutu awal, rentang suhu target, batas susut, serta biaya sewa agar jelas dan adil bagi kedua pihak.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className="px-4 py-2 text-xs font-semibold bg-white border border-[#1B5738]/25 text-[#1B5738] rounded hover:bg-[#DDF0E2] whitespace-nowrap cursor-pointer"
            >
              Pilih Booking Lainnya
            </button>
          </div>

          {filteredAgreements.length === 0 ? (
            <EmptyState
              title="Belum ada kesepakatan sewa di kategori ini"
              description="Buka tab Daftar Booking lalu klik 'Buat Kesepakatan' pada salah satu pengajuan sewa untuk menyepakati syarat penyimpanan."
              actionLabel="Buka Daftar Booking"
              onAction={() => setActiveTab('bookings')}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredAgreements.map((agr) => {
                const needMine =
                  agr.status === 'Menunggu Persetujuan' &&
                  ((isProducer && !agr.producer_approved) || (user.role === 'pengelola_gudang' && !agr.manager_approved));
                const estTotal = agr.agreed_weight_kg * agr.duration_days * agr.agreed_rate_per_kg_day + agr.handling_fee;
                return (
                  <div key={agr.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#263B32]/10">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {renderCategoryBadge(agr.category)}
                          <span className="text-xs font-mono text-[#1785B0] font-semibold">
                            {agr.agreement_code} · {agr.booking_code}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#263B32] mt-1">{agr.commodity_name}</h3>
                        <div className="text-xs text-[#263B32]/70 mt-0.5">
                          {agr.warehouse_name} ({agr.warehouse_city})
                        </div>
                      </div>
                      <StatusText status={agr.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div
                        className={`p-2.5 rounded border ${
                          agr.producer_approved ? 'bg-[#DDF0E2]/60 border-[#189056]/30' : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="font-semibold text-[#263B32] truncate">{agr.producer_name}</div>
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold">
                          {agr.producer_approved ? (
                            <span className="text-[#1B5738] inline-flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" /> Sudah Setuju
                            </span>
                          ) : (
                            <span className="text-amber-800 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Menunggu
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className={`p-2.5 rounded border ${
                          agr.manager_approved ? 'bg-[#DDF0E2]/60 border-[#189056]/30' : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="font-semibold text-[#263B32] truncate">{agr.manager_name}</div>
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold">
                          {agr.manager_approved ? (
                            <span className="text-[#1B5738] inline-flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" /> Sudah Setuju
                            </span>
                          ) : (
                            <span className="text-amber-800 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Menunggu
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#EEF7F5] rounded p-3 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-[#263B32]/60 block">Berat &amp; Susut</span>
                        <span className="font-mono font-bold text-[#263B32]">
                          {formatNumberID(agr.agreed_weight_kg)} kg (≤{agr.max_shrinkage_pct}%)
                        </span>
                      </div>
                      <div>
                        <span className="text-[#263B32]/60 block">Target Suhu</span>
                        <span className="font-mono font-bold text-[#1785B0]">
                          {agr.target_temp_min}..{agr.target_temp_max}°C
                        </span>
                      </div>
                      <div>
                        <span className="text-[#263B32]/60 block">Nilai Sewa</span>
                        <span className="font-mono font-bold text-[#1B5738]">{formatRupiah(estTotal)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#263B32]/65">
                        Mutu Awal: <strong>{agr.initial_quality}</strong> · {agr.duration_days} hari
                      </span>
                      <button
                        type="button"
                        onClick={() => setAgreementBookingId(agr.booking_id)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded cursor-pointer ${
                          needMine || agr.status === 'Revisi Diminta'
                            ? 'bg-[#189056] text-white hover:bg-[#1B5738]'
                            : 'border border-[#1B5738]/30 text-[#1B5738] hover:bg-[#EEF7F5]'
                        }`}
                      >
                        {needMine ? 'Tinjau & Setujui Sekarang' : 'Lihat Kesepakatan Sewa'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Sewa Satuan */}
      {selectedWh && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleBookIndividual} className="bg-white border border-[#263B32]/15 rounded-md max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <WarehouseIcon className="w-5 h-5 text-[#189056]" />
                <h3 className="text-lg font-bold text-[#263B32]">Sewa Satuan Gudang Pendingin</h3>
              </div>
              <button type="button" onClick={() => setSelectedWh(null)} className="text-xs text-[#263B32]/60 hover:text-[#263B32]">
                Tutup
              </button>
            </div>
            <div className="bg-[#EEF7F5] p-3 rounded text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm text-[#1B5738]">{selectedWh.name}</div>
                {renderCategoryBadge(selectedWh.sector)}
              </div>
              <div>
                Tarif: <strong className="font-mono">{formatRupiah(selectedWh.rate_per_kg_day)}/kg/hari</strong> · Tersedia:{' '}
                <strong className="font-mono">{formatNumberID(selectedWh.available_capacity_kg)} kg</strong>
              </div>
            </div>

            {modalIndividualCommodities.length === 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-amber-800">
                  {commodities.length === 0
                    ? 'Silakan catat komoditas Anda terlebih dahulu di menu Data Komoditas.'
                    : `Gudang ini khusus kategori ${selectedWh.sector}. Belum ada komoditas ${selectedWh.sector} di daftar Anda.`}
                </p>
                <div className="flex justify-end">
                  <button type="button" onClick={() => setSelectedWh(null)} className="px-4 py-2 text-sm border rounded">
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium mb-1">Pilih Komoditas ({selectedWh.sector})</label>
                  <select
                    value={indForm.commodity_id}
                    onChange={(e) => setIndForm({ ...indForm, commodity_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                  >
                    {modalIndividualCommodities.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.category}] {c.name} ({formatNumberID(c.quantity)} {c.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Tanggal Masuk</label>
                    <input
                      type="date"
                      required
                      value={indForm.check_in_date}
                      onChange={(e) => setIndForm({ ...indForm, check_in_date: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm border border-[#263B32]/20 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Lama (Hari)</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={indForm.duration_days}
                      onChange={(e) => setIndForm({ ...indForm, duration_days: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Berat (kg)</label>
                    <input
                      type="number"
                      min="1"
                      max={selectedWh.available_capacity_kg}
                      required
                      value={indForm.quantity_kg}
                      onChange={(e) => setIndForm({ ...indForm, quantity_kg: e.target.value })}
                      className="w-full px-2.5 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                </div>
                <div className="p-3 bg-[#DDF0E2] rounded flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B5738]">
                    <Calendar className="w-4 h-4" /> Estimasi Biaya Simpan
                  </span>
                  <span className="font-mono font-bold text-[#1B5738] tabular-nums">
                    {formatRupiah(Number(indForm.quantity_kg || 0) * Number(indForm.duration_days || 0) * selectedWh.rate_per_kg_day)}
                  </span>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSelectedWh(null)} className="px-4 py-2 text-sm border rounded">
                    Batal
                  </button>
                  <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer">
                    Ajukan Sewa Satuan
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Modal: Join Sewa Bareng Group */}
      {joinTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleJoinGroup} className="bg-white border border-[#263B32]/15 rounded-md max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#263B32]">Gabung: {joinTarget.group_name}</h3>
              {renderCategoryBadge(joinTarget.category || joinTarget.warehouse_sector)}
            </div>
            <p className="text-xs text-[#263B32]/75">
              Sisa kuota grup: <strong>{formatNumberID(joinTarget.target_capacity_kg - joinTarget.current_capacity_kg)} kg</strong> ·{' '}
              Durasi {joinTarget.duration_days} hari
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Komoditas Anda</label>
              <select
                value={joinCommodityId}
                onChange={(e) => setJoinCommodityId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {joinGroupCommodities.length === 0 ? (
                  <option value="">Belum ada komoditas yang sesuai kategori</option>
                ) : (
                  joinGroupCommodities.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.category}] {c.name} ({formatNumberID(c.quantity)} kg)
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Alokasi Berat (kg)</label>
              <input
                type="number"
                min="10"
                max={joinTarget.target_capacity_kg - joinTarget.current_capacity_kg}
                required
                value={joinAllocKg}
                onChange={(e) => setJoinAllocKg(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
              />
            </div>
            <div className="p-3 bg-[#EEF7F5] rounded flex justify-between text-xs font-mono tabular-nums">
              <span>Estimasi Bagian Biaya:</span>
              <strong className="text-[#1B5738]">
                {formatRupiah(Number(joinAllocKg || 0) * joinTarget.duration_days * joinTarget.rate_per_kg_day)}
              </strong>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setJoinTarget(null)} className="px-4 py-2 text-sm border rounded">
                Batal
              </button>
              <button
                type="submit"
                disabled={joinGroupCommodities.length === 0}
                className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer disabled:opacity-50"
              >
                Konfirmasi Gabung
              </button>
            </div>
          </form>
        </div>
      )}

      {agreementBookingId !== null && (
        <StorageAgreementModal
          bookingId={agreementBookingId}
          user={user}
          onClose={() => setAgreementBookingId(null)}
          onUpdated={loadAll}
          onToast={onToast}
        />
      )}
    </div>
  );
}
