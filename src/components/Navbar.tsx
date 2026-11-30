import React, { useMemo, useState } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { COPY, formatBDT } from '../lib/bdData';

export const Navbar: React.FC = () => {
  const {
    lang,
    setLang,
    settings,
    products,
    cart,
    setCartOpen,
    wishlistIds,
    user,
    setAuthModalOpen,
    setAuthInitialMode,
    navigate,
  } = useStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const t = COPY[lang];
  const bagCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.nameBn.toLowerCase().includes(q) ||
          (p.brandName || '').toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [products, searchQuery]);

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    navigate(path);
  };

  return (
    <div className="sticky top-0 z-40 no-print">
      {!bannerDismissed && (
        <div className="bg-[#006A4E] text-white h-9 px-4 flex items-center justify-between text-xs border-b border-[#C8922A]/40">
          <div className="w-6" />
          <p className="truncate text-center font-medium tracking-wide">
            {lang === 'bn' ? settings.announcementTextBn : settings.announcementText}
          </p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="text-white/75 hover:text-white p-1 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-white/95 backdrop-blur-md border-b border-[#DFE4DF]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#10201A] hover:text-[#006A4E]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/');
              }}
              className="text-xl font-bold tracking-[0.18em] text-[#081C15] whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-[#C8102E] inline-block shrink-0" />
              <span>SHOKH</span>
            </a>
          </div>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#2D3F38]">
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/shop');
              }}
              className="hover:text-[#006A4E] transition-colors whitespace-nowrap shrink-0"
            >
              {t.shop}
            </a>
            <a
              href="/shop?featured=true"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/shop?featured=true');
              }}
              className="hover:text-[#006A4E] transition-colors whitespace-nowrap shrink-0"
            >
              {t.collections}
            </a>
            <a
              href="/shop?new=true"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/shop?new=true');
              }}
              className="hover:text-[#006A4E] transition-colors whitespace-nowrap shrink-0"
            >
              {t.newArrivals}
            </a>
            <a
              href="/track"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/track');
              }}
              className="hover:text-[#006A4E] transition-colors whitespace-nowrap shrink-0"
            >
              {t.trackOrder}
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                handleNav('/admin');
              }}
              className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0"
            >
              {t.admin}
            </a>
          </nav>

          {/* Zone 3: Compact Storefront Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              className="px-2 py-1 text-xs font-medium text-[#2D3F38] hover:text-[#006A4E] border border-[#DFE4DF] rounded transition-colors whitespace-nowrap shrink-0"
              aria-label="Switch Language"
            >
              {lang === 'en' ? 'BN' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="p-2 text-[#10201A] hover:text-[#006A4E] transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => handleNav('/account?tab=wishlist')}
              aria-label="Wishlist"
              className="relative p-2 text-[#10201A] hover:text-[#C8102E] transition-colors hidden sm:inline-flex"
            >
              <Heart className="w-[18px] h-[18px]" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1 right-1 text-[10px] font-mono-num font-semibold text-[#C8102E]">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (user) {
                  handleNav('/account');
                } else {
                  setAuthInitialMode('login');
                  setAuthModalOpen(true);
                }
              }}
              aria-label="Account"
              className="p-2 text-[#10201A] hover:text-[#006A4E] transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0"
            >
              <User className="w-[18px] h-[18px]" />
              <span className="hidden md:inline max-w-[100px] truncate">
                {user ? user.name.split(' ')[0] : t.account}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#006A4E] text-white text-xs font-medium hover:bg-[#C8102E] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t.bag}</span>
              <span className="font-mono-num tabular-nums">({bagCount})</span>
            </button>
          </div>
        </div>

        {/* Predictive Search Bar Dropdown */}
        {searchOpen && (
          <div className="border-t border-[#DFE4DF] bg-white px-4 sm:px-8 py-4">
            <div className="max-w-3xl mx-auto">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#5A6C64] absolute left-3.5" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      handleNav(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
                    }
                  }}
                  placeholder={t.searchPlaceholder}
                  className="w-full pl-10 pr-24 py-2.5 bg-[#F7F6F1] border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery.trim()) {
                      handleNav(`/shop?q=${encodeURIComponent(searchQuery.trim())}`);
                    }
                  }}
                  className="absolute right-2 px-3 py-1 bg-[#006A4E] text-white text-xs font-medium rounded hover:bg-[#C8102E] transition-colors"
                >
                  Search
                </button>
              </div>
              {searchResults.length > 0 && (
                <div className="mt-3 divide-y divide-[#EFECE4] border border-[#DFE4DF] rounded-lg bg-white overflow-hidden">
                  {searchResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleNav(`/product/${p.slug}`)}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-[#F7F6F1] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={p.images[0]?.url}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 object-cover rounded bg-[#F7F6F1] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#10201A] truncate">{p.name}</p>
                          <p className="text-xs text-[#5A6C64] truncate">
                            {p.brandName || 'SHOKH'} · {p.sku}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-mono-num font-medium text-[#006A4E] shrink-0 ml-4">
                        {formatBDT(p.salePrice ?? p.regularPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#DFE4DF] bg-white px-4 py-4 space-y-2">
            {[
              { label: t.shop, path: '/shop' },
              { label: t.collections, path: '/shop?featured=true' },
              { label: t.newArrivals, path: '/shop?new=true' },
              { label: t.trackOrder, path: '/track' },
              { label: t.wishlist, path: '/account?tab=wishlist' },
              { label: t.admin, path: '/admin' },
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#10201A] hover:bg-[#F7F6F1] hover:text-[#006A4E]"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>
    </div>
  );
};
