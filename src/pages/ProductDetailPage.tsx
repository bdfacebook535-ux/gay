import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Heart, MessageCircle, Minus, Plus, ShieldCheck, ShoppingBag, Star, Trash2, Truck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { formatBDT } from '../lib/bdData';
import type { Product, ProductVariant, Review } from '../types/shokh';

interface ProductDetailPageProps {
  slug: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug }) => {
  const {
    lang,
    navigate,
    addToCart,
    wishlistIds,
    toggleWishlist,
    user,
    apiFetch,
    refreshStorefront,
    notify,
    setAuthModalOpen,
    subscribeDbEvents,
  } = useStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [qty, setQty] = useState(1);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const canDeleteProduct = Boolean(
    user && (user.roleSlug === 'super_admin' || user.permissions.includes('products.manage'))
  );

  // Review Form
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);

  const loadProduct = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await apiFetch<{ product: Product; reviews: Review[]; related: Product[] }>(`/api/products/${slug}`);
        setProduct(data.product);
        setReviews(data.reviews);
        setRelated(data.related);
        setSelectedVariant((prev) => {
          if (silent && prev) {
            return data.product.variants.find((v) => v.id === prev.id) || data.product.variants[0] || null;
          }
          return data.product.variants[0] || null;
        });
        if (!silent) {
          setSelectedImage(0);
          setQty(1);
        }
      } catch {
        setProduct(null);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiFetch, slug]
  );

  useEffect(() => {
    loadProduct(false);
  }, [loadProduct]);

  useEffect(() => {
    return subscribeDbEvents((ev) => {
      if (
        ev.type === 'db:change' &&
        (ev.entity === 'products' || ev.entity === 'inventory' || ev.entity === 'reviews')
      ) {
        loadProduct(true);
      }
    });
  }, [loadProduct, subscribeDbEvents]);

  if (loading) {
    return (
      <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
          <div className="lg:col-span-7 aspect-[4/3] bg-[#DFE4DF] rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-6 w-1/3 bg-[#DFE4DF] rounded" />
            <div className="h-10 w-3/4 bg-[#DFE4DF] rounded" />
            <div className="h-24 w-full bg-[#DFE4DF] rounded" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#081C15]">Product not found</h1>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-5 px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]"
        >
          Back to Catalog
        </button>
      </main>
    );
  }

  const price = selectedVariant?.priceOverride ?? product.salePrice ?? product.regularPrice;
  const stock = selectedVariant ? selectedVariant.stockQuantity : product.totalStock;
  const isSaved = wishlistIds.includes(product.id);
  const waText = encodeURIComponent(
    `Hello SHOKH Support, I have a question about "${product.name}" (SKU: ${selectedVariant?.sku || product.sku}).`
  );

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setRevSubmitting(true);
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating: revRating,
          title: revTitle,
          comment: revComment,
        }),
      });
      setRevTitle('');
      setRevComment('');
      notify('Review published!', 'success');
      await loadProduct(true);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to submit review', 'error');
    } finally {
      setRevSubmitting(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!product) return;
    setDeletingProduct(true);
    try {
      await apiFetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
      setConfirmDeleteOpen(false);
      notify(`Deleted product "${product.name}"`, 'success');
      await refreshStorefront();
      navigate('/shop');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to delete product', 'error');
    } finally {
      setDeletingProduct(false);
    }
  };

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6C64] hover:text-[#006A4E]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Catalog</span>
        </button>

        {canDeleteProduct && (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C8102E]/40 text-[#C8102E] hover:bg-[#C8102E] hover:text-white text-xs font-semibold transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Product</span>
          </button>
        )}
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div
            className="fixed inset-0 bg-[#081C15]/60 backdrop-blur-[2px]"
            onClick={() => !deletingProduct && setConfirmDeleteOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-[#DFE4DF] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#081C15]">Delete Product</h3>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setConfirmDeleteOpen(false)}
                className="text-[#5A6C64] hover:text-[#10201A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#2D3F38] leading-relaxed">
              Are you sure you want to permanently delete <strong>{product.name}</strong>? Historical order receipts remain preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 border border-[#DFE4DF] rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={handleDeleteProduct}
                className="px-4 py-2 bg-[#C8102E] hover:bg-[#A50D26] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {deletingProduct ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] bg-[#EFECE4] rounded-2xl overflow-hidden border border-[#DFE4DF]">
            <img
              src={product.images[selectedImage]?.url || product.images[0]?.url}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-24 aspect-[4/3] rounded-lg overflow-hidden border-2 transition-colors ${
                    selectedImage === idx ? 'border-[#006A4E]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={img.alt} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Sticky Purchase Module */}
        <div className="lg:col-span-5 bg-white border border-[#DFE4DF] rounded-2xl p-6 sm:p-8 lg:sticky lg:top-24 space-y-6">
          <div>
            <div className="flex items-center justify-between text-xs text-[#5A6C64]">
              <span>{product.brandName || 'SHOKH'}</span>
              <span className="font-mono-num">SKU: {selectedVariant?.sku || product.sku}</span>
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#081C15]">
              {lang === 'bn' && product.nameBn ? product.nameBn : product.name}
            </h1>

            <div className="mt-3 flex items-center gap-4">
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-bold font-mono-num text-[#10201A]">{formatBDT(price)}</span>
                {product.salePrice !== null && (
                  <span className="text-sm font-mono-num text-[#8A9A92] line-through">
                    {formatBDT(product.regularPrice)}
                  </span>
                )}
              </div>
              {product.discountPercent > 0 && (
                <span className="text-xs font-mono-num font-semibold text-[#C8102E]">
                  Save {product.discountPercent}%
                </span>
              )}
            </div>

            <p className="mt-4 text-sm text-[#2D3F38] leading-relaxed">
              {lang === 'bn' && product.descriptionBn ? product.descriptionBn : product.description}
            </p>
          </div>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="pt-4 border-t border-[#EFECE4]">
              <div className="flex items-center justify-between text-xs mb-2.5">
                <span className="font-semibold text-[#10201A]">
                  Variant: {selectedVariant?.color} · {selectedVariant?.size}
                </span>
                <span className={`font-mono-num font-medium ${stock > 0 ? 'text-[#006A4E]' : 'text-[#C8102E]'}`}>
                  {stock > 0 ? `${stock} units available` : 'Out of stock'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariant(v);
                      setQty(1);
                    }}
                    className={`px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors ${
                      selectedVariant?.id === v.id
                        ? 'border-[#006A4E] bg-[#006A4E] text-white'
                        : 'border-[#DFE4DF] text-[#2D3F38] hover:border-[#006A4E]'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: v.colorHex }} />
                    <span>
                      {v.color} ({v.size})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity + Actions */}
          <div className="pt-4 border-t border-[#EFECE4] space-y-3">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-[#DFE4DF] rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-3 text-[#2D3F38] hover:text-[#10201A]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-mono-num font-semibold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))}
                  className="p-3 text-[#2D3F38] hover:text-[#10201A]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={stock <= 0}
                onClick={() => addToCart(product, selectedVariant, qty, true)}
                className="flex-1 py-3.5 px-5 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#054D39] transition-colors flex items-center justify-center gap-2 disabled:bg-[#EFECE4] disabled:text-[#8A9A92]"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{stock > 0 ? 'Add to Bag' : 'Out of Stock'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`p-3.5 rounded-lg border transition-colors ${
                  isSaved ? 'bg-[#C8102E] text-white border-[#C8102E]' : 'border-[#DFE4DF] text-[#10201A] hover:border-[#C8102E]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              disabled={stock <= 0}
              onClick={() => {
                addToCart(product, selectedVariant, qty, false);
                navigate('/checkout');
              }}
              className="w-full py-3 rounded-lg bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A50D26] transition-colors disabled:opacity-50"
            >
              Buy Now — Express Checkout
            </button>

            <a
              href={`https://wa.me/8801601378598?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 rounded-lg border border-[#006A4E]/40 text-[#006A4E] text-xs font-medium hover:bg-[#006A4E]/5 transition-colors flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Ask on WhatsApp · 01601378598</span>
            </a>
          </div>

          <div className="pt-4 border-t border-[#EFECE4] space-y-2.5 text-xs text-[#5A6C64]">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#006A4E] shrink-0 mt-0.5" />
              <span>{product.shippingInfo}</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#006A4E] shrink-0 mt-0.5" />
              <span>{product.returnPolicy}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Reviews */}
      <section className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 bg-white border border-[#DFE4DF] rounded-2xl p-6">
          <h2 className="text-lg font-bold text-[#081C15] mb-4">Product Specifications</h2>
          <dl className="divide-y divide-[#EFECE4] text-sm">
            {product.specifications.map((spec, idx) => (
              <div key={idx} className="py-3 flex justify-between gap-4">
                <dt className="text-[#5A6C64]">{spec.label}</dt>
                <dd className="font-medium text-[#10201A] text-right">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#DFE4DF] rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#081C15]">Customer Reviews ({reviews.length})</h2>
            {product.reviewCount > 0 && (
              <span className="text-sm font-mono-num font-semibold text-[#10201A] flex items-center gap-1">
                <Star className="w-4 h-4 fill-[#C8922A] text-[#C8922A]" />
                {product.avgRating} / 5.0
              </span>
            )}
          </div>

          <div className="divide-y divide-[#EFECE4]">
            {reviews.length === 0 ? (
              <p className="text-sm text-[#5A6C64] py-4">No reviews yet. Be the first to review this item.</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="py-4">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#10201A]">{r.userName}</span>
                      {r.isVerifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-[#006A4E]">
                          <Check className="w-3 h-3" /> Verified Buyer
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-[#8A9A92]">{r.createdAt.slice(0, 10)}</span>
                  </div>
                  <div className="flex items-center gap-0.5 text-[#C8922A] mt-1">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#10201A]">{r.title}</p>
                  <p className="mt-1 text-xs text-[#2D3F38] leading-relaxed">{r.comment}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleReviewSubmit} className="pt-5 border-t border-[#DFE4DF] space-y-3">
            <h3 className="text-sm font-semibold text-[#10201A]">Write a Review</h3>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#5A6C64]">Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRevRating(n)}
                  className={`p-1 ${n <= revRating ? 'text-[#C8922A]' : 'text-[#DFE4DF]'}`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Summary headline"
              className="w-full px-3.5 py-2 border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
            />
            <textarea
              required
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share fit, material quality, and delivery experience..."
              className="w-full px-3.5 py-2 border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
            />
            <button
              type="submit"
              disabled={revSubmitting}
              className="px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
            >
              {revSubmitting ? 'Submitting...' : user ? 'Submit Review' : 'Sign In to Review'}
            </button>
          </form>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-bold text-[#081C15] mb-6">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
