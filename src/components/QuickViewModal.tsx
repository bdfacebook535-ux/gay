import React, { useEffect, useState } from 'react';
import { ArrowRight, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../lib/bdData';
import type { ProductVariant } from '../types/shokh';

export const QuickViewModal: React.FC = () => {
  const { quickViewProduct, setQuickViewProduct, addToCart, navigate } = useStore();
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);

  useEffect(() => {
    if (quickViewProduct) {
      setSelectedVariant((prev) => {
        if (prev) {
          const updated = quickViewProduct.variants.find((v) => v.id === prev.id);
          if (updated) return updated;
        }
        return quickViewProduct.variants[0] || null;
      });
    }
  }, [quickViewProduct]);

  if (!quickViewProduct) return null;

  const p = quickViewProduct;
  const price = selectedVariant?.priceOverride ?? p.salePrice ?? p.regularPrice;
  const stock = selectedVariant ? selectedVariant.stockQuantity : p.totalStock;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-[#081C15]/55 backdrop-blur-[2px]" onClick={() => setQuickViewProduct(null)} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl border border-[#DFE4DF] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setQuickViewProduct(null)}
          aria-label="Close quick view"
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 border border-[#DFE4DF] flex items-center justify-center text-[#5A6C64] hover:text-[#10201A]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="aspect-[4/3] md:aspect-auto bg-[#EFECE4]">
          <img
            src={p.images[0]?.url}
            alt={p.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs text-[#5A6C64]">{p.brandName || 'SHOKH'}</p>
            <h3 className="mt-1 text-xl font-bold text-[#10201A]">{p.name}</h3>

            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-xl font-bold font-mono-num text-[#10201A]">{formatBDT(price)}</span>
              {p.salePrice !== null && (
                <span className="text-sm font-mono-num text-[#8A9A92] line-through">
                  {formatBDT(p.regularPrice)}
                </span>
              )}
            </div>

            <p className="mt-3 text-xs text-[#2D3F38] leading-relaxed line-clamp-3">{p.description}</p>

            {p.variants.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-[#10201A] mb-2">
                  Select Variant ({stock > 0 ? `${stock} in stock` : 'Out of stock'})
                </p>
                <div className="flex flex-wrap gap-2">
                  {p.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        selectedVariant?.id === v.id
                          ? 'border-[#006A4E] bg-[#006A4E] text-white'
                          : 'border-[#DFE4DF] text-[#2D3F38] hover:border-[#006A4E]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: v.colorHex }}
                      />
                      <span>
                        {v.color} · {v.size}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={stock <= 0}
              onClick={() => {
                addToCart(p, selectedVariant, 1, true);
                setQuickViewProduct(null);
              }}
              className="w-full py-3 rounded-lg bg-[#006A4E] text-white text-xs font-medium hover:bg-[#C8102E] transition-colors flex items-center justify-center gap-2 disabled:bg-[#EFECE4] disabled:text-[#8A9A92]"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{stock > 0 ? 'Add to Shopping Bag' : 'Out of Stock'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setQuickViewProduct(null);
                navigate(`/product/${p.slug}`);
              }}
              className="w-full py-2.5 rounded-lg border border-[#DFE4DF] text-xs font-medium text-[#10201A] hover:border-[#006A4E] transition-colors flex items-center justify-center gap-1.5"
            >
              <span>View Full Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
