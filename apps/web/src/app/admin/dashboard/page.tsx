'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldAlert,
  LogOut,
  Users,
  Building,
  TrendingUp,
  FileCheck2,
  RefreshCw,
  Search,
  CheckCircle,
  XCircle,
  Download,
  AlertTriangle,
  History,
  Activity,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { apiFetch, AuthUser, clearTokens } from '@/lib/api';

interface AdminOverview {
  totalUsers: number;
  totalMerchants: number;
  totalVolume: number;
  successfulPayments: number;
  failedPayments: number;
  pendingPayments: number;
  totalRefundsVolume: number;
  fraudAlerts: number;
  recentUsers: any[];
}

interface UserItem {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  walletBalance: number;
  merchantCode?: string;
  createdAt: string;
}

interface LedgerEntryItem {
  id: string;
  reference: string;
  entryType: 'DEBIT' | 'CREDIT';
  amount: number;
  description: string;
  createdAt: string;
  ledgerAccount: { name: string; code: string };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'merchants' | 'ledger' | 'audit'>('overview');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [usersList, setUsersList] = useState<UserItem[]>([]);
  const [merchantsList, setMerchantsList] = useState<any[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntryItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLedgerBalanced, setIsLedgerBalanced] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchAdminData = useCallback(async () => {
    try {
      const [oData, uData, mData, lData, aData] = await Promise.all([
        apiFetch<AdminOverview>('/admin/overview'),
        apiFetch<{ users: UserItem[] }>('/admin/users?limit=25'),
        apiFetch<any[]>('/admin/merchants'),
        apiFetch<{ entries: LedgerEntryItem[]; isBalanced: boolean }>('/admin/ledger?limit=30'),
        apiFetch<any[]>('/admin/audit-logs'),
      ]);
      setOverview(oData);
      setUsersList(uData.users);
      setMerchantsList(mData);
      setLedgerEntries(lData.entries);
      setIsLedgerBalanced(lData.isBalanced);
      setAuditLogs(aData);
    } catch (err: any) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    apiFetch<AuthUser>('/auth/me')
      .then((u) => {
        if (u.role !== 'ADMIN') router.push('/login');
        else {
          setUser(u);
          fetchAdminData();
        }
      })
      .catch(() => {
        clearTokens();
        router.push('/login');
      });
  }, [router, fetchAdminData]);

