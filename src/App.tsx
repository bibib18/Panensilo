import React from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Activity,
  Cpu,
  FileCheck2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  UserCircle,
  Users,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import { apiRequest, ROLE_LABELS, setAuthToken } from './lib/api';
import { MarketplaceProduct, Order, User, UserRole } from './types';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { ProfileView } from './components/ProfileView';
import { TraceabilityPublicView } from './components/TraceabilityPublicView';
import { RoleDashboards } from './components/RoleDashboards';
import { CommoditiesView, QualityInspectionView } from './components/CommoditiesAndQualityView';
import { WarehouseAndBookingView } from './components/WarehouseAndBookingView';
import { IotMonitoringView, StorageAndQrView } from './components/IotAndStorageView';
import { AiRecommendationView, MarketplaceView } from './components/AiAndMarketplaceView';
import { OrdersAndTrackingView } from './components/OrdersAndTrackingView';
import { CommunityView } from './components/CommunityView';
import { PurchaseHistoryView } from './components/PurchaseHistoryView';
import { ChatView } from './components/ChatView';
import { WithdrawalView } from './components/WithdrawalView';
import { ToastBanner } from './components/ui';

type PublicScreen = 'landing' | 'auth' | 'marketplace' | 'trace';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_MENUS: Record<UserRole, NavItem[]> = {
  petani: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'commodities', label: 'Data Komoditas', icon: Package },
    { id: 'quality', label: 'Pemeriksaan Kualitas', icon: ShieldCheck },
    { id: 'warehouses', label: 'Gudang & Booking', icon: Warehouse },
    { id: 'agreements', label: 'Kesepakatan Sewa', icon: FileCheck2 },
    { id: 'community', label: 'Komunitas & Sewa', icon: Users },
    { id: 'storage', label: 'Penyimpanan & QR', icon: QrCode },
    { id: 'ai', label: 'AI Smart Sell', icon: Sparkles },
    { id: 'marketplace', label: 'Marketplace B2B', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan Masuk', icon: Truck },
    { id: 'withdrawals', label: 'Penarikan', icon: Wallet },
    { id: 'chat', label: 'Chat Pembeli', icon: MessageCircle },
    { id: 'profile', label: 'Profil & Lahan', icon: UserCircle },
  ],
  nelayan: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'commodities', label: 'Hasil Tangkapan', icon: Package },
    { id: 'quality', label: 'Riwayat Kualitas', icon: ShieldCheck },
    { id: 'warehouses', label: 'Gudang & Booking', icon: Warehouse },
    { id: 'agreements', label: 'Kesepakatan Sewa', icon: FileCheck2 },
    { id: 'community', label: 'Komunitas & Sewa', icon: Users },
    { id: 'storage', label: 'Penyimpanan & QR', icon: QrCode },
    { id: 'iot', label: 'Monitoring Suhu', icon: Activity },
    { id: 'ai', label: 'AI Smart Sell', icon: Sparkles },
    { id: 'marketplace', label: 'Marketplace B2B', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan Masuk', icon: Truck },
    { id: 'withdrawals', label: 'Penarikan', icon: Wallet },
    { id: 'chat', label: 'Chat Pembeli', icon: MessageCircle },
    { id: 'profile', label: 'Profil Armada', icon: UserCircle },
  ],
  pengelola_gudang: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'warehouses', label: 'Gudang & Booking', icon: Warehouse },
    { id: 'agreements', label: 'Kesepakatan Sewa', icon: FileCheck2 },
    { id: 'quality', label: 'Inspeksi Kualitas', icon: ShieldCheck },
    { id: 'iot', label: 'Kontrol IoT ESP32', icon: Cpu },
    { id: 'storage', label: 'QR & Barang Keluar', icon: QrCode },
    { id: 'withdrawals', label: 'Penarikan', icon: Wallet },
    { id: 'profile', label: 'Profil Pengelola', icon: UserCircle },
  ],
  pembeli: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'marketplace', label: 'Marketplace B2B', icon: ShoppingBag },
    { id: 'orders', label: 'Pesanan & Tracking', icon: Truck },
    { id: 'history', label: 'Riwayat Pembelian', icon: History },
    { id: 'chat', label: 'Chat Penjual', icon: MessageCircle },
    { id: 'profile', label: 'Profil Pembeli', icon: UserCircle },
  ],
};

