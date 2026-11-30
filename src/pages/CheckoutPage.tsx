import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, CreditCard, ExternalLink, Lock, MessageCircle, Printer, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  BD_LOCATIONS,
  buildWhatsAppCartMessage,
  buildWhatsAppOrderMessage,
  downloadOrderInvoicePDF,
  formatBDT,
  formatBdPhoneDisplay,
  getWhatsAppUrl,
} from '../lib/bdData';
import type { Order, PaymentMethod, UserAddress } from '../types/shokh';

export const CheckoutPage: React.FC = () => {
  const {
    route,
    cart,
    clearCart,
    user,
    token,
    shippingMethods,
    shippingZones,
    settings,
    apiFetch,
    refreshStorefront,
    navigate,
    notify,
  } = useStore();

  const initialCoupon = new URLSearchParams(route.split('?')[1] || '').get('coupon') || '';

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');

  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [area, setArea] = useState('Banani');
  const [fullAddress, setFullAddress] = useState('');
  const [postalCode, setPostalCode] = useState('1213');

  const [shippingMethodId, setShippingMethodId] = useState<number>(shippingMethods[0]?.id || 1);
  const [couponCode, setCouponCode] = useState(initialCoupon);
  const [discountAmount, setDiscountAmount] = useState(0);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [walletNumber, setWalletNumber] = useState('');
  const [otpOrRef, setOtpOrRef] = useState('');
  const [cardHolder, setCardHolder] = useState('');

  const [paymentSession, setPaymentSession] = useState<{
    transactionId: string;
    issuedAt: number;
    challengeSignature: string;
    verifiedSignature?: string;
    liveGatewayConfigured: boolean;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<UserAddress[]>([]);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setCustomerEmail((prev) => prev || user.email);
      setCustomerPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ addresses: UserAddress[] }>('/api/account/addresses')
      .then((res) => {
        setSavedAddresses(res.addresses);
        const def = res.addresses.find((a) => a.isDefault) || res.addresses[0];
        if (def) {
          setDivision(def.division);
          setDistrict(def.district);
          setArea(def.area);
          setFullAddress(def.fullAddress);
          setPostalCode(def.postalCode);
          setCustomerPhone((p) => p || def.phone);
        }
      })
      .catch(() => {});
  }, [apiFetch, user]);

  const subtotal = useMemo(() => cart.reduce((s, it) => s + it.unitPrice * it.quantity, 0), [cart]);

  useEffect(() => {
    if (!initialCoupon || subtotal <= 0) return;
    apiFetch<{ discountAmount: number }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code: initialCoupon, subtotal, email: customerEmail }),
    })
      .then((res) => setDiscountAmount(res.discountAmount))
      .catch(() => setDiscountAmount(0));
  }, [initialCoupon, subtotal]);

  const selectedMethod = shippingMethods.find((m) => m.id === shippingMethodId) || shippingMethods[0];
  const matchedZone =
    shippingZones.find((z) => z.division === division && z.district === district) ||
    shippingZones.find((z) => z.division === division);
  const baseDelivery = matchedZone?.deliveryCharge ?? (division === 'Dhaka' ? 60 : 120);
  const freeThreshold = matchedZone?.freeShippingThreshold ?? settings.freeShippingThreshold ?? 5000;
  const expressExtra = selectedMethod?.expressExtra ?? 0;
  const shippingCharge = subtotal - discountAmount >= freeThreshold && expressExtra === 0 ? 0 : baseDelivery + expressExtra;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingCharge);

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const res = await apiFetch<{ code: string; discountAmount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponCode.trim(), subtotal, email: customerEmail }),
      });
      setDiscountAmount(res.discountAmount);
      setCouponCode(res.code);
      notify(`Applied ${res.code} (-${formatBDT(res.discountAmount)})`, 'success');
    } catch (err: unknown) {
      setDiscountAmount(0);
      notify(err instanceof Error ? err.message : 'Invalid coupon', 'error');
    }
  };

  const waPhoneSource = settings.socialLinks?.whatsapp || settings.storePhone;
  const waDisplay = formatBdPhoneDisplay(waPhoneSource);

  const initiateGatewaySession = async (method: PaymentMethod) => {
    setPaymentMethod(method);
    setPaymentSession(null);
    if (method === 'COD' || method === 'WhatsApp') return;
    try {
      const res = await apiFetch<{
        transactionId: string;
        issuedAt: number;
        challengeSignature: string;
        liveGatewayConfigured: boolean;
      }>('/api/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          gateway: method,
          amount: totalAmount,
          customerEmail,
          customerPhone,
        }),
      });
      setPaymentSession(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to initiate payment session', 'error');
    }
  };

  const handlePlaceOrder = async () => {
    setSubmitting(true);
    try {
      let verifiedSig = paymentSession?.verifiedSignature;
      let txnId = paymentSession?.transactionId;

      if (paymentMethod !== 'COD' && paymentMethod !== 'WhatsApp') {
        if (!paymentSession) {
          throw new Error('Please wait for gateway initialization.');
        }
        if (!verifiedSig) {
          const verRes = await apiFetch<{ verified: boolean; transactionId: string; verifiedSignature: string }>(
            '/api/payments/verify',
            {
              method: 'POST',
              body: JSON.stringify({
                transactionId: paymentSession.transactionId,
                gateway: paymentMethod,
                amount: totalAmount,
                issuedAt: paymentSession.issuedAt,
                challengeSignature: paymentSession.challengeSignature,
                walletNumber: paymentMethod === 'bKash' || paymentMethod === 'Nagad' ? walletNumber : undefined,
                otpOrRef: paymentMethod === 'bKash' || paymentMethod === 'Nagad' ? otpOrRef : 'AUTHORIZED',
              }),
            }
          );
          verifiedSig = verRes.verifiedSignature;
          txnId = verRes.transactionId;
        }
      }

      const res = await apiFetch<{ order: Order }>('/api/checkout/place-order', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          division,
          district,
          area,
          fullAddress,
          postalCode,
          shippingMethodId,
          couponCode: discountAmount > 0 ? couponCode : null,
          paymentMethod,
          transactionId: txnId,
          verifiedSignature: verifiedSig,
          items: cart.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
        }),
      });

      setPlacedOrder(res.order);
      clearCart();
      await refreshStorefront();
      setStep(5);
      notify(`Order ${res.order.orderNumber} confirmed!`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Checkout failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0 && step !== 5) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#081C15]">Your shopping bag is empty</h1>
        <p className="text-sm text-[#5A6C64] mt-2">Add products to proceed with checkout.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 px-6 py-3 bg-[#006A4E] text-white text-sm font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
        >
          Browse Collection
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10">
      {/* Step Progress Header */}
      <div className="mb-8 pb-6 border-b border-[#DFE4DF] flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">SECURE CHECKOUT</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#081C15] mt-1">SHOKH Express Checkout</h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {[
            { id: 1, label: 'Info' },
            { id: 2, label: 'Address' },
            { id: 3, label: 'Shipping' },
            { id: 4, label: 'Payment' },
            { id: 5, label: 'Confirmed' },
          ].map((s) => (
            <div
              key={s.id}
              className={`px-3 py-1.5 rounded-lg font-medium ${
                step === s.id
                  ? 'bg-[#006A4E] text-white'
                  : step > s.id
                    ? 'bg-[#E6F2EE] text-[#006A4E] border border-[#006A4E]/30'
                    : 'bg-white text-[#8A9A92] border border-[#DFE4DF]'
              }`}
            >
              {s.id}. {s.label}
            </div>
          ))}
        </div>
      </div>

      {step === 5 && placedOrder ? (
        <div className="bg-white border border-[#DFE4DF] rounded-2xl p-8 max-w-3xl mx-auto space-y-6">
          <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#DFE4DF]">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-8 h-8 text-[#006A4E] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#006A4E]">Order Confirmed</p>
                <h2 className="text-2xl font-bold text-[#081C15]">
                  Thank you, {placedOrder.customerName}
                </h2>
                <p className="text-sm text-[#2D3F38] mt-1">
                  Order <span className="font-mono-num font-bold text-[#10201A]">{placedOrder.orderNumber}</span> has been received and inventory updated. Confirmation sent to {placedOrder.customerEmail}.
                </p>
              </div>
            </div>
            <div className="flex gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 border border-[#DFE4DF] rounded-lg text-xs font-medium flex items-center gap-1.5 hover:border-[#006A4E]"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={() => downloadOrderInvoicePDF(placedOrder)}
                className="px-3.5 py-2 bg-[#006A4E] text-white rounded-lg text-xs font-medium hover:bg-[#C8102E]"
              >
                Download PDF
              </button>
            </div>
          </div>

          {placedOrder.paymentMethod === 'WhatsApp' && (
            <div className="p-5 rounded-xl bg-[#E6F2EE] border border-[#006A4E]/30 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#006A4E]">
                    WhatsApp Payment Transfer Required ({placedOrder.paymentStatus})
                  </p>
                  <p className="text-sm font-semibold text-[#081C15] mt-0.5">
                    Transfer to our official WhatsApp ({waDisplay}) to pay {formatBDT(placedOrder.totalAmount)}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-white text-[11px] font-mono-num font-semibold text-[#006A4E] border border-[#006A4E]/20">
                  {placedOrder.orderNumber}
                </span>
              </div>
              <p className="text-xs text-[#2D3F38]">
                Click below to transfer to WhatsApp with your complete order details pre-filled. Our team will share our bKash, Nagad, or bank payment number and confirm your order right away.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={getWhatsAppUrl(waPhoneSource, buildWhatsAppOrderMessage(placedOrder))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#006A4E] hover:bg-[#054D39] text-white text-xs font-semibold transition-colors shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Transfer to WhatsApp ({waDisplay}) to Pay {formatBDT(placedOrder.totalAmount)}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(buildWhatsAppOrderMessage(placedOrder))
                      .then(() => notify('Order payment summary copied!', 'success'))
                      .catch(() => notify('Could not copy automatically. Use the WhatsApp link.', 'info'));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg bg-white border border-[#006A4E]/30 text-[#081C15] text-xs font-medium hover:border-[#006A4E]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Payment Summary</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-[#10201A]">Delivery Details</p>
              <p className="text-[#2D3F38]">{placedOrder.fullAddress}</p>
              <p className="text-[#2D3F38]">
                {placedOrder.area}, {placedOrder.district}, {placedOrder.division} {placedOrder.postalCode}
              </p>
              <p className="font-mono-num text-[#2D3F38]">{placedOrder.customerPhone}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#10201A]">Fulfillment & Payment</p>
              <p className="text-[#2D3F38]">Method: {placedOrder.shippingMethodName}</p>
              <p className="text-[#2D3F38]">
                Tracking: <span className="font-mono-num font-semibold text-[#10201A]">{placedOrder.trackingNumber}</span>
              </p>
              <p className="text-[#2D3F38]">
                Payment: {placedOrder.paymentMethod} ({placedOrder.paymentStatus})
              </p>
            </div>
          </div>

          <div className="border-t border-[#DFE4DF] pt-4 space-y-2">
            {placedOrder.items.map((it) => (
              <div key={it.id} className="flex justify-between text-xs py-1">
                <span>
                  {it.productName} ({it.variantLabel}) × {it.quantity}
                </span>
                <span className="font-mono-num font-semibold">{formatBDT(it.totalPrice)}</span>
              </div>
            ))}
            <div className="border-t border-[#DFE4DF] pt-3 flex justify-between text-base font-bold text-[#081C15]">
              <span>Total Amount</span>
              <span className="font-mono-num">{formatBDT(placedOrder.totalAmount)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-4 no-print">
            <button
              type="button"
              onClick={() => navigate(`/track?order=${placedOrder.orderNumber}`)}
              className="px-5 py-2.5 bg-[#006A4E] text-white text-xs font-semibold rounded-lg hover:bg-[#054D39]"
            >
              Track This Order Live
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 border border-[#DFE4DF] text-xs font-medium rounded-lg hover:border-[#006A4E]"
            >
              Continue Shopping
            </button>
            <a
              href={getWhatsAppUrl(waPhoneSource, buildWhatsAppOrderMessage(placedOrder))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#006A4E]/40 text-[#006A4E] text-xs font-medium rounded-lg hover:bg-[#006A4E]/5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Support · {waDisplay}</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Steps */}
          <div className="lg:col-span-7 bg-white border border-[#DFE4DF] rounded-2xl p-6 sm:p-8 space-y-6">
            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-[#081C15]">Step 1 · Customer Information</h2>
                <div>
                  <label className="block text-xs font-medium text-[#2D3F38] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Tanvir Rahman"
                    className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Bangladesh Phone (+880)</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+88016XXXXXXXX"
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#006A4E]"
                    />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
                        notify('Please fill name, email, and Bangladesh phone number.', 'error');
                        return;
                      }
                      setStep(2);
                    }}
                    className="px-6 py-3 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
                  >
                    Continue to Shipping Address
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-[#081C15]">Step 2 · Bangladesh Shipping Address</h2>
                {savedAddresses.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F7F6F1] border border-[#DFE4DF]">
                    <p className="text-xs font-semibold text-[#10201A] mb-2">Saved Addresses</p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setDivision(addr.division);
                            setDistrict(addr.district);
                            setArea(addr.area);
                            setFullAddress(addr.fullAddress);
                            setPostalCode(addr.postalCode);
                          }}
                          className="px-3 py-1.5 bg-white border border-[#DFE4DF] rounded-lg text-xs hover:border-[#006A4E]"
                        >
                          {addr.label}: {addr.area}, {addr.district}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Country</label>
                    <input
                      type="text"
                      disabled
                      value="Bangladesh"
                      className="w-full px-3.5 py-2.5 bg-[#EFECE4] border border-[#DFE4DF] rounded-lg text-sm text-[#5A6C64]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Division</label>
                    <select
                      value={division}
                      onChange={(e) => {
                        const div = e.target.value;
                        setDivision(div);
                        setDistrict(BD_LOCATIONS[div]?.[0] || div);
                      }}
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                    >
                      {Object.keys(BD_LOCATIONS).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">District</label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                    >
                      {(BD_LOCATIONS[division] || [division]).map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Area / Thana</label>
                    <input
                      type="text"
                      required
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Banani, Dhanmondi, Agrabad"
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Full Street Address</label>
                    <input
                      type="text"
                      required
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder="House, Road, Block, Apartment"
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#2D3F38] mb-1">Postal Code</label>
                    <input
                      type="text"
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="1213"
                      className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-5 py-2.5 border border-[#DFE4DF] text-xs font-medium rounded-lg"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!area.trim() || !fullAddress.trim() || !postalCode.trim()) {
                        notify('Please complete your street address, area, and postal code.', 'error');
                        return;
                      }
                      setStep(3);
                    }}
                    className="px-6 py-3 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]"
                  >
                    Continue to Shipping Method
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-[#081C15]">Step 3 · Delivery Method ({district}, {division})</h2>
                <div className="space-y-3">
                  {shippingMethods.map((m) => {
                    const fee = subtotal - discountAmount >= freeThreshold && m.expressExtra === 0 ? 0 : baseDelivery + m.expressExtra;
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center justify-between p-4 rounded-xl border cursor-pointer transition-colors ${
                          shippingMethodId === m.id ? 'border-[#006A4E] bg-[#F7F6F1]' : 'border-[#DFE4DF]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={shippingMethodId === m.id}
                            onChange={() => setShippingMethodId(m.id)}
                            className="mt-1 accent-[#006A4E]"
                          />
                          <div>
                            <p className="text-sm font-semibold text-[#10201A] flex items-center gap-2">
                              <Truck className="w-4 h-4 text-[#006A4E]" /> {m.name}
                            </p>
                            <p className="text-xs text-[#5A6C64] mt-0.5">
                              {m.courierName} · Est. {m.estimatedDays}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-mono-num font-semibold text-[#10201A]">
                          {fee === 0 ? 'Free' : formatBDT(fee)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="pt-2 flex justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-5 py-2.5 border border-[#DFE4DF] text-xs font-medium rounded-lg"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(4);
                      if (paymentMethod !== 'COD' && paymentMethod !== 'WhatsApp') initiateGatewaySession(paymentMethod);
                    }}
                    className="px-6 py-3 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]"
                  >
                    Continue to Payment
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <h2 className="text-lg font-bold text-[#081C15]">Step 4 · Payment Method</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: 'COD' as PaymentMethod, label: 'Cash on Delivery', sub: 'Pay upon courier arrival', enabled: settings.paymentGateways.codEnabled },
                    { key: 'WhatsApp' as PaymentMethod, label: 'Pay via WhatsApp Transfer', sub: `Transfer to ${waDisplay} · bKash / Nagad / Bank`, enabled: settings.paymentGateways.whatsappEnabled !== false },
                    { key: 'bKash' as PaymentMethod, label: 'bKash Wallet', sub: 'Instant mobile checkout', enabled: settings.paymentGateways.bkashEnabled },
                    { key: 'Nagad' as PaymentMethod, label: 'Nagad Wallet', sub: 'Fast Bangladesh digital pay', enabled: settings.paymentGateways.nagadEnabled },
                    { key: 'SSLCommerz' as PaymentMethod, label: 'SSLCommerz', sub: 'Bank, MFS & EMI gateway', enabled: settings.paymentGateways.sslcommerzEnabled },
                    { key: 'Card' as PaymentMethod, label: 'Visa / Mastercard', sub: 'Tokenized card gateway', enabled: settings.paymentGateways.cardEnabled },
                  ]
                    .filter((g) => g.enabled)
                    .map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => initiateGatewaySession(g.key)}
                        className={`p-4 rounded-xl border text-left transition-colors ${
                          paymentMethod === g.key ? 'border-[#006A4E] bg-[#F7F6F1]' : 'border-[#DFE4DF] hover:border-[#006A4E]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#10201A]">{g.label}</p>
                          {g.key === 'WhatsApp' && <MessageCircle className="w-4 h-4 text-[#006A4E] shrink-0" />}
                        </div>
                        <p className="text-xs text-[#5A6C64] mt-0.5">{g.sub}</p>
                      </button>
                    ))}
                </div>

                {paymentMethod === 'WhatsApp' && (
                  <div className="p-4 rounded-xl bg-[#E6F2EE] border border-[#006A4E]/30 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#081C15] flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4 text-[#006A4E]" /> Direct WhatsApp Payment Transfer
                      </span>
                      <span className="font-mono-num font-bold text-[#006A4E]">{waDisplay}</span>
                    </div>
                    <p className="text-[#2D3F38] leading-relaxed">
                      Confirming places your order in SHOKH with a unique Order ID and opens a direct WhatsApp transfer button for <strong>{formatBDT(totalAmount)}</strong> so you can pay via bKash, Nagad, or bank transfer directly with our support team.
                    </p>
                    <a
                      href={getWhatsAppUrl(
                        waPhoneSource,
                        buildWhatsAppCartMessage(cart, totalAmount, discountAmount > 0 ? couponCode : null, {
                          name: customerName,
                          phone: customerPhone,
                          address: `${fullAddress}, ${area}, ${district}, ${division}`,
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#006A4E] hover:text-[#C8102E] underline underline-offset-2"
                    >
                      <span>Or message WhatsApp ({waDisplay}) right now before confirming</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {(paymentMethod === 'bKash' || paymentMethod === 'Nagad') && (
                  <div className="p-4 rounded-xl bg-[#F7F6F1] border border-[#DFE4DF] space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#10201A] flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-[#C8102E]" /> {paymentMethod} Server Verification
                      </span>
                      {paymentSession && (
                        <span className="font-mono-num text-[#5A6C64]">Ref: {paymentSession.transactionId}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="tel"
                        value={walletNumber}
                        onChange={(e) => setWalletNumber(e.target.value)}
                        placeholder={`${paymentMethod} Wallet Number (01XXXXXXXXX)`}
                        className="px-3.5 py-2.5 bg-white border border-[#DFE4DF] rounded-lg text-xs font-mono-num"
                      />
                      <input
                        type="password"
                        value={otpOrRef}
                        onChange={(e) => setOtpOrRef(e.target.value)}
                        placeholder="OTP / Verification Code"
                        className="px-3.5 py-2.5 bg-white border border-[#DFE4DF] rounded-lg text-xs font-mono-num"
                      />
                    </div>
                  </div>
                )}

                {(paymentMethod === 'SSLCommerz' || paymentMethod === 'Card') && (
                  <div className="p-4 rounded-xl bg-[#F7F6F1] border border-[#DFE4DF] space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#10201A] flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-[#006A4E]" /> {paymentMethod} Tokenized Gateway
                      </span>
                      {paymentSession && (
                        <span className="font-mono-num text-[#5A6C64]">Session: {paymentSession.transactionId}</span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Cardholder Name (raw card digits are never stored)"
                      className="w-full px-3.5 py-2.5 bg-white border border-[#DFE4DF] rounded-lg text-xs"
                    />
                    <p className="text-[11px] text-[#5A6C64] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" /> Server-verified HMAC challenge protects payment integrity.
                    </p>
                  </div>
                )}

                <div className="pt-2 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="px-5 py-2.5 border border-[#DFE4DF] text-xs font-medium rounded-lg"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handlePlaceOrder}
                    className={`px-6 py-3 text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 disabled:opacity-60 ${
                      paymentMethod === 'WhatsApp' ? 'bg-[#006A4E] hover:bg-[#054D39]' : 'bg-[#C8102E] hover:bg-[#A50D26]'
                    }`}
                  >
                    {paymentMethod === 'WhatsApp' ? <MessageCircle className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>
                      {submitting
                        ? 'Placing Order...'
                        : paymentMethod === 'WhatsApp'
                          ? `Confirm Order & Transfer to WhatsApp`
                          : `Confirm & Pay ${formatBDT(totalAmount)}`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Order Summary */}
          <aside className="lg:col-span-5 bg-white border border-[#DFE4DF] rounded-2xl p-6 space-y-5 sticky top-24">
            <h3 className="text-base font-bold text-[#081C15]">Order Summary</h3>
            <div className="divide-y divide-[#EFECE4] max-h-72 overflow-y-auto">
              {cart.map((it) => (
                <div key={`${it.productId}-${it.variantId}`} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={it.imageUrl}
                      alt={it.productName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover bg-[#F7F6F1] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[#10201A] truncate">{it.productName}</p>
                      <p className="text-[#5A6C64]">
                        {it.variantLabel} × {it.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num font-semibold text-[#10201A] shrink-0">
                    {formatBDT(it.unitPrice * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-3 border-t border-[#EFECE4]">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Coupon code (SHOKH10)"
                className="flex-1 px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
              />
              <button
                type="button"
                onClick={applyCoupon}
                className="px-4 py-2 border border-[#DFE4DF] rounded-lg text-xs font-medium hover:border-[#006A4E]"
              >
                Apply
              </button>
            </div>

            <div className="space-y-2 text-xs pt-3 border-t border-[#DFE4DF]">
              <div className="flex justify-between text-[#5A6C64]">
                <span>Subtotal</span>
                <span className="font-mono-num text-[#10201A]">{formatBDT(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#C8102E] font-medium">
                  <span>Discount ({couponCode})</span>
                  <span className="font-mono-num">-{formatBDT(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5A6C64]">
                <span>Delivery ({district})</span>
                <span className="font-mono-num text-[#10201A]">
                  {shippingCharge === 0 ? 'Free' : formatBDT(shippingCharge)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#081C15] pt-3 border-t border-[#DFE4DF]">
                <span>Total</span>
                <span className="font-mono-num">{formatBDT(totalAmount)}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFECE4] text-xs text-[#5A6C64] flex items-center justify-between">
              <span>Need help with checkout?</span>
              <a
                href={getWhatsAppUrl(waPhoneSource, 'Hello SHOKH, I need checkout support.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#006A4E] hover:text-[#C8102E]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp {waDisplay}</span>
              </a>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
};
