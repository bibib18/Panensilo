import React from 'react';
import {
  Anchor,
  ArrowLeft,
  Check,
  LogIn,
  MessageCircle,
  Percent,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Sprout,
  Store,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah, ROLE_LABELS } from '../lib/api';
import { AiRecommendation, Commodity, MarketplaceCategory, MarketplaceProduct, User, Voucher } from '../types';
import { EmptyState, LoadingState, PriceTrendChart, SafeImage, StatusText } from './ui';

export function AiRecommendationView({
  user,
  onToast,
}: {
  user: User;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [recs, setRecs] = React.useState<AiRecommendation[]>([]);
  const [marketPrices, setMarketPrices] = React.useState<any[]>([]);
  const [commodities, setCommodities] = React.useState<Commodity[]>([]);
  const [selectedCommodityId, setSelectedCommodityId] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [aiRes, coms] = await Promise.all([
        apiRequest<{ recommendations: AiRecommendation[]; marketPrices: any[] }>('/api/ai/recommendations'),
        apiRequest<Commodity[]>('/api/commodities'),
      ]);
      setRecs(aiRes.recommendations);
      setMarketPrices(aiRes.marketPrices);
      setCommodities(coms);
      if (coms.length > 0 && !selectedCommodityId) {
        setSelectedCommodityId(String(coms[0].id));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat rekomendasi AI.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    if (!selectedCommodityId) return;
    setGenerating(true);
    try {
      await apiRequest('/api/ai/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ commodity_id: Number(selectedCommodityId) }),
      });
      onToast('success', 'Analisis AI Smart Sell baru berhasil dibuat dengan Gemini.');
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menghasilkan rekomendasi AI.');
    } finally {
      setGenerating(false);
    }
  };

  const filteredPrices = marketPrices.filter((p) => (user.role === 'nelayan' ? p.category === 'Perikanan' : p.category === 'Pertanian'));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#263B32]">AI Smart Sell Recommendation</h1>
        <p className="text-sm text-[#263B32]/70 mt-1">
          Sistem pendukung keputusan berbasis Gemini AI yang menggabungkan stok, lama simpan, stabilitas suhu IoT, inspeksi kualitas, dan tren harga pasar <span className="font-mono font-semibold text-[#1785B0]">[DEMO]</span>.
        </p>
      </div>

      {/* Generator + Market Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#263B32]/12 rounded-md p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#1B5738]">
              <Sparkles className="w-4 h-4" />
              <span>Analisis Komoditas dengan Gemini AI</span>
            </div>
            <p className="text-xs text-[#263B32]/75 mt-1.5 leading-relaxed">
              Pilih komoditas Anda untuk mengevaluasi apakah sebaiknya menahan penyimpanan di gudang pendingin atau menjual sekarang di marketplace B2B.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium mb-1">Pilih Komoditas</label>
              <select
                value={selectedCommodityId}
                onChange={(e) => setSelectedCommodityId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatNumberID(c.quantity)} {c.unit} · {c.quality_status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating || commodities.length === 0}
            className="w-full py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors cursor-pointer disabled:opacity-50"
          >
            {generating ? 'Menganalisis Data Penyimpanan & Pasar...' : 'Buat Rekomendasi Waktu Jual (AI)'}
          </button>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#263B32]/12 rounded-md p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#263B32]">Referensi Harga Pasar Harian (DEMO)</h2>
            <span className="text-xs font-mono text-[#1785B0]">Data Simulasi Pasar</span>
          </div>
          <PriceTrendChart prices={filteredPrices} />
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : recs.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat rekomendasi AI"
          description="Klik tombol analisis di atas untuk mendapatkan rekomendasi waktu penjualan berdasarkan data penyimpanan Anda."
        />
      ) : (
        <div className="space-y-4">
          {recs.map((r) => (
            <div key={r.id} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#263B32]/65">
                    {r.commodity_name} · Stok <span className="font-mono tabular-nums">{formatNumberID(r.stock_kg)} kg</span> · Kualitas {r.quality_status}
                  </div>
                  <h3 className="text-lg font-bold text-[#263B32] mt-1">{r.recommended_action}</h3>
                </div>
                <StatusText status={r.urgency_level} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#EEF7F5] p-3.5 rounded text-xs">
                <div>
                  <span className="text-[#263B32]/65 block">Jendela Waktu Penjualan Optimal</span>
                  <span className="font-semibold text-[#1B5738]">{r.optimal_sell_window}</span>
                </div>
                <div>
                  <span className="text-[#263B32]/65 block">Tren Harga (Data DEMO)</span>
                  <span className="font-semibold text-[#1785B0]">{r.price_trend}</span>
                </div>
              </div>

              <div className="text-sm text-[#263B32]/85 leading-relaxed">
                <strong>Alasan Analisis:</strong> {r.rationale}
              </div>
              <div className="text-sm text-[#1B5738] bg-[#DDF0E2]/60 p-3 rounded">
                <strong>Saran Tindakan:</strong> {r.action_advice}
              </div>
              <div className="text-[11px] text-[#263B32]/55 flex justify-between pt-1">
                <span>Catatan: Rekomendasi ini bersifat pendukung keputusan menggunakan data harga berlabel DEMO.</span>
                <span className="font-mono">{formatDateID(r.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MarketplaceView({
  user,
  onOpenAuth,
  onOpenTrace,
  onChatSeller,
  onOrderCreated,
  onBackHome,
  onToast,
}: {
  user: User | null;
  onOpenAuth: (tab: 'login' | 'register') => void;
  onOpenTrace: (token: string) => void;
  onChatSeller?: (product: MarketplaceProduct) => void;
  onOrderCreated?: () => void;
  onBackHome?: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [products, setProducts] = React.useState<MarketplaceProduct[]>([]);
  const [categories, setCategories] = React.useState<MarketplaceCategory[]>([]);
  const [vouchers, setVouchers] = React.useState<Voucher[]>([]);
  const [myCommodities, setMyCommodities] = React.useState<Commodity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'browse' | 'mine'>('browse');

  const lockedSellerSector = user?.role === 'petani' ? 'Pertanian' : user?.role === 'nelayan' ? 'Perikanan' : null;

  // Filters
  const [search, setSearch] = React.useState('');
  const [sector, setSector] = React.useState<string>(lockedSellerSector || 'Semua');
  const [categoryId, setCategoryId] = React.useState('Semua');
  const [location, setLocation] = React.useState('');
  const [maxPrice, setMaxPrice] = React.useState('');

  React.useEffect(() => {
    if (lockedSellerSector && sector !== lockedSellerSector) {
      setSector(lockedSellerSector);
      setCategoryId('Semua');
    }
  }, [lockedSellerSector]);

  // Product detail & checkout
  const [detailProduct, setDetailProduct] = React.useState<MarketplaceProduct | null>(null);
  const [orderQty, setOrderQty] = React.useState('100');
  const [shippingAddr, setShippingAddr] = React.useState('Kawasan Industri Pulogadung Kav. 18, Jakarta Timur');
  const [orderNotes, setOrderNotes] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState('Transfer Virtual Account B2B (Simulasi)');
  const [submittingOrder, setSubmittingOrder] = React.useState(false);

  // Checkout voucher state
  const [promoCodeInput, setPromoCodeInput] = React.useState('');
  const [appliedVoucher, setAppliedVoucher] = React.useState<{ voucher: Voucher; discountAmount: number } | null>(null);
  const [voucherError, setVoucherError] = React.useState('');
  const [applyingVoucher, setApplyingVoucher] = React.useState(false);
  const [claimingVoucherId, setClaimingVoucherId] = React.useState<number | null>(null);

  // Seller quick edit price & stock modal
  const [editProd, setEditProd] = React.useState<MarketplaceProduct | null>(null);
  const [editPriceVal, setEditPriceVal] = React.useState('');
  const [editStockVal, setEditStockVal] = React.useState('');
  const [editDiscountVal, setEditDiscountVal] = React.useState('0');

  // Seller publish product form
  const [showPublish, setShowPublish] = React.useState(false);
  const [pubForm, setPubForm] = React.useState({
    commodity_id: '',
    category_id: '',
    title: '',
    price_per_kg: '',
    discount_percent: '0',
    stock_kg: '',
    min_order_kg: '25',
    location: '',
    description: '',
  });

  const isSeller = user && (user.role === 'petani' || user.role === 'nelayan');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const effectiveSector = lockedSellerSector || sector;
      const params = new URLSearchParams();
      if (tab === 'mine' && isSeller) {
        params.set('mine', '1');
      } else {
        if (search) params.set('search', search);
        if (effectiveSector !== 'Semua') params.set('sector', effectiveSector);
        if (categoryId !== 'Semua') params.set('categoryId', categoryId);
        if (location) params.set('location', location);
        if (maxPrice) params.set('maxPrice', maxPrice);
      }

      const [cats, prods, vList] = await Promise.all([
        apiRequest<MarketplaceCategory[]>('/api/marketplace/categories'),
        apiRequest<MarketplaceProduct[]>(`/api/marketplace/products?${params.toString()}`),
        apiRequest<Voucher[]>('/api/vouchers'),
      ]);
      const allowedCats = lockedSellerSector ? cats.filter((c) => c.sector === lockedSellerSector) : cats;
      setCategories(allowedCats);
      setProducts(prods);
      setVouchers(vList);

      if (isSeller) {
        const coms = await apiRequest<Commodity[]>('/api/commodities');
        setMyCommodities(coms);
        if (coms.length > 0 && !pubForm.commodity_id) {
          setPubForm((f) => ({
            ...f,
            commodity_id: String(coms[0].id),
            stock_kg: String(coms[0].quantity),
            location: coms[0].origin_location,
            title: coms[0].name,
          }));
        }
      }
      if (allowedCats.length > 0 && (!pubForm.category_id || !allowedCats.some((c) => String(c.id) === String(pubForm.category_id)))) {
        setPubForm((f) => ({ ...f, category_id: String(allowedCats[0].id) }));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat marketplace.');
    } finally {
      setLoading(false);
    }
  }, [tab, search, sector, categoryId, location, maxPrice, isSeller, lockedSellerSector]);

  React.useEffect(() => {
    load();
  }, [load]);

  const getEffectivePrice = (p: MarketplaceProduct) =>
    Math.round(p.price_per_kg * (1 - Number(p.discount_percent || 0) / 100));

  const computeLocalDiscount = (v: Voucher, subtotal: number) => {
    if (v.voucher_type === 'percentage') {
      const raw = Math.round((subtotal * v.discount_value) / 100);
      return Math.min(subtotal, v.max_discount_amount ? Math.min(raw, v.max_discount_amount) : raw);
    }
    return Math.min(subtotal, v.discount_value);
  };

  // Recompute or clear applied voucher when quantity changes
  React.useEffect(() => {
    if (!detailProduct || !appliedVoucher) return;
    const qtyNum = Number(orderQty || 0);
    const subtotal = qtyNum * getEffectivePrice(detailProduct);
    const v = appliedVoucher.voucher;
    if (qtyNum < v.min_order_kg || subtotal < v.min_order_amount) {
      setAppliedVoucher(null);
      setVoucherError(`Voucher ${v.code} dilepas karena jumlah/nominal pesanan belum memenuhi syarat minimal.`);
      return;
    }
    const nextDisc = computeLocalDiscount(v, subtotal);
    if (nextDisc !== appliedVoucher.discountAmount) {
      setAppliedVoucher({ voucher: v, discountAmount: nextDisc });
    }
  }, [orderQty, detailProduct]);

  const handleClaimVoucher = async (voucher: Voucher) => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    if (user.role !== 'pembeli') {
      onToast('error', 'Klaim voucher hanya tersedia untuk akun Pembeli B2B.');
      return;
    }
    setClaimingVoucherId(voucher.id);
    try {
      const res = await apiRequest<{ message: string }>(`/api/vouchers/${voucher.id}/claim`, {
        method: 'POST',
      });
      onToast('success', res.message);
      const updated = await apiRequest<Voucher[]>('/api/vouchers');
      setVouchers(updated);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengklaim voucher.');
    } finally {
      setClaimingVoucherId(null);
    }
  };

  const handleApplyPromoCode = async (rawCode?: string) => {
    if (!detailProduct) return;
    const code = (rawCode ?? promoCodeInput).trim().toUpperCase();
    if (!code) {
      setVoucherError('Masukkan kode promo terlebih dahulu.');
      return;
    }
    setApplyingVoucher(true);
    setVoucherError('');
    try {
      const res = await apiRequest<{
        valid: boolean;
        voucher: Voucher;
        discount_amount: number;
        message: string;
      }>('/api/vouchers/validate', {
        method: 'POST',
        body: JSON.stringify({
          code,
          product_id: detailProduct.id,
          quantity_kg: Number(orderQty || 0),
        }),
      });
      setPromoCodeInput(res.voucher.code);
      setAppliedVoucher({ voucher: res.voucher, discountAmount: res.discount_amount });
      onToast('success', res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kode promo tidak memenuhi syarat.';
      setVoucherError(msg);
      setAppliedVoucher(null);
    } finally {
      setApplyingVoucher(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProduct) return;
    setSubmittingOrder(true);
    try {
      const res = await apiRequest<{ order_number: string; discount_amount?: number; voucher_code?: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          product_id: detailProduct.id,
          quantity_kg: Number(orderQty),
          shipping_address: shippingAddr,
          notes: orderNotes,
          payment_method: paymentMethod,
          voucher_code: appliedVoucher?.voucher.code || '',
        }),
      });
      const discText =
        res.discount_amount && res.discount_amount > 0
          ? ` (Hemat ${formatRupiah(res.discount_amount)} dengan ${res.voucher_code})`
          : '';
      onToast(
        'success',
        `Pesanan ${res.order_number} dibuat${discText}! Silakan lanjutkan verifikasi pembayaran di menu Pesanan.`
      );
      setDetailProduct(null);
      setAppliedVoucher(null);
      setPromoCodeInput('');
      setVoucherError('');
      if (onOrderCreated) onOrderCreated();
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/marketplace/products', {
        method: 'POST',
        body: JSON.stringify({
          ...pubForm,
          commodity_id: Number(pubForm.commodity_id),
          category_id: Number(pubForm.category_id),
          price_per_kg: Number(pubForm.price_per_kg),
          discount_percent: Number(pubForm.discount_percent || 0),
          stock_kg: Number(pubForm.stock_kg),
          min_order_kg: Number(pubForm.min_order_kg),
        }),
      });
      onToast('success', 'Komoditas berhasil diterbitkan ke Marketplace B2B.');
      setShowPublish(false);
      setTab('mine');
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mempublikasikan produk.');
    }
  };

  const toggleProductActive = async (prod: MarketplaceProduct) => {
    try {
      await apiRequest(`/api/marketplace/products/${prod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: prod.is_active === 1 ? 0 : 1 }),
      });
      onToast('success', prod.is_active === 1 ? 'Produk dinonaktifkan.' : 'Produk diaktifkan kembali.');
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah status produk.');
    }
  };

  const openEditModal = (prod: MarketplaceProduct) => {
    setEditProd(prod);
    setEditPriceVal(String(prod.price_per_kg));
    setEditStockVal(String(prod.stock_kg));
    setEditDiscountVal(String(prod.discount_percent || 0));
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProd) return;
    const nextPrice = Number(editPriceVal);
    const nextStock = Number(editStockVal);
    const nextDiscount = Number(editDiscountVal || 0);
    if (
      Number.isNaN(nextPrice) ||
      nextPrice <= 0 ||
      Number.isNaN(nextStock) ||
      nextStock < 0 ||
      Number.isNaN(nextDiscount) ||
      nextDiscount < 0 ||
      nextDiscount > 70
    ) {
      onToast('error', 'Harga, stok, dan diskon (0–70%) harus bernilai valid.');
      return;
    }
    try {
      await apiRequest(`/api/marketplace/products/${editProd.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ price_per_kg: nextPrice, stock_kg: nextStock, discount_percent: nextDiscount }),
      });
      onToast('success', 'Harga, diskon, dan stok produk berhasil diperbarui.');
      setEditProd(null);
      load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memperbarui produk.');
    }
  };

  const handleSectorChange = (nextSector: string) => {
    setSector(nextSector);
    if (nextSector !== 'Semua' && categoryId !== 'Semua') {
      const currentCat = categories.find((c) => String(c.id) === String(categoryId));
      if (currentCat && currentCat.sector !== nextSector) {
        setCategoryId('Semua');
      }
    }
  };

  const visibleCategories = React.useMemo(
    () => (sector === 'Semua' ? categories : categories.filter((c) => c.sector === sector)),
    [categories, sector]
  );

  const visibleVouchers = React.useMemo(
    () =>
      lockedSellerSector
        ? vouchers.filter((v) => v.sector_scope === 'Semua' || v.sector_scope === lockedSellerSector)
        : vouchers,
    [vouchers, lockedSellerSector]
  );

  // Product Detail View (Contiguous Purchase Module)
  if (detailProduct) {
    const qtyNum = Number(orderQty || 0);
    const prodDiscountPct = Number(detailProduct.discount_percent || 0);
    const effectiveUnitPrice = getEffectivePrice(detailProduct);
    const subtotal = qtyNum * effectiveUnitPrice;
    const rawSubtotal = qtyNum * detailProduct.price_per_kg;
    const productSavings = Math.max(0, rawSubtotal - subtotal);
    const voucherDiscount = appliedVoucher ? appliedVoucher.discountAmount : 0;
    const finalTotal = Math.max(0, subtotal - voucherDiscount);

    return (
      <div className={user ? 'space-y-6' : 'max-w-6xl mx-auto px-6 py-8 space-y-6'}>
        <button
          onClick={() => {
            setDetailProduct(null);
            setAppliedVoucher(null);
            setPromoCodeInput('');
            setVoucherError('');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#1B5738] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Katalog Marketplace</span>
        </button>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-4">
            <div className="relative aspect-[4/3] rounded overflow-hidden border border-[#263B32]/10 bg-[#EEF7F5]">
              <SafeImage src={detailProduct.image_url} alt={detailProduct.title} className="w-full h-full object-cover" />
              {prodDiscountPct > 0 && (
                <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 bg-[#189056] text-white text-xs font-bold rounded shadow">
                  <Percent className="w-3.5 h-3.5" /> Diskon Cepat Jual -{prodDiscountPct}%
                </div>
              )}
            </div>
            <div className="bg-[#EEF7F5] rounded p-4 space-y-2 text-xs">
              <div className="font-bold text-sm text-[#263B32]">Informasi Penjual &amp; Asal Komoditas</div>
              <div>
                Penjual: <strong>{detailProduct.seller_name}</strong> ({ROLE_LABELS[detailProduct.seller_role]})
              </div>
              <div>Asal Komoditas: {detailProduct.origin_location}</div>
              <div>Tanggal Panen / Tangkap: {formatDateID(detailProduct.harvest_date)}</div>
              {detailProduct.warehouse_name && <div>Lokasi Gudang Pendingin: {detailProduct.warehouse_name}</div>}
              <div className="flex flex-wrap gap-2 pt-1">
                {detailProduct.qr_token && (
                  <button
                    type="button"
                    onClick={() => onOpenTrace(detailProduct.qr_token!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-white border border-[#1785B0] text-[#1785B0] rounded cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Periksa Riwayat QR Traceability
                  </button>
                )}
                {user?.role === 'pembeli' && onChatSeller && (
                  <button
                    type="button"
                    onClick={() => onChatSeller(detailProduct)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Chat Penjual
                  </button>
                )}
                {!user && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-white border border-[#189056] text-[#1B5738] rounded hover:bg-[#DDF0E2] cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Masuk untuk Chat Penjual
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#263B32]/65">
                <span>
                  {detailProduct.sector} · {detailProduct.category_name} · {detailProduct.location}
                </span>
                <StatusText status={detailProduct.quality_status} />
              </div>
              <h1 className="text-2xl font-bold text-[#263B32] mt-2">{detailProduct.title}</h1>
              <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#1B5738]">
                  {formatRupiah(effectiveUnitPrice)} <span className="text-sm font-normal text-[#263B32]/70">/ kg</span>
                </span>
                {prodDiscountPct > 0 && (
                  <>
                    <span className="text-sm font-mono line-through text-[#263B32]/45">
                      {formatRupiah(detailProduct.price_per_kg)}
                    </span>
                    <span className="px-2 py-0.5 text-xs font-bold bg-[#DDF0E2] text-[#1B5738] rounded">
                      Hemat {prodDiscountPct}%
                    </span>
                  </>
                )}
              </div>
              <div className="mt-2 text-xs font-mono tabular-nums text-[#263B32]/75">
                Stok tersedia: <strong>{formatNumberID(detailProduct.stock_kg)} kg</strong> · Minimal order:{' '}
                <strong>{formatNumberID(detailProduct.min_order_kg)} kg</strong>
              </div>
              <p className="mt-4 text-sm text-[#263B32]/80 leading-relaxed">{detailProduct.description}</p>
            </div>

            {user?.role === 'pembeli' ? (
              <form onSubmit={handlePlaceOrder} className="pt-5 border-t border-[#263B32]/10 space-y-3.5">
                <h2 className="text-base font-bold text-[#263B32]">Formulir Pemesanan B2B</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Jumlah Pembelian (kg)</label>
                    <input
                      type="number"
                      min={detailProduct.min_order_kg}
                      max={detailProduct.stock_kg}
                      required
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Metode Pembayaran (Simulasi)</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                    >
                      <option>Transfer Virtual Account B2B (Simulasi)</option>
                      <option>Termin Giro B2B 14 Hari (Simulasi)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Alamat Pengiriman Tujuan</label>
                  <input
                    type="text"
                    required
                    value={shippingAddr}
                    onChange={(e) => setShippingAddr(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Catatan Pengiriman</label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Mis. Sertakan cetakan QR Traceability & segel pendingin"
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                  />
                </div>

                {/* Voucher & Promo Code Box */}
                <div className="bg-[#EEF7F5] border border-[#189056]/25 rounded-md p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B5738]">
                      <Ticket className="w-4 h-4 text-[#189056]" />
                      <span>Voucher &amp; Kode Promo Pembeli</span>
                    </div>
                    {appliedVoucher && (
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedVoucher(null);
                          setPromoCodeInput('');
                          setVoucherError('');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        <X className="w-3 h-3" /> Lepas Voucher
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => {
                        setPromoCodeInput(e.target.value.toUpperCase());
                        if (voucherError) setVoucherError('');
                      }}
                      placeholder="Masukkan kode promo (mis. PANENBESAR)"
                      className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-white border border-[#263B32]/20 rounded"
                    />
                    <button
                      type="button"
                      disabled={applyingVoucher}
                      onClick={() => handleApplyPromoCode()}
                      className="px-4 py-2 text-xs font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] cursor-pointer disabled:opacity-50"
                    >
                      {applyingVoucher ? 'Cek...' : 'Terapkan'}
                    </button>
                  </div>

                  {voucherError && <div className="text-xs font-medium text-red-700">{voucherError}</div>}

                  {vouchers.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-medium text-[#263B32]/70">
                        Pilih cepat voucher yang tersedia:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {vouchers.map((v) => {
                          const isSelected = appliedVoucher?.voucher.id === v.id;
                          const used = v.used_by_me === 1;
                          const wrongSector = v.sector_scope !== 'Semua' && v.sector_scope !== detailProduct.sector;
                          const needKg = Math.max(0, v.min_order_kg - qtyNum);
                          const needRp = Math.max(0, v.min_order_amount - subtotal);
                          const eligible = !used && !wrongSector && needKg === 0 && needRp === 0;

                          let reason = '';
                          if (used) reason = 'Sudah dipakai';
                          else if (wrongSector) reason = `Khusus ${v.sector_scope}`;
                          else if (needKg > 0) reason = `Min. ${formatNumberID(v.min_order_kg)} kg`;
                          else if (needRp > 0) reason = `Min. ${formatRupiah(v.min_order_amount)}`;

                          return (
                            <button
                              key={v.id}
                              type="button"
                              disabled={!eligible || applyingVoucher}
                              onClick={() => handleApplyPromoCode(v.code)}
                              className={`text-left p-2 rounded border text-xs transition-colors ${
                                isSelected
                                  ? 'bg-[#DDF0E2] border-[#189056] text-[#1B5738]'
                                  : eligible
                                  ? 'bg-white border-[#263B32]/15 hover:border-[#189056] cursor-pointer'
                                  : 'bg-white/60 border-[#263B32]/10 text-[#263B32]/45 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-bold text-[#1B5738]">{v.code}</span>
                                <span className="text-[11px] font-semibold text-[#189056]">
                                  {isSelected ? 'Terpasang ✓' : eligible ? 'Pakai' : reason}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#263B32]/75 truncate mt-0.5">{v.title}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Price Breakdown */}
                <div className="p-3.5 bg-[#DDF0E2] rounded space-y-1.5 text-xs">
                  {productSavings > 0 && (
                    <div className="flex items-center justify-between text-[#263B32]/75">
                      <span>Hemat Diskon Produk (-{prodDiscountPct}%)</span>
                      <span className="font-mono font-semibold text-[#189056]">- {formatRupiah(productSavings)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[#263B32]/85">
                    <span>Subtotal Komoditas ({formatNumberID(qtyNum)} kg)</span>
                    <span className="font-mono font-semibold tabular-nums">{formatRupiah(subtotal)}</span>
                  </div>
                  {appliedVoucher && voucherDiscount > 0 && (
                    <div className="flex items-center justify-between text-[#189056] font-semibold">
                      <span>Potongan Voucher ({appliedVoucher.voucher.code})</span>
                      <span className="font-mono tabular-nums">- {formatRupiah(voucherDiscount)}</span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-[#1B5738]/20 flex items-center justify-between text-sm">
                    <span className="font-bold text-[#1B5738]">Total Tagihan B2B</span>
                    <span className="font-mono font-bold text-lg text-[#1B5738] tabular-nums">
                      {formatRupiah(finalTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="w-full py-3 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                >
                  {submittingOrder ? 'Membuat Pesanan...' : 'Buat Pesanan & Lanjutkan Pembayaran'}
                </button>
              </form>
            ) : !user ? (
              <div className="pt-5 border-t border-[#263B32]/10">
                <button
                  onClick={() => onOpenAuth('login')}
                  className="w-full py-3 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                >
                  Masuk sebagai Pembeli B2B untuk Memesan
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={user ? 'space-y-6' : 'min-h-screen bg-[#EEF7F5]'}>
      {!user && (
        <header className="bg-white border-b border-[#263B32]/10">
          <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between gap-4 sm:gap-8">
            <button onClick={onBackHome} className="flex items-center gap-2.5 whitespace-nowrap cursor-pointer">
              <img
                src="/assets/aistudio/image_963e3d71.png"
                alt="Logo PanenSilo"
                className="h-10 w-10 object-contain"
              />
              <span className="text-xl font-bold text-[#1B5738]">PanenSilo</span>
            </button>
            <div className="text-sm font-medium text-[#263B32]/75 hidden md:block">Marketplace Komoditas B2B</div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold border border-[#1B5738]/30 text-[#1B5738] bg-white rounded hover:bg-[#EEF7F5] whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk / Login</span>
              </button>
              <button
                onClick={() => onOpenAuth('register')}
                className="hidden sm:inline-flex px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] whitespace-nowrap cursor-pointer"
              >
                Daftar
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={user ? 'space-y-6' : 'max-w-7xl mx-auto px-6 py-8 space-y-6'}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#263B32]">B2B Smart Marketplace</h1>
            <p className="text-sm text-[#263B32]/70 mt-0.5">
              {lockedSellerSector === 'Pertanian'
                ? 'Perdagangan langsung hasil pertanian dengan data stok riil, mutu fisik, dan riwayat QR Traceability.'
                : lockedSellerSector === 'Perikanan'
                ? 'Perdagangan langsung hasil perikanan dengan data stok riil, mutu fisik, dan riwayat QR Traceability.'
                : 'Perdagangan langsung hasil pertanian dan perikanan dengan data stok riil, mutu fisik, dan riwayat QR Traceability.'}
            </p>
          </div>

          {isSeller && (
            <div className="flex items-center gap-2">
              <div className="flex p-1 bg-white border border-[#263B32]/12 rounded">
                <button
                  onClick={() => setTab('browse')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                    tab === 'browse' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75'
                  }`}
                >
                  Semua Pasar
                </button>
                <button
                  onClick={() => setTab('mine')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                    tab === 'mine' ? 'bg-[#189056] text-white' : 'text-[#263B32]/75'
                  }`}
                >
                  Produk Saya
                </button>
              </div>
              <button
                onClick={() => setShowPublish((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Unggah Produk</span>
              </button>
            </div>
          )}
        </div>

        {/* Seller Publish Form */}
        {showPublish && isSeller && (
          <form onSubmit={handlePublishProduct} className="bg-white border border-[#263B32]/12 rounded-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-[#189056]" />
              <h2 className="text-lg font-bold text-[#263B32]">Jual Komoditas ke Marketplace B2B</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Komoditas Sumber</label>
                <select
                  value={pubForm.commodity_id}
                  onChange={(e) => {
                    const chosen = myCommodities.find((c) => String(c.id) === e.target.value);
                    setPubForm({
                      ...pubForm,
                      commodity_id: e.target.value,
                      title: chosen ? chosen.name : pubForm.title,
                      stock_kg: chosen ? String(chosen.quantity) : pubForm.stock_kg,
                      location: chosen ? chosen.origin_location : pubForm.location,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                >
                  {myCommodities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatNumberID(c.quantity)} kg)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Kategori Marketplace</label>
                <select
                  value={pubForm.category_id}
                  onChange={(e) => setPubForm({ ...pubForm, category_id: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.sector} — {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Judul Penawaran</label>
                <input
                  type="text"
                  required
                  value={pubForm.title}
                  onChange={(e) => setPubForm({ ...pubForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Harga per kg (Rp)</label>
                <input
                  type="number"
                  min="500"
                  required
                  value={pubForm.price_per_kg}
                  onChange={(e) => setPubForm({ ...pubForm, price_per_kg: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Diskon Cepat Jual (%)</label>
                <input
                  type="number"
                  min="0"
                  max="70"
                  value={pubForm.discount_percent}
                  onChange={(e) => setPubForm({ ...pubForm, discount_percent: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Stok Dijual (kg)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={pubForm.stock_kg}
                  onChange={(e) => setPubForm({ ...pubForm, stock_kg: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Minimal Order (kg)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={pubForm.min_order_kg}
                  onChange={(e) => setPubForm({ ...pubForm, min_order_kg: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Lokasi Barang</label>
                <input
                  type="text"
                  required
                  value={pubForm.location}
                  onChange={(e) => setPubForm({ ...pubForm, location: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium mb-1">Deskripsi Produk &amp; Keunggulan Mutu</label>
                <textarea
                  rows={2}
                  required
                  value={pubForm.description}
                  onChange={(e) => setPubForm({ ...pubForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowPublish(false)} className="px-4 py-2 text-sm border rounded">
                Batal
              </button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer">
                Terbitkan ke Marketplace
              </button>
            </div>
          </form>
        )}

        {/* Sector Filter Tabs + Filter Bar */}
        {tab === 'browse' && (
          <div className="space-y-3">
            {/* Prominent Sector Switcher: locked to user's sector for Petani/Nelayan */}
            <div className="bg-white border border-[#263B32]/12 rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {lockedSellerSector ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#263B32]/70">Sektor Aktif:</span>
                  <span
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded text-white ${
                      lockedSellerSector === 'Perikanan' ? 'bg-[#1785B0]' : 'bg-[#189056]'
                    }`}
                  >
                    {lockedSellerSector === 'Perikanan' ? <Anchor className="w-4 h-4" /> : <Sprout className="w-4 h-4" />}
                    <span>Sektor {lockedSellerSector}</span>
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSectorChange('Semua')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded border transition-colors cursor-pointer ${
                      sector === 'Semua'
                        ? 'bg-[#263B32] border-[#263B32] text-white'
                        : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32] hover:bg-[#EEF7F5]'
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Semua Sektor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSectorChange('Pertanian')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded border transition-colors cursor-pointer ${
                      sector === 'Pertanian'
                        ? 'bg-[#189056] border-[#189056] text-white'
                        : 'bg-[#DDF0E2]/45 border-[#189056]/25 text-[#1B5738] hover:bg-[#DDF0E2]'
                    }`}
                  >
                    <Sprout className="w-4 h-4" />
                    <span>Sektor Pertanian</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSectorChange('Perikanan')}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded border transition-colors cursor-pointer ${
                      sector === 'Perikanan'
                        ? 'bg-[#1785B0] border-[#1785B0] text-white'
                        : 'bg-[#AFD4DE]/30 border-[#1785B0]/30 text-[#1785B0] hover:bg-[#AFD4DE]/55'
                    }`}
                  >
                    <Anchor className="w-4 h-4" />
                    <span>Sektor Perikanan</span>
                  </button>
                </div>
              )}

              {((!lockedSellerSector && sector !== 'Semua') || categoryId !== 'Semua' || search || location || maxPrice) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSector(lockedSellerSector || 'Semua');
                    setCategoryId('Semua');
                    setLocation('');
                    setMaxPrice('');
                  }}
                  className="text-xs font-semibold text-[#1785B0] hover:underline self-start sm:self-center cursor-pointer"
                >
                  Reset Semua Filter
                </button>
              )}
            </div>

            {/* Quick Category Filter Bar */}
            {visibleCategories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-[#263B32]/65 mr-1">Kategori:</span>
                <button
                  type="button"
                  onClick={() => setCategoryId('Semua')}
                  className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                    categoryId === 'Semua'
                      ? 'bg-[#263B32] border-[#263B32] text-white'
                      : 'bg-white border-[#263B32]/15 text-[#263B32]/80 hover:bg-[#EEF7F5]'
                  }`}
                >
                  Semua
                </button>
                {visibleCategories.map((cat) => {
                  const active = String(categoryId) === String(cat.id);
                  const activeStyle =
                    cat.sector === 'Perikanan'
                      ? 'bg-[#1785B0] border-[#1785B0] text-white'
                      : 'bg-[#189056] border-[#189056] text-white';
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(String(cat.id))}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                        active ? activeStyle : 'bg-white border-[#263B32]/15 text-[#263B32]/80 hover:bg-[#EEF7F5]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search & Detailed Filters */}
            <div className="bg-white border border-[#263B32]/12 rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#263B32]/50 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari cabai, tuna, bawang..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#263B32]/20 rounded"
                />
              </div>
              <select
                value={sector}
                onChange={(e) => handleSectorChange(e.target.value)}
                disabled={Boolean(lockedSellerSector)}
                className="px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white disabled:bg-[#EEF7F5] disabled:text-[#1B5738]"
              >
                {lockedSellerSector ? (
                  <option value={lockedSellerSector}>Sektor {lockedSellerSector}</option>
                ) : (
                  <>
                    <option value="Semua">Semua Sektor</option>
                    <option value="Pertanian">Pertanian</option>
                    <option value="Perikanan">Perikanan</option>
                  </>
                )}
              </select>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                <option value="Semua">Semua Kategori</option>
                {visibleCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Filter lokasi..."
                className="px-3 py-2 text-sm border border-[#263B32]/20 rounded"
              />
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Harga maks (Rp/kg)"
                className="px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
              />
            </div>
            {/* Buyer Vouchers & Promo Strip */}
            {visibleVouchers.length > 0 && (
              <div className="bg-white border border-[#189056]/25 rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-[#189056]" />
                    <h2 className="text-sm font-bold text-[#1B5738]">Voucher &amp; Promo Pembeli B2B</h2>
                  </div>
                  <span className="text-xs text-[#263B32]/65">
                    Klaim voucher untuk dipakai langsung saat checkout komoditas
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {visibleVouchers.map((v) => {
                    const remaining = Math.max(0, v.quota_total - v.quota_used);
                    const badgeLabel =
                      v.voucher_type === 'percentage'
                        ? `Diskon ${v.discount_value}%`
                        : v.voucher_type === 'shipping'
                        ? `Ongkir -${formatRupiah(v.discount_value)}`
                        : `Potongan ${formatRupiah(v.discount_value)}`;

                    return (
                      <div
                        key={v.id}
                        className="border border-[#263B32]/12 bg-[#EEF7F5]/55 rounded p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[#189056] text-white rounded">
                              <Tag className="w-3 h-3" /> {badgeLabel}
                            </span>
                            <span className="text-[11px] font-semibold text-[#1785B0]">{v.sector_scope}</span>
                          </div>
                          <div className="text-xs font-bold text-[#263B32] leading-snug">{v.title}</div>
                          <p className="text-[11px] text-[#263B32]/70 leading-relaxed">{v.description}</p>
                        </div>
                        <div className="pt-2 border-t border-[#263B32]/10 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-mono font-bold text-[#1B5738]">{v.code}</div>
                            <div className="text-[10px] text-[#263B32]/55">Sisa kuota: {formatNumberID(remaining)}</div>
                          </div>
                          {(!user || user.role === 'pembeli') && (
                            <button
                              type="button"
                              disabled={v.claimed_by_me === 1 || v.used_by_me === 1 || claimingVoucherId === v.id}
                              onClick={() => handleClaimVoucher(v)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                                v.used_by_me === 1
                                  ? 'bg-[#263B32]/10 text-[#263B32]/55 cursor-not-allowed'
                                  : v.claimed_by_me === 1
                                  ? 'bg-[#DDF0E2] text-[#1B5738] cursor-default'
                                  : 'bg-[#189056] text-white hover:bg-[#1B5738]'
                              }`}
                            >
                              {v.used_by_me === 1 ? (
                                'Dipakai'
                              ) : v.claimed_by_me === 1 ? (
                                <>
                                  <Check className="w-3 h-3" /> Diklaim
                                </>
                              ) : claimingVoucherId === v.id ? (
                                '...'
                              ) : (
                                'Klaim'
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Product Grid */}
        {loading ? (
          <LoadingState />
        ) : products.length === 0 ? (
          <EmptyState
            title="Produk tidak ditemukan"
            description="Tidak ada komoditas yang cocok dengan kriteria pencarian saat ini."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((p) => {
              const discPct = Number(p.discount_percent || 0);
              const effPrice = getEffectivePrice(p);
              return (
              <div key={p.id} className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] bg-[#EEF7F5]">
                  <SafeImage src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
                  {discPct > 0 && (
                    <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 bg-[#189056] text-white text-xs font-bold rounded shadow">
                      <Percent className="w-3 h-3" /> -{discPct}%
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#263B32]/65">
                      <span className={p.sector === 'Perikanan' ? 'text-[#1785B0] font-semibold' : 'text-[#189056] font-semibold'}>
                        {p.sector} · {p.category_name}
                      </span>
                      <StatusText status={p.quality_status} />
                    </div>
                    <h3 className="mt-2 text-base font-bold text-[#263B32] leading-snug">{p.title}</h3>
                    <div className="mt-1 text-xs text-[#263B32]/70">
                      {p.location} · Penjual: {p.seller_name}
                    </div>
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-lg text-[#1B5738] tabular-nums">
                          {formatRupiah(effPrice)}/kg
                        </span>
                        {discPct > 0 && (
                          <span className="ml-2 font-mono text-xs line-through text-[#263B32]/45">
                            {formatRupiah(p.price_per_kg)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#263B32]/75">Stok {formatNumberID(p.stock_kg)} kg</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#263B32]/10 flex items-center justify-between gap-2">
                    {p.qr_token ? (
                      <button
                        onClick={() => onOpenTrace(p.qr_token!)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Trace QR
                      </button>
                    ) : (
                      <span className="text-xs text-[#263B32]/50">Min. {formatNumberID(p.min_order_kg)} kg</span>
                    )}

                    {tab === 'mine' && isSeller ? (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => openEditModal(p)}
                          className="px-2.5 py-1.5 text-xs border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
                        >
                          Ubah Harga/Stok
                        </button>
                        <button
                          onClick={() => toggleProductActive(p)}
                          className={`px-2.5 py-1.5 text-xs rounded font-medium cursor-pointer ${
                            p.is_active ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-[#DDF0E2] text-[#1B5738]'
                          }`}
                        >
                          {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {user?.role === 'pembeli' && onChatSeller && (
                          <button
                            type="button"
                            onClick={() => onChatSeller(p)}
                            title="Chat Penjual"
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold border border-[#189056]/40 text-[#1B5738] bg-[#EEF7F5] rounded hover:bg-[#DDF0E2] cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setDetailProduct(p);
                            setOrderQty(String(Math.min(p.stock_kg, Math.max(p.min_order_kg, 100))));
                            setAppliedVoucher(null);
                            setPromoCodeInput('');
                            setVoucherError('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" /> Detail &amp; Pesan
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}

        {editProd && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form onSubmit={handleSaveEditProduct} className="bg-white border border-[#263B32]/15 rounded-md max-w-md w-full p-6 space-y-4">
              <h3 className="text-lg font-bold text-[#263B32]">Ubah Harga, Diskon &amp; Stok</h3>
              <p className="text-xs text-[#263B32]/75">{editProd.title}</p>
              <div>
                <label className="block text-xs font-medium mb-1">Harga per kg (Rp)</label>
                <input
                  type="number"
                  min="500"
                  required
                  value={editPriceVal}
                  onChange={(e) => setEditPriceVal(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Diskon Produk (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="70"
                    value={editDiscountVal}
                    onChange={(e) => setEditDiscountVal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Stok Tersedia (kg)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editStockVal}
                    onChange={(e) => setEditStockVal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditProd(null)} className="px-4 py-2 text-sm border rounded">
                  Batal
                </button>
                <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#189056] text-white rounded cursor-pointer">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
