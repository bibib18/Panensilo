import React from 'react';
import { Anchor, MessageCircle, Package, Search, Send, Sprout, User as UserIcon } from 'lucide-react';
import { apiRequest, formatDateID, formatRupiah, ROLE_LABELS } from '../lib/api';
import { ChatConversation, ChatMessage, User } from '../types';
import { EmptyState, LoadingState, SafeImage } from './ui';

interface Props {
  user: User;
  initialConversationId?: number | null;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ChatView({ user, initialConversationId, onToast }: Props) {
  const [conversations, setConversations] = React.useState<ChatConversation[]>([]);
  const [selectedId, setSelectedId] = React.useState<number | null>(initialConversationId ?? null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loadingConvs, setLoadingConvs] = React.useState(true);
  const [loadingMsgs, setLoadingMsgs] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [draft, setDraft] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  const loadConversations = React.useCallback(async (silent = false) => {
    if (!silent) setLoadingConvs(true);
    try {
      const list = await apiRequest<ChatConversation[]>('/api/chat/conversations');
      setConversations(list);
      setSelectedId((prev) => {
        if (initialConversationId && list.some((c) => c.id === initialConversationId)) {
          return initialConversationId;
        }
        if (prev && list.some((c) => c.id === prev)) {
          return prev;
        }
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err) {
      if (!silent) onToast('error', err instanceof Error ? err.message : 'Gagal memuat daftar chat.');
    } finally {
      if (!silent) setLoadingConvs(false);
    }
  }, [initialConversationId]);

  React.useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
    }
  }, [initialConversationId]);

