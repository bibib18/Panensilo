import React from 'react';
import { Anchor, ArrowLeft, KeyRound, Sprout, Store, Warehouse } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { User, UserRole } from '../types';

interface AuthViewProps {
  initialTab: 'login' | 'register';
  onSuccess: (user: User) => void;
  onBackHome: () => void;
}

export function AuthView({ initialTab, onSuccess, onBackHome }: AuthViewProps) {
  const [mode, setMode] = React.useState<'login' | 'register' | 'forgot'>(initialTab);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);

  // Login
  const [loginEmail, setLoginEmail] = React.useState('');
  const [loginPassword, setLoginPassword] = React.useState('');

  // Register
  const [regName, setRegName] = React.useState('');
  const [regEmail, setRegEmail] = React.useState('');
  const [regPhone, setRegPhone] = React.useState('');
  const [regPassword, setRegPassword] = React.useState('');
  const [regConfirm, setRegConfirm] = React.useState('');
  const [regRole, setRegRole] = React.useState<UserRole>('petani');

  // Forgot / Reset
  const [forgotEmail, setForgotEmail] = React.useState('');
  const [resetCode, setResetCode] = React.useState('');
  const [demoResetPreview, setDemoResetPreview] = React.useState<string | null>(null);
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmNewPassword, setConfirmNewPassword] = React.useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk akun demo.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
          confirmPassword: regConfirm,
          role: regRole,
        }),
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; demo_reset_code: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfo(res.message);
      setDemoResetPreview(res.demo_reset_code);
      setResetCode(res.demo_reset_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses lupa password.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: forgotEmail,
          reset_code: resetCode,
          new_password: newPassword,
          confirm_password: confirmNewPassword,
        }),
      });
      setInfo(res.message);
      setMode('login');
      setLoginEmail(forgotEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur ulang kata sandi.');
    } finally {
      setLoading(false);
    }
  };

  const roles: Array<{ id: UserRole; label: string; desc: string; icon: React.ComponentType<{ className?: string }>; accent: string }> = [
    { id: 'petani', label: 'Petani', desc: 'Panen hortikultura, booking gudang, & AI', icon: Sprout, accent: 'text-[#189056]' },
    { id: 'nelayan', label: 'Nelayan', desc: 'Hasil tangkapan laut, suhu beku, & pasar', icon: Anchor, accent: 'text-[#1785B0]' },
    { id: 'pengelola_gudang', label: 'Pengelola Gudang', desc: 'Kapasitas, inspeksi kualitas, IoT, & QR', icon: Warehouse, accent: 'text-[#276356]' },
    { id: 'pembeli', label: 'Pembeli B2B', desc: 'Belanja grosir terverifikasi & lacak kiriman', icon: Store, accent: 'text-[#1B5738]' },
  ];

  return (
    <div className="min-h-screen bg-[#EEF7F5] py-8 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-4xl">
        <button
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#263B32]/80 hover:text-[#1B5738] mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Beranda PanenSilo</span>
        </button>

        <div className="bg-white border border-[#263B32]/12 rounded-md overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel: Quick Demo Access */}
          <div className="lg:col-span-5 bg-[#DDF0E2] p-6 lg:p-8 border-b lg:border-b-0 lg:border-r border-[#263B32]/10 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/image_963e3d71.png"
                  alt="Logo PanenSilo"
                  className="h-12 w-12 object-contain bg-white rounded p-0.5 border border-[#1B5738]/15"
                />
                <div className="text-xl font-bold text-[#1B5738]">PanenSilo</div>
              </div>
              <p className="mt-2 text-sm text-[#263B32]/80">
                Masuk instan dengan akun demo siap pakai untuk menguji seluruh fitur antar-role secara langsung.
              </p>

              <div className="mt-6 space-y-2.5">
                {roles.map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(r.id)}
                      className="w-full text-left bg-white border border-[#263B32]/12 hover:border-[#189056] rounded p-3 transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${r.accent}`} />
                      <div>
                        <div className="text-sm font-semibold text-[#263B32]">Demo {r.label}</div>
                        <div className="text-xs text-[#263B32]/70">{r.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[#1B5738]/15 text-xs text-[#263B32]/70">
              Kata sandi standar akun demo: <span className="font-mono font-semibold">panensilo123</span>
            </div>
          </div>

          {/* Right Panel: Form */}
          <div className="lg:col-span-7 p-6 lg:p-8">
            <div className="flex items-center gap-1 p-1 bg-[#EEF7F5] rounded mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[#1B5738] font-semibold border border-[#263B32]/10' : 'text-[#263B32]/70'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#1B5738] font-semibold border border-[#263B32]/10' : 'text-[#263B32]/70'
                }`}
              >
                Daftar Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                }}
                className={`flex-1 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                  mode === 'forgot' ? 'bg-white text-[#1B5738] font-semibold border border-[#263B32]/10' : 'text-[#263B32]/70'
                }`}
              >
                Reset Sandi
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 text-sm bg-red-50 border border-red-200 text-red-800 rounded">{error}</div>
            )}
            {info && (
              <div className="mb-4 p-3 text-sm bg-[#DDF0E2] border border-[#189056]/30 text-[#1B5738] rounded">{info}</div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#263B32] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nama@domain.id"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#263B32] mb-1">Kata Sandi</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk ke PanenSilo'}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label className="block text-sm font-medium text-[#263B32] mb-1.5">Jenis Pengguna (Role)</label>
                  <div className="grid grid-cols-2 gap-2">
                    {roles.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRegRole(r.id)}
                        className={`px-3 py-2 text-xs font-semibold rounded border text-left transition-colors cursor-pointer ${
                          regRole === r.id
                            ? 'border-[#189056] bg-[#DDF0E2] text-[#1B5738]'
                            : 'border-[#263B32]/20 bg-white text-[#263B32]/80 hover:bg-[#EEF7F5]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#263B32] mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#263B32] mb-1">Nomor HP</label>
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#263B32] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#263B32] mb-1">Kata Sandi</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#263B32] mb-1">Konfirmasi Kata Sandi</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Mendaftarkan...' : 'Daftar & Lengkapi Profil'}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <div className="space-y-5">
                <form onSubmit={handleRequestReset} className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#263B32]">
                    <KeyRound className="w-4 h-4 text-[#189056]" />
                    <span>1. Minta Kode Verifikasi Reset</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="Email terdaftar"
                      className="flex-1 px-3 py-2 text-sm border border-[#263B32]/20 rounded focus:outline-none focus:border-[#189056]"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 text-sm font-semibold bg-[#1B5738] text-white rounded hover:bg-[#276356] whitespace-nowrap cursor-pointer"
                    >
                      Kirim Kode
                    </button>
                  </div>
                  {demoResetPreview && (
                    <p className="text-xs text-[#1B5738] font-mono bg-[#EEF7F5] p-2 rounded">
                      Kode Reset Simulasi: <strong>{demoResetPreview}</strong>
                    </p>
                  )}
                </form>

                <form onSubmit={handleResetPassword} className="space-y-3 pt-4 border-t border-[#263B32]/10">
                  <div className="text-sm font-semibold text-[#263B32]">2. Atur Ulang Kata Sandi</div>
                  <input
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Kode Reset (mis. RST-XXXX)"
                    className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded font-mono"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Kata sandi baru"
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Konfirmasi kata sandi"
                      className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer"
                  >
                    Simpan Kata Sandi Baru
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
