import React from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const Footer: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <footer className="bg-[#081C15] text-white border-t border-[#006A4E]/50 no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C8102E] inline-block" />
            <span className="text-xl font-bold tracking-[0.18em]">SHOKH</span>
          </div>
          <p className="mt-4 text-sm text-[#C7D3CC] leading-relaxed max-w-xs">
            Curated apparel, watches, acoustic audio, footwear, and botanical care delivered across all 64 districts of Bangladesh.
          </p>
          <p className="mt-4 text-xs text-[#90A69B]">{settings.storeAddress}</p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C8922A] mb-4">Shop</h4>
          <ul className="space-y-2.5 text-sm text-[#DCE5DF]">
            {[
              { label: 'All Products', path: '/shop' },
              { label: 'Featured Collection', path: '/shop?featured=true' },
              { label: 'New Arrivals', path: '/shop?new=true' },
              { label: 'Special Offers', path: '/shop?offers=true' },
              { label: 'Checkout', path: '/checkout' },
              { label: 'Admin Portal', path: '/admin' },
            ].map((item) => (
              <li key={item.path}>
                <a
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.path);
                  }}
                  className="hover:text-[#C8922A] transition-colors"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C8922A] mb-4">Customer Care</h4>
          <ul className="space-y-2.5 text-sm text-[#DCE5DF]">
            {[
              { label: 'Track Order', path: '/track' },
              { label: 'About SHOKH', path: '/pages/about' },
              { label: 'Contact & Flagship', path: '/pages/contact' },
              { label: 'Return & Exchange Policy', path: '/pages/returns' },
              { label: 'Privacy Policy', path: '/pages/privacy' },
              { label: 'Terms & Conditions', path: '/pages/terms' },
            ].map((item) => (
              <li key={item.path}>
                <a
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.path);
                  }}
                  className="hover:text-[#C8922A] transition-colors"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C8922A] mb-4">
            Bangladesh Support & Checkout
          </h4>
          <p className="text-sm text-[#DCE5DF]">{settings.storeEmail}</p>
          <a
            href="tel:+8801601378598"
            className="inline-flex items-center gap-1.5 text-sm font-mono-num text-[#DCE5DF] hover:text-[#C8922A] mt-1.5"
          >
            <Phone className="w-3.5 h-3.5 text-[#C8922A]" />
            <span>{settings.storePhone || '+880 1601-378598'}</span>
          </a>

          <div className="mt-3">
            <a
              href="https://wa.me/8801601378598?text=Hello%20SHOKH%20Bangladesh%2C%20I%20would%20like%20assistance."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#006A4E] hover:bg-[#C8102E] text-white text-xs font-medium transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Support · 01601378598</span>
            </a>
          </div>

          <div className="mt-5 text-xs text-[#90A69B] space-y-1">
            <p>Supported Payments: Cash on Delivery · WhatsApp Transfer · bKash · Nagad · SSLCommerz · Cards</p>
            <p>Currency: Bangladeshi Taka (BDT ৳)</p>
          </div>
        </div>
      </div>

      <div className="border-t border-[#006A4E]/40 px-4 sm:px-8 py-5">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#90A69B]">
          <p>© {new Date().getFullYear()} {settings.storeName} Bangladesh. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white transition-colors"
            >
              Sitemap
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="hover:text-white transition-colors"
            >
              Admin Console
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