  const loadMessages = React.useCallback(async (convId: number, silent = false) => {
    if (!silent) setLoadingMsgs(true);
    try {
      const list = await apiRequest<ChatMessage[]>(`/api/chat/conversations/${convId}/messages`);
      setMessages(list);
      setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c)));
    } catch (err) {
      if (!silent) onToast('error', err instanceof Error ? err.message : 'Gagal memuat isi percakapan.');
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  }, []);

  React.useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  React.useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  // Poll every 4 seconds for real-time buyer/seller chat updates
  React.useEffect(() => {
    const timer = setInterval(() => {
      loadConversations(true);
      if (selectedId) {
        loadMessages(selectedId, true);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [selectedId, loadConversations, loadMessages]);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    try {
      const created = await apiRequest<ChatMessage>(`/api/chat/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: draft.trim() }),
      });
      setMessages((prev) => [...prev, created]);
      setDraft('');
      loadConversations(true);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = React.useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const counterpartName = user.id === c.buyer_id ? c.seller_name : c.buyer_name;
      return (
        counterpartName.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        (c.product_title || '').toLowerCase().includes(q) ||
        (c.order_number || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, search, user.id]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;
  const isBuyer = user.role === 'pembeli';

  const quickReplies = isBuyer
    ? [
        'Apakah stok masih tersedia untuk minggu ini?',
        'Bagaimana suhu cold storage & kualitas komoditas saat ini?',
        'Kapan estimasi jadwal pengiriman ke lokasi kami?',
      ]
    : [
        'Stok komoditas tersedia dan terjaga di gudang pendingin kami.',
        'Armada berpendingin siap dikirim sesuai jadwal pesanan.',
        'Sertifikat QR Traceability siap kami lampirkan di pengiriman.',
      ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#263B32]">
          {isBuyer ? 'Chat Penjual B2B' : 'Chat Pembeli B2B'}
        </h1>
        <p className="text-sm text-[#263B32]/70 mt-0.5">
          {isBuyer
            ? 'Hubungi petani atau nelayan secara langsung untuk menanyakan kesegaran stok, kondisi rantai dingin, maupun koordinasi pengiriman pesanan.'
            : 'Balas pertanyaan calon pembeli B2B mengenai ketersediaan stok, mutu komoditas, dan progres pengiriman.'}
        </p>
      </div>

      {loadingConvs ? (
        <LoadingState label="Menyiapkan kotak masuk percakapan..." />
      ) : conversations.length === 0 ? (
        <EmptyState
          title="Belum ada percakapan aktif"
          description={
            isBuyer
              ? 'Buka halaman Marketplace B2B atau Riwayat Pembelian lalu klik tombol "Chat Penjual" pada produk atau pesanan Anda.'
              : 'Percakapan akan muncul di sini saat pembeli mengirim pesan dari Marketplace atau halaman pesanan.'
          }
        />
      ) : (
        <div className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
          {/* Left: Conversation List */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#263B32]/12 flex flex-col">
            <div className="p-3 border-b border-[#263B32]/10">
              <div className="relative">
                <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama penjual/pembeli atau produk..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#263B32]/20 rounded"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#263B32]/10 max-h-[300px] lg:max-h-[520px]">
              {filteredConversations.map((c) => {
                const counterpartName = user.id === c.buyer_id ? c.seller_name : c.buyer_name;
                const counterpartRole = user.id === c.buyer_id ? c.seller_role : c.buyer_role;
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      active ? 'bg-[#EEF7F5] border-l-4 border-[#189056]' : 'hover:bg-[#EEF7F5]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
                            counterpartRole === 'nelayan'
                              ? 'bg-[#AFD4DE]/45 text-[#1785B0]'
                              : counterpartRole === 'petani'
                              ? 'bg-[#DDF0E2] text-[#1B5738]'
                              : 'bg-[#EEF7F5] text-[#263B32]'
                          }`}
                        >
                          {counterpartRole === 'nelayan' ? (
                            <Anchor className="w-3.5 h-3.5" />
                          ) : counterpartRole === 'petani' ? (
                            <Sprout className="w-3.5 h-3.5" />
                          ) : (
                            <UserIcon className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#263B32] truncate">{counterpartName}</div>
                          <div className="text-[11px] text-[#263B32]/60">{ROLE_LABELS[counterpartRole]}</div>
                        </div>
                      </div>
                      {c.unread_count > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#189056] text-white rounded">
                          {c.unread_count}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 text-xs font-medium text-[#1B5738] truncate">{c.subject}</div>
                    {c.last_message && (
                      <div className="mt-1 text-xs text-[#263B32]/70 truncate">{c.last_message}</div>
                    )}
                    <div className="mt-1 text-[10px] font-mono text-[#263B32]/50">{formatDateID(c.last_message_at)}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Message Thread */}
          <div className="lg:col-span-8 flex flex-col bg-[#EEF7F5]/35">
            {!activeConv ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-sm text-[#263B32]/65">
                <MessageCircle className="w-8 h-8 text-[#189056]/50 mb-2" />
                Pilih salah satu percakapan di sebelah kiri untuk mulai berkirim pesan.
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="bg-white border-b border-[#263B32]/12 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {activeConv.product_image && (
                      <div className="w-11 h-11 rounded overflow-hidden border border-[#263B32]/10 bg-[#EEF7F5] shrink-0">
                        <SafeImage
                          src={activeConv.product_image}
                          alt={activeConv.product_title || 'Produk'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#263B32] truncate">
                        {user.id === activeConv.buyer_id ? activeConv.seller_name : activeConv.buyer_name}{' '}
                        <span className="font-normal text-xs text-[#263B32]/60">
                          · {ROLE_LABELS[user.id === activeConv.buyer_id ? activeConv.seller_role : activeConv.buyer_role]}
                        </span>
                      </div>
                      <div className="text-xs text-[#1B5738] flex items-center gap-1.5 truncate mt-0.5">
                        <Package className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{activeConv.subject}</span>
                        {activeConv.product_price ? (
                          <span className="font-mono text-[#263B32]/75">
                            ({formatRupiah(activeConv.product_price)}/kg)
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  {activeConv.order_number && (
                    <span className="px-2.5 py-1 text-xs font-mono font-semibold bg-[#DDF0E2] text-[#1B5738] rounded">
                      {activeConv.order_number} · {activeConv.order_status}
                    </span>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
                  {loadingMsgs ? (
                    <div className="text-xs text-[#263B32]/60 text-center py-8">Memuat pesan...</div>
                  ) : messages.length === 0 ? (
                    <div className="text-xs text-[#263B32]/65 text-center py-8 bg-white border border-[#263B32]/10 rounded p-4">
                      Belum ada pesan di ruang diskusi ini. Kirim pesan pertama Anda di bawah!
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = m.sender_id === user.id;
                      return (
                        <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-[82%] rounded-md px-3.5 py-2.5 text-sm leading-relaxed border ${
                              mine
                                ? 'bg-[#189056] text-white border-[#1B5738]/30'
                                : 'bg-white text-[#263B32] border-[#263B32]/12'
                            }`}
                          >
                            <div className={`text-[11px] font-semibold mb-1 ${mine ? 'text-white/85' : 'text-[#1B5738]'}`}>
                              {mine ? 'Anda' : m.sender_name}
                            </div>
                            <div className="whitespace-pre-line">{m.message}</div>
                            <div
                              className={`text-[10px] font-mono mt-1 text-right ${
                                mine ? 'text-white/75' : 'text-[#263B32]/50'
                              }`}
                            >
                              {formatDateID(m.created_at)}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Quick Reply Chips + Input Composer */}
                <div className="bg-white border-t border-[#263B32]/12 p-4 space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {quickReplies.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => setDraft(qr)}
                        className="px-2.5 py-1 text-[11px] bg-[#EEF7F5] border border-[#263B32]/15 text-[#263B32]/85 rounded hover:bg-[#DDF0E2] cursor-pointer"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSend} className="flex gap-2">
                    <input
                      type="text"
                      required
                      maxLength={2000}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Tulis pesan untuk membahas stok, mutu rantai dingin, atau pengiriman..."
                      className="flex-1 px-3.5 py-2 text-sm border border-[#263B32]/20 rounded"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      <span>{sending ? 'Mengirim...' : 'Kirim'}</span>
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
