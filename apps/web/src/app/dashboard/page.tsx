'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  LogOut,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  PlusCircle,
  Download,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  QrCode,
  FileText,
  UserCheck,
} from 'lucide-react';
import { apiFetch, AuthUser, clearTokens } from '@/lib/api';

interface WalletData {
  currency: string;
  available: number;
  availableMinor: string;
  pending: number;
}

interface AnalyticsData {
  balance: number;
  totalSent: number;
  totalReceived: number;
  currency: string;
}

interface TransactionItem {
  id: string;
  reference: string;
  type: string;
  status: string;
  amount: number;
  description: string;
  createdAt: string;
  isDebit: boolean;
  senderWallet?: { user?: { fullName: string; email: string } };
  receiverWallet?: { user?: { fullName: string; email: string } };
}

interface PaymentRequestItem {
  id: string;
  reference: string;
  amount: number;
  description: string;
  status: string;
  createdAt: string;
  requester?: { fullName: string; email: string };
  payerEmail?: string;
}

export default function CustomerDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'wallet' | 'send' | 'requests' | 'history'>('overview');

  // Data states
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [requests, setRequests] = useState<{ sent: PaymentRequestItem[]; incoming: PaymentRequestItem[] }>({ sent: [], incoming: [] });

  // Form & Action states
  const [depositAmount, setDepositAmount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [transferRecipient, setTransferRecipient] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDesc, setTransferDesc] = useState('');
  const [requestPayer, setRequestPayer] = useState('');
  const [requestAmount, setRequestAmount] = useState('');
  const [requestDesc, setRequestDesc] = useState('');

  // UI status states
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');

  const fetchDashboardData = useCallback(async () => {
    try {
      const [wData, aData, tData, rData] = await Promise.all([
        apiFetch<WalletData>('/wallet'),
        apiFetch<AnalyticsData>('/wallet/analytics'),
        apiFetch<{ transactions: TransactionItem[] }>('/wallet/transactions?limit=20'),
        apiFetch<{ sent: PaymentRequestItem[]; incoming: PaymentRequestItem[] }>('/wallet/requests'),
      ]);
      setWallet(wData);
      setAnalytics(aData);
      setTransactions(tData.transactions);
      setRequests(rData);
    } catch (err: any) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    apiFetch<AuthUser>('/auth/me')
      .then((u) => {
        if (u.role !== 'CUSTOMER') router.push('/login');
        else {
          setUser(u);
          fetchDashboardData();
        }
      })
      .catch(() => {
        clearTokens();
        router.push('/login');
      });
  }, [router, fetchDashboardData]);

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMessage(msg);
      setSuccessMessage(null);
    } else {
      setSuccessMessage(msg);
      setErrorMessage(null);
    }
    setTimeout(() => {
      setSuccessMessage(null);
      setErrorMessage(null);
    }, 4500);
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(depositAmount);
    if (isNaN(amt) || amt <= 0) return showNotification('Please enter a valid amount', true);
    setLoading(true);
    try {
      await apiFetch('/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount: amt, description: 'User instant deposit' }),
      });
      setDepositAmount('');
      showNotification(`Successfully deposited ₹${amt.toFixed(2)} to your wallet`);
      fetchDashboardData();
    } catch (err: any) {
      showNotification(err.message || 'Deposit failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(withdrawAmount);
    if (isNaN(amt) || amt <= 0) return showNotification('Please enter a valid amount', true);
    setLoading(true);
    try {
      await apiFetch('/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({ amount: amt, description: 'Payout to bank account' }),
      });
      setWithdrawAmount('');
      showNotification(`Successfully withdrew ₹${amt.toFixed(2)} from your wallet`);
      fetchDashboardData();
    } catch (err: any) {
      showNotification(err.message || 'Withdrawal failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(transferAmount);
    if (!transferRecipient.trim() || isNaN(amt) || amt <= 0) {
      return showNotification('Recipient and a valid amount are required', true);
    }
    setLoading(true);
    try {
      await apiFetch('/wallet/transfer', {
        method: 'POST',
        body: JSON.stringify({
          recipient: transferRecipient.trim(),
          amount: amt,
          description: transferDesc.trim() || 'Direct wallet transfer',
        }),
      });
      setTransferRecipient('');
      setTransferAmount('');
      setTransferDesc('');
      showNotification(`Successfully transferred ₹${amt.toFixed(2)}!`);
      fetchDashboardData();
    } catch (err: any) {
      showNotification(err.message || 'Transfer failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(requestAmount);
    if (isNaN(amt) || amt <= 0) return showNotification('Please enter a valid amount', true);
    setLoading(true);
    try {
      await apiFetch('/wallet/requests', {
        method: 'POST',
        body: JSON.stringify({
          payerEmail: requestPayer.trim() || undefined,
          amount: amt,
          description: requestDesc.trim() || 'Payment request',
        }),
      });
      setRequestPayer('');
      setRequestAmount('');
      setRequestDesc('');
      showNotification(`Payment request for ₹${amt.toFixed(2)} generated!`);
      fetchDashboardData();
    } catch (err: any) {
      showNotification(err.message || 'Failed to create payment request', true);
    } finally {
      setLoading(false);
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'ACCEPT' | 'REJECT') => {
    setLoading(true);
    try {
      await apiFetch(`/wallet/requests/${requestId}/respond`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      showNotification(action === 'ACCEPT' ? 'Payment settled!' : 'Request rejected.');
      fetchDashboardData();
    } catch (err: any) {
      showNotification(err.message || 'Operation failed', true);
    } finally {
      setLoading(false);
    }
  };

  const exportCSV = () => {
    if (transactions.length === 0) return showNotification('No transactions to export', true);
    const headers = ['Reference,Type,Status,Amount,Direction,Date,Description'];
    const rows = transactions.map((t) =>
      `"${t.reference}","${t.type}","${t.status}","${t.amount}","${t.isDebit ? 'DEBIT' : 'CREDIT'}","${new Date(t.createdAt).toLocaleString()}","${t.description || ''}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PayFlow_Transactions_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('Exported transactions CSV successfully');
  };

  const handleLogout = () => {
    clearTokens();
    router.push('/login');
  };

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading PayFlow wallet...</div>;
  }

  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch =
      t.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesFilter = filterType === 'ALL' || t.type === filterType;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#101828] text-white">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-[#101828]">PayFlow</span>
              <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-[#2563EB]">Customer</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[#101828]">{user.fullName}</p>
              <p className="text-xs text-[#64748B]">{user.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Alerts */}
        {successMessage && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Dashboard Navigation Tabs */}
        <div className="mb-8 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'wallet', label: 'Wallet & Funds' },
            { id: 'send', label: 'Send Money' },
            { id: 'requests', label: 'Payment Requests' },
            { id: 'history', label: 'Transactions' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'bg-[#101828] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#64748B]">Available Balance</span>
                  <Wallet className="h-5 w-5 text-[#2563EB]" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[#101828]">₹{(wallet?.available || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-500">INR Wallet Balance</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#64748B]">Total Money Sent</span>
                  <ArrowUpRight className="h-5 w-5 text-rose-600" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[#101828]">₹{(analytics?.totalSent || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-500">Transfers & Purchases</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#64748B]">Total Received</span>
                  <ArrowDownLeft className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="mt-4 text-3xl font-bold text-[#101828]">₹{(analytics?.totalReceived || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-500">Deposits & Inbound Transfers</p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Quick Actions</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <button
                  onClick={() => setActiveTab('send')}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-50 p-4 font-semibold text-[#2563EB] hover:bg-blue-100"
                >
                  <Send className="h-4 w-4" /> Send Money
                </button>
                <button
                  onClick={() => setActiveTab('wallet')}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <PlusCircle className="h-4 w-4" /> Add Funds
                </button>
                <button
                  onClick={() => setActiveTab('requests')}
                  className="flex items-center justify-center gap-2 rounded-xl bg-purple-50 p-4 font-semibold text-purple-700 hover:bg-purple-100"
                >
                  <QrCode className="h-4 w-4" /> Request Money
                </button>
                <button
                  onClick={exportCSV}
                  className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 p-4 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-4 w-4" /> Export CSV
                </button>
              </div>
            </div>

            {/* Recent Transactions List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-[#101828]">Recent Activity</h2>
                <button onClick={() => setActiveTab('history')} className="text-xs font-semibold text-[#2563EB] hover:underline">
                  View All
                </button>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {transactions.slice(0, 5).map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${t.isDebit ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
                        {t.isDebit ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#101828]">{t.description || t.type}</p>
                        <p className="text-xs text-slate-400">{new Date(t.createdAt).toLocaleDateString()} • Ref: {t.reference}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-bold ${t.isDebit ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {t.isDebit ? '-' : '+'}₹{t.amount.toFixed(2)}
                      </p>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{t.status}</span>
                    </div>
                  </div>
                ))}
                {transactions.length === 0 && <p className="py-6 text-center text-sm text-slate-400">No transactions recorded yet.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Wallet & Funds */}
        {activeTab === 'wallet' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Add Simulated Funds (Deposit)</h2>
              <p className="mt-1 text-xs text-slate-500">Deposit simulated funds directly into your double-entry wallet.</p>
              <form onSubmit={handleDeposit} className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#101828] py-2.5 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Deposit Funds'}
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Withdraw Simulated Funds</h2>
              <p className="mt-1 text-xs text-slate-500">Available balance: ₹{(wallet?.available || 0).toFixed(2)}</p>
              <form onSubmit={handleWithdraw} className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={wallet?.available || 0}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="e.g. 1000"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Withdraw to Bank'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Tab 3: Send Money */}
        {activeTab === 'send' && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#101828]">Direct Peer-to-Peer Transfer</h2>
            <p className="mt-1 text-xs text-slate-500">Atomic ledger transfer to another registered PayFlow user.</p>
            <form onSubmit={handleTransfer} className="mt-6 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700">Recipient Email or ID</label>
                <input
                  type="text"
                  value={transferRecipient}
                  onChange={(e) => setTransferRecipient(e.target.value)}
                  placeholder="merchant@payflow.dev or user-id"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Amount (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={wallet?.available || 0}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
                <p className="mt-1 text-[11px] text-slate-400">Available: ₹{(wallet?.available || 0).toFixed(2)}</p>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Note / Description (Optional)</label>
                <input
                  type="text"
                  value={transferDesc}
                  onChange={(e) => setTransferDesc(e.target.value)}
                  placeholder="Dinner share, invoice #104, etc."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#2563EB] py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Executing Transfer...' : 'Confirm & Send Money'}
              </button>
            </form>
          </div>
        )}

        {/* Tab 4: Payment Requests */}
        {activeTab === 'requests' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Create Payment Request</h2>
              <form onSubmit={handleCreateRequest} className="mt-4 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Payer Email (Optional)</label>
                  <input
                    type="email"
                    value={requestPayer}
                    onChange={(e) => setRequestPayer(e.target.value)}
                    placeholder="friend@payflow.dev"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Requested Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={requestAmount}
                    onChange={(e) => setRequestAmount(e.target.value)}
                    placeholder="e.g. 1500"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Reason</label>
                  <input
                    type="text"
                    value={requestDesc}
                    onChange={(e) => setRequestDesc(e.target.value)}
                    placeholder="Project milestone, split bill, etc."
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#101828] py-2.5 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                >
                  Generate Request
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Incoming Requests</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {requests.incoming.map((req) => (
                  <div key={req.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{req.requester?.fullName || 'User'}</p>
                      <p className="text-xs text-slate-500">₹{req.amount.toFixed(2)} • {req.description}</p>
                    </div>
                    {req.status === 'PENDING' ? (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleRespondRequest(req.id, 'ACCEPT')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Pay
                        </button>
                        <button
                          onClick={() => handleRespondRequest(req.id, 'REJECT')}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{req.status}</span>
                    )}
                  </div>
                ))}
                {requests.incoming.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No incoming payment requests.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: History */}
        {activeTab === 'history' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reference or description..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="rounded-xl border border-slate-300 p-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="ALL">All Types</option>
                  <option value="DEPOSIT">Deposits</option>
                  <option value="WITHDRAWAL">Withdrawals</option>
                  <option value="TRANSFER">Transfers</option>
                  <option value="MERCHANT_PAYMENT">Merchant Payments</option>
                </select>
                <button
                  onClick={exportCSV}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" /> Export
                </button>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="pb-3">Reference</th>
                    <th className="pb-3">Type</th>
                    <th className="pb-3">Description</th>
                    <th className="pb-3">Amount</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-3 font-mono text-xs font-medium text-slate-900">{t.reference}</td>
                      <td className="py-3 text-xs font-semibold">{t.type}</td>
                      <td className="py-3 text-xs text-slate-600">{t.description || '-'}</td>
                      <td className={`py-3 text-sm font-bold ${t.isDebit ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {t.isDebit ? '-' : '+'}₹{t.amount.toFixed(2)}
                      </td>
                      <td className="py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-slate-400">{new Date(t.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-400">
                        No transactions found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
