import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  Language,
  Product,
  ProductVariant,
  Review,
  ShippingMethod,
  ShippingZone,
  StoreSettings,
  User,
} from '../types/shokh';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export interface RealtimeEvent {
  type: 'db:change' | 'user:change' | 'order:update' | 'connected' | 'auth:ack';
  entity?: string;
  action?: 'create' | 'update' | 'delete';
  id?: string | number | null;
  scope?: 'public' | 'admin' | 'user';
  orderNumber?: string;
  ts?: number;
}

interface StoreContextValue {
  route: string;
  navigate: (to: string) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  loading: boolean;
  authLoading: boolean;
  realtimeConnected: boolean;
  subscribeDbEvents: (cb: (ev: RealtimeEvent) => void) => () => void;
  subscribeOrderRealtime: (orderNumber: string | null) => void;
  settings: StoreSettings;
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  products: Product[];
  shippingMethods: ShippingMethod[];
  shippingZones: ShippingZone[];
  featuredReviews: Review[];
  refreshStorefront: () => Promise<void>;
  user: User | null;
  token: string | null;
  setSession: (token: string | null, user: User | null) => void;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, variant?: ProductVariant | null, qty?: number, openDrawer?: boolean) => void;
  updateCartQty: (productId: number, variantId: number | null, qty: number) => void;
  removeFromCart: (productId: number, variantId: number | null) => void;
  clearCart: () => void;
  wishlistIds: number[];
  toggleWishlist: (productId: number) => Promise<void>;
  quickViewProduct: Product | null;
  setQuickViewProduct: (p: Product | null) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authInitialMode: 'login' | 'register';
  setAuthInitialMode: (mode: 'login' | 'register') => void;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'SHOKH',
  storeEmail: 'support@shokh.com.bd',
  storePhone: '+880 1601-378598',
  storeAddress: 'House 42, Road 11, Banani, Dhaka 1213',
  currency: 'BDT',
  currencySymbol: '৳',
  taxRate: 0,
  freeShippingThreshold: 5000,
  announcementText: 'Complimentary Express Delivery across Bangladesh on orders over ৳5,000',
  announcementTextBn: '৳৫,০০০+ অর্ডারে সারা বাংলাদেশে ফ্রি এক্সপ্রেস ডেলিভারি',
  seoTitle: 'SHOKH – Discover Your Style. Shop Your Passion.',
  seoDescription: 'Explore curated fashion, watches, electronics, footwear, and beauty essentials on SHOKH.',
  socialLinks: {
    instagram: 'https://instagram.com/shokh.bd',
    facebook: 'https://facebook.com/shokh.bd',
    youtube: 'https://youtube.com/@shokhbd',
  },
  paymentGateways: {
    codEnabled: true,
    whatsappEnabled: true,
    bkashEnabled: true,
    nagadEnabled: true,
    sslcommerzEnabled: true,
    cardEnabled: true,
  },
  notificationsEnabled: true,
};