  const showNotification = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleUpdateUserStatus = async (userId: string, status: 'ACTIVE' | 'SUSPENDED') => {
    setLoading(true);
    try {
      await apiFetch(`/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showNotification(`User account status updated to ${status}`);
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMerchant = async (merchantId: string, status: 'ACTIVE' | 'SUSPENDED') => {
    setLoading(true);
    try {
      await apiFetch(`/admin/merchants/${merchantId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showNotification(`Merchant verification updated to ${status}`);
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleReconcile = async () => {
    setLoading(true);
    try {
      const res: any = await apiFetch('/admin/reconcile', { method: 'POST' });
      showNotification(`Reconciliation Completed: ${res.status}. Debits: ₹${res.debitSum}, Credits: ₹${res.creditSum}`);
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Reconciliation failed');
    } finally {
      setLoading(false);
    }
  };

  const exportLedgerCSV = () => {
    if (ledgerEntries.length === 0) return alert('No ledger records to export');
    const headers = ['Entry ID,Account Name,Account Code,Type,Amount,Reference,Created At,Description'];
    const rows = ledgerEntries.map((e) =>
      `"${e.id}","${e.ledgerAccount.name}","${e.ledgerAccount.code}","${e.entryType}","${e.amount}","${e.reference}","${new Date(e.createdAt).toLocaleString()}","${e.description || ''}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PayFlow_System_Ledger_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('Exported ledger CSV successfully');
  };

  const handleLogout = () => {
    clearTokens();
    router.push('/login');
  };

  if (!user || !overview) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading System Administration...</div>;
  }

  const filteredUsers = usersList.filter((u) =>
    u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.fullName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#101828] text-white">
              <ShieldAlert className="h-5 w-5 text-indigo-500" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-[#101828]">PayFlow</span>
              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">Platform Admin</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-[#101828]">{user.fullName}</p>
              <p className="text-xs text-[#64748B]">Super Administrator</p>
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
        {successMessage && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Dashboard Navigation Tabs */}
        <div className="mb-8 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: 'overview', label: 'Platform Overview' },
            { id: 'users', label: 'User Directory' },
            { id: 'merchants', label: 'Merchants' },
            { id: 'ledger', label: 'System Ledger' },
            { id: 'audit', label: 'Audit Logs' },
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
                  <span className="text-xs font-semibold text-slate-500 uppercase">Total Users</span>
                  <Users className="h-5 w-5 text-blue-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">{overview.totalUsers}</p>
                <p className="mt-1 text-xs text-slate-400">Registered platform accounts</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Active Merchants</span>
                  <Building className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">{overview.totalMerchants}</p>
                <p className="mt-1 text-xs text-slate-400">Verified business stores</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Total Volume</span>
                  <TrendingUp className="h-5 w-5 text-indigo-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">₹{overview.totalVolume.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 text-xs text-slate-400">Total processed transactions</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">Ledger Health</span>
                  <FileCheck2 className={`h-5 w-5 ${isLedgerBalanced ? 'text-emerald-600' : 'text-rose-600'}`} />
                </div>
                <p className="mt-3 text-2xl font-bold text-[#101828]">{isLedgerBalanced ? 'Balanced' : 'Mismatch'}</p>
                <p className="mt-1 text-xs text-slate-400">Debit-Credit equality check</p>
              </div>
            </div>

            {/* Quick Administrative Controls */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#101828]">Double-Entry Ledger Reconciliation</h2>
                  <p className="mt-1 text-xs text-slate-500">Run an automated reconciliation check verifying that total ledger debits equal credits.</p>
                </div>
                <button
                  onClick={handleReconcile}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#101828] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Run Reconciliation
                </button>
              </div>
            </div>

            {/* Recent Registrations */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#101828]">Latest Platform Registrations</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {overview.recentUsers.map((u) => (
                  <div key={u.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-400">{u.email} • {u.role}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {u.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Users */}
        {activeTab === 'users' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="relative mb-6 max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user by email or name..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="pb-3">Name</th>
                    <th className="pb-3">Email</th>
                    <th className="pb-3">Role</th>
                    <th className="pb-3">Wallet Balance</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">Registered</th>
                    <th className="pb-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 font-semibold text-slate-900">{u.fullName}</td>
                      <td className="py-3 text-xs text-slate-600">{u.email}</td>
                      <td className="py-3 text-xs font-bold text-slate-700">{u.role}</td>
                      <td className="py-3 text-sm font-bold text-slate-900">₹{u.walletBalance.toFixed(2)}</td>
                      <td className="py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-slate-400">{new Date(u.createdAt).toLocaleDateString()}</td>
                      <td className="py-3">
                        {u.status === 'ACTIVE' ? (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, 'SUSPENDED')}
                            className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            onClick={() => handleUpdateUserStatus(u.id, 'ACTIVE')}
                            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-100"
                          >
                            Activate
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

        {/* Tab 3: Merchants */}
        {activeTab === 'merchants' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Merchant Verification Directory</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="pb-3">Business Name</th>
                    <th className="pb-3">Merchant Code</th>
                    <th className="pb-3">Owner Email</th>
                    <th className="pb-3">Verification Status</th>
                    <th className="pb-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {merchantsList.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-3 font-semibold text-slate-900">{m.businessName}</td>
                      <td className="py-3 font-mono text-xs text-slate-600">{m.merchantCode}</td>
                      <td className="py-3 text-xs text-slate-600">{m.user?.email || m.businessEmail}</td>
                      <td className="py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${m.verificationStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {m.verificationStatus}
                        </span>
                      </td>
                      <td className="py-3">
                        {m.verificationStatus !== 'ACTIVE' ? (
                          <button
                            onClick={() => handleVerifyMerchant(m.id, 'ACTIVE')}
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                        ) : (
                          <button
                            onClick={() => handleVerifyMerchant(m.id, 'SUSPENDED')}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-slate-50"
                          >
                            Suspend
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

        {/* Tab 4: Ledger */}
        {activeTab === 'ledger' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-base font-bold text-[#101828]">Immutable Double-Entry Ledger Entries</h2>
                <p className="text-xs text-slate-400">Total integrity verification: {isLedgerBalanced ? '✓ All balanced' : '⚠ Mismatch detected'}</p>
              </div>
              <button
                onClick={exportLedgerCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> Export Ledger CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="pb-3">Timestamp</th>
                    <th className="pb-3">Account Code</th>
                    <th className="pb-3">Account Name</th>
                    <th className="pb-3">Type</th>
                    <th className="pb-3">Amount</th>
                    <th className="pb-3">Reference</th>
                    <th className="pb-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="py-3 text-xs text-slate-400">{new Date(e.createdAt).toLocaleTimeString()}</td>
                      <td className="py-3 font-mono text-xs font-semibold text-slate-700">{e.ledgerAccount.code}</td>
                      <td className="py-3 text-xs text-slate-900">{e.ledgerAccount.name}</td>
                      <td className="py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${e.entryType === 'DEBIT' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                          {e.entryType}
                        </span>
                      </td>
                      <td className="py-3 text-sm font-bold text-slate-900">₹{e.amount.toFixed(2)}</td>
                      <td className="py-3 font-mono text-xs text-slate-500">{e.reference}</td>
                      <td className="py-3 text-xs text-slate-600">{e.description || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 5: Audit Logs */}
        {activeTab === 'audit' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#101828] mb-4">Immutable Audit Trail</h2>
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded">
                      {log.action}
                    </span>
                    <span className="ml-2 text-sm text-slate-900">
                      on <strong>{log.resource}</strong> {log.resourceId ? `(${log.resourceId})` : ''}
                    </span>
                    <p className="mt-1 text-xs text-slate-400">Actor: {log.actor?.fullName || 'System'}</p>
                  </div>
                  <span className="text-xs text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
