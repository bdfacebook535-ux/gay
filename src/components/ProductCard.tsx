import React, { useState } from 'react';
import { Eye, Heart, ShoppingBag, Star, Trash2, X } from 'lucide-react';
import type { Product } from '../types/shokh';
import { useStore } from '../context/StoreContext';
import { COPY, formatBDT } from '../lib/bdData';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const {
    lang,
    navigate,
    addToCart,
    wishlistIds,
    toggleWishlist,
    setQuickViewProduct,
    user,
    apiFetch,
    refreshStorefront,
    notify,
  } = useStore();
  const [imgError, setImgError] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canDeleteProduct = Boolean(
    user && (user.roleSlug === 'super_admin' || user.permissions.includes('products.manage'))
  );
  const isSaved = wishlistIds.includes(product.id);
  const effectivePrice = product.salePrice ?? product.regularPrice;
  const inStock = product.totalStock > 0;
  const displayName = lang === 'bn' && product.nameBn ? product.nameBn : product.name;
  const t = COPY[lang];

  const handleDeleteProduct = async () => {
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
      setConfirmDeleteOpen(false);
      notify(`Deleted "${product.name}"`, 'success');
      await refreshStorefront();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to delete product', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="group bg-white border border-[#DFE4DF] rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#006A4E]/40">
      <div className="relative aspect-[4/3] bg-[#EFECE4] overflow-hidden">
        {!imgError && product.images[0]?.url ? (
          <img
            src={product.images[0].url}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            onClick={() => navigate(`/product/${product.slug}`)}
            className="w-full h-full object-cover cursor-pointer transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            onClick={() => navigate(`/product/${product.slug}`)}
            className="w-full h-full flex flex-col items-center justify-center p-6 text-center cursor-pointer bg-gradient-to-br from-[#EFECE4] to-[#DFE4DF]"
          >
            <span className="text-xs font-medium tracking-widest text-[#006A4E] uppercase">SHOKH</span>
            <span className="text-sm font-semibold text-[#10201A] mt-1 line-clamp-2">{displayName}</span>
          </div>
        )}

        {/* Top action overlay buttons */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
              isSaved
                ? 'bg-[#C8102E] text-white border-[#C8102E]'
                : 'bg-white/95 text-[#10201A] border-[#DFE4DF] hover:border-[#006A4E]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQuickViewProduct(product);
            }}
            aria-label="Quick view product"
            className="w-9 h-9 rounded-full bg-white/95 text-[#10201A] border border-[#DFE4DF] hover:border-[#006A4E] flex items-center justify-center transition-colors opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Eye className="w-4 h-4" />
          </button>
          {canDeleteProduct && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmDeleteOpen(true);
              }}
              aria-label={`Delete ${product.name}`}
              title="Delete product (Admin)"
              className="w-9 h-9 rounded-full bg-white/95 text-[#C8102E] border border-[#C8102E]/30 hover:bg-[#C8102E] hover:text-white flex items-center justify-center transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {product.discountPercent > 0 && (
          <span className="absolute bottom-3 left-3 px-2 py-0.5 text-[11px] font-mono-num font-semibold bg-[#C8102E] text-white rounded">
            -{product.discountPercent}%
          </span>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5A6C64]">
            <span className="truncate">{product.brandName || 'SHOKH'}</span>
            {product.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 font-mono-num text-[#10201A] shrink-0">
                <Star className="w-3 h-3 fill-[#C8922A] text-[#C8922A]" />
                {product.avgRating}
              </span>
            )}
          </div>

          <h3
            onClick={() => navigate(`/product/${product.slug}`)}
            className="mt-1.5 text-[15px] font-semibold text-[#10201A] leading-snug cursor-pointer hover:text-[#006A4E] transition-colors line-clamp-1"
          >
            {displayName}
          </h3>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFECE4]">
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold font-mono-num text-[#10201A]">
              {formatBDT(effectivePrice)}
            </span>
            {product.salePrice !== null && (
              <span className="text-xs font-mono-num text-[#8A9A92] line-through">
                {formatBDT(product.regularPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={() => addToCart(product, product.variants[0], 1, true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              inStock
                ? 'bg-[#006A4E] text-white hover:bg-[#C8102E]'
                : 'bg-[#F0EFE9] text-[#8A9A92] cursor-not-allowed'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{inStock ? t.addToBag : t.outOfStock}</span>
          </button>
        </div>
      </div>

      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="fixed inset-0 bg-[#081C15]/60 backdrop-blur-[2px]"
            onClick={() => !deleting && setConfirmDeleteOpen(false)}
          />
          <div className="relative z-10 w-full max-w-sm bg-white border border-[#DFE4DF] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-base font-bold text-[#081C15]">Delete Product?</h4>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
                className="text-[#5A6C64] hover:text-[#10201A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#2D3F38] leading-relaxed">
              Permanently remove <strong>{product.name}</strong> from your SHOKH catalog? Past customer order receipts will stay intact.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 border border-[#DFE4DF] rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="px-4 py-2 bg-[#C8102E] hover:bg-[#A50D26] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Product'}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
