import React, { useMemo, useState } from 'react';
import { MessageCircle, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppCartMessage, formatBDT, formatBdPhoneDisplay, getWhatsAppUrl } from '../lib/bdData';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    settings,
    navigate,
    apiFetch,
    user,
    notify,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const subtotal = useMemo(() => cart.reduce((s, it) => s + it.unitPrice * it.quantity, 0), [cart]);
  const freeThreshold = settings.freeShippingThreshold || 5000;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);
  const discount = appliedCoupon ? Math.min(appliedCoupon.discountAmount, subtotal) : 0;
  const estShipping = subtotal === 0 ? 0 : remainingForFree === 0 ? 0 : 60;
  const total = Math.max(0, subtotal - discount + estShipping);

  const applyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCheckingCoupon(true);
    try {
      const res = await apiFetch<{ code: string; discountAmount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim(), subtotal, email: user?.email }),
      });
      setAppliedCoupon({ code: res.code, discountAmount: res.discountAmount });
      notify(`Coupon ${res.code} applied (-${formatBDT(res.discountAmount)})`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Invalid coupon', 'error');
    } finally {
      setCheckingCoupon(false);
    }
  };

  if (!cartOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div className="fixed inset-0 bg-[#081C15]/50 backdrop-blur-[2px]" onClick={() => setCartOpen(false)} />

      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#DFE4DF]">
        <div className="px-6 py-4 border-b border-[#DFE4DF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#006A4E]" />
            <h2 className="text-base font-semibold text-[#10201A]">
              Shopping Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close bag"
            className="p-1.5 text-[#5A6C64] hover:text-[#10201A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free delivery progress */}
        <div className="px-6 py-3 bg-[#F7F6F1] border-b border-[#DFE4DF] text-xs">
          {remainingForFree === 0 ? (
            <p className="text-[#006A4E] font-medium">You unlocked complimentary standard delivery across Bangladesh.</p>
          ) : (
            <p className="text-[#2D3F38]">
              Add <span className="font-mono-num font-semibold text-[#10201A]">{formatBDT(remainingForFree)}</span> more for complimentary delivery.
            </p>
          )}
          <div className="mt-2 h-1.5 bg-[#DFE4DF] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#006A4E] transition-all duration-300"
              style={{ width: `${Math.min(100, (subtotal / freeThreshold) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#EFECE4]">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-[#90A69B] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#10201A]">Your shopping bag is empty</p>
              <p className="text-xs text-[#5A6C64] mt-1">Explore our curated fashion, watches, and acoustic collection.</p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="mt-5 px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div key={`${item.productId}-${item.variantId}`} className="py-4 flex gap-4">
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover rounded-lg bg-[#F7F6F1] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        navigate(`/product/${item.productSlug}`);
                      }}
                      className="text-sm font-semibold text-[#10201A] text-left hover:text-[#006A4E] truncate"
                    >
                      {item.productName}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId, item.variantId)}
                      aria-label="Remove item"
                      className="text-[#8A9A92] hover:text-[#C8102E] p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[#5A6C64] mt-0.5">{item.variantLabel}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#DFE4DF] rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, item.quantity - 1)}
                        className="p-1.5 text-[#2D3F38] hover:text-[#10201A]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono-num font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.variantId, item.quantity + 1)}
                        className="p-1.5 text-[#2D3F38] hover:text-[#10201A]"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-mono-num font-semibold text-[#10201A]">
                      {formatBDT(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-[#DFE4DF] bg-[#F7F6F1] space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-[#5A6C64] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Promo code (e.g. SHOKH10)"
                  className="w-full pl-9 pr-3 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
                />
              </div>
              <button
                type="button"
                disabled={checkingCoupon}
                onClick={applyCoupon}
                className="px-4 py-2 bg-white border border-[#DFE4DF] text-xs font-medium rounded-lg hover:border-[#006A4E] transition-colors"
              >
                {checkingCoupon ? 'Checking...' : 'Apply'}
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5A6C64]">
                <span>Subtotal</span>
                <span className="font-mono-num text-[#10201A]">{formatBDT(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#C8102E] font-medium">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono-num">-{formatBDT(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5A6C64]">
                <span>Estimated Delivery (Dhaka)</span>
                <span className="font-mono-num text-[#10201A]">{estShipping === 0 ? 'Free' : formatBDT(estShipping)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-[#10201A] pt-2 border-t border-[#DFE4DF]">
                <span>Total</span>
                <span className="font-mono-num">{formatBDT(total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="py-3 px-4 rounded-lg border border-[#DFE4DF] bg-white text-xs font-medium text-[#10201A] hover:border-[#006A4E] transition-colors"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  const qs = appliedCoupon ? `?coupon=${encodeURIComponent(appliedCoupon.code)}` : '';
                  navigate(`/checkout${qs}`);
                }}
                className="py-3 px-4 rounded-lg bg-[#006A4E] text-white text-xs font-medium hover:bg-[#C8102E] transition-colors"
              >
                Proceed to Checkout
              </button>
            </div>

            {settings.paymentGateways.whatsappEnabled !== false && (
              <a
                href={getWhatsAppUrl(
                  settings.socialLinks?.whatsapp || settings.storePhone,
                  buildWhatsAppCartMessage(
                    cart,
                    total,
                    appliedCoupon?.code,
                    user ? { name: user.name, phone: user.phone ?? undefined } : undefined
                  )
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-lg border border-[#006A4E]/40 bg-white text-[#006A4E] hover:bg-[#E6F2EE] text-xs font-semibold transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Pay & Order via WhatsApp ({formatBdPhoneDisplay(settings.socialLinks?.whatsapp || settings.storePhone)})</span>
              </a>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
