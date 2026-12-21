import React from 'react';
import {
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatDateID, formatNumberID, formatRupiah } from '../lib/api';
import { User, WithdrawalItem, WithdrawalSummary } from '../types';
import { ConfirmModal, EmptyState, LoadingState, StatusText } from './ui';

interface Props {
  user: User;
  onToast: (type: 'success' | 'error', message: string) => void;
}

const BANK_PROVIDERS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga'];
const EWALLET_PROVIDERS = ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja'];

type StatusFilter = 'Semua' | 'Diproses' | 'Berhasil' | 'Dibatalkan';

export function WithdrawalView({ user, onToast }: Props) {
  const [summary, setSummary] = React.useState<WithdrawalSummary | null>(null);
  const [withdrawals, setWithdrawals] = React.useState<WithdrawalItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [actionId, setActionId] = React.useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<WithdrawalItem | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('Semua');

  // Form state
  const [amountInput, setAmountInput] = React.useState('500000');
  const [methodType, setMethodType] = React.useState<'Transfer Bank' | 'E-Wallet'>('Transfer Bank');
  const [provider, setProvider] = React.useState('BCA');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [accountHolderName, setAccountHolderName] = React.useState(user.name);
  const [notes, setNotes] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ summary: WithdrawalSummary; withdrawals: WithdrawalItem[] }>('/api/withdrawals');
      setSummary(res.summary);
      setWithdrawals(res.withdrawals);
      if (res.summary.availableBalance > 0 && res.summary.availableBalance < 500000) {
        setAmountInput(String(res.summary.availableBalance));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memuat data saldo & penarikan.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleMethodChange = (nextMethod: 'Transfer Bank' | 'E-Wallet') => {
    setMethodType(nextMethod);
    setProvider(nextMethod === 'Transfer Bank' ? BANK_PROVIDERS[0] : EWALLET_PROVIDERS[0]);
  };

  const handleFillLastAccount = () => {
    const last = withdrawals[0];
    if (!last) return;
    setMethodType(last.method_type);
    setProvider(last.destination_provider);
    setAccountNumber(last.account_number);
    setAccountHolderName(last.account_holder_name);
    onToast('success', `Rekening ${last.destination_provider} (${last.account_number}) diisi otomatis.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary) return;
    const numericAmount = Math.floor(Number(amountInput || 0));
    if (!Number.isFinite(numericAmount) || numericAmount < summary.minWithdrawal) {
      onToast('error', `Minimal penarikan adalah ${formatRupiah(summary.minWithdrawal)}.`);
      return;
    }
    if (numericAmount > summary.availableBalance) {
      onToast('error', 'Nominal melebihi saldo yang siap ditarik.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        message: string;
        withdrawal: WithdrawalItem;
        summary: WithdrawalSummary;
      }>('/api/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount: numericAmount,
          method_type: methodType,
          destination_provider: provider,
          account_number: accountNumber,
          account_holder_name: accountHolderName,
          notes,
        }),
      });
      onToast('success', res.message);
      setSummary(res.summary);
      setWithdrawals((prev) => [res.withdrawal, ...prev]);
      setNotes('');
      setAmountInput(res.summary.availableBalance >= 500000 ? '500000' : String(Math.max(0, res.summary.availableBalance)));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengajukan tarik dana.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteSimulation = async (wd: WithdrawalItem) => {
    setActionId(wd.id);
    try {
      const res = await apiRequest<{ message: string }>(`/api/withdrawals/${wd.id}/complete`, { method: 'POST' });
      onToast('success', res.message);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengonfirmasi pencairan dana.');
    } finally {
      setActionId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    setActionId(target.id);
    try {
      const res = await apiRequest<{ message: string }>(`/api/withdrawals/${target.id}/cancel`, { method: 'POST' });
      onToast('success', res.message);
      await load();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membatalkan penarikan dana.');
    } finally {
      setActionId(null);
    }
  };

  const filteredWithdrawals = React.useMemo(() => {
    if (statusFilter === 'Semua') return withdrawals;
    return withdrawals.filter((w) => {
      if (statusFilter === 'Diproses') return w.status === 'Diproses' || w.status === 'Menunggu Verifikasi';
      return w.status === statusFilter;
    });
  }, [withdrawals, statusFilter]);

  if (loading || !summary) return <LoadingState label="Menyiapkan saldo & riwayat tarik dana..." />;

  const parsedAmount = Math.max(0, Math.floor(Number(amountInput || 0)));
  const netReceive = Math.max(0, parsedAmount - summary.adminFee);
  const providerList = methodType === 'Transfer Bank' ? BANK_PROVIDERS : EWALLET_PROVIDERS;
  const quickAmounts = [250000, 500000, 1000000];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#263B32]">Saldo &amp; Penarikan</h1>
          <p className="text-sm text-[#263B32]/70 mt-0.5">
            Cairkan saldo dari <strong>{summary.revenueSourceLabel}</strong> langsung ke rekening bank atau E-Wallet Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#263B32]/20 bg-white text-[#263B32] rounded hover:bg-[#EEF7F5] self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Perbarui Saldo</span>
        </button>
      </div>

      {/* 4 Wallet Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#DDF0E2] border border-[#189056]/30 rounded-md p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#1B5738]">
            <span>Saldo Siap Ditarik</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#1B5738]">
            {formatRupiah(summary.availableBalance)}
          </div>
          <div className="text-[11px] text-[#1B5738]/80 mt-1">
            Dari total pendapatan {formatRupiah(summary.grossEarned)}
          </div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-[#263B32]/65">
            <span>Penarikan Diproses</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-xl font-bold font-mono tabular-nums text-amber-700">
            {formatRupiah(summary.processingWithdrawal)}
          </div>
          <div className="text-[11px] text-[#263B32]/60 mt-1">Menunggu transfer selesai</div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-[#263B32]/65">
            <span>Total Sudah Dicairkan</span>
            <CheckCircle2 className="w-4 h-4 text-[#189056]" />
          </div>
          <div className="mt-2 text-xl font-bold font-mono tabular-nums text-[#1785B0]">
            {formatRupiah(summary.totalWithdrawn)}
          </div>
          <div className="text-[11px] text-[#263B32]/60 mt-1">Akumulasi penarikan berhasil</div>
        </div>

        <div className="bg-white border border-[#263B32]/12 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-[#263B32]/65">
            <span>Menunggu Pembayaran Mitra</span>
            <ArrowDownToLine className="w-4 h-4 text-[#276356]" />
          </div>
          <div className="mt-2 text-xl font-bold font-mono tabular-nums text-[#263B32]">
            {formatRupiah(summary.pendingIncoming)}
          </div>
          <div className="text-[11px] text-[#263B32]/60 mt-1">
            {user.role === 'pengelola_gudang'
              ? 'Sewa menunggu persetujuan'
              : 'Pesanan menunggu bayar pembeli'}
          </div>
        </div>
      </div>

      {/* Main Split: Withdrawal Form + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Withdrawal Request Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#263B32]/10">
            <div>
              <h2 className="text-base font-bold text-[#263B32]">Formulir Penarikan</h2>
              <p className="text-xs text-[#263B32]/65">
                Minimal penarikan {formatRupiah(summary.minWithdrawal)} · Gratis biaya admin
              </p>
            </div>
            {withdrawals.length > 0 && (
              <button
                type="button"
                onClick={handleFillLastAccount}
                className="text-xs font-semibold text-[#1785B0] hover:underline cursor-pointer whitespace-nowrap"
              >
                Pakai Rekening Terakhir
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263B32] mb-1">Nominal Penarikan (Rp)</label>
            <input
              type="number"
              min={summary.minWithdrawal}
              max={Math.max(summary.minWithdrawal, summary.availableBalance)}
              step={1000}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full px-3 py-2.5 text-base font-mono font-bold border border-[#263B32]/20 rounded text-[#1B5738]"
              placeholder="Contoh: 500000"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickAmounts.map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={summary.availableBalance < val}
                  onClick={() => setAmountInput(String(val))}
                  className="px-2.5 py-1 text-xs font-mono font-semibold border border-[#263B32]/15 bg-[#EEF7F5] text-[#263B32] rounded hover:bg-[#DDF0E2] disabled:opacity-40 cursor-pointer"
                >
                  Rp {formatNumberID(val)}
                </button>
              ))}
              <button
                type="button"
                disabled={summary.availableBalance < summary.minWithdrawal}
                onClick={() => setAmountInput(String(summary.availableBalance))}
                className="px-2.5 py-1 text-xs font-semibold border border-[#189056]/40 bg-[#DDF0E2] text-[#1B5738] rounded hover:bg-[#189056] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                Tarik Semua
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263B32] mb-1.5">Metode Pencairan</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleMethodChange('Transfer Bank')}
                className={`flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded border cursor-pointer ${
                  methodType === 'Transfer Bank'
                    ? 'bg-[#1B5738] border-[#1B5738] text-white'
                    : 'bg-white border-[#263B32]/20 text-[#263B32] hover:bg-[#EEF7F5]'
                }`}
              >
                <Building2 className="w-4 h-4" />
                <span>Transfer Bank</span>
              </button>
              <button
                type="button"
                onClick={() => handleMethodChange('E-Wallet')}
                className={`flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded border cursor-pointer ${
                  methodType === 'E-Wallet'
                    ? 'bg-[#1785B0] border-[#1785B0] text-white'
                    : 'bg-white border-[#263B32]/20 text-[#263B32] hover:bg-[#EEF7F5]'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>E-Wallet</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">
                {methodType === 'Transfer Bank' ? 'Bank Tujuan' : 'Penyedia E-Wallet'}
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded bg-white"
              >
                {providerList.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263B32] mb-1">
                {methodType === 'Transfer Bank' ? 'Nomor Rekening' : 'Nomor HP E-Wallet'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={methodType === 'Transfer Bank' ? 'Mis. 8210445590' : 'Mis. 081234567890'}
                className="w-full px-3 py-2 text-sm font-mono border border-[#263B32]/20 rounded"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263B32] mb-1">Nama Pemilik Rekening / Akun</label>
            <input
              type="text"
              required
              value={accountHolderName}
              onChange={(e) => setAccountHolderName(e.target.value)}
              placeholder="Sesuai buku tabungan / akun E-Wallet"
              className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263B32] mb-1">Catatan (Opsional)</label>
            <input
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Modal panen periode berikutnya"
              className="w-full px-3 py-2 text-sm border border-[#263B32]/20 rounded"
            />
          </div>

          {/* Payout Breakdown */}
          <div className="bg-[#EEF7F5] border border-[#263B32]/10 rounded p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#263B32]/75">
              <span>Nominal Penarikan</span>
              <span className="font-mono font-semibold tabular-nums">{formatRupiah(parsedAmount)}</span>
            </div>
            <div className="flex items-center justify-between text-[#263B32]/75">
              <span>Biaya Admin Mitra</span>
              <span className="font-mono font-semibold text-[#189056]">Gratis ({formatRupiah(summary.adminFee)})</span>
            </div>
            <div className="pt-1.5 border-t border-[#263B32]/10 flex items-center justify-between text-sm">
              <span className="font-bold text-[#1B5738]">Dana Diterima Bersih</span>
              <span className="font-mono font-bold text-[#1B5738] tabular-nums">{formatRupiah(netReceive)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || summary.availableBalance < summary.minWithdrawal}
            className="w-full py-2.5 text-sm font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Memproses Pengajuan...'
              : summary.availableBalance < summary.minWithdrawal
              ? 'Saldo Belum Mencukupi Minimal Penarikan'
              : 'Ajukan Penarikan'}
          </button>
        </form>

        {/* Withdrawal History */}
        <div className="lg:col-span-7 bg-white border border-[#263B32]/12 rounded-md p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#263B32]/10">
            <div>
              <h2 className="text-base font-bold text-[#263B32]">Riwayat Penarikan Dana</h2>
              <p className="text-xs text-[#263B32]/65">
                Pantau status pencairan dana dan simulasikan penyelesaian transfer lokal.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['Semua', 'Diproses', 'Berhasil', 'Dibatalkan'] as StatusFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-[#1B5738] border-[#1B5738] text-white'
                      : 'bg-[#EEF7F5]/60 border-[#263B32]/15 text-[#263B32]/80 hover:bg-[#EEF7F5]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredWithdrawals.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat penarikan dana"
              description="Ajukan penarikan saldo melalui formulir di samping untuk mencairkan pendapatan ke rekening Anda."
            />
          ) : (
            <div className="divide-y divide-[#263B32]/10">
              {filteredWithdrawals.map((wd) => {
                const isPending = wd.status === 'Diproses' || wd.status === 'Menunggu Verifikasi';
                return (
                  <div key={wd.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#1B5738]">{wd.withdrawal_code}</span>
                          <span className="text-[#263B32]/50">·</span>
                          <span className="font-mono text-[#263B32]/65">{formatDateID(wd.created_at)}</span>
                        </div>
                        <div className="text-sm font-bold text-[#263B32] mt-1">
                          {wd.destination_provider} — <span className="font-mono">{wd.account_number}</span>
                        </div>
                        <div className="text-xs text-[#263B32]/75">
                          {wd.method_type} · a.n. <strong>{wd.account_holder_name}</strong>
                        </div>
                        {wd.notes && <p className="text-xs text-[#263B32]/65 mt-1 italic">"{wd.notes}"</p>}
                      </div>

                      <div className="text-right space-y-1">
                        <div className="text-base font-bold font-mono tabular-nums text-[#1B5738]">
                          {formatRupiah(wd.net_amount)}
                        </div>
                        <StatusText status={wd.status} />
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={actionId === wd.id}
                          onClick={() => setCancelTarget(wd)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Batalkan
                        </button>
                        <button
                          type="button"
                          disabled={actionId === wd.id}
                          onClick={() => handleCompleteSimulation(wd)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#189056] text-white rounded hover:bg-[#1B5738] cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Simulasikan Dana Cair
                        </button>
                      </div>
                    )}

                    {wd.status === 'Berhasil' && wd.processed_at && (
                      <div className="text-[11px] font-mono text-[#189056]">
                        Dicairkan pada {formatDateID(wd.processed_at)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Batalkan Pengajuan Penarikan"
        message={
          cancelTarget
            ? `Apakah Anda yakin ingin membatalkan penarikan ${cancelTarget.withdrawal_code} sebesar ${formatRupiah(cancelTarget.amount)}? Saldo akan langsung kembali ke saldo Anda.`
            : ''
        }
        confirmLabel="Ya, Batalkan"
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
