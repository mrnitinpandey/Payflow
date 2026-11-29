'use client';

import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, CheckCircle2, AlertCircle, Building2, Lock } from 'lucide-react';
import { apiFetch, getAccessToken } from '@/lib/api';

interface CheckoutData {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  description: string;
  merchant: {
    businessName: string;
    merchantCode: string;
    businessEmail: string;
  };
}

export default function CheckoutPage({ params }: { params: Promise<{ reference: string }> }) {
  const resolvedParams = use(params);
  const router = useRouter();
  const [checkout, setCheckout] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<any | null>(null);

  useEffect(() => {
    apiFetch<CheckoutData>(`/checkout/${resolvedParams.reference}`)
      .then(setCheckout)
      .catch((err) => setError(err.message || 'Payment not found'));
  }, [resolvedParams.reference]);

  const handlePay = async () => {
    const token = getAccessToken();
    if (!token) {
      router.push(`/login?redirect=/checkout/${resolvedParams.reference}`);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/checkout/${resolvedParams.reference}/pay`, {
        method: 'POST',
      });
      setSuccess(res);
    } catch (err: any) {
      setError(err.message || 'Payment failed');
    } finally {
      setLoading(false);
    }
  };

  if (error && !checkout) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">Checkout Error</h1>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  if (!checkout) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading checkout session...</div>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#101828] text-white">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            </div>
            <span className="font-bold tracking-tight text-[#101828]">PayFlow Checkout</span>
          </div>
          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
            <Lock className="h-3.5 w-3.5" /> 256-bit Encrypted
          </span>
        </div>

        {success ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h2 className="mt-4 text-xl font-bold text-slate-900">Payment Successful!</h2>
            <p className="mt-1 text-xs text-slate-500">Transaction Ref: {success.transactionReference}</p>
            <div className="mt-6 rounded-xl bg-slate-50 p-4 text-left">
              <p className="text-xs text-slate-500">Amount Paid:</p>
              <p className="text-2xl font-bold text-slate-900">₹{success.amount.toFixed(2)}</p>
            </div>
            <button
              onClick={() => router.push('/dashboard')}
              className="mt-6 w-full rounded-xl bg-[#101828] py-3 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Return to Wallet Dashboard
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Merchant</p>
              <div className="mt-1 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-slate-600" />
                <span className="font-bold text-slate-900">{checkout.merchant.businessName}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Order Description</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{checkout.description || 'Order Payment'}</p>
              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-sm font-medium text-slate-600">Total Due</span>
                <span className="text-2xl font-extrabold text-[#101828]">₹{checkout.amount.toFixed(2)}</span>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              onClick={handlePay}
              disabled={loading}
              className="w-full rounded-xl bg-[#2563EB] py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Processing Payment...' : `Pay ₹${checkout.amount.toFixed(2)} with PayFlow`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