const PUBLIC_STOREFRONT_ENTITIES = new Set([
  'products',
  'categories',
  'brands',
  'inventory',
  'content',
  'shipping',
  'reviews',
  'settings',
]);

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [lang, setLang] = useState<Language>('en');
  const [loading, setLoading] = useState<boolean>(true);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);
  const [featuredReviews, setFeaturedReviews] = useState<Review[]>([]);

  // Auth token kept strictly in JS memory; persistent browser sessions use HttpOnly cookie
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState<boolean>(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string | null>(null);
  const trackedOrderRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);
  const listenersRef = useRef<Set<(ev: RealtimeEvent) => void>>(new Set());

  tokenRef.current = token;
  userRef.current = user;

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const refreshStorefront = useCallback(async () => {
    try {
      const res = await fetch('/api/storefront/init', { cache: 'no-store', credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setSettings(data.settings || DEFAULT_SETTINGS);
      setCategories(data.categories || []);
      setBrands(data.brands || []);
      setBanners(data.banners || []);
      setProducts(data.products || []);
      setShippingMethods(data.shippingMethods || []);
      setShippingZones(data.shippingZones || []);
      setFeaturedReviews(data.featuredReviews || []);
    } catch (err) {
      console.error('Failed to load storefront data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStorefront();
  }, [refreshStorefront]);

  // Restore session across page refreshes via HttpOnly cookie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data.user) {
            setUser(data.user);
          }
        }
      } catch {
        // Not signed in
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep quickViewProduct synced with live catalog updates (or close if deleted)
  useEffect(() => {
    setQuickViewProduct((prev) => {
      if (!prev) return null;
      return products.find((p) => p.id === prev.id) || null;
    });
  }, [products]);

  const syncUserState = useCallback(async (authToken: string | null) => {
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const [cartRes, wlRes] = await Promise.all([
        fetch('/api/cart', { headers, credentials: 'include', cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/wishlist', { headers, credentials: 'include', cache: 'no-store' }).then((r) => r.json()),
      ]);
      if (Array.isArray(cartRes.items)) {
        setCart(cartRes.items);
      }
      if (Array.isArray(wlRes.productIds)) {
        setWishlistIds(wlRes.productIds);
      }
    } catch {
      // Ignore transient fetch issue on session hydrate
    }
  }, []);

  const subscribeDbEvents = useCallback((cb: (ev: RealtimeEvent) => void) => {
    listenersRef.current.add(cb);
    return () => {
      listenersRef.current.delete(cb);
    };
  }, []);

  const subscribeOrderRealtime = useCallback((orderNumber: string | null) => {
    const clean = orderNumber ? orderNumber.trim().toUpperCase() : null;
    trackedOrderRef.current = clean;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'subscribe_order', orderNumber: clean }));
    }
  }, []);

  // Real-time WebSocket connection to /ws with exponential backoff reconnect
  useEffect(() => {
    let unmounted = false;
    let attempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let storefrontDebounce: ReturnType<typeof setTimeout> | null = null;
    let hasConnectedOnce = false;

    const scheduleStorefrontSync = () => {
      if (storefrontDebounce) clearTimeout(storefrontDebounce);
      storefrontDebounce = setTimeout(() => {
        refreshStorefront();
      }, 120);
    };

    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setRealtimeConnected(true);
        if (tokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
        }
        if (trackedOrderRef.current) {
          ws.send(JSON.stringify({ type: 'subscribe_order', orderNumber: trackedOrderRef.current }));
        }
        if (hasConnectedOnce) {
          refreshStorefront();
        }
        hasConnectedOnce = true;
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as RealtimeEvent;
          if (msg.type === 'db:change') {
            if (msg.scope === 'public' || (msg.entity && PUBLIC_STOREFRONT_ENTITIES.has(msg.entity))) {
              scheduleStorefrontSync();
            }
          } else if (msg.type === 'user:change') {
            if ((msg.entity === 'cart' || msg.entity === 'wishlist') && (tokenRef.current || userRef.current)) {
              syncUserState(tokenRef.current);
            }
          }
          for (const cb of listenersRef.current) {
            cb(msg);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setRealtimeConnected(false);
        if (!unmounted) {
          const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
          attempt += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (storefrontDebounce) clearTimeout(storefrontDebounce);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [refreshStorefront, syncUserState]);

  // Re-authenticate WS socket whenever session changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'auth', token: token || null }));
    }
  }, [token, user]);

  const setSession = useCallback((newToken: string | null, newUser: User | null) => {
    setToken(newToken);
    setUser(newUser);
  }, []);

  // Sync cart & wishlist from backend when user logs in or refreshes
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const [cartRes, wlRes] = await Promise.all([
          fetch('/api/cart', { headers, credentials: 'include', cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/wishlist', { headers, credentials: 'include', cache: 'no-store' }).then((r) => r.json()),
        ]);
        if (Array.isArray(cartRes.items) && cartRes.items.length > 0) {
          setCart(cartRes.items);
        }
        if (Array.isArray(wlRes.productIds)) {
          setWishlistIds(wlRes.productIds);
        }
      } catch {
        // Ignore transient fetch issue on session hydrate
      }
    })();
  }, [token, user]);

  const syncCartToServer = useCallback(
    async (nextCart: CartItem[]) => {
      if (!user && !token) return;
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        await fetch('/api/cart', {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            items: nextCart.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          }),
        });
      } catch {
        // Non-blocking sync
      }
    },
    [token, user]
  );

  const addToCart = useCallback(
    (product: Product, variant?: ProductVariant | null, qty = 1, openDrawer = true) => {
      const selectedVar = variant || product.variants[0] || null;
      if (selectedVar && selectedVar.stockQuantity <= 0) {
        notify('This selected variant is currently out of stock.', 'error');
        return;
      }
      const maxStock = selectedVar ? selectedVar.stockQuantity : product.totalStock;
      if (maxStock <= 0) {
        notify('This item is currently out of stock.', 'error');
        return;
      }

      const unitPrice =
        selectedVar?.priceOverride ?? product.salePrice ?? product.regularPrice;

      setCart((prev) => {
        const idx = prev.findIndex(
          (item) => item.productId === product.id && item.variantId === (selectedVar?.id ?? null)
        );
        let next: CartItem[];
        if (idx >= 0) {
          const existing = prev[idx];
          const nextQty = Math.min(maxStock, existing.quantity + qty);
          next = prev.map((it, i) => (i === idx ? { ...it, quantity: nextQty, stockQuantity: maxStock } : it));
        } else {
          next = [
            ...prev,
            {
              productId: product.id,
              variantId: selectedVar?.id ?? null,
              quantity: Math.min(maxStock, qty),
              productName: product.name,
              productSlug: product.slug,
              variantLabel: selectedVar ? `${selectedVar.color} · ${selectedVar.size}` : 'Standard',
              sku: selectedVar?.sku || product.sku,
              unitPrice,
              regularPrice: product.regularPrice,
              stockQuantity: maxStock,
              imageUrl: product.images[0]?.url || '',
            },
          ];
        }
        syncCartToServer(next);
        return next;
      });
      notify(`${product.name} added to your bag`, 'success');
      if (openDrawer) setCartOpen(true);
    },
    [notify, syncCartToServer]
  );

  const updateCartQty = useCallback(
    (productId: number, variantId: number | null, qty: number) => {
      setCart((prev) => {
        const next = prev
          .map((it) => {
            if (it.productId === productId && it.variantId === variantId) {
              const clamped = Math.max(0, Math.min(it.stockQuantity || 99, qty));
              return clamped === 0 ? null : { ...it, quantity: clamped };
            }
            return it;
          })
          .filter((x): x is CartItem => x !== null);
        syncCartToServer(next);
        return next;
      });
    },
    [syncCartToServer]
  );

  const removeFromCart = useCallback(
    (productId: number, variantId: number | null) => {
      setCart((prev) => {
        const next = prev.filter((it) => !(it.productId === productId && it.variantId === variantId));
        syncCartToServer(next);
        return next;
      });
    },
    [syncCartToServer]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    syncCartToServer([]);
  }, [syncCartToServer]);

  const toggleWishlist = useCallback(
    async (productId: number) => {
      if (user || token) {
        try {
          const res = await apiFetch<{ saved: boolean }>('/api/wishlist/toggle', {
            method: 'POST',
            body: JSON.stringify({ productId }),
          });
          setWishlistIds((prev) =>
            res.saved ? [...new Set([...prev, productId])] : prev.filter((id) => id !== productId)
          );
          notify(res.saved ? 'Saved to your wishlist' : 'Removed from wishlist', 'info');
          return;
        } catch (err: unknown) {
          notify(err instanceof Error ? err.message : 'Wishlist update failed', 'error');
          return;
        }
      }
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        notify(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'info');
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [apiFetch, notify, token, user]
  );

  const logout = useCallback(async () => {
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) headers.Authorization = `Bearer ${token}`;
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers,
      credentials: 'include',
    }).catch(() => {});
    setToken(null);
    setUser(null);
    setWishlistIds([]);
    notify('Signed out of SHOKH', 'info');
  }, [notify, token]);

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        lang,
        setLang,
        loading,
        authLoading,
        realtimeConnected,
        subscribeDbEvents,
        subscribeOrderRealtime,
        settings,
        categories,
        brands,
        banners,
        products,
        shippingMethods,
        shippingZones,
        featuredReviews,
        refreshStorefront,
        user,
        token,
        setSession,
        logout,
        apiFetch,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        quickViewProduct,
        setQuickViewProduct,
        authModalOpen,
        setAuthModalOpen,
        authInitialMode,
        setAuthInitialMode,
        notify,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 rounded-lg shadow-lg border text-sm font-medium flex items-center justify-between gap-3 transition-all duration-200 ${
              t.tone === 'error'
                ? 'bg-[#081C15] text-white border-[#C8102E]'
                : t.tone === 'success'
                  ? 'bg-[#081C15] text-white border-[#006A4E]'
                  : 'bg-white text-[#10201A] border-[#DFE4DF]'
            }`}
          >
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
