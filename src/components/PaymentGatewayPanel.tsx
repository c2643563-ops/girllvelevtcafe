'use client';

import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Copy,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { Order, PaymentMethod } from '@/lib/types';
import { formatPKR } from '@/lib/format';

interface PaymentGatewayPanelProps {
  order: Order;
  onPaymentComplete: (updatedOrder: Order) => void;
}

interface GatewayConfig {
  easypaisa: { mode: string; storeName: string };
  jazzcash: { mode: string; merchantName: string };
  raast: {
    bankName: string;
    accountTitle: string;
    iban: string;
    raastId: string;
  };
}

export function PaymentGatewayPanel({ order, onPaymentComplete }: PaymentGatewayPanelProps) {
  const [method, setMethod] = useState<PaymentMethod>('EASYPAISA');
  const [phone, setPhone] = useState('03001234567');
  const [mpin, setMpin] = useState('1234');
  const [bankTid, setBankTid] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [config, setConfig] = useState<GatewayConfig | null>(null);

  useEffect(() => {
    fetch('/api/payments/gateway-config')
      .then((r) => r.json())
      .then((data) => setConfig(data))
      .catch(() => {});
  }, []);

  const handleCopyIban = () => {
    const iban = config?.raast.iban || 'PK36MEZN0002140104829104';
    navigator.clipboard?.writeText(iban);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        orderId: order.id,
        method,
        source: 'CUSTOMER',
      };

      if (method === 'EASYPAISA' || method === 'JAZZCASH') {
        if (!/^03\d{9}$/.test(phone.replace(/[-\s]/g, ''))) {
          setError('Please enter a valid 11-digit Pakistani mobile number (e.g. 03001234567)');
          setLoading(false);
          return;
        }
        payload.accountOrPhone = phone.replace(/[-\s]/g, '');
      }

      if (method === 'BANK_TRANSFER') {
        if (!bankTid.trim()) {
          setError('Please enter your Bank / Raast Transaction Reference (TID) after transferring.');
          setLoading(false);
          return;
        }
        payload.referenceId = bankTid.trim();
        payload.accountOrPhone = config?.raast.bankName || 'Raast Bank Transfer';
      }

      const res = await fetch('/api/payments/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Payment failed');
        setLoading(false);
        return;
      }

      onPaymentComplete(data.order);
    } catch {
      setError('Network error while connecting to payment gateway.');
    } finally {
      setLoading(false);
    }
  };

  const paidSoFar =
    typeof order.paidAmount === 'number'
      ? order.paidAmount
      : order.paymentStatus === 'PAID'
      ? order.total
      : 0;
  const remainingDue = Math.max(0, order.total - paidSoFar);

  if (order.status === 'CANCELLED') {
    return (
      <div className="rounded-2xl border-2 border-rose-500/40 bg-rose-50 p-6 text-center shadow-sm dark:bg-rose-950/40 dark:text-rose-100">
        <h3 className="font-serif text-xl font-bold text-rose-900 dark:text-rose-200">
          Order Cancelled
        </h3>
        <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">
          {order.refundedAmount && order.refundedAmount > 0
            ? `Refund Processed: ${formatPKR(order.refundedAmount)}${
                order.cancellationCharge ? ` • Cancellation Charge: ${formatPKR(order.cancellationCharge)}` : ''
              }`
            : 'No payment is due for this cancelled order.'}
        </p>
      </div>
    );
  }

  if (order.paymentStatus === 'PAID' && remainingDue <= 0) {
    return (
      <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50 p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h3 className="font-serif text-2xl font-bold text-emerald-900">
          Payment Completed!
        </h3>
        <p className="mt-1 text-sm text-emerald-800">
          Table {order.tableNumber} • {formatPKR(order.total)} verified &amp; sent to Cashier POS with a green tick.
        </p>
        {order.paymentReference && (
          <p className="mt-2 inline-block rounded-lg bg-white px-3 py-1 font-mono text-xs font-semibold text-emerald-900 border border-emerald-200">
            Transaction Ref: {order.paymentReference}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 shadow-xl dark:border-[#C9A227]/30 dark:bg-[#24160E]">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E9DFD0] pb-4 dark:border-[#C9A227]/20">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5C3620]/10 px-3 py-1 text-xs font-semibold text-[#5C3620] dark:bg-[#5C3620]/40 dark:text-[#E8D28A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Cafe Time Pay • Pakistani Payment Gateway
          </span>
          <h2 className="mt-2 font-serif text-2xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
            Complete Payment for Table {order.tableNumber}
          </h2>
          {paidSoFar > 0 && (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Already Paid: {formatPKR(paidSoFar)} • Charging Remaining Balance Only
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wider text-[#755C4E] dark:text-[#D7C8BD]">
            {paidSoFar > 0 ? 'Remaining Payable' : 'Payable Amount'}
          </p>
          <p className="font-serif text-2xl font-bold text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(remainingDue)}</p>
        </div>
      </div>

      {/* 4 Payment Method Selector Cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setMethod('EASYPAISA')}
          className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition ${
            method === 'EASYPAISA'
              ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-md'
              : 'border-[#E6DAC8] bg-white text-[#3B2314] hover:border-emerald-300'
          }`}
        >
          <Smartphone className="h-6 w-6 text-emerald-600" />
          <span className="text-xs font-bold">Easypaisa</span>
          <span className="text-[10px] text-emerald-700">Instant Wallet</span>
        </button>

        <button
          type="button"
          onClick={() => setMethod('JAZZCASH')}
          className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition ${
            method === 'JAZZCASH'
              ? 'border-rose-700 bg-rose-50 text-rose-950 shadow-md'
              : 'border-[#E6DAC8] bg-white text-[#3B2314] hover:border-rose-300'
          }`}
        >
          <Smartphone className="h-6 w-6 text-rose-700" />
          <span className="text-xs font-bold">JazzCash</span>
          <span className="text-[10px] text-rose-800">Mobile Account</span>
        </button>

        <button
          type="button"
          onClick={() => setMethod('BANK_TRANSFER')}
          className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition ${
            method === 'BANK_TRANSFER'
              ? 'border-[#5C3620] bg-[#5C3620]/10 text-[#3B2314] shadow-md'
              : 'border-[#E6DAC8] bg-white text-[#3B2314] hover:border-[#C9A227]'
          }`}
        >
          <Building2 className="h-6 w-6 text-[#5C3620]" />
          <span className="text-xs font-bold">Bank / Raast</span>
          <span className="text-[10px] text-[#755C4E]">IBAN Instant</span>
        </button>

        <button
          type="button"
          onClick={() => setMethod('CASH')}
          className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition ${
            method === 'CASH'
              ? 'border-[#C9A227] bg-[#FAF6F0] text-[#3B2314] shadow-md'
              : 'border-[#E6DAC8] bg-white text-[#3B2314] hover:border-[#C9A227]'
          }`}
        >
          <Banknote className="h-6 w-6 text-[#A37B12]" />
          <span className="text-xs font-bold">Cash on Counter</span>
          <span className="text-[10px] text-[#755C4E]">Pay Cashier</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {(method === 'EASYPAISA' || method === 'JAZZCASH') && (
          <div className="rounded-2xl border border-[#E6DAC8] bg-[#FAF6F0] p-4 space-y-3 dark:border-[#C9A227]/25 dark:bg-[#1A100A]">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                {method === 'EASYPAISA' ? 'Easypaisa Mobile Account Checkout' : 'JazzCash Mobile Account Checkout'}
              </p>
              <span className="rounded-full bg-[#C9A227]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#785907] dark:text-[#E8D28A]">
                {method === 'EASYPAISA'
                  ? config?.easypaisa.mode || 'SANDBOX'
                  : config?.jazzcash.mode || 'SANDBOX'}{' '}
                READY
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                  Mobile Number (03XXXXXXXXX)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2.5 text-sm font-medium text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                  MPIN / Sandbox OTP
                </label>
                <input
                  type="password"
                  maxLength={6}
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value)}
                  placeholder="1234"
                  className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2.5 text-sm font-medium text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                  required
                />
              </div>
            </div>
            <p className="text-[11px] text-[#755C4E] dark:text-[#D7C8BD]">
              When completed, Cashier POS immediately receives a green payment tick for Table {order.tableNumber}.
            </p>
          </div>
        )}

        {method === 'BANK_TRANSFER' && (
          <div className="rounded-2xl border border-[#E6DAC8] bg-[#FAF6F0] p-4 space-y-3 dark:border-[#C9A227]/25 dark:bg-[#1A100A]">
            <p className="text-sm font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Raast / Bank Transfer Details
            </p>
            <div className="rounded-xl bg-white p-3 border border-[#E2D6C3] space-y-1.5 text-xs dark:border-[#C9A227]/25 dark:bg-[#2B1B12]">
              <div className="flex justify-between">
                <span className="text-[#755C4E] dark:text-[#D7C8BD]">Bank Name:</span>
                <span className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{config?.raast.bankName || 'Meezan Bank'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#755C4E] dark:text-[#D7C8BD]">Account Title:</span>
                <span className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{config?.raast.accountTitle || 'Cafe Time'}</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-[#E2D6C3] dark:border-[#C9A227]/25">
                <div>
                  <span className="text-[#755C4E] dark:text-[#D7C8BD] block">IBAN / Raast:</span>
                  <span className="font-mono font-bold text-[#5C3620] dark:text-[#E8D28A]">
                    {config?.raast.iban || 'PK36MEZN0002140104829104'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyIban}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#5C3620] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3B2314]"
                >
                  <Copy className="h-3 w-3" />
                  {copied ? 'Copied!' : 'Copy IBAN'}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                Enter Transaction Reference / TID
              </label>
              <input
                type="text"
                value={bankTid}
                onChange={(e) => setBankTid(e.target.value)}
                placeholder="e.g. RAAST-883412 or IBFT-9042"
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2.5 text-sm font-medium text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                required
              />
            </div>
          </div>
        )}

        {method === 'CASH' && (
          <div className="rounded-2xl border border-[#C9A227]/40 bg-[#FAF6F0] p-4 space-y-2">
            <p className="text-sm font-bold text-[#3B2314]">
              Cash on Counter (Table {order.tableNumber})
            </p>
            <p className="text-xs text-[#664F42]">
              Click below to alert the Cashier that you are paying{' '}
              <strong>{formatPKR(remainingDue)}</strong> in cash at the counter. As soon as the
              cashier receives your cash, your table turns green on the live POS!
            </p>
            {order.paymentStatus === 'PENDING_VERIFICATION' && (
              <div className="rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900">
                Cash request sent to Cashier Counter! Please pay {formatPKR(remainingDue)} at the desk.
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5C3620] px-5 py-3.5 text-sm font-bold text-[#FFFDF9] shadow-lg hover:bg-[#3B2314] disabled:opacity-60 transition"
        >
          {loading ? (
            <span>Processing Payment...</span>
          ) : method === 'CASH' ? (
            <>
              <Banknote className="h-4 w-4 text-[#E8D28A]" />
              <span>Notify Cashier — Pay Cash on Counter ({formatPKR(remainingDue)})</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4 text-[#E8D28A]" />
              <span>
                Pay {formatPKR(remainingDue)} via{' '}
                {method === 'EASYPAISA'
                  ? 'Easypaisa'
                  : method === 'JAZZCASH'
                  ? 'JazzCash'
                  : 'Bank / Raast'}
              </span>
              <Sparkles className="h-4 w-4 text-[#E8D28A]" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}
