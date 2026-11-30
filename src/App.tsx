import React from 'react';
import { MessageCircle } from 'lucide-react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { QuickViewModal } from './components/QuickViewModal';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { CmsPage } from './pages/CmsPage';
import { AdminDashboard } from './pages/AdminDashboard';

const AppRouter: React.FC = () => {
  const { route } = useStore();
  const pathname = route.split('?')[0] || '/';

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return <AdminDashboard />;
  }

  let view: React.ReactNode = <HomePage />;
  if (pathname === '/shop') {
    view = <ShopPage />;
  } else if (pathname.startsWith('/product/')) {
    const slug = pathname.replace('/product/', '').split('/')[0];
    view = <ProductDetailPage slug={slug} />;
  } else if (pathname === '/checkout') {
    view = <CheckoutPage />;
  } else if (pathname === '/track') {
    view = <TrackOrderPage />;
  } else if (pathname === '/account') {
    view = <AccountPage />;
  } else if (pathname.startsWith('/pages/')) {
    const slug = pathname.replace('/pages/', '').split('/')[0];
    view = <CmsPage slug={slug} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F1] text-[#10201A]">
      <Navbar />
      <div className="flex-1">{view}</div>
      <Footer />
      <CartDrawer />
      <AuthModal />
      <QuickViewModal />

      {/* Compact Floating WhatsApp Support Button (01601378598) */}
      <a
        href="https://wa.me/8801601378598?text=Hello%20SHOKH%20Bangladesh%2C%20I%20need%20help%20with%20an%20order."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with SHOKH Support on WhatsApp 01601378598"
        className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#006A4E] hover:bg-[#054D39] text-white shadow-lg border border-[#C8922A]/40 transition-colors no-print"
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span className="text-xs font-medium tracking-wide hidden sm:inline">WhatsApp · 01601378598</span>
      </a>
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}
