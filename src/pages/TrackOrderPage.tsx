import React, { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, MessageCircle, Package, Search, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppOrderMessage, formatBDT, formatBdPhoneDisplay, getWhatsAppUrl } from '../lib/bdData';
import type { OrderStatus } from '../types/shokh';

const PIPELINE: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
];

export const TrackOrderPage: React.FC = () => {
  const { route, apiFetch, subscribeOrderRealtime, subscribeDbEvents, realtimeConnected } = useStore();
  const initialQuery = new URLSearchParams(route.split('?')[1] || '').get('order') || '';

  const [orderIdInput, setOrderIdInput] = useState(initialQuery || 'SHK-2026-1004');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tracked, setTracked] = useState<any>(null);

  const lookupOrder = useCallback(
    async (num: string, silent = false) => {
      if (!num.trim()) return;
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const res = await apiFetch<{ order: any }>(`/api/orders/track/${encodeURIComponent(num.trim())}`);
        setTracked(res.order);
      } catch (err: unknown) {
        if (!silent) {
          setTracked(null);
          setError(err instanceof Error ? err.message : 'Order not found');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (initialQuery) {
      lookupOrder(initialQuery);
    }
  }, [initialQuery, lookupOrder]);

  useEffect(() => {
    const orderNum = tracked?.orderNumber || null;
    subscribeOrderRealtime(orderNum);
    return () => subscribeOrderRealtime(null);
  }, [tracked?.orderNumber, subscribeOrderRealtime]);

  useEffect(() => {
    return subscribeDbEvents((ev) => {
      if (
        tracked?.orderNumber &&
        ((ev.type === 'order:update' && ev.orderNumber === tracked.orderNumber.toUpperCase()) ||
          (ev.type === 'db:change' && ev.entity === 'orders'))
      ) {
        lookupOrder(tracked.orderNumber, true);
      }
    });
  }, [lookupOrder, subscribeDbEvents, tracked?.orderNumber]);

  const currentIdx = tracked ? PIPELINE.indexOf(tracked.orderStatus) : -1;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-8 py-12">
      <div className="text-center max-w-xl mx-auto">
        <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">
          LIVE LOGISTICS {realtimeConnected ? '· REAL-TIME CONNECTED' : ''}
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#081C15]">Track Your SHOKH Order</h1>
        <p className="mt-2 text-sm text-[#2D3F38]">
          Enter your order number (e.g. <span className="font-mono-num font-semibold">SHK-2026-1004</span>) to inspect real-time dispatch progress.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookupOrder(orderIdInput);
          }}
          className="mt-6 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5A6C64] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              placeholder="SHK-2026-XXXX"
              className="w-full pl-10 pr-4 py-3 bg-white border border-[#DFE4DF] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#006A4E]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 bg-[#006A4E] text-white text-sm font-medium rounded-lg hover:bg-[#C8102E] transition-colors whitespace-nowrap"
          >
            {loading ? 'Checking...' : 'Track Order'}
          </button>
        </form>
      </div>

      {error && (
        <div className="mt-8 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#C8102E] text-center">
          {error}
        </div>
      )}

      {tracked && (
        <div className="mt-10 bg-white border border-[#DFE4DF] rounded-2xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#DFE4DF]">
            <div>
              <p className="text-xs text-[#5A6C64]">Order Reference</p>
              <h2 className="text-2xl font-bold font-mono-num text-[#081C15]">{tracked.orderNumber}</h2>
              <p className="text-xs text-[#5A6C64] mt-1">
                Destination: {tracked.district}, {tracked.division} · Courier: {tracked.courierName || 'Steadfast'} ({tracked.trackingNumber})
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-[#5A6C64]">Current Status</p>
              <p className="text-lg font-bold text-[#C8102E]">{tracked.orderStatus}</p>
              <p className="text-xs font-mono-num text-[#2D3F38] mt-0.5">
                {tracked.paymentMethod} · {tracked.paymentStatus} · {formatBDT(tracked.totalAmount)}
              </p>
            </div>
          </div>

          {/* Visual Timeline */}
          {['Cancelled', 'Returned', 'Refunded'].includes(tracked.orderStatus) ? (
            <div className="p-4 rounded-xl bg-[#F7F6F1] border border-[#DFE4DF] text-sm text-[#10201A]">
              This order is marked as <strong>{tracked.orderStatus}</strong>. See activity timeline below for details.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-3">
              {PIPELINE.map((stage, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div key={stage} className="flex flex-col items-center text-center gap-2">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono-num border ${
                        done
                          ? 'bg-[#006A4E] text-white border-[#006A4E]'
                          : 'bg-[#F7F6F1] text-[#8A9A92] border-[#DFE4DF]'
                      }`}
                    >
                      {done ? <Check className="w-4 h-4 text-[#C8922A]" /> : idx + 1}
                    </div>
                    <span className={`text-[11px] font-medium ${done ? 'text-[#081C15]' : 'text-[#8A9A92]'}`}>
                      {stage}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Status History & Items */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-[#DFE4DF]">
            <div>
              <h3 className="text-sm font-semibold text-[#081C15] mb-3 flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#006A4E]" /> Tracking Updates
              </h3>
              <div className="space-y-3">
                {tracked.history.map((h: any) => (
                  <div key={h.id} className="text-xs flex justify-between gap-4 pb-2.5 border-b border-[#EFECE4]">
                    <div>
                      <p className="font-semibold text-[#10201A]">{h.status}</p>
                      <p className="text-[#5A6C64]">{h.note}</p>
                    </div>
                    <span className="font-mono-num text-[#8A9A92] shrink-0">{h.createdAt.slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#081C15] mb-3 flex items-center gap-2">
                <Package className="w-4 h-4 text-[#006A4E]" /> Items in Shipment
              </h3>
              <div className="space-y-3">
                {tracked.items.map((it: any) => (
                  <div key={it.id} className="flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-medium text-[#10201A]">
                        {it.productName} × {it.quantity}
                      </p>
                      <p className="text-[#5A6C64]">{it.variantLabel}</p>
                    </div>
                    <span className="font-mono-num font-semibold text-[#10201A]">{formatBDT(it.totalPrice)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {tracked.paymentMethod === 'WhatsApp' && tracked.paymentStatus === 'Pending' && (
            <div className="p-4 rounded-xl bg-[#E6F2EE] border border-[#006A4E]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-[#081C15]">Awaiting WhatsApp Payment Transfer</p>
                <p className="text-[#2D3F38]">
                  Complete payment of <strong className="font-mono-num">{formatBDT(tracked.totalAmount)}</strong> on WhatsApp ({formatBdPhoneDisplay()}) to confirm shipment.
                </p>
              </div>
              <a
                href={getWhatsAppUrl(undefined, buildWhatsAppOrderMessage(tracked))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#006A4E] text-white font-semibold hover:bg-[#054D39]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Transfer to WhatsApp ({formatBdPhoneDisplay()})</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="pt-4 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#5A6C64]">Need courier or delivery assistance for {tracked.orderNumber}?</span>
            <a
              href={getWhatsAppUrl(undefined, `Hello SHOKH Support, please help track order ${tracked.orderNumber}.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#006A4E] hover:text-[#C8102E]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Chat on WhatsApp · {formatBdPhoneDisplay()}</span>
            </a>
          </div>
        </div>
      )}
    </main>
  );
};
