import React from 'react';
import {
  Anchor,
  Calendar,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sprout,
  ThumbsUp,
  Trash2,
  Users,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, ROLE_LABELS } from '../lib/api';
import { CollectiveGroup, CommunityCategory, CommunityPost, CommunityReply, User, Warehouse } from '../types';
import { EmptyState, LoadingState } from './ui';

const CATEGORIES: Array<'Semua' | CommunityCategory> = [
  'Semua',
  'Pengalaman Cold Storage',
  'Ajakan Sewa Bareng',
  'Tips Pascapanen',
  'Info Pasar & Logistik',
];

interface Props {
  user: User;
  onOpenCollectiveBooking: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function CommunityView({ user, onOpenCollectiveBooking, onToast }: Props) {
  const [posts, setPosts] = React.useState<CommunityPost[]>([]);
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [groups, setGroups] = React.useState<CollectiveGroup[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [category, setCategory] = React.useState<'Semua' | CommunityCategory>('Semua');
  const [search, setSearch] = React.useState('');

  // Composer modal/panel
  const [showCreate, setShowCreate] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [form, setForm] = React.useState<{
    category: CommunityCategory;
    title: string;
    content: string;
    warehouse_id: string;
    collective_group_id: string;
    target_city: string;
    needed_kg: string;
    target_date: string;
  }>({
    category: 'Pengalaman Cold Storage',
    title: '',
    content: '',
    warehouse_id: '',
    collective_group_id: '',
    target_city: '',
    needed_kg: '',
    target_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  });

  // Replies state keyed by post id
  const [openReplies, setOpenReplies] = React.useState<Record<number, boolean>>({});
  const [repliesByPost, setRepliesByPost] = React.useState<Record<number, CommunityReply[]>>({});
  const [loadingReplies, setLoadingReplies] = React.useState<Record<number, boolean>>({});
  const [replyDrafts, setReplyDrafts] = React.useState<Record<number, string>>({});
  const [sendingReply, setSendingReply] = React.useState<Record<number, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<number | null>(null);

  const loadPosts = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'Semua') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());