export default function App() {
  const [user, setUser] = React.useState<User | null>(null);
  const [publicScreen, setPublicScreen] = React.useState<PublicScreen>('landing');
  const [authTab, setAuthTab] = React.useState<'login' | 'register'>('login');
  const [activeTab, setActiveTab] = React.useState<string>('dashboard');
  const [warehouseInitialTab, setWarehouseInitialTab] = React.useState<'catalog' | 'bookings' | 'collective'>('catalog');
  const [activeChatConvId, setActiveChatConvId] = React.useState<number | null>(null);
  const [traceToken, setTraceToken] = React.useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [toast, setToast] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [quotaExceeded, setQuotaExceeded] = React.useState(false);

  const showToast = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  React.useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Support direct public QR Traceability link via ?trace=<token>
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('trace');
    if (t) {
      setTraceToken(t);
      setPublicScreen('trace');
    }
  }, []);

  const openAuth = (tab: 'login' | 'register') => {
    setAuthTab(tab);
    setPublicScreen('auth');
  };

  const handleAuthSuccess = (loggedUser: User) => {
    setUser(loggedUser);
    setActiveTab(loggedUser.profile_completed ? 'dashboard' : 'profile');
    showToast(
      'success',
      loggedUser.profile_completed
        ? `Selamat datang kembali, ${loggedUser.name}.`
        : `Akun dibuat! Silakan lengkapi profil ${ROLE_LABELS[loggedUser.role]} Anda.`
    );
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setPublicScreen('landing');
    setMobileNavOpen(false);
    showToast('success', 'Anda telah keluar dari sesi PanenSilo.');
  };

  const openPublicTrace = (token: string) => {
    setTraceToken(token);
  };

  const navigateMenu = (tabId: string) => {
    if (tabId === 'warehouses') setWarehouseInitialTab('catalog');
    setActiveTab(tabId);
  };

  const openCollectiveFromCommunity = () => {
    setWarehouseInitialTab('collective');
    setActiveTab('warehouses');
  };

  const handleStartChatFromProduct = async (product: MarketplaceProduct) => {
    try {
      const res = await apiRequest<{ id: number }>('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ product_id: product.id }),
      });
      setActiveChatConvId(res.id);
      setActiveTab('chat');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal membuka ruang chat dengan penjual.');
    }
  };

  const handleStartChatFromOrder = async (order: Order) => {
    try {
      const res = await apiRequest<{ id: number }>('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ order_id: order.id }),
      });
      setActiveChatConvId(res.id);
      setActiveTab('chat');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal membuka percakapan pesanan.');
    }
  };

  const openSampleTrace = async () => {
    try {
      const res = await fetch('/api/marketplace/products');
      const prods = (await res.json()) as Array<{ qr_token?: string }>;
      const withQr = prods.find((p) => p.qr_token);
      if (withQr?.qr_token) {
        setTraceToken(withQr.qr_token);
      } else {
        showToast('error', 'Contoh QR belum tersedia.');
      }
    } catch {
      showToast('error', 'Gagal memuat contoh QR Traceability.');
    }
  };

  const quotaBanner = quotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Public Traceability overlay/page works both signed-in and public
  if (traceToken) {
    return (
      <>
        {quotaBanner}
        <TraceabilityPublicView
          token={traceToken}
          onBack={() => {
            setTraceToken(null);
            if (!user && publicScreen === 'trace') setPublicScreen('landing');
          }}
        />
        <ToastBanner toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  // Unauthenticated Public Views
  if (!user) {
    return (
      <>
        {quotaBanner}
        {publicScreen === 'landing' && (
          <LandingPage
            onOpenAuth={openAuth}
            onExploreMarketplace={() => setPublicScreen('marketplace')}
            onOpenTraceSample={openSampleTrace}
          />
        )}
        {publicScreen === 'auth' && (
          <AuthView
            initialTab={authTab}
            onSuccess={handleAuthSuccess}
            onBackHome={() => setPublicScreen('landing')}
          />
        )}
        {publicScreen === 'marketplace' && (
          <MarketplaceView
            user={null}
            onOpenAuth={openAuth}
            onOpenTrace={openPublicTrace}
            onBackHome={() => setPublicScreen('landing')}
            onToast={showToast}
          />
        )}
        <ToastBanner toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const menuItems = ROLE_MENUS[user.role];
  const currentMenu = menuItems.find((m) => m.id === activeTab) || menuItems[0];
  const isFisherman = user.role === 'nelayan';
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <APIProvider apiKey={mapsApiKey} language="id" region="ID" libraries={['places', 'marker', 'routes']}>
      {quotaBanner}
      <div className="min-h-screen bg-[#EEF7F5] text-[#263B32] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-[#263B32]/12 flex-col justify-between shrink-0">
        <div>
          <div className="px-5 py-4 border-b border-[#263B32]/10 flex items-center gap-2.5">
            <img
              src="/assets/aistudio/image_963e3d71.png"
              alt="Logo PanenSilo"
              className="h-10 w-10 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-lg font-bold tracking-tight text-[#1B5738] leading-tight">PanenSilo</div>
              <div className={`text-xs font-semibold truncate ${isFisherman ? 'text-[#1785B0]' : 'text-[#189056]'}`}>
                Portal {ROLE_LABELS[user.role]}
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateMenu(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? isFisherman
                        ? 'bg-[#AFD4DE]/35 text-[#1785B0] font-semibold'
                        : 'bg-[#DDF0E2] text-[#1B5738] font-semibold'
                      : 'text-[#263B32]/80 hover:bg-[#EEF7F5]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#263B32]/10 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-[#263B32] truncate">{user.name}</div>
            <div className="text-[#263B32]/65 truncate">{user.email}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold border border-[#263B32]/20 rounded hover:bg-[#EEF7F5] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white h-full border-r border-[#263B32]/15 flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#263B32]/10">
                <div className="flex items-center gap-2">
                  <img
                    src="/assets/aistudio/image_963e3d71.png"
                    alt="Logo PanenSilo"
                    className="h-9 w-9 object-contain shrink-0"
                  />
                  <div>
                    <div className="text-base font-bold text-[#1B5738] leading-tight">PanenSilo</div>
                    <div className="text-xs font-semibold text-[#276356]">{ROLE_LABELS[user.role]}</div>
                  </div>
                </div>
                <button onClick={() => setMobileNavOpen(false)} className="p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-3 space-y-1">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        navigateMenu(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded ${
                        activeTab === item.id ? 'bg-[#DDF0E2] text-[#1B5738] font-semibold' : 'text-[#263B32]/80'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="w-full py-2 text-xs font-semibold border border-[#263B32]/20 rounded flex items-center justify-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-[#263B32]/12 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 border border-[#263B32]/15 rounded"
              aria-label="Menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#263B32]/65">
              PanenSilo / <span className="font-semibold text-[#263B32]">{currentMenu.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="hidden sm:inline font-medium text-[#263B32]/80">
              {user.name} · {ROLE_LABELS[user.role]}
            </span>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <RoleDashboards user={user} onNavigate={navigateMenu} onOpenTrace={openPublicTrace} onToast={showToast} />
          )}
          {activeTab === 'commodities' && <CommoditiesView user={user} onToast={showToast} />}
          {activeTab === 'quality' && <QualityInspectionView user={user} onToast={showToast} />}
          {activeTab === 'warehouses' && (
            <WarehouseAndBookingView user={user} initialTab={warehouseInitialTab} onToast={showToast} />
          )}
          {activeTab === 'agreements' && (
            <WarehouseAndBookingView user={user} initialTab="agreements" onToast={showToast} />
          )}
          {activeTab === 'bookings' && <WarehouseAndBookingView user={user} initialTab="bookings" onToast={showToast} />}
          {activeTab === 'community' && (user.role === 'petani' || user.role === 'nelayan') && (
            <CommunityView user={user} onOpenCollectiveBooking={openCollectiveFromCommunity} onToast={showToast} />
          )}
          {activeTab === 'storage' && <StorageAndQrView user={user} onOpenTrace={openPublicTrace} onToast={showToast} />}
          {activeTab === 'iot' && <IotMonitoringView user={user} onOpenTrace={openPublicTrace} onToast={showToast} />}
          {activeTab === 'ai' && <AiRecommendationView user={user} onToast={showToast} />}
          {activeTab === 'marketplace' && (
            <MarketplaceView
              user={user}
              onOpenAuth={openAuth}
              onOpenTrace={openPublicTrace}
              onChatSeller={handleStartChatFromProduct}
              onOrderCreated={() => setActiveTab('orders')}
              onToast={showToast}
            />
          )}
          {activeTab === 'orders' && (
            <OrdersAndTrackingView
              user={user}
              onOpenTrace={openPublicTrace}
              onStartChat={user.role !== 'pengelola_gudang' ? handleStartChatFromOrder : undefined}
              onToast={showToast}
            />
          )}
          {activeTab === 'history' && user.role === 'pembeli' && (
            <PurchaseHistoryView
              user={user}
              onOpenTrace={openPublicTrace}
              onOpenOrderTracking={() => setActiveTab('orders')}
              onStartChatFromOrder={handleStartChatFromOrder}
              onExploreMarketplace={() => setActiveTab('marketplace')}
              onToast={showToast}
            />
          )}
          {activeTab === 'withdrawals' && user.role !== 'pembeli' && (
            <WithdrawalView user={user} onToast={showToast} />
          )}
          {activeTab === 'chat' && user.role !== 'pengelola_gudang' && (
            <ChatView user={user} initialConversationId={activeChatConvId} onToast={showToast} />
          )}
          {activeTab === 'profile' && <ProfileView user={user} onUpdated={setUser} onToast={showToast} />}
        </main>
      </div>

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      </div>
    </APIProvider>
  );
}
