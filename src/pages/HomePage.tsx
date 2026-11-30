import React, { useMemo, useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { COPY } from '../lib/bdData';

export const HomePage: React.FC = () => {
  const { lang, banners, products, featuredReviews, navigate, apiFetch, notify } = useStore();
  const [activeTab, setActiveTab] = useState<'all' | 'trending' | 'bestsellers' | 'new' | 'offers'>('all');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const t = COPY[lang];
  const heroBanner = banners.find((b) => b.placement === 'hero') || banners[0];
  const promoBanner = banners.find((b) => b.placement === 'promo') || banners[1];

  const tabProducts = useMemo(() => {
    let list = products;
    if (activeTab === 'trending') list = products.filter((p) => p.isTrending);
    else if (activeTab === 'bestsellers') list = products.filter((p) => p.isBestSeller);
    else if (activeTab === 'new') list = products.filter((p) => p.isNewArrival);
    else if (activeTab === 'offers') list = products.filter((p) => p.salePrice !== null);
    return list.slice(0, 8);
  }, [activeTab, products]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      setNewsletterEmail('');
      notify(res.message, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Subscription failed', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <main>
      {/* Section 1: Full-Width Panoramic Hero Banner & Compact CTA Bar */}
      <section className="bg-white border-b border-[#DFE4DF]">
        <div className="max-w-[1440px] mx-auto">
          <div
            onClick={() => navigate(heroBanner?.ctaLink || '/shop')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate(heroBanner?.ctaLink || '/shop');
              }
            }}
            aria-label={heroBanner?.title || 'SHOKH Seasonal Banner'}
            className="w-full bg-[#F7F6F1] overflow-hidden cursor-pointer group"
          >
            <img
              src={heroBanner?.imageUrl || '/assets/aistudio/image_7ba76d07.png'}
              alt={heroBanner?.title || 'SHOKH Bangladesh Hero Banner'}
              referrerPolicy="no-referrer"
              className="w-full h-auto block object-contain transition-transform duration-500 group-hover:scale-[1.01]"
            />
          </div>

          <div className="px-6 sm:px-10 lg:px-12 py-8 border-t border-[#EFECE4] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#C8102E] uppercase">
                SHOKH DHAKA ATELIER · 2026
              </p>
              <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-[#081C15] leading-[1.12] text-balance">
                {lang === 'bn' && heroBanner?.titleBn ? heroBanner.titleBn : heroBanner?.title || t.heroHeadline}
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[#2D3F38] leading-relaxed">
                {lang === 'bn' && heroBanner?.subtitleBn ? heroBanner.subtitleBn : heroBanner?.subtitle || t.heroSubhead}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-4 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(heroBanner?.ctaLink || '/shop')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#C8102E] transition-colors whitespace-nowrap"
                >
                  <span>{heroBanner?.ctaText || t.exploreCollection}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop?offers=true')}
                  className="px-5 py-3 rounded-lg border border-[#DFE4DF] text-sm font-medium text-[#10201A] hover:border-[#006A4E] hover:text-[#006A4E] transition-colors whitespace-nowrap"
                >
                  Seasonal Offers
                </button>
              </div>
            </div>
          </div>

          <div className="px-6 sm:px-10 lg:px-12 py-4 bg-[#F7F6F1]/60 border-t border-[#EFECE4] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#5A6C64]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#006A4E]">64 Districts</span>
              <span>· Nationwide Courier</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#006A4E]">BDT Checkout</span>
              <span>· WhatsApp · bKash · Nagad · COD</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#006A4E]">7-Day Returns</span>
              <span>· Verified Quality</span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Curated Collection Tabs & Product Grid */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#081C15]">{t.curatedCatalog}</h2>
            <p className="text-sm text-[#5A6C64] mt-1">
              Real-time inventory synchronized across SHOKH Dhaka studio and nationwide fulfillment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DFE4DF] rounded-lg self-start">
            {[
              { key: 'all', label: 'Featured' },
              { key: 'trending', label: 'Trending' },
              { key: 'bestsellers', label: 'Best Sellers' },
              { key: 'new', label: 'New Arrivals' },
              { key: 'offers', label: 'Special Offers' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.key
                    ? 'bg-[#006A4E] text-white'
                    : 'text-[#2D3F38] hover:text-[#006A4E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {tabProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#006A4E] text-sm font-medium text-[#006A4E] hover:bg-[#006A4E] hover:text-white transition-colors"
          >
            <span>{t.shopAll}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Section 3: Promotional Spotlight & Verified Reviews */}
      <section className="bg-white border-y border-[#DFE4DF]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden aspect-[4/3] bg-[#EFECE4] relative">
            <img
              src={promoBanner?.imageUrl || '/src/assets/images/product_watch_chronograph_1796057531013.jpg'}
              alt={promoBanner?.title || 'Autumn Atelier Capsule'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#081C15]/85 via-[#081C15]/30 to-transparent flex flex-col justify-end p-8 text-white">
              <p className="text-xs tracking-[0.18em] uppercase text-[#C8922A] font-semibold">LIMITED RELEASE</p>
              <h3 className="mt-1 text-2xl sm:text-3xl font-bold">
                {lang === 'bn' && promoBanner?.titleBn ? promoBanner.titleBn : promoBanner?.title || 'Autumn Atelier Capsule'}
              </h3>
              <p className="mt-2 text-sm text-[#DCE5DF] max-w-md">
                {lang === 'bn' && promoBanner?.subtitleBn ? promoBanner.subtitleBn : promoBanner?.subtitle}
              </p>
              <button
                type="button"
                onClick={() => navigate(promoBanner?.ctaLink || '/shop?offers=true')}
                className="mt-5 self-start px-5 py-2.5 rounded-lg bg-[#C8102E] text-white text-xs font-semibold hover:bg-[#A50D26] transition-colors"
              >
                {promoBanner?.ctaText || 'Shop Offers'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[#081C15]">{t.customerVoices}</h2>
              <p className="text-sm text-[#5A6C64] mt-1">
                Verified feedback from shoppers across Dhaka, Chattogram, and Sylhet.
              </p>
            </div>

            <div className="divide-y divide-[#DFE4DF] border-y border-[#DFE4DF]">
              {featuredReviews.slice(0, 3).map((rev) => (
                <div key={rev.id} className="py-4">
                  <div className="flex items-center justify-between text-xs text-[#5A6C64]">
                    <span className="font-semibold text-[#10201A]">
                      {rev.userName} · <span className="font-normal text-[#5A6C64]">{rev.productName}</span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[#C8922A]">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[#10201A]">{rev.title}</p>
                  <p className="mt-1 text-xs text-[#2D3F38] leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Journal / Social Showcase & Newsletter */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">@SHOKH.BD</p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#081C15]">{t.newsletterTitle}</h2>
          <p className="mt-2 text-sm text-[#2D3F38] leading-relaxed">{t.newsletterSub}</p>

          <form onSubmit={handleSubscribe} className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 px-4 py-3 bg-white border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="px-6 py-3 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#C8102E] transition-colors whitespace-nowrap"
            >
              {subscribing ? 'Joining...' : t.subscribe}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            '/src/assets/images/product_jacket_overshirt_1796057530517.jpg',
            '/src/assets/images/product_headphones_studio_1796057530916.jpg',
            '/src/assets/images/product_sneakers_minimal_1796057532717.jpg',
            '/src/assets/images/product_serum_botanical_1796057532702.jpg',
          ].map((src, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => navigate('/shop')}
              className="aspect-square rounded-xl overflow-hidden bg-[#EFECE4] group"
            >
              <img
                src={src}
                alt={`SHOKH Lookbook ${idx + 1}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </button>
          ))}
        </div>
      </section>
    </main>
  );
};
