'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  LogOut,
  Building2,
  DollarSign,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Key,
  Webhook,
  Plus,
  Trash2,
  Download,
  Search,
  ExternalLink,
  AlertCircle,
  Copy,
} from 'lucide-react';
import { apiFetch, AuthUser, clearTokens } from '@/lib/api';

interface MerchantOverview {
  merchant: {
    id: string;
    businessName: string;
    merchantCode: string;
    verificationStatus: string;
  };
  walletBalance: number;
  totalVolume: number;
  successful: number;
  failed: number;
  pending: number;
  totalRefunds: number;
  successRate: number;
  recent: any[];
}

interface PaymentItem {
  id: string;
  reference: string;
  amount: number;
  refunded: number;
  currency: string;
  status: string;
  description: string;
  createdAt: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  createdAt: string;
}

interface WebhookItem {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
}

export default function MerchantDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'payments' | 'refunds' | 'apikeys' | 'webhooks'>('overview');

  const [overview, setOverview] = useState<MerchantOverview | null>(null);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);

  // Action forms
  const [newPaymentAmount, setNewPaymentAmount] = useState('');
  const [newPaymentDesc, setNewPaymentDesc] = useState('');
  const [createdCheckoutUrl, setCreatedCheckoutUrl] = useState<string | null>(null);

  const [newKeyName, setNewKeyName] = useState('');
  const [generatedRawKey, setGeneratedRawKey] = useState<string | null>(null);

  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [generatedWebhookSecret, setGeneratedWebhookSecret] = useState<string | null>(null);

  const [refundPaymentId, setRefundPaymentId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchMerchantData = useCallback(async () => {
    try {
      const [oData, pData, kData, wData] = await Promise.all([
        apiFetch<MerchantOverview>('/merchant/overview'),
        apiFetch<{ payments: PaymentItem[] }>('/merchant/payments?limit=25'),
        apiFetch<ApiKeyItem[]>('/merchant/apikeys'),
        apiFetch<WebhookItem[]>('/merchant/webhooks'),
      ]);
      setOverview(oData);
      setPayments(pData.payments);
      setApiKeys(kData);
      setWebhooks(wData);
    } catch (err: any) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    apiFetch<AuthUser>('/auth/me')
      .then((u) => {
        if (u.role !== 'MERCHANT') router.push('/login');
        else {
          setUser(u);
          fetchMerchantData();
        }
      })
      .catch(() => {
        clearTokens();
        router.push('/login');
      });
  }, [router, fetchMerchantData]);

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

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(newPaymentAmount);
    if (isNaN(amt) || amt <= 0) return showNotification('Please enter a valid order amount', true);
    setLoading(true);
    try {
      const res: any = await apiFetch('/merchant/payments/create', {
        method: 'POST',
        body: JSON.stringify({ amount: amt, description: newPaymentDesc.trim() }),
      });
      setNewPaymentAmount('');
      setNewPaymentDesc('');
      setCreatedCheckoutUrl(res.checkoutUrl);
      showNotification(`Created payment ${res.reference}`);
      fetchMerchantData();
    } catch (err: any) {
      showNotification(err.message || 'Creation failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundPaymentId) return showNotification('Select payment ID', true);
    setLoading(true);
    try {
      await apiFetch('/merchant/refunds', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: refundPaymentId,
          amount: refundAmount ? parseFloat(refundAmount) : undefined,
          reason: refundReason.trim(),
        }),
      });
      setRefundPaymentId('');
      setRefundAmount('');
      setRefundReason('');
      showNotification('Refund executed and posted successfully!');
      fetchMerchantData();
    } catch (err: any) {
      showNotification(err.message || 'Refund failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res: any = await apiFetch('/merchant/apikeys', {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim() || 'Development Secret Key' }),
      });
      setNewKeyName('');
      setGeneratedRawKey(res.rawKey);
      showNotification('API key generated! Make sure to copy it now.');
      fetchMerchantData();
    } catch (err: any) {
      showNotification(err.message || 'Key creation failed', true);
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeApiKey = async (id: string) => {
    try {
      await apiFetch(`/merchant/apikeys/${id}`, { method: 'DELETE' });
      showNotification('API key revoked.');
      fetchMerchantData();
    } catch (err: any) {
      showNotification(err.message || 'Revocation failed', true);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWebhookUrl.trim()) return showNotification('Enter valid webhook URL', true);
    setLoading(true);
    try {
      const res: any = await apiFetch('/merchant/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url: newWebhookUrl.trim() }),
      });
      setNewWebhookUrl('');
      setGeneratedWebhookSecret(res.rawSecret);
      showNotification('Webhook endpoint added!');
      fetchMerchantData();
    } catch (err: any) {
      showNotification(err.message || 'Webhook creation failed', true);
    } finally {
      setLoading(false);
    }
  };

  const exportPaymentsCSV = () => {
    if (payments.length === 0) return showNotification('No payments to export', true);
    const headers = ['Reference,Status,Amount,Refunded,Currency,Created At,Description'];
    const rows = payments.map((p) =>
      `"${p.reference}","${p.status}","${p.amount}","${p.refunded}","${p.currency}","${new Date(p.createdAt).toLocaleString()}","${p.description || ''}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PayFlow_Merchant_Payments_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('Exported payments CSV successfully');
  };

  const handleLogout = () => {
    clearTokens();
    router.push('/login');
  };

  if (!user || !overview) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading Merchant Portal...</div>;
  }

  const filteredPayments = payments.filter((p) =>
    p.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#101828] text-white">
              <Building2 className="h-5 w-5 text-emerald-500" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-[#101828]">PayFlow</span>
              <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Merchant Portal</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[#101828]">{overview.merchant.businessName}</p>
              <p className="text-xs text-[#64748B]">Code: {overview.merchant.merchantCode}</p>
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

      {/* Main Container */}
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
            { id: 'payments', label: 'Orders & Payments' },
            { id: 'refunds', label: 'Refunds' },
            { id: 'apikeys', label: 'API Keys' },
            { id: 'webhooks', label: 'Webhooks' },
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
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Gross Volume</span>
                  <DollarSign className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">₹{overview.totalVolume.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-400">Total settled sales</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Successful</span>
                  <CheckCircle2 className="h-5 w-5 text-blue-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">{overview.successful}</p>
                <p className="mt-1 text-xs text-slate-400">{overview.successRate}% completion rate</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Pending Orders</span>
                  <Clock className="h-5 w-5 text-amber-500" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">{overview.pending}</p>
                <p className="mt-1 text-xs text-slate-400">Awaiting customer payment</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Merchant Balance</span>
                  <Building2 className="h-5 w-5 text-purple-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">₹{overview.walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-400">Available payout balance</p>
              </div>
            </div>

            {/* Quick Create Payment */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Create New Payment Checkout Link</h2>
              <form onSubmit={handleCreatePayment} className="mt-4 grid gap-4 sm:grid-cols-3 items-end">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Amount (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={newPaymentAmount}
                    onChange={(e) => setNewPaymentAmount(e.target.value)}
                    placeholder="e.g. 2499"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Order Description</label>
                  <input
                    type="text"
                    value={newPaymentDesc}
                    onChange={(e) => setNewPaymentDesc(e.target.value)}
                    placeholder="Invoice #1092 / Shoes"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-[#101828] py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Generate Checkout Link
                </button>
              </form>

              {createdCheckoutUrl && (
                <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 flex items-center justify-between">
                  <span>Checkout URL: <strong>{createdCheckoutUrl}</strong></span>
                  <a
                    href={createdCheckoutUrl}
                    target="_blank"
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                  >
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Recent Payments */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-[#101828]">Recent Payments</h2>
                <button onClick={() => setActiveTab('payments')} className="text-xs font-semibold text-blue-600 hover:underline">
                  View All Orders
                </button>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {overview.recent.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{p.description || 'Order'}</p>
                      <p className="text-xs text-slate-400">{p.reference} • {new Date(p.createdAt).toLocaleDateString()}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900">₹{p.amount.toFixed(2)}</p>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${p.status === 'CAPTURED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Payments */}
        {activeTab === 'payments' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search payments by reference..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                onClick={exportPaymentsCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> Export CSV
              </button>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="pb-3">Reference</th>
                    <th className="pb-3">Order Description</th>
                    <th className="pb-3">Gross Amount</th>
                    <th className="pb-3">Refunded</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">Created</th>
                    <th className="pb-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 font-mono text-xs font-medium text-slate-900">{p.reference}</td>
                      <td className="py-3 text-xs text-slate-600">{p.description || '-'}</td>
                      <td className="py-3 text-sm font-bold text-slate-900">₹{p.amount.toFixed(2)}</td>
                      <td className="py-3 text-sm font-semibold text-rose-600">₹{p.refunded.toFixed(2)}</td>
                      <td className="py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${p.status === 'CAPTURED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-slate-400">{new Date(p.createdAt).toLocaleDateString()}</td>
                      <td className="py-3">
                        {p.status === 'CAPTURED' && p.refunded < p.amount && (
                          <button
                            onClick={() => {
                              setRefundPaymentId(p.id);
                              setActiveTab('refunds');
                            }}
                            className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Refunds */}
        {activeTab === 'refunds' && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-[#101828]">Issue Customer Refund</h2>
            <p className="mt-1 text-xs text-slate-500">Atomic ledger rollback with partial or full refund capability.</p>
            <form onSubmit={handleCreateRefund} className="mt-6 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700">Select Eligible Payment</label>
                <select
                  value={refundPaymentId}
                  onChange={(e) => setRefundPaymentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                >
                  <option value="">-- Choose Payment --</option>
                  {payments
                    .filter((p) => p.status === 'CAPTURED' && p.refunded < p.amount)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.reference} (₹{(p.amount - p.refunded).toFixed(2)} refundable)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Refund Amount (INR, Leave blank for full)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Full refundable amount"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Customer return, duplicate charge, etc."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {loading ? 'Processing...' : 'Process Refund'}
              </button>
            </form>
          </div>
        )}

        {/* Tab 4: API Keys */}
        {activeTab === 'apikeys' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Create Sandbox API Secret Key</h2>
              <p className="mt-1 text-xs text-slate-500">API credentials are stored hashed using SHA-256.</p>
              <form onSubmit={handleCreateApiKey} className="mt-4 flex gap-3">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key name e.g. Production Backend"
                  className="flex-1 rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-[#101828] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Create Key
                </button>
              </form>

              {generatedRawKey && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-bold text-emerald-800">Your New Secret Key (Copy it now, it won't be displayed again):</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-emerald-950 bg-white p-2 rounded border border-emerald-200 select-all">
                    {generatedRawKey}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Active API Keys</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {apiKeys.map((k) => (
                  <div key={k.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{k.name}</p>
                      <p className="font-mono text-xs text-slate-400">Prefix: {k.keyPrefix}••••••••••••</p>
                    </div>
                    <button
                      onClick={() => handleRevokeApiKey(k.id)}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {apiKeys.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No active API keys found.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Webhooks */}
        {activeTab === 'webhooks' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Add Webhook Endpoint</h2>
              <form onSubmit={handleCreateWebhook} className="mt-4 flex gap-3">
                <input
                  type="url"
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  placeholder="https://yourdomain.com/api/payflow-webhook"
                  className="flex-1 rounded-xl border border-slate-300 p-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-[#101828] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Register Webhook
                </button>
              </form>

              {generatedWebhookSecret && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-bold text-emerald-800">Webhook Signing Secret:</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-emerald-950 bg-white p-2 rounded border border-emerald-200 select-all">
                    {generatedWebhookSecret}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Registered Endpoints</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {webhooks.map((w) => (
                  <div key={w.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-900">{w.url}</p>
                      <p className="text-xs text-slate-400">Events: {w.events.join(', ')}</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">Active</span>
                  </div>
                ))}
                {webhooks.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No webhooks registered yet.</p>}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