      const [postList, whList, grpList] = await Promise.all([
        apiRequest<CommunityPost[]>(`/api/community/posts?${params.toString()}`),
        apiRequest<Warehouse[]>('/api/warehouses'),
        apiRequest<CollectiveGroup[]>('/api/collective-groups'),
      ]);
      const userSector = user.role === 'petani' ? 'Pertanian' : user.role === 'nelayan' ? 'Perikanan' : null;
      const forbiddenWhIds = new Set(
        whList
          .filter((w) =>
            userSector === 'Pertanian' ? w.sector === 'Perikanan' : userSector === 'Perikanan' ? w.sector === 'Pertanian' : false
          )
          .map((w) => w.id)
      );
      const visiblePosts = userSector
        ? postList.filter(
            (p) =>
              (userSector === 'Pertanian' ? p.author_role !== 'nelayan' : p.author_role !== 'petani') &&
              !(p.warehouse_id && forbiddenWhIds.has(p.warehouse_id))
          )
        : postList;
      const visibleWhs = userSector ? whList.filter((w) => w.sector === userSector || w.sector === 'Hibrida') : whList;
      const visibleGrps = userSector
        ? grpList.filter((g) => (g.category || g.warehouse_sector) === userSector)
        : grpList;
      setPosts(visiblePosts);
      setWarehouses(visibleWhs);
      setGroups(visibleGrps);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat forum komunitas.');
    } finally {
      setLoading(false);
    }
  }, [category, search, user.role]);

  React.useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          category: form.category,
          title: form.title,
          content: form.content,
          warehouse_id: form.warehouse_id ? Number(form.warehouse_id) : null,
          collective_group_id: form.collective_group_id ? Number(form.collective_group_id) : null,
          target_city: form.target_city,
          needed_kg: form.category === 'Ajakan Sewa Bareng' && form.needed_kg ? Number(form.needed_kg) : null,
          target_date: form.category === 'Ajakan Sewa Bareng' ? form.target_date : null,
        }),
      });
      onToast('success', 'Topik diskusi berhasil diterbitkan ke komunitas.');
      setShowCreate(false);
      setForm({
        category: 'Pengalaman Cold Storage',
        title: '',
        content: '',
        warehouse_id: '',
        collective_group_id: '',
        target_city: '',
        needed_kg: '',
        target_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      });
      loadPosts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mempublikasikan topik.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleReplies = async (postId: number) => {
    const nextOpen = !openReplies[postId];
    setOpenReplies((prev) => ({ ...prev, [postId]: nextOpen }));
    if (nextOpen && !repliesByPost[postId]) {
      setLoadingReplies((prev) => ({ ...prev, [postId]: true }));
      try {
        const list = await apiRequest<CommunityReply[]>(`/api/community/posts/${postId}/replies`);
        setRepliesByPost((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        onToast('error', err instanceof Error ? err.message : 'Gagal memuat komentar.');
      } finally {
        setLoadingReplies((prev) => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleSendReply = async (e: React.FormEvent, postId: number) => {
    e.preventDefault();
    const content = (replyDrafts[postId] || '').trim();
    if (!content) return;
    setSendingReply((prev) => ({ ...prev, [postId]: true }));
    try {
      await apiRequest(`/api/community/posts/${postId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      const list = await apiRequest<CommunityReply[]>(`/api/community/posts/${postId}/replies`);
      setRepliesByPost((prev) => ({ ...prev, [postId]: list }));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, reply_count: list.length } : p)));
      onToast('success', 'Balasan Anda telah ditambahkan.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengirim balasan.');
    } finally {
      setSendingReply((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleToggleLike = async (postId: number) => {
    try {
      const res = await apiRequest<{ liked: boolean; likes_count: number }>(`/api/community/posts/${postId}/like`, {
        method: 'POST',
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, liked_by_me: res.liked ? 1 : 0, likes_count: res.likes_count } : p))
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyukai topik.');
    }
  };

  const handleDeletePost = async (postId: number) => {
    try {
      await apiRequest(`/api/community/posts/${postId}`, { method: 'DELETE' });
      onToast('success', 'Topik diskusi dihapus.');
      setConfirmDeleteId(null);
      loadPosts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghapus topik.');
    }
  };

  const totalCollectiveInvites = posts.filter((p) => p.category === 'Ajakan Sewa Bareng').length;
  const totalExperiencePosts = posts.filter((p) => p.category === 'Pengalaman Cold Storage').length;
  const isFisherman = user.role === 'nelayan';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">
            {user.role === 'petani'
              ? 'Komunitas & Forum Petani'
              : user.role === 'nelayan'
              ? 'Komunitas & Forum Nelayan'
              : 'Komunitas & Forum Petani–Nelayan'}
          </h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            {user.role === 'petani'
              ? 'Ruang diskusi petani berbagi pengalaman memakai gudang pendingin, tips pascapanen pertanian, dan ajakan sewa bareng.'
              : user.role === 'nelayan'
              ? 'Ruang diskusi nelayan berbagi pengalaman memakai gudang beku, tips rantai dingin hasil tangkapan, dan ajakan sewa bareng.'
              : 'Ruang diskusi berbagi pengalaman memakai gudang pendingin, tips pascapanen, dan ajakan patungan sewa cold storage bareng.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCollectiveBooking}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold border border-[#1785B0] text-[#1785B0] bg-white rounded hover:bg-[#EEF7F5] whitespace-nowrap cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Buka Sewa Bareng</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white rounded whitespace-nowrap cursor-pointer ${
              isFisherman ? 'bg-[#1785B0] hover:bg-[#136a8d]' : 'bg-[#189056] hover:bg-[#1B5738]'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Buat Diskusi / Ajakan Sewa</span>
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Total Topik Komunitas</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#263B32]">{formatNumberID(posts.length)} Diskusi</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Ajakan Sewa Cold Storage Bareng</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1785B0]">{formatNumberID(totalCollectiveInvites)} Ajakan Aktif</div>
        </div>
        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="text-xs text-[#263B32]/65">Ulasan Pengalaman Cold Storage</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#189056]">{formatNumberID(totalExperiencePosts)} Cerita Lapangan</div>
        </div>
      </div>

      {/* Create Post Form */}
      {showCreate && (
        <form onSubmit={handleCreatePost} className="bg-white border border-[#263B32]/15 rounded-md p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#263B32]">Tulis Topik Komunitas Baru</h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs text-[#263B32]/65 hover:text-[#263B32] cursor-pointer"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori Diskusi</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as CommunityCategory })}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                <option value="Pengalaman Cold Storage">Pengalaman Cold Storage</option>
                <option value="Ajakan Sewa Bareng">Ajakan Sewa Bareng</option>
                <option value="Tips Pascapanen">Tips Pascapanen</option>
                <option value="Info Pasar & Logistik">Info Pasar &amp; Logistik</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Gudang Pendingin Terkait (Opsional)</label>
              <select
                value={form.warehouse_id}
                onChange={(e) => {
                  const wh = warehouses.find((w) => String(w.id) === e.target.value);
                  setForm({
                    ...form,
                    warehouse_id: e.target.value,
                    target_city: wh ? wh.city : form.target_city,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                <option value="">-- Umum / Tidak spesifik gudang --</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Kota / Area Sentra</label>
              <input
                type="text"
                value={form.target_city}
                onChange={(e) => setForm({ ...form, target_city: e.target.value })}
                placeholder="Mis. Bandung Barat / Muara Baru"
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>

            {form.category === 'Ajakan Sewa Bareng' && (
              <>
                <div>
                  <label className="block text-xs font-medium mb-1">Tautkan Grup Sewa Bareng (Opsional)</label>
                  <select
                    value={form.collective_group_id}
                    onChange={(e) => setForm({ ...form, collective_group_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                  >
                    <option value="">-- Belum ada / Buat ajakan terbuka --</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.group_name} ({formatNumberID(g.current_capacity_kg)}/{formatNumberID(g.target_capacity_kg)} kg)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kuota Tambahan Dicari (kg)</label>
                  <input
                    type="number"
                    min="10"
                    value={form.needed_kg}
                    onChange={(e) => setForm({ ...form, needed_kg: e.target.value })}
                    placeholder="Mis. 500"
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Rencana Tanggal Masuk</label>
                  <input
                    type="date"
                    value={form.target_date}
                    onChange={(e) => setForm({ ...form, target_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium mb-1">Judul Diskusi / Ajakan</label>
              <input
                type="text"
                required
                minLength={5}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={
                  form.category === 'Ajakan Sewa Bareng'
                    ? 'Mis. Cari teman patungan sewa ruang chiller 1 ton di Lembang minggu depan'
                    : 'Mis. Pengalaman simpan cabai 14 hari dengan sensor IoT di Silo Dingin Priangan'
                }
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium mb-1">Isi Pengalaman / Detail Ajakan</label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder="Ceritakan pengalaman suhu penyimpanan, kualitas barang setelah keluar gudang, atau rincian jadwal & kuota sewa bareng..."
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm border border-[#263B32]/20 rounded cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Mengirim...' : 'Publikasikan Diskusi'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Search */}
      <div className="bg-white border border-[#263B32]/12 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                  active
                    ? cat === 'Ajakan Sewa Bareng'
                      ? 'bg-[#1785B0] border-[#1785B0] text-white'
                      : 'bg-[#1B5738] border-[#1B5738] text-white'
                    : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32]/80 hover:bg-[#EEF7F5]'
                }`}
              >
                {cat === 'Semua' ? 'Semua Diskusi' : cat}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari topik pengalaman cold storage, nama gudang, kota, atau ajakan sewa bareng..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#263B32]/20 rounded"
          />
        </div>
      </div>

      {/* Discussions Feed */}
      {loading ? (
        <LoadingState label="Memuat diskusi komunitas..." />
      ) : posts.length === 0 ? (
        <EmptyState
          title="Belum ada diskusi di kategori ini"
          description={
            user.role === 'petani'
              ? 'Jadilah yang pertama membagikan pengalaman menggunakan cold storage atau mengajak rekan petani sewa bareng.'
              : user.role === 'nelayan'
              ? 'Jadilah yang pertama membagikan pengalaman menggunakan cold storage atau mengajak rekan nelayan sewa bareng.'
              : 'Jadilah yang pertama membagikan pengalaman menggunakan cold storage atau mengajak rekan petani/nelayan sewa bareng.'
          }
        />
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const authorIsFisherman = post.author_role === 'nelayan';
            const isInvite = post.category === 'Ajakan Sewa Bareng';
            const isOpen = !!openReplies[post.id];
            const replies = repliesByPost[post.id] || [];
            const isOwner = post.user_id === user.id;

            return (
              <article key={post.id} className="bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
                {/* Author & Category Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded flex items-center justify-center shrink-0 ${
                        authorIsFisherman ? 'bg-[#AFD4DE]/45 text-[#1785B0]' : 'bg-[#DDF0E2] text-[#1B5738]'
                      }`}
                    >
                      {authorIsFisherman ? <Anchor className="w-4 h-4" /> : <Sprout className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#263B32]">{post.author_name}</span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                            authorIsFisherman
                              ? 'bg-[#AFD4DE]/25 border-[#1785B0]/30 text-[#1785B0]'
                              : 'bg-[#DDF0E2]/70 border-[#189056]/30 text-[#1B5738]'
                          }`}
                        >
                          {ROLE_LABELS[post.author_role]}
                        </span>
                      </div>
                      <div className="text-xs text-[#263B32]/60 mt-0.5 font-mono">{formatDateID(post.created_at)}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                        isInvite
                          ? 'bg-[#AFD4DE]/30 border-[#1785B0]/35 text-[#1785B0]'
                          : post.category === 'Pengalaman Cold Storage'
                          ? 'bg-[#DDF0E2] border-[#189056]/30 text-[#1B5738]'
                          : 'bg-[#EEF7F5] border-[#263B32]/15 text-[#263B32]'
                      }`}
                    >
                      {post.category}
                    </span>
                    {isOwner &&
                      (confirmDeleteId === post.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="px-2 py-1 text-xs font-semibold bg-red-600 text-white rounded cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs border border-[#263B32]/20 rounded cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(post.id)}
                          title="Hapus diskusi"
                          className="p-1.5 text-[#263B32]/50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </div>

                {/* Title & Content */}
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#263B32] leading-snug">{post.title}</h3>
                  <p className="mt-2 text-sm text-[#263B32]/85 leading-relaxed whitespace-pre-line">{post.content}</p>
                </div>

                {/* Cold Storage / Sewa Bareng Info Box */}
                {(post.warehouse_name || isInvite || post.target_city) && (
                  <div
                    className={`rounded p-3.5 border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                      isInvite ? 'bg-[#AFD4DE]/20 border-[#1785B0]/30' : 'bg-[#EEF7F5] border-[#263B32]/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[#263B32]/85">
                      {post.warehouse_name && (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5738]">
                          <WarehouseIcon className="w-3.5 h-3.5" />
                          {post.warehouse_name}
                        </span>
                      )}
                      {(post.target_city || post.warehouse_city) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#1785B0]" />
                          {post.target_city || post.warehouse_city}
                        </span>
                      )}
                      {post.needed_kg && (
                        <span className="font-mono font-semibold text-[#1785B0]">
                          Cari rekan: ±{formatNumberID(post.needed_kg)} kg
                        </span>
                      )}
                      {post.target_date && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Calendar className="w-3.5 h-3.5" /> Target: {formatDateID(post.target_date)}
                        </span>
                      )}
                      {post.collective_group_name && (
                        <span className="font-semibold text-[#1B5738]">
                          Grup: {post.collective_group_name} ({formatNumberID(post.collective_current_kg)}/{formatNumberID(post.collective_target_kg)} kg)
                        </span>
                      )}
                    </div>

                    {isInvite && (
                      <button
                        type="button"
                        onClick={onOpenCollectiveBooking}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#1785B0] text-white rounded hover:bg-[#136a8d] whitespace-nowrap self-start md:self-center cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Gabung Sewa Bareng</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Actions Footer */}
                <div className="pt-2 border-t border-[#263B32]/10 flex flex-wrap items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-semibold transition-colors cursor-pointer ${
                      post.liked_by_me
                        ? 'bg-[#DDF0E2] border-[#189056] text-[#1B5738]'
                        : 'bg-white border-[#263B32]/15 text-[#263B32]/75 hover:bg-[#EEF7F5]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Bermanfaat ({post.likes_count})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleReplies(post.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-semibold transition-colors cursor-pointer ${
                      isOpen
                        ? 'bg-[#EEF7F5] border-[#1785B0] text-[#1785B0]'
                        : 'bg-white border-[#263B32]/15 text-[#263B32]/75 hover:bg-[#EEF7F5]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>
                      {isOpen ? 'Tutup Diskusi' : 'Lihat & Balas Diskusi'} ({post.reply_count})
                    </span>
                  </button>
                </div>

                {/* Inline Replies Section */}
                {isOpen && (
                  <div className="bg-[#EEF7F5]/70 border border-[#263B32]/10 rounded p-4 space-y-3">
                    {loadingReplies[post.id] ? (
                      <div className="text-xs text-[#263B32]/65">Memuat balasan...</div>
                    ) : replies.length === 0 ? (
                      <div className="text-xs text-[#263B32]/65">
                        Belum ada balasan. Tulis komentar atau konfirmasi minat sewa bareng di bawah.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {replies.map((rep) => (
                          <div key={rep.id} className="bg-white border border-[#263B32]/10 rounded p-3 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#263B32]">{rep.author_name}</span>
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded ${
                                    rep.author_role === 'nelayan'
                                      ? 'bg-[#AFD4DE]/35 text-[#1785B0]'
                                      : 'bg-[#DDF0E2] text-[#1B5738]'
                                  }`}
                                >
                                  {ROLE_LABELS[rep.author_role]}
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-[#263B32]/55">{formatDateID(rep.created_at)}</span>
                            </div>
                            <p className="text-[#263B32]/85 leading-relaxed">{rep.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => handleSendReply(e, post.id)} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        required
                        value={replyDrafts[post.id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                        placeholder="Tulis balasan pengalaman atau konfirmasi gabung sewa bareng..."
                        className="flex-1 px-3 py-2 text-xs bg-white border border-[#263B32]/20 rounded"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply[post.id]}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim</span>
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
