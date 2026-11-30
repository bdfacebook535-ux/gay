import React, { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { formatBDT } from '../lib/bdData';

export const ShopPage: React.FC = () => {
  const { route, products, brands } = useStore();

  const urlParams = useMemo(() => new URLSearchParams(route.split('?')[1] || ''), [route]);

  const [search, setSearch] = useState(urlParams.get('q') || '');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [maxPrice, setMaxPrice] = useState<number>(25000);
  const [minRating, setMinRating] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountOnly, setDiscountOnly] = useState(urlParams.get('offers') === 'true' || urlParams.get('discount') === 'true');
  const [sortBy, setSortBy] = useState<'latest' | 'price_asc' | 'price_desc' | 'best_selling' | 'popular' | 'top_rated'>('latest');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setSearch(urlParams.get('q') || '');
    setDiscountOnly(urlParams.get('offers') === 'true' || urlParams.get('discount') === 'true');
    setPage(1);
  }, [urlParams]);

  const allColors = useMemo(() => {
    const s = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => s.add(v.color)));
    return Array.from(s);
  }, [products]);

  const allSizes = useMemo(() => {
    const s = new Set<string>();
    products.forEach((p) => p.variants.forEach((v) => s.add(v.size)));
    return Array.from(s);
  }, [products]);

  const filtered = useMemo(() => {
    let list = products.filter((p) => {
      if (urlParams.get('featured') === 'true' && !p.isFeatured) return false;
      if (urlParams.get('new') === 'true' && !p.isNewArrival) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.brandName || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (selectedBrand && String(p.brandId) !== selectedBrand) return false;
      const price = p.salePrice ?? p.regularPrice;
      if (price > maxPrice) return false;
      if (selectedColor && !p.variants.some((v) => v.color === selectedColor)) return false;
      if (selectedSize && !p.variants.some((v) => v.size === selectedSize)) return false;
      if (minRating > 0 && p.avgRating < minRating) return false;
      if (inStockOnly && p.totalStock <= 0) return false;
      if (discountOnly && p.salePrice === null) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      const pa = a.salePrice ?? a.regularPrice;
      const pb = b.salePrice ?? b.regularPrice;
      if (sortBy === 'price_asc') return pa - pb;
      if (sortBy === 'price_desc') return pb - pa;
      if (sortBy === 'best_selling') return Number(b.isBestSeller) - Number(a.isBestSeller) || b.id - a.id;
      if (sortBy === 'popular') return Number(b.isTrending) - Number(a.isTrending) || b.reviewCount - a.reviewCount;
      if (sortBy === 'top_rated') return b.avgRating - a.avgRating || b.reviewCount - a.reviewCount;
      return b.id - a.id;
    });

    return list;
  }, [products, urlParams, search, selectedBrand, maxPrice, selectedColor, selectedSize, minRating, inStockOnly, discountOnly, sortBy]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedProducts = filtered.slice((page - 1) * pageSize, page * pageSize);

  const resetFilters = () => {
    setSearch('');
    setSelectedBrand('');
    setSelectedColor('');
    setSelectedSize('');
    setMaxPrice(25000);
    setMinRating(0);
    setInStockOnly(false);
    setDiscountOnly(false);
    setPage(1);
  };

  const FilterPanel = (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-[#081C15]">Filters</h3>
        <button type="button" onClick={resetFilters} className="text-xs text-[#C8102E] hover:underline font-medium">
          Reset all
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A6C64] mb-2">Search</label>
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by keyword..."
          className="w-full px-3 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A6C64] mb-2">Brand</label>
        <select
          value={selectedBrand}
          onChange={(e) => {
            setSelectedBrand(e.target.value);
            setPage(1);
          }}
          className="w-full px-3 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs focus:outline-none focus:border-[#006A4E]"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="font-semibold uppercase tracking-wider text-[#5A6C64]">Max Price</span>
          <span className="font-mono-num font-semibold text-[#006A4E]">{formatBDT(maxPrice)}</span>
        </div>
        <input
          type="range"
          min={1500}
          max={25000}
          step={500}
          value={maxPrice}
          onChange={(e) => {
            setMaxPrice(Number(e.target.value));
            setPage(1);
          }}
          className="w-full accent-[#006A4E]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A6C64] mb-1.5">Color</label>
          <select
            value={selectedColor}
            onChange={(e) => {
              setSelectedColor(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs"
          >
            <option value="">Any</option>
            {allColors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A6C64] mb-1.5">Size</label>
          <select
            value={selectedSize}
            onChange={(e) => {
              setSelectedSize(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs"
          >
            <option value="">Any</option>
            {allSizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A6C64] mb-1.5">Minimum Rating</label>
        <select
          value={minRating}
          onChange={(e) => {
            setMinRating(Number(e.target.value));
            setPage(1);
          }}
          className="w-full px-3 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs"
        >
          <option value={0}>All Ratings</option>
          <option value={4}>4★ & above</option>
          <option value={4.5}>4.5★ & above</option>
        </select>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-[#DFE4DF]">
        <label className="flex items-center gap-2 text-xs text-[#2D3F38] cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#006A4E]"
          />
          <span>In Stock Only</span>
        </label>
        <label className="flex items-center gap-2 text-xs text-[#2D3F38] cursor-pointer">
          <input
            type="checkbox"
            checked={discountOnly}
            onChange={(e) => {
              setDiscountOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#006A4E]"
          />
          <span>On Sale / Discounted</span>
        </label>
      </div>
    </div>
  );

  return (
    <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DFE4DF]">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#C8102E] uppercase">SHOKH CATALOG</p>
          <h1 className="mt-1 text-3xl font-bold text-[#081C15]">
            {urlParams.get('featured') === 'true'
              ? 'Featured Collection'
              : urlParams.get('new') === 'true'
                ? 'New Arrivals'
                : discountOnly
                  ? 'Special Offers'
                  : 'All Products'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs font-medium"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
          </button>

          <span className="text-xs font-mono-num text-[#5A6C64]">{filtered.length} products</span>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 bg-white border border-[#DFE4DF] rounded-lg text-xs font-medium text-[#10201A] focus:outline-none focus:border-[#006A4E]"
          >
            <option value="latest">Sort: Latest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="best_selling">Best Selling</option>
            <option value="popular">Most Popular</option>
            <option value="top_rated">Top Rated</option>
          </select>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-[#DFE4DF] rounded-xl p-6 self-start sticky top-24">
          {FilterPanel}
        </aside>

        <section className="lg:col-span-9">
          {pagedProducts.length === 0 ? (
            <div className="bg-white border border-[#DFE4DF] rounded-xl p-12 text-center">
              <p className="text-base font-semibold text-[#10201A]">No matching products found</p>
              <p className="text-sm text-[#5A6C64] mt-1">Try broadening your price ceiling or clearing active filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {pagedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setPage(pageNum)}
                    className={`w-9 h-9 rounded-lg text-xs font-mono-num font-medium border transition-colors ${
                      page === pageNum
                        ? 'bg-[#006A4E] text-white border-[#006A4E]'
                        : 'bg-white text-[#2D3F38] border-[#DFE4DF] hover:border-[#006A4E]'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#081C15]/50" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative z-10 w-80 max-w-full bg-white h-full p-6 overflow-y-auto">
            <div className="flex justify-end mb-4">
              <button type="button" onClick={() => setMobileFiltersOpen(false)} className="p-1 text-[#5A6C64]">
                <X className="w-5 h-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </main>
  );
};
