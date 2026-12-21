import React from 'react';
import { ArrowRight, Check, Cpu, LogIn, Menu, QrCode, ShieldCheck, ShoppingBag, Sparkles, Users, X } from 'lucide-react';
import { SafeImage } from './ui';

interface LandingPageProps {
  onOpenAuth: (tab: 'login' | 'register') => void;
  onExploreMarketplace: () => void;
  onOpenTraceSample: () => void;
}

export function LandingPage({ onOpenAuth, onExploreMarketplace, onOpenTraceSample }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const steps = [
    { num: '01', title: 'Daftar akun', desc: 'Pilih peran sebagai Petani, Nelayan, Pengelola Gudang, atau Pembeli dan lengkapi profil lokasi usaha.' },
    { num: '02', title: 'Masukkan data komoditas', desc: 'Catat jenis panen atau hasil tangkapan, bobot, tanggal, lokasi asal, serta unggah foto komoditas.' },
    { num: '03', title: 'Pilih gudang', desc: 'Temukan gudang pendingin terdekat berdasarkan sektor, kapasitas tersedia, fasilitas, dan tarif harian.' },
    { num: '04', title: 'Booking penyimpanan', desc: 'Ajukan sewa satuan atau gabung ke grup Sewa Bareng untuk efisiensi kapasitas bersama.' },
    { num: '05', title: 'Monitoring IoT', desc: 'Pantau suhu ruang, suhu inti produk, kelembapan SHT31, status pintu, dan proteksi alarm otomatis.' },
    { num: '06', title: 'Dapatkan rekomendasi AI', desc: 'Tinjau analisis waktu penjualan terbaik dari Gemini AI berbasis riwayat simpan dan tren harga pasar DEMO.' },
    { num: '07', title: 'Jual melalui marketplace', desc: 'Publikasikan stok terverifikasi QR Traceability ke pembeli B2B, proses pesanan, dan lacak distribusi.' },
  ];

  return (
    <div className="min-h-screen bg-[#EEF7F5] text-[#263B32]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#263B32]/10">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#beranda" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src="/assets/aistudio/image_963e3d71.png"
              alt="Logo PanenSilo"
              className="h-11 w-11 object-contain"
            />
            <span className="text-xl font-bold tracking-tight text-[#1B5738]">PanenSilo</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#263B32]/80">
            <a href="#beranda" className="hover:text-[#1B5738] transition-colors whitespace-nowrap shrink-0">
              Beranda
            </a>
            <a href="#fitur" className="hover:text-[#1B5738] transition-colors whitespace-nowrap shrink-0">
              Fitur
            </a>
            <a href="#tentang" className="hover:text-[#1B5738] transition-colors whitespace-nowrap shrink-0">
              Tentang Kami
            </a>
            <button
              onClick={onExploreMarketplace}
              className="hover:text-[#1785B0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Marketplace
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-sm font-semibold border border-[#1B5738]/30 text-[#1B5738] bg-white rounded hover:bg-[#EEF7F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk / Login</span>
            </button>
            <button
              onClick={() => onOpenAuth('register')}
              className="hidden sm:inline-flex px-4 py-2 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Daftar
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 text-[#263B32] border border-[#263B32]/15 rounded"
              aria-label="Buka menu navigasi"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#263B32]/10 bg-white px-6 py-4 space-y-3 text-sm font-medium">
            <a href="#beranda" onClick={() => setMobileMenuOpen(false)} className="block py-1">
              Beranda
            </a>
            <a href="#fitur" onClick={() => setMobileMenuOpen(false)} className="block py-1">
              Fitur
            </a>
            <a href="#tentang" onClick={() => setMobileMenuOpen(false)} className="block py-1">
              Tentang Kami
            </a>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onExploreMarketplace();
              }}
              className="block py-1 text-left w-full text-[#1785B0]"
            >
              Marketplace
            </button>
            <div className="pt-2 flex gap-3">
              <button
                onClick={() => onOpenAuth('login')}
                className="flex-1 py-2 border border-[#1B5738]/25 text-[#1B5738] rounded font-medium"
              >
                Masuk
              </button>
              <button
                onClick={() => onOpenAuth('register')}
                className="flex-1 py-2 bg-[#189056] text-white rounded font-medium"
              >
                Daftar
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="beranda" className="bg-white border-b border-[#263B32]/10">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-[#189056] mb-3">
                Satu Platform, Solusi Lengkap untuk Pertanian dan Perikanan
              </p>
              <h1
                className="font-bold text-[#263B32] tracking-tight leading-[1.12] [text-wrap:balance]"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.45rem)' }}
              >
                Kelola Hasil Panen dan Hasil Laut Lebih Maksimal
              </h1>
              <p className="mt-5 text-base lg:text-lg text-[#263B32]/80 leading-relaxed max-w-xl">
                Dengan teknologi modern, gudang pendingin bersama, dan pasar digital untuk membantu petani dan nelayan menjaga kualitas komoditas serta mendapatkan peluang penjualan yang lebih baik.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => onOpenAuth('login')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk / Login</span>
                </button>
                <button
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold border border-[#1B5738]/30 text-[#1B5738] bg-white rounded hover:bg-[#EEF7F5] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Daftar Akun</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onExploreMarketplace}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold border border-[#1785B0] text-[#1785B0] bg-white rounded hover:bg-[#EEF7F5] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Jelajahi Marketplace</span>
                </button>
              </div>

              <div className="mt-8 pt-6 border-t border-[#263B32]/10 grid grid-cols-3 gap-6 text-sm">
                <div>
                  <div className="font-mono font-bold text-xl text-[#1B5738] tabular-nums">47 Ton</div>
                  <div className="text-xs text-[#263B32]/70 mt-0.5">Kapasitas Gudang Terintegrasi</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-xl text-[#1785B0] tabular-nums">24/7 IoT</div>
                  <div className="text-xs text-[#263B32]/70 mt-0.5">Kontrol Suhu ESP32 &amp; Proteksi</div>
                </div>
                <div>
                  <div className="font-mono font-bold text-xl text-[#276356] tabular-nums">4 Peran</div>
                  <div className="text-xs text-[#263B32]/70 mt-0.5">Petani · Nelayan · Gudang · Pembeli</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-md overflow-hidden border border-[#263B32]/12 bg-[#DDF0E2]">
                <SafeImage
                  src="/src/assets/images/hero_panensilo_agrimaritime_1796899247668.jpg"
                  alt="Ekosistem rantai dingin pertanian dan perikanan PanenSilo"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Fitur Unggulan (Asymmetric Bento Grid) */}
      <section id="fitur" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold tracking-wide text-[#276356]">Ekosistem Pascapanen Terintegrasi</p>
          <h2 className="mt-2 text-3xl font-bold text-[#263B32] tracking-tight">Lima Pilar Teknologi PanenSilo</h2>
          <p className="mt-2.5 text-base text-[#263B32]/75">
            Dirancang untuk memutus rantai susut bobot pascapanen sekaligus meningkatkan daya tawar petani dan nelayan di pasar B2B.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Wide */}
          <div className="md:col-span-2 bg-white border border-[#263B32]/12 rounded-md p-6 flex flex-col justify-between">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-7">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#189056] mb-2">
                  <Users className="w-4 h-4" />
                  <span>01 · Penyimpanan Bersama</span>
                </div>
                <h3 className="text-xl font-bold text-[#263B32]">Sewa Bareng Cold Storage</h3>
                <p className="mt-2 text-sm text-[#263B32]/75 leading-relaxed">
                  Petani atau nelayan dengan volume kecil dapat bergabung dalam grup sewa bareng hingga kuota kapasitas terpenuhi—misalnya 3 petani menggabungkan panen menjadi 1.000 kg—dengan pembagian biaya transparan.
                </p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#263B32]/70">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#189056]" /> Sewa Satuan &amp; Sewa Bareng
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#189056]" /> Hitung Estimasi Biaya Otomatis
                  </span>
                </div>
              </div>
              <div className="sm:col-span-5 aspect-[4/3] rounded overflow-hidden border border-[#263B32]/10">
                <SafeImage
                  src="/src/assets/images/cold_storage_facility_1796899245389.jpg"
                  alt="Gudang pendingin bersama PanenSilo"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white border border-[#263B32]/12 rounded-md p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1785B0] mb-2">
                <Cpu className="w-4 h-4" />
                <span>02 · ESP32 &amp; MQTT</span>
              </div>
              <h3 className="text-xl font-bold text-[#263B32]">IoT Freshness Monitoring</h3>
              <p className="mt-2 text-sm text-[#263B32]/75 leading-relaxed">
                Siklus <strong>AKSI – MONITOR – AKSI</strong> memantau SHT31, DS18B20, Reed Switch pintu, dan daya PZEM-004T lengkap dengan kontrol hysteresis, proteksi contactor, dan alarm buzzer otomatis.
              </p>
            </div>
            <div className="mt-5 pt-4 border-t border-[#263B32]/10 grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div>
                <div className="text-[#263B32]/60">Chiller Cabai</div>
                <div className="font-semibold text-[#1B5738]">5.5°C – 8.5°C</div>
              </div>
              <div>
                <div className="text-[#263B32]/60">Freezer Tuna</div>
                <div className="font-semibold text-[#1785B0]">-20°C – -16°C</div>
              </div>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white border border-[#263B32]/12 rounded-md p-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#189056] mb-2">
              <Sparkles className="w-4 h-4" />
              <span>03 · Pendukung Keputusan</span>
            </div>
            <h3 className="text-xl font-bold text-[#263B32]">AI Smart Sell Recommendation</h3>
            <p className="mt-2 text-sm text-[#263B32]/75 leading-relaxed">
              Menganalisis stok, lama simpan, stabilitas suhu, kualitas inspeksi, dan tren harga pasar DEMO untuk memberi saran kapan menahan stok atau menjual dengan prioritas Tinggi, Sedang, atau Rendah.
            </p>
          </div>

          {/* Card 4 */}
          <div className="bg-white border border-[#263B32]/12 rounded-md p-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#276356] mb-2">
              <QrCode className="w-4 h-4" />
              <span>04 · Transparansi Rantai Dingin</span>
            </div>
            <h3 className="text-xl font-bold text-[#263B32]">QR Traceability</h3>
            <p className="mt-2 text-sm text-[#263B32]/75 leading-relaxed">
              Setiap batch tersimpan memperoleh QR unik yang menampilkan asal panen/tangkapan, hasil pemeriksaan kualitas, serta grafik historis suhu dan kelembapan gudang bagi pembeli.
            </p>
            <button
              onClick={onOpenTraceSample}
              className="mt-4 text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer"
            >
              Lihat contoh halaman QR Traceability →
            </button>
          </div>

          {/* Card 5 */}
          <div className="bg-white border border-[#263B32]/12 rounded-md p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1785B0] mb-2">
                <ShoppingBag className="w-4 h-4" />
                <span>05 · Perdagangan Langsung</span>
              </div>
              <h3 className="text-xl font-bold text-[#263B32]">B2B Smart Marketplace</h3>
              <p className="mt-2 text-sm text-[#263B32]/75 leading-relaxed">
                Menghubungkan hasil panen dan tangkapan yang telah lolos uji kualitas langsung ke pembeli korporasi dengan pemesanan, verifikasi pembayaran, dan pelacakan pengiriman.
              </p>
            </div>
            <button
              onClick={onExploreMarketplace}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5738] hover:underline cursor-pointer"
            >
              <span>Buka Katalog Marketplace B2B</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Cara Kerja (7 Tahap) */}
      <section className="bg-white border-y border-[#263B32]/10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#189056]">Alur Ekosistem</p>
            <h2 className="mt-2 text-3xl font-bold text-[#263B32] tracking-tight">Cara Kerja PanenSilo</h2>
            <p className="mt-2 text-base text-[#263B32]/75">
              Tujuh langkah terhubung dari pencatatan panen hingga distribusi ke pembeli.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map((s) => (
              <div key={s.num} className="bg-[#EEF7F5] border border-[#263B32]/10 rounded-md p-5">
                <div className="font-mono text-sm font-bold text-[#189056]">{s.num}.</div>
                <h3 className="mt-2 text-base font-bold text-[#263B32]">{s.title}</h3>
                <p className="mt-1.5 text-sm text-[#263B32]/75 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tentang Kami */}
      <section id="tentang" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
        <div className="bg-[#DDF0E2] border border-[#1B5738]/15 rounded-md p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B5738] mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Tentang PanenSilo</span>
            </div>
            <h2 className="text-2xl lg:text-3xl font-bold text-[#263B32] tracking-tight">
              Simpan dengan Aman, Jual dengan Cerdas, Panen Lebih Sejahtera.
            </h2>
            <p className="mt-3 text-base text-[#263B32]/80 leading-relaxed">
              PanenSilo menyatukan sektor pertanian darat dan perikanan maritim dalam satu infrastruktur pascapanen. Petani hortikultura menjaga mutu cabai dan bawang di zona chiller, sementara nelayan mempertahankan kesegaran ikan tuna dan udang pada zona pembekuan mendalam dengan kepastian pasar B2B.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={() => onOpenAuth('login')}
                className="px-5 py-2.5 text-sm font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] transition-colors cursor-pointer"
              >
                Masuk dengan Akun Demo Siap Pakai
              </button>
              <button
                onClick={() => onOpenAuth('register')}
                className="px-5 py-2.5 text-sm font-semibold bg-white border border-[#1B5738]/25 text-[#1B5738] rounded hover:bg-[#EEF7F5] transition-colors cursor-pointer"
              >
                Daftar Akun Baru
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="aspect-[4/3] rounded overflow-hidden border border-[#263B32]/15">
              <SafeImage
                src="/src/assets/images/commodity_red_chili_1796899245834.jpg"
                alt="Komoditas pertanian cabai dan sayuran"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="aspect-[4/3] rounded overflow-hidden border border-[#263B32]/15">
              <SafeImage
                src="/src/assets/images/commodity_tuna_seafood_1796899247219.jpg"
                alt="Komoditas perikanan ikan tuna dan udang"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#1B5738] text-white py-12">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded p-1 inline-flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/image_963e3d71.png"
                  alt="Logo PanenSilo"
                  className="h-10 w-10 object-contain"
                />
              </div>
              <div className="text-xl font-bold tracking-tight">PanenSilo</div>
            </div>
            <p className="mt-3 text-sm text-white/80 max-w-md leading-relaxed">
              Satu Platform, Solusi Lengkap untuk Pertanian dan Perikanan. Simpan dengan Aman, Jual dengan Cerdas, Panen Lebih Sejahtera.
            </p>
          </div>
          <div>
            <div className="text-sm font-semibold mb-3">Navigasi</div>
            <ul className="space-y-2 text-sm text-white/80">
              <li>
                <a href="#beranda" className="hover:text-white">
                  Beranda
                </a>
              </li>
              <li>
                <a href="#fitur" className="hover:text-white">
                  Fitur Unggulan
                </a>
              </li>
              <li>
                <a href="#tentang" className="hover:text-white">
                  Tentang Kami
                </a>
              </li>
              <li>
                <button onClick={onExploreMarketplace} className="hover:text-white cursor-pointer">
                  Marketplace B2B
                </button>
              </li>
            </ul>
          </div>
          <div>
            <div className="text-sm font-semibold mb-3">Kontak Ekosistem</div>
            <ul className="space-y-2 text-sm text-white/80">
              <li>halo@panensilo.id</li>
              <li>+62 22 5550 1840</li>
              <li>Bandung · Muara Baru · Brebes</li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/70">
          <span>© 2026 PanenSilo. Seluruh hak cipta dilindungi.</span>
          <span>Ekosistem Pascapanen Agritech &amp; Maritim</span>
        </div>
      </footer>
    </div>
  );
}
