import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Sun,
  Tag,
  Trash2,
  Truck,
  Upload,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  CustomerGrowthChart,
  MonthlySalesBarChart,
  OrderStatusChart,
  ProductPerformanceChart,
  RevenueAreaChart,
} from '../components/AdminCharts';
import { BD_LOCATIONS, downloadCSV, downloadOrderInvoicePDF, downloadTextPDF, formatBDT } from '../lib/bdData';
import type { Banner, CmsPage, Coupon, Order, OrderStatus, Product, Role, StoreSettings, User } from '../types/shokh';

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'coupons'
  | 'content'
  | 'payments'
  | 'shipping'
  | 'reports'
  | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
  'Cancelled',
  'Returned',
  'Refunded',
];

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'products',
  'orders',
  'inventory',
  'customers',
  'coupons',
  'content',
  'payments',
  'shipping',
  'reports',
  'settings',
];

function getInitialAdminTab(): AdminTab {
  const param = new URLSearchParams(window.location.search).get('tab') as AdminTab | null;
  return param && VALID_ADMIN_TABS.includes(param) ? param : 'overview';
}

export const AdminDashboard: React.FC = () => {
  const {
    user,
    authLoading,
    setSession,
    logout,
    apiFetch,
    refreshStorefront,
    navigate,
    notify,
    realtimeConnected,
    subscribeDbEvents,
  } = useStore();

  const [darkMode, setDarkMode] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTabState] = useState<AdminTab>(getInitialAdminTab);
  const [globalSearch, setGlobalSearch] = useState('');

  const setActiveTab = useCallback((tab: AdminTab) => {
    setActiveTabState(tab);
    const targetUrl = tab === 'overview' ? '/admin' : `/admin?tab=${tab}`;
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.replaceState({}, '', targetUrl);
    }
  }, []);

  // Admin Gate / Claim State
  const [adminStatus, setAdminStatus] = useState<{
    hasAdmin: boolean;
    requiresInitialClaim: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);
  const [claimName, setClaimName] = useState('SHOKH Super Admin');
  const [claimEmail, setClaimEmail] = useState('ahnafhassanbro6767@gmail.com');
  const [claimPassword, setClaimPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Module Data
  const [overview, setOverview] = useState<any>(null);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminBrands, setAdminBrands] = useState<any[]>([]);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [inventoryData, setInventoryData] = useState<{ items: any[]; logs: any[] }>({ items: [], logs: [] });
  const [customers, setCustomers] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [paymentsData, setPaymentsData] = useState<{ payments: any[]; refunds: any[] }>({ payments: [], refunds: [] });
  const [shippingData, setShippingData] = useState<{ methods: any[]; zones: any[] }>({ methods: [], zones: [] });
  const [reviewsList, setReviewsList] = useState<any[]>([]);
  const [reportsData, setReportsData] = useState<any>(null);
  const [adminSettings, setAdminSettings] = useState<StoreSettings | null>(null);
  const [rolesData, setRolesData] = useState<{ roles: Role[]; permissions: any[] }>({ roles: [], permissions: [] });

  // Interactive Editors / Delete Modals
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [deleteProductTarget, setDeleteProductTarget] = useState<Product | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [trackingInput, setTrackingInput] = useState('');
  const [courierInput, setCourierInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [orderFilter, setOrderFilter] = useState('');
  const [stockModal, setStockModal] = useState<any>(null);
  const [stockAdjQty, setStockAdjQty] = useState(5);
  const [stockAdjReason, setStockAdjReason] = useState('Warehouse Restock');
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discountType: 'percentage',
    discountValue: 10,
    minOrderAmount: 1000,
    maxDiscount: 1000,
    startDate: '2026-01-01',
    expiryDate: '2027-12-31',
    usageLimit: 100,
    perCustomerLimit: 1,
  });
  const [newZone, setNewZone] = useState({
    division: 'Dhaka',
    district: 'Dhaka',
    deliveryCharge: 60,
    freeShippingThreshold: 5000,
    estimatedDays: '1-2 days',
  });
  const [editingPage, setEditingPage] = useState<CmsPage | null>(null);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [deleteBannerTarget, setDeleteBannerTarget] = useState<Banner | null>(null);
  const [newBanner, setNewBanner] = useState({
    title: '',
    titleBn: '',
    subtitle: '',
    ctaText: 'Explore Collection',
    ctaLink: '/shop',
    imageUrl: '/assets/aistudio/image_7ba76d07.png',
    placement: 'promo',
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [darkMode]);

  const checkAdminGate = useCallback(async () => {
    try {
      const st = await apiFetch<typeof adminStatus>('/api/auth/admin-status');
      setAdminStatus(st);
    } catch {
      // ignore
    }
  }, [apiFetch]);

  useEffect(() => {
    checkAdminGate();
  }, [checkAdminGate]);

  const hasAdminAccess = Boolean(user && (user.roleSlug === 'super_admin' || user.permissions.includes('admin.access')));

  const loadAllAdminData = useCallback(
    async (silent = false) => {
      if (!hasAdminAccess) return;
      try {
        const [ov, pr, ca, or, inv, cp, ct, py, sh, rv, st, rl] = await Promise.all([
          apiFetch('/api/admin/overview'),
          apiFetch<{ products: Product[] }>('/api/admin/products'),
          apiFetch<{ brands: any[] }>('/api/admin/categories'),
          apiFetch<{ orders: Order[] }>('/api/admin/orders'),
          apiFetch<{ items: any[]; logs: any[] }>('/api/admin/inventory'),
          apiFetch<{ coupons: Coupon[] }>('/api/admin/coupons'),
          apiFetch<{ banners: Banner[]; pages: CmsPage[] }>('/api/admin/content'),
          apiFetch<{ payments: any[]; refunds: any[] }>('/api/admin/payments'),
          apiFetch<{ methods: any[]; zones: any[] }>('/api/admin/shipping'),
          apiFetch<{ reviews: any[] }>('/api/admin/reviews'),
          apiFetch<{ settings: StoreSettings }>('/api/admin/settings'),
          apiFetch<{ roles: Role[]; permissions: any[] }>('/api/admin/roles'),
        ]);
        setOverview(ov);
        setAdminProducts(pr.products);
        setSelectedProductIds((prev) => prev.filter((id) => pr.products.some((p) => p.id === id)));
        setAdminBrands(ca.brands);
        setAdminOrders(or.orders);
        setInventoryData(inv);
        setCoupons(cp.coupons);
        setBanners(ct.banners);
        setCmsPages(ct.pages);
        setPaymentsData(py);
        setShippingData(sh);
        setReviewsList(rv.reviews);
        setAdminSettings(st.settings);
        setRolesData(rl);

        setSelectedOrder((prev) => {
          if (!prev) return null;
          return or.orders.find((o) => o.id === prev.id) || null;
        });

        apiFetch<{ customers: any[] }>('/api/admin/customers')
          .then((r) => setCustomers(r.customers))
          .catch(() => {});
        apiFetch('/api/admin/reports')
          .then(setReportsData)
          .catch(() => {});
      } catch (err: unknown) {
        if (!silent) {
          notify(err instanceof Error ? err.message : 'Failed to load admin console', 'error');
        }
      }
    },
    [apiFetch, hasAdminAccess, notify]
  );

  useEffect(() => {
    if (selectedOrder) {
      setTrackingInput(selectedOrder.trackingNumber || '');
      setCourierInput(selectedOrder.courierName || '');
      setNotesInput(selectedOrder.internalNotes || '');
    }
  }, [selectedOrder?.id, selectedOrder?.trackingNumber, selectedOrder?.courierName, selectedOrder?.internalNotes]);

  useEffect(() => {
    if (hasAdminAccess) {
      loadAllAdminData(false);
    }
  }, [hasAdminAccess, loadAllAdminData]);

  // Real-time WebSocket database sync for all admin tabs
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hasAdminAccess) return;
    const unsub = subscribeDbEvents((ev) => {
      if (ev.type === 'db:change') {
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
        syncTimerRef.current = setTimeout(() => {
          loadAllAdminData(true);
        }, 150);
      }
    });
    return () => {
      unsub();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [hasAdminAccess, loadAllAdminData, subscribeDbEvents]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify({ name: claimName, email: claimEmail, password: claimPassword }),
      });
      setSession(res.token, res.user);
      await checkAdminGate();
      notify('Super Admin account claimed and verified.', 'success');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Failed to claim Super Admin');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      if (res.user.roleSlug !== 'super_admin' && !res.user.permissions.includes('admin.access')) {
        throw new Error('This account does not have administrator privileges.');
      }
      setSession(res.token, res.user);
      notify(`Signed in as ${res.user.roleName}`, 'success');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/admin-passcode-login', {
        method: 'POST',
        body: JSON.stringify({ passcode: passcodeInput, email: loginEmail || undefined }),
      });
      setSession(res.token, res.user);
      notify('Authenticated with server passcode', 'success');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Passcode rejected');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUploadImage = async (file: File, onUrl: (url: string) => void) => {
    if (file.size > 2.2 * 1024 * 1024) {
      notify('Image must be under 2.2 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{ url: string }>('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({ fileName: file.name, dataUrl: reader.result }),
        });
        onUrl(res.url);
        notify('Image uploaded safely', 'success');
      } catch (err: unknown) {
        notify(err instanceof Error ? err.message : 'Upload failed', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const confirmDeleteProduct = async () => {
    if (!deleteProductTarget) return;
    setDeletingBusy(true);
    try {
      await apiFetch(`/api/admin/products/${deleteProductTarget.id}`, { method: 'DELETE' });
      if (editingProduct?.id === deleteProductTarget.id) {
        setEditingProduct(null);
      }
      setSelectedProductIds((prev) => prev.filter((id) => id !== deleteProductTarget.id));
      notify(`Deleted product "${deleteProductTarget.name}"`, 'success');
      setDeleteProductTarget(null);
      await Promise.all([loadAllAdminData(true), refreshStorefront()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to delete product', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const confirmBulkDeleteProducts = async () => {
    if (selectedProductIds.length === 0) return;
    setDeletingBusy(true);
    try {
      const res = await apiFetch<{ deletedCount: number }>('/api/admin/products/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedProductIds }),
      });
      if (editingProduct?.id && selectedProductIds.includes(editingProduct.id)) {
        setEditingProduct(null);
      }
      setSelectedProductIds([]);
      setBulkDeleteOpen(false);
      notify(`Deleted ${res.deletedCount} product(s)`, 'success');
      await Promise.all([loadAllAdminData(true), refreshStorefront()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to delete selected products', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return adminOrders.filter((o) => {
      if (orderFilter && o.orderStatus !== orderFilter) return false;
      if (globalSearch.trim()) {
        const q = globalSearch.toLowerCase();
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [adminOrders, orderFilter, globalSearch]);

  if (authLoading && !hasAdminAccess) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex items-center justify-center p-4">
        <div className="bg-white border border-[#DFE4DF] rounded-2xl px-8 py-6 text-center space-y-2 shadow-sm">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#006A4E] uppercase">SHOKH ADMIN</p>
          <p className="text-sm text-[#2D3F38]">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#DFE4DF] rounded-2xl p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">SHOKH ADMIN</p>
              <h1 className="text-2xl font-bold text-[#081C15] mt-1">
                {adminStatus?.requiresInitialClaim ? 'Claim Super Admin Access' : 'Administrator Sign In'}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-[#006A4E] hover:text-[#C8102E] font-medium"
            >
              Storefront
            </button>
          </div>

          {authError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#C8102E]">{authError}</div>}

          {adminStatus?.requiresInitialClaim ? (
            <form onSubmit={handleClaimAdmin} className="space-y-4">
              <p className="text-xs text-[#2D3F38] leading-relaxed">
                No administrator has been configured yet. Complete this one-time setup to claim the Super Admin role and lock admin registration.
              </p>
              <div>
                <label className="block text-xs font-medium text-[#2D3F38] mb-1">Admin Name</label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2D3F38] mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2D3F38] mb-1">Choose Strong Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="Create Super Admin password"
                  className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#C8102E] transition-colors"
              >
                {authBusy ? 'Initializing Super Admin...' : 'Claim Super Admin & Enter Dashboard'}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#2D3F38] mb-1">Username or Email</label>
                  <input
                    type="text"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="admin or staff@shokh.com.bd"
                    className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#2D3F38] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#C8102E] transition-colors"
                >
                  Sign In to Admin Console
                </button>
              </form>

              {adminStatus?.envPasscodeConfigured && (
                <form onSubmit={handlePasscodeLogin} className="pt-4 border-t border-[#DFE4DF] space-y-3">
                  <label className="block text-xs font-medium text-[#5A6C64]">Or Server Admin Passcode</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      required
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="ADMIN_PASSCODE"
                      className="flex-1 px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                    />
                    <button type="submit" className="px-4 py-2 bg-[#C8102E] text-white text-xs font-medium rounded-lg">
                      Unlock
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const navItems: { key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'products', label: 'Products', icon: Package },
    { key: 'orders', label: 'Orders', icon: ShoppingCart },
    { key: 'inventory', label: 'Inventory', icon: Boxes },
    { key: 'customers', label: 'Customers', icon: Users },
    { key: 'coupons', label: 'Coupons', icon: Tag },
    { key: 'content', label: 'Banners & CMS', icon: FileText },
    { key: 'payments', label: 'Payments', icon: CreditCard },
    { key: 'shipping', label: 'Shipping', icon: Truck },
    { key: 'reports', label: 'Reports', icon: BarChart3 },
    { key: 'settings', label: 'Settings & RBAC', icon: Settings },
  ];

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...editingProduct,
        tags:
          typeof editingProduct.tags === 'string'
            ? editingProduct.tags.split(',').map((s: string) => s.trim()).filter(Boolean)
            : editingProduct.tags,
      };
      if (editingProduct.id) {
        await apiFetch(`/api/admin/products/${editingProduct.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        notify('Product updated and synced to storefront', 'success');
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
        notify('New product published', 'success');
      }
      setEditingProduct(null);
      await Promise.all([loadAllAdminData(true), refreshStorefront()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F7F6F1] dark:bg-[#071410] text-[#10201A] dark:text-[#ECF2EE]">
      {/* Collapsible Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-20' : 'w-64'
        } bg-white dark:bg-[#0D201A] border-r border-[#DFE4DF] dark:border-[#1A352C] flex flex-col justify-between transition-all duration-200 shrink-0 no-print`}
      >
        <div>
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#DFE4DF] dark:border-[#1A352C]">
            {!collapsed && (
              <span className="font-bold tracking-[0.18em] text-base text-[#081C15] dark:text-white flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C8102E] inline-block" />
                <span>SHOKH</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label="Toggle sidebar"
              className="p-1.5 rounded-lg hover:bg-[#F7F6F1] dark:hover:bg-[#132C24]"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#006A4E] text-white'
                      : 'text-[#2D3F38] dark:text-[#9CB0A6] hover:bg-[#F7F6F1] dark:hover:bg-[#132C24] hover:text-[#081C15] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#DFE4DF] dark:border-[#1A352C] space-y-1">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full px-3 py-2 rounded-lg text-xs font-medium text-[#006A4E] dark:text-[#7FD1B9] hover:bg-[#F7F6F1] dark:hover:bg-[#132C24] text-left truncate"
          >
            {collapsed ? 'Shop' : 'View Storefront'}
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#C8102E] hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Admin Header */}
        <header className="h-16 bg-white dark:bg-[#0D201A] border-b border-[#DFE4DF] dark:border-[#1A352C] px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#5A6C64] dark:text-[#90A69B]">Admin /</span>
            <h1 className="text-sm font-semibold capitalize">{activeTab.replace('-', ' ')}</h1>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                realtimeConnected
                  ? 'border-[#006A4E]/30 bg-[#006A4E]/10 text-[#006A4E] dark:text-[#7FD1B9]'
                  : 'border-[#C8102E]/30 bg-[#C8102E]/10 text-[#C8102E]'
              }`}
              title="Real-time WebSocket database synchronization status"
            >
              {realtimeConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{realtimeConnected ? 'Live Sync' : 'Reconnecting'}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 text-[#5A6C64] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search orders or SKU..."
                className="pl-8 pr-3 py-1.5 bg-[#F7F6F1] dark:bg-[#132C24] border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg text-xs w-56 focus:outline-none focus:border-[#006A4E]"
              />
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              title="Low stock alerts"
              className="relative p-2 rounded-lg border border-[#DFE4DF] dark:border-[#1A352C] hover:border-[#006A4E]"
            >
              <Bell className="w-4 h-4" />
              {(overview?.kpis?.lowStockCount || 0) > 0 && (
                <span className="absolute -top-1 -right-1 px-1 text-[10px] font-mono-num bg-[#C8102E] text-white rounded">
                  {overview.kpis.lowStockCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[#DFE4DF] dark:border-[#1A352C]"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#C8922A]" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden md:block text-right text-xs pl-2 border-l border-[#DFE4DF] dark:border-[#1A352C]">
              <p className="font-semibold truncate max-w-[140px]">{user?.name}</p>
              <p className="text-[11px] text-[#5A6C64] dark:text-[#90A69B]">{user?.roleName}</p>
            </div>
          </div>
        </header>

        <main className="p-6 space-y-6 flex-1 overflow-y-auto">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', val: formatBDT(overview.kpis.totalRevenue) },
                  { label: 'Total Orders', val: overview.kpis.totalOrders },
                  { label: 'Total Products', val: overview.kpis.totalProducts },
                  { label: 'Registered Customers', val: overview.kpis.totalCustomers },
                  { label: 'Pending Orders', val: overview.kpis.pendingOrders },
                  { label: 'Delivered Orders', val: overview.kpis.completedOrders },
                  { label: 'Cancelled Orders', val: overview.kpis.cancelledOrders },
                  { label: 'Low Stock Variants', val: overview.kpis.lowStockCount },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-4"
                  >
                    <p className="text-xs text-[#5A6C64] dark:text-[#90A69B]">{kpi.label}</p>
                    <p className="mt-1.5 text-2xl font-bold font-mono-num text-[#081C15] dark:text-white">{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-3">Revenue Overview (BDT)</h2>
                  <RevenueAreaChart data={overview.charts.monthlySales} />
                </div>
                <div className="lg:col-span-5 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-3">Monthly Order Volume</h2>
                  <MonthlySalesBarChart data={overview.charts.monthlySales} />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-4">Order Statistics</h2>
                  <OrderStatusChart data={overview.charts.statusBreakdown} />
                </div>
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-4">Top-Selling Products</h2>
                  <ProductPerformanceChart data={overview.charts.topProducts} />
                </div>
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h2 className="text-sm font-semibold mb-4">Customer Growth</h2>
                  <CustomerGrowthChart data={overview.charts.customerGrowth} />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 overflow-x-auto">
                  <h2 className="text-sm font-semibold mb-3">Recent Orders</h2>
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                      <tr>
                        <th className="py-2">Order ID</th>
                        <th className="py-2">Customer</th>
                        <th className="py-2">Status</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                      {overview.recentOrders.map((o: Order) => (
                        <tr key={o.id} className="hover:bg-[#F7F6F1] dark:hover:bg-[#132C24]">
                          <td className="py-2.5 font-mono-num font-semibold">{o.orderNumber}</td>
                          <td className="py-2.5">{o.customerName}</td>
                          <td className="py-2.5">{o.orderStatus}</td>
                          <td className="py-2.5 text-right font-mono-num font-semibold">{formatBDT(o.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 space-y-4">
                  <h2 className="text-sm font-semibold">Low Stock Alerts & Latest Activity</h2>
                  <div className="space-y-2 text-xs">
                    {overview.lowStockProducts.slice(0, 4).map((ls: any) => (
                      <div key={ls.variant_id} className="flex justify-between py-1.5 border-b border-[#EFECE4] dark:border-[#1A352C]">
                        <span className="truncate">
                          {ls.name} ({ls.color} · {ls.size})
                        </span>
                        <span className="font-mono-num font-bold text-[#C8102E] shrink-0">{ls.stock_quantity} left</span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 space-y-1.5 text-[11px] text-[#5A6C64] dark:text-[#90A69B]">
                    {overview.recentLogs.slice(0, 4).map((log: any) => (
                      <p key={log.id} className="truncate">
                        {log.actor_email}: {log.action} ({log.entity_type} #{log.entity_id})
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. PRODUCTS MANAGEMENT */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Products ({adminProducts.length})</h2>
                <div className="flex items-center gap-2">
                  {selectedProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBulkDeleteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C8102E] hover:bg-[#A50D26] text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedProductIds.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProduct({
                        name: '',
                        nameBn: '',
                        slug: '',
                        sku: `SHK-${Date.now().toString().slice(-4)}`,
                        brandId: adminBrands[0]?.id || null,
                        description: '',
                        descriptionBn: '',
                        regularPrice: 2500,
                        salePrice: null,
                        isFeatured: true,
                        isBestSeller: false,
                        isTrending: true,
                        isNewArrival: true,
                        isActive: true,
                        tags: '',
                        images: ['/src/assets/images/product_jacket_overshirt_1796057530517.jpg'],
                        specifications: [{ label: 'Material', value: 'Premium Cotton' }],
                        variants: [{ sku: `SHK-V-${Date.now().toString().slice(-4)}`, color: 'Black', colorHex: '#10201A', size: 'M', stockQuantity: 15 }],
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#006A4E] hover:bg-[#054D39] text-white text-xs font-medium rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                </div>
              </div>

              {editingProduct && (
                <form
                  onSubmit={saveProduct}
                  className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-6 space-y-4"
                >
                  <div className="flex justify-between items-center pb-3 border-b border-[#DFE4DF] dark:border-[#1A352C]">
                    <h3 className="text-sm font-bold">{editingProduct.id ? 'Edit Product' : 'Create New Product'}</h3>
                    <div className="flex items-center gap-3">
                      {editingProduct.id && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = adminProducts.find((item) => item.id === editingProduct.id);
                            if (target) setDeleteProductTarget(target);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#C8102E] hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Product
                        </button>
                      )}
                      <button type="button" onClick={() => setEditingProduct(null)} className="text-xs text-[#5A6C64]">
                        Cancel
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block mb-1 font-medium">Product Name</label>
                      <input
                        type="text"
                        required
                        value={editingProduct.name}
                        onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Bangla Name</label>
                      <input
                        type="text"
                        value={editingProduct.nameBn || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, nameBn: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">SKU</label>
                      <input
                        type="text"
                        required
                        value={editingProduct.sku}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Brand</label>
                      <select
                        value={editingProduct.brandId ?? ''}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, brandId: e.target.value ? Number(e.target.value) : null })
                        }
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      >
                        <option value="">SHOKH Studio</option>
                        {adminBrands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Regular Price (BDT)</label>
                      <input
                        type="number"
                        required
                        value={editingProduct.regularPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, regularPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Sale Price (Optional)</label>
                      <input
                        type="number"
                        value={editingProduct.salePrice ?? ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            salePrice: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block mb-1 font-medium">Description</label>
                    <textarea
                      rows={3}
                      required
                      value={editingProduct.description}
                      onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                    />
                  </div>

                  {/* Images Upload & List */}
                  <div className="text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Product Images</span>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg cursor-pointer hover:border-[#006A4E]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Image</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              handleUploadImage(f, (url) =>
                                setEditingProduct((prev: any) => ({ ...prev, images: [...(prev.images || []), url] }))
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(editingProduct.images || []).map((img: any, idx: number) => {
                        const url = typeof img === 'string' ? img : img.url;
                        return (
                          <div key={idx} className="relative w-20 h-16 rounded border border-[#DFE4DF] overflow-hidden">
                            <img src={url} alt="" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct((prev: any) => ({
                                  ...prev,
                                  images: prev.images.filter((_: any, i: number) => i !== idx),
                                }))
                              }
                              className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded px-1 text-[10px]"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Variants Matrix */}
                  <div className="text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">Variants & Stock</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct((prev: any) => ({
                            ...prev,
                            variants: [
                              ...(prev.variants || []),
                              { sku: `${prev.sku}-V${(prev.variants?.length || 0) + 1}`, color: 'Charcoal', colorHex: '#2D3F38', size: 'L', stockQuantity: 10 },
                            ],
                          }))
                        }
                        className="text-[#006A4E] dark:text-[#7FD1B9] font-medium"
                      >
                        + Add Variant
                      </button>
                    </div>
                    {(editingProduct.variants || []).map((v: any, idx: number) => (
                      <div key={idx} className="grid grid-cols-5 gap-2">
                        <input
                          type="text"
                          value={v.sku}
                          onChange={(e) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...v, sku: e.target.value };
                            setEditingProduct({ ...editingProduct, variants: next });
                          }}
                          placeholder="SKU"
                          className="px-2 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded font-mono-num"
                        />
                        <input
                          type="text"
                          value={v.color}
                          onChange={(e) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...v, color: e.target.value };
                            setEditingProduct({ ...editingProduct, variants: next });
                          }}
                          placeholder="Color"
                          className="px-2 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded"
                        />
                        <input
                          type="text"
                          value={v.size}
                          onChange={(e) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...v, size: e.target.value };
                            setEditingProduct({ ...editingProduct, variants: next });
                          }}
                          placeholder="Size"
                          className="px-2 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded"
                        />
                        <input
                          type="number"
                          value={v.stockQuantity}
                          onChange={(e) => {
                            const next = [...editingProduct.variants];
                            next[idx] = { ...v, stockQuantity: Number(e.target.value) };
                            setEditingProduct({ ...editingProduct, variants: next });
                          }}
                          placeholder="Stock"
                          className="px-2 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingProduct({
                              ...editingProduct,
                              variants: editingProduct.variants.filter((_: any, i: number) => i !== idx),
                            })
                          }
                          className="text-[#C8102E] text-left px-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs pt-2">
                    {[
                      { k: 'isActive', l: 'Active' },
                      { k: 'isFeatured', l: 'Featured' },
                      { k: 'isBestSeller', l: 'Best Seller' },
                      { k: 'isTrending', l: 'Trending' },
                      { k: 'isNewArrival', l: 'New Arrival' },
                    ].map((flag) => (
                      <label key={flag.k} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(editingProduct[flag.k])}
                          onChange={(e) => setEditingProduct({ ...editingProduct, [flag.k]: e.target.checked })}
                          className="accent-[#006A4E]"
                        />
                        <span>{flag.l}</span>
                      </label>
                    ))}
                  </div>

                  <button type="submit" className="px-5 py-2.5 bg-[#006A4E] hover:bg-[#C8102E] text-white text-xs font-semibold rounded-lg transition-colors">
                    Save & Publish Product
                  </button>
                </form>
              )}

              <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all products"
                          checked={adminProducts.length > 0 && selectedProductIds.length === adminProducts.length}
                          onChange={(e) =>
                            setSelectedProductIds(e.target.checked ? adminProducts.map((p) => p.id) : [])
                          }
                          className="accent-[#006A4E]"
                        />
                      </th>
                      <th className="p-3">Product</th>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Brand</th>
                      <th className="p-3 text-right">Price</th>
                      <th className="p-3 text-right">Stock</th>
                      <th className="p-3">Visibility</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                    {adminProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F7F6F1]/70 dark:hover:bg-[#132C24]/50">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${p.name}`}
                            checked={selectedProductIds.includes(p.id)}
                            onChange={(e) =>
                              setSelectedProductIds((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                              )
                            }
                            className="accent-[#006A4E]"
                          />
                        </td>
                        <td className="p-3 font-medium flex items-center gap-2.5">
                          <img src={p.images[0]?.url} alt="" className="w-9 h-9 rounded object-cover bg-[#EFECE4]" />
                          <span className="truncate max-w-[200px]">{p.name}</span>
                        </td>
                        <td className="p-3 font-mono-num">{p.sku}</td>
                        <td className="p-3">{p.brandName || 'SHOKH'}</td>
                        <td className="p-3 text-right font-mono-num">{formatBDT(p.salePrice ?? p.regularPrice)}</td>
                        <td className="p-3 text-right font-mono-num">{p.totalStock}</td>
                        <td className="p-3">{p.isActive ? 'Published' : 'Hidden'}</td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct({
                                  ...p,
                                  images: p.images.map((im) => im.url),
                                  tags: p.tags.join(', '),
                                })
                              }
                              className="px-2.5 py-1 rounded border border-[#DFE4DF] dark:border-[#1A352C] text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:border-[#006A4E]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/products/${p.id}/duplicate`, { method: 'POST' });
                                await loadAllAdminData(true);
                                notify('Product duplicated', 'info');
                              }}
                              title="Duplicate product"
                              className="p-1.5 rounded border border-[#DFE4DF] dark:border-[#1A352C] hover:border-[#006A4E]"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteProductTarget(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C8102E]/30 text-[#C8102E] font-medium hover:bg-[#C8102E] hover:text-white transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. ORDERS MANAGEMENT */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Orders ({filteredOrders.length})</h2>
                <select
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                  className="px-3 py-2 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg text-xs"
                >
                  <option value="">All Order Statuses</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {selectedOrder && (
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-6 space-y-4">
                  <div className="flex justify-between items-start border-b border-[#DFE4DF] dark:border-[#1A352C] pb-4">
                    <div>
                      <h3 className="text-base font-bold font-mono-num">{selectedOrder.orderNumber}</h3>
                      <p className="text-xs text-[#5A6C64]">
                        {selectedOrder.customerName} · {selectedOrder.customerPhone} · {selectedOrder.district}, {selectedOrder.division}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-1.5 border border-[#DFE4DF] dark:border-[#1A352C] rounded text-xs flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadOrderInvoicePDF(selectedOrder)}
                        className="px-3 py-1.5 bg-[#006A4E] text-white rounded text-xs"
                      >
                        PDF Invoice
                      </button>
                      <button type="button" onClick={() => setSelectedOrder(null)} className="text-xs text-[#5A6C64] px-2">
                        Close
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                    <div>
                      <label className="block mb-1 font-medium">Order Status</label>
                      <select
                        value={selectedOrder.orderStatus}
                        onChange={async (e) => {
                          const nextStatus = e.target.value as OrderStatus;
                          await apiFetch(`/api/admin/orders/${selectedOrder.id}/status`, {
                            method: 'PUT',
                            body: JSON.stringify({ orderStatus: nextStatus }),
                          });
                          setSelectedOrder({ ...selectedOrder, orderStatus: nextStatus });
                          await loadAllAdminData(true);
                          notify(`Order updated to ${nextStatus}`, 'success');
                        }}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Payment ({selectedOrder.paymentMethod})</label>
                      <select
                        value={selectedOrder.paymentStatus}
                        onChange={async (e) => {
                          const nextPayStatus = e.target.value as Order['paymentStatus'];
                          await apiFetch(`/api/admin/orders/${selectedOrder.id}/status`, {
                            method: 'PUT',
                            body: JSON.stringify({ paymentStatus: nextPayStatus }),
                          });
                          setSelectedOrder({ ...selectedOrder, paymentStatus: nextPayStatus });
                          await loadAllAdminData(true);
                          notify(`Payment status marked ${nextPayStatus}`, 'success');
                        }}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      >
                        {['Pending', 'Verified', 'Failed', 'Refunded'].map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Courier Partner</label>
                      <input
                        type="text"
                        value={courierInput}
                        onChange={(e) => setCourierInput(e.target.value)}
                        placeholder="e.g. Pathao / Steadfast"
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-medium">Tracking Number</label>
                      <input
                        type="text"
                        value={trackingInput}
                        onChange={(e) => setTrackingInput(e.target.value)}
                        placeholder="SHK-TRK-..."
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end justify-between gap-3 pt-1 text-xs">
                    <div className="flex-1 min-w-[220px]">
                      <label className="block mb-1 font-medium">Internal Order Notes</label>
                      <input
                        type="text"
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        placeholder="Courier dispatch note or verification log"
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/orders/${selectedOrder.id}/status`, {
                            method: 'PUT',
                            body: JSON.stringify({
                              trackingNumber: trackingInput,
                              courierName: courierInput,
                              internalNotes: notesInput,
                            }),
                          });
                          await loadAllAdminData(true);
                          notify('Order tracking & notes saved', 'success');
                        }}
                        className="px-4 py-2 bg-[#006A4E] text-white rounded-lg text-xs font-medium hover:bg-[#054D39] transition-colors"
                      >
                        Save Tracking & Notes
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/orders/${selectedOrder.id}/refund`, {
                            method: 'POST',
                            body: JSON.stringify({ amount: selectedOrder.totalAmount, reason: 'Admin Refund Processed' }),
                          });
                          setSelectedOrder(null);
                          await loadAllAdminData(true);
                          notify('Refund processed', 'info');
                        }}
                        className="px-4 py-2 border border-[#C8102E]/40 text-[#C8102E] rounded-lg text-xs font-medium hover:bg-[#C8102E] hover:text-white transition-colors"
                      >
                        Process Full Refund
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                    <tr>
                      <th className="p-3">Order ID</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Date</th>
                      <th className="p-3">Payment</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Total</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#F7F6F1]/70 dark:hover:bg-[#132C24]/50">
                        <td className="p-3 font-mono-num font-semibold">{o.orderNumber}</td>
                        <td className="p-3">
                          {o.customerName}
                          <div className="text-[11px] text-[#5A6C64] font-mono-num">{o.customerPhone}</div>
                        </td>
                        <td className="p-3 font-mono-num">{o.createdAt.slice(0, 10)}</td>
                        <td className="p-3">
                          {o.paymentMethod} · {o.paymentStatus}
                        </td>
                        <td className="p-3 font-semibold text-[#C8102E]">{o.orderStatus}</td>
                        <td className="p-3 text-right font-mono-num font-semibold">{formatBDT(o.totalAmount)}</td>
                        <td className="p-3 text-right">
                          <button type="button" onClick={() => setSelectedOrder(o)} className="text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:underline">
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. INVENTORY MANAGEMENT */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              {stockModal && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/api/admin/inventory/adjust', {
                      method: 'POST',
                      body: JSON.stringify({
                        variantId: stockModal.variant_id,
                        adjustment: stockAdjQty,
                        reason: stockAdjReason,
                      }),
                    });
                    setStockModal(null);
                    await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                    notify('Inventory updated', 'success');
                  }}
                  className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 flex flex-wrap items-end gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold mb-1">
                      Adjust Stock: {stockModal.product_name} ({stockModal.color} · {stockModal.size})
                    </p>
                    <input
                      type="number"
                      value={stockAdjQty}
                      onChange={(e) => setStockAdjQty(Number(e.target.value))}
                      className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num w-32"
                    />
                  </div>
                  <input
                    type="text"
                    value={stockAdjReason}
                    onChange={(e) => setStockAdjReason(e.target.value)}
                    placeholder="Reason"
                    className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg flex-1"
                  />
                  <button type="submit" className="px-4 py-2 bg-[#006A4E] text-white rounded-lg font-medium hover:bg-[#C8102E]">
                    Apply Adjustment
                  </button>
                  <button type="button" onClick={() => setStockModal(null)} className="px-3 py-2 text-[#5A6C64]">
                    Cancel
                  </button>
                </form>
              )}

              <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                    <tr>
                      <th className="p-3">Product</th>
                      <th className="p-3">Variant</th>
                      <th className="p-3">SKU</th>
                      <th className="p-3 text-right">Available</th>
                      <th className="p-3">State</th>
                      <th className="p-3 text-right">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                    {inventoryData.items.map((it) => (
                      <tr key={it.variant_id}>
                        <td className="p-3 font-medium">{it.product_name}</td>
                        <td className="p-3">
                          {it.color} · {it.size}
                        </td>
                        <td className="p-3 font-mono-num">{it.sku}</td>
                        <td className="p-3 text-right font-mono-num font-bold">{it.stock_quantity}</td>
                        <td className="p-3">
                          {it.stock_quantity <= 0 ? (
                            <span className="text-[#C8102E] font-semibold">Out of Stock</span>
                          ) : it.stock_quantity <= it.low_stock_threshold ? (
                            <span className="text-[#C8922A] font-semibold">Low Stock</span>
                          ) : (
                            <span className="text-[#006A4E] dark:text-[#7FD1B9]">Healthy</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center justify-end gap-3">
                            <button type="button" onClick={() => setStockModal(it)} className="text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:underline">
                              Adjust
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const prod = adminProducts.find((p) => p.id === it.product_id);
                                if (prod) setDeleteProductTarget(prod);
                              }}
                              className="text-[#C8102E] font-medium hover:underline inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Delete Product
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                <h3 className="text-sm font-bold mb-3">Stock Movement History</h3>
                <div className="space-y-2 text-xs">
                  {inventoryData.logs.slice(0, 10).map((l) => (
                    <div key={l.id} className="flex justify-between py-1.5 border-b border-[#EFECE4] dark:border-[#1A352C]">
                      <span>
                        {l.product_name} ({l.color} · {l.size}) — {l.reason}
                      </span>
                      <span className="font-mono-num">
                        {l.previous_qty} → {l.new_qty} ({l.change_qty > 0 ? `+${l.change_qty}` : l.change_qty})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 6. CUSTOMERS */}
          {activeTab === 'customers' && (
            <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                  <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Role</th>
                    <th className="p-3 text-right">Orders</th>
                    <th className="p-3 text-right">Total Spent</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="p-3 font-medium">{c.name}</td>
                      <td className="p-3">{c.email}</td>
                      <td className="p-3">{c.role_name}</td>
                      <td className="p-3 text-right font-mono-num">{c.order_count}</td>
                      <td className="p-3 text-right font-mono-num">{formatBDT(c.total_spent)}</td>
                      <td className="p-3">{c.is_active ? 'Active' : 'Deactivated'}</td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/customers/${c.id}/toggle`, { method: 'PUT' });
                              await loadAllAdminData(true);
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Action failed', 'error');
                            }
                          }}
                          className="text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:underline"
                        >
                          {c.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 7. COUPONS */}
          {activeTab === 'coupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/coupons', { method: 'POST', body: JSON.stringify(newCoupon) });
                  setNewCoupon({ ...newCoupon, code: '' });
                  await loadAllAdminData(true);
                  notify('Coupon created', 'success');
                }}
                className="lg:col-span-4 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 space-y-3 text-xs self-start"
              >
                <h2 className="text-sm font-bold">Create Promotional Coupon</h2>
                <input
                  type="text"
                  required
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                  placeholder="Code (e.g. EID20)"
                  className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newCoupon.discountType}
                    onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}
                    className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (BDT)</option>
                  </select>
                  <input
                    type="number"
                    required
                    value={newCoupon.discountValue}
                    onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: Number(e.target.value) })}
                    className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={newCoupon.startDate}
                    onChange={(e) => setNewCoupon({ ...newCoupon, startDate: e.target.value })}
                    className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                  />
                  <input
                    type="date"
                    value={newCoupon.expiryDate}
                    onChange={(e) => setNewCoupon({ ...newCoupon, expiryDate: e.target.value })}
                    className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 bg-[#006A4E] hover:bg-[#C8102E] text-white font-medium rounded-lg transition-colors">
                  Publish Coupon
                </button>
              </form>

              <div className="lg:col-span-8 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                    <tr>
                      <th className="p-3">Code</th>
                      <th className="p-3">Discount</th>
                      <th className="p-3">Min Order</th>
                      <th className="p-3">Used</th>
                      <th className="p-3">Expiry</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                    {coupons.map((c) => (
                      <tr key={c.id}>
                        <td className="p-3 font-mono-num font-bold">{c.code}</td>
                        <td className="p-3 font-mono-num">
                          {c.discountType === 'percentage' ? `${c.discountValue}%` : formatBDT(c.discountValue)}
                        </td>
                        <td className="p-3 font-mono-num">{formatBDT(c.minOrderAmount)}</td>
                        <td className="p-3 font-mono-num">
                          {c.usedCount} / {c.usageLimit}
                        </td>
                        <td className="p-3 font-mono-num">{c.expiryDate}</td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
                              await loadAllAdminData(true);
                            }}
                            className="text-[#C8102E] font-medium"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. BANNERS, CMS PAGES & REVIEWS */}
          {activeTab === 'content' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 space-y-4 text-xs">
                  <h2 className="text-sm font-bold">Storefront Banners</h2>
                  {banners.map((b) => (
                    <div key={b.id} className="p-3 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={b.imageUrl} alt={b.title} className="w-16 h-10 rounded object-cover border border-[#DFE4DF] shrink-0 bg-[#F7F6F1]" />
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              [{b.placement.toUpperCase()}] {b.title}
                            </p>
                            <p className="text-[11px] text-[#5A6C64] truncate">{b.subtitle || b.ctaLink}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingBanner({ ...b })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DFE4DF] dark:border-[#1A352C] text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:border-[#006A4E]"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/banners/${b.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ ...b, isActive: !b.isActive }),
                              });
                              await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                              notify(`Banner ${b.isActive ? 'disabled' : 'enabled'}`, 'success');
                            }}
                            className="text-[#006A4E] dark:text-[#7FD1B9] font-medium hover:underline"
                          >
                            {b.isActive ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteBannerTarget(b)}
                            className="text-[#C8102E] font-medium hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {editingBanner?.id === b.id && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await apiFetch(`/api/admin/banners/${editingBanner.id}`, {
                              method: 'PUT',
                              body: JSON.stringify(editingBanner),
                            });
                            setEditingBanner(null);
                            await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                            notify('Banner updated & synced to storefront', 'success');
                          }}
                          className="pt-3 mt-2 border-t border-[#DFE4DF] dark:border-[#1A352C] space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              required
                              value={editingBanner.title}
                              onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                              placeholder="Banner Title"
                              className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            />
                            <input
                              type="text"
                              value={editingBanner.titleBn}
                              onChange={(e) => setEditingBanner({ ...editingBanner, titleBn: e.target.value })}
                              placeholder="Bangla Title"
                              className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            />
                          </div>
                          <input
                            type="text"
                            value={editingBanner.subtitle}
                            onChange={(e) => setEditingBanner({ ...editingBanner, subtitle: e.target.value })}
                            placeholder="Subtitle"
                            className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={editingBanner.placement}
                              onChange={(e) => setEditingBanner({ ...editingBanner, placement: e.target.value as Banner['placement'] })}
                              className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            >
                              <option value="hero">Hero Banner</option>
                              <option value="promo">Promo Banner</option>
                            </select>
                            <input
                              type="text"
                              value={editingBanner.ctaText}
                              onChange={(e) => setEditingBanner({ ...editingBanner, ctaText: e.target.value })}
                              placeholder="CTA Text"
                              className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            />
                            <input
                              type="text"
                              value={editingBanner.ctaLink}
                              onChange={(e) => setEditingBanner({ ...editingBanner, ctaLink: e.target.value })}
                              placeholder="CTA Link (e.g. /shop)"
                              className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editingBanner.imageUrl}
                              onChange={(e) => setEditingBanner({ ...editingBanner, imageUrl: e.target.value })}
                              placeholder="Image URL"
                              className="flex-1 min-w-[180px] px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg cursor-pointer hover:border-[#006A4E]">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Image</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    handleUploadImage(f, (url) => setEditingBanner((prev) => (prev ? { ...prev, imageUrl: url } : null)));
                                  }
                                }}
                              />
                            </label>
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="submit" className="px-4 py-2 bg-[#006A4E] text-white rounded-lg hover:bg-[#054D39] font-medium">
                              Save Banner Changes
                            </button>
                            <button type="button" onClick={() => setEditingBanner(null)} className="px-3 py-2 text-[#5A6C64]">
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ))}
                  {deleteBannerTarget && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-[#C8102E]/40 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#C8102E] font-medium">Delete banner &ldquo;{deleteBannerTarget.title}&rdquo;?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteBannerTarget(null)}
                          className="px-3 py-1 border border-[#DFE4DF] dark:border-[#1A352C] rounded bg-white dark:bg-[#0D201A]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/banners/${deleteBannerTarget.id}`, { method: 'DELETE' });
                            if (editingBanner?.id === deleteBannerTarget.id) setEditingBanner(null);
                            setDeleteBannerTarget(null);
                            await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                            notify('Banner deleted', 'success');
                          }}
                          className="px-3 py-1 bg-[#C8102E] text-white rounded font-semibold"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  )}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/api/admin/banners', { method: 'POST', body: JSON.stringify(newBanner) });
                      setNewBanner({ ...newBanner, title: '', titleBn: '', subtitle: '' });
                      await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                      notify('Banner added & synced', 'success');
                    }}
                    className="pt-3 border-t border-[#DFE4DF] dark:border-[#1A352C] space-y-2"
                  >
                    <input
                      type="text"
                      required
                      value={newBanner.title}
                      onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                      placeholder="New Banner Title"
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                    />
                    <input
                      type="text"
                      value={newBanner.subtitle}
                      onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
                      placeholder="Subtitle"
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newBanner.placement}
                        onChange={(e) => setNewBanner({ ...newBanner, placement: e.target.value })}
                        className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      >
                        <option value="promo">Promo Banner</option>
                        <option value="hero">Hero Banner</option>
                      </select>
                      <input
                        type="text"
                        value={newBanner.ctaText}
                        onChange={(e) => setNewBanner({ ...newBanner, ctaText: e.target.value })}
                        placeholder="CTA Button Text"
                        className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                      <input
                        type="text"
                        value={newBanner.ctaLink}
                        onChange={(e) => setNewBanner({ ...newBanner, ctaLink: e.target.value })}
                        placeholder="CTA Link (/shop)"
                        className="px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newBanner.imageUrl}
                        onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                        placeholder="Banner Image URL"
                        className="flex-1 min-w-[180px] px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg cursor-pointer hover:border-[#006A4E]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              handleUploadImage(f, (url) => setNewBanner((prev) => ({ ...prev, imageUrl: url })));
                            }
                          }}
                        />
                      </label>
                    </div>
                    <button type="submit" className="px-4 py-2 bg-[#006A4E] text-white rounded-lg hover:bg-[#C8102E]">
                      Add Promotional Banner
                    </button>
                  </form>
                </div>

                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 space-y-4 text-xs">
                  <h2 className="text-sm font-bold">CMS Pages (About, Contact, Privacy, Terms, Returns)</h2>
                  <div className="flex flex-wrap gap-2">
                    {cmsPages.map((pg) => (
                      <button
                        key={pg.slug}
                        type="button"
                        onClick={() => setEditingPage(pg)}
                        className={`px-3 py-1.5 rounded-lg border ${
                          editingPage?.slug === pg.slug
                            ? 'bg-[#006A4E] text-white border-[#006A4E]'
                            : 'border-[#DFE4DF] dark:border-[#1A352C]'
                        }`}
                      >
                        {pg.title}
                      </button>
                    ))}
                  </div>
                  {editingPage && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await apiFetch(`/api/admin/pages/${editingPage.slug}`, {
                          method: 'PUT',
                          body: JSON.stringify(editingPage),
                        });
                        await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                        notify('CMS page updated', 'success');
                      }}
                      className="space-y-3"
                    >
                      <input
                        type="text"
                        value={editingPage.title}
                        onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                      <textarea
                        rows={5}
                        value={editingPage.content}
                        onChange={(e) => setEditingPage({ ...editingPage, content: e.target.value })}
                        className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#006A4E] hover:bg-[#C8102E] text-white rounded-lg font-medium">
                        Save Page
                      </button>
                    </form>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 text-xs">
                <h2 className="text-sm font-bold mb-3">Customer Reviews Moderation ({reviewsList.length})</h2>
                <div className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                  {reviewsList.map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold">
                          {r.user_name} · {r.product_name} ({r.rating}★)
                        </p>
                        <p className="text-[#5A6C64]">{r.title} — {r.comment}</p>
                      </div>
                      <div className="flex gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/reviews/${r.id}/toggle`, { method: 'PUT' });
                            await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                          }}
                          className="text-[#006A4E] dark:text-[#7FD1B9] font-medium"
                        >
                          {r.is_approved ? 'Hide' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE' });
                            await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                          }}
                          className="text-[#C8102E] font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 9. PAYMENTS & REFUNDS */}
          {activeTab === 'payments' && (
            <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                  <tr>
                    <th className="p-3">Transaction ID</th>
                    <th className="p-3">Order</th>
                    <th className="p-3">Gateway</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Verified At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                  {paymentsData.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 font-mono-num font-semibold">{p.transaction_id}</td>
                      <td className="p-3 font-mono-num">{p.order_number || 'Pending Checkout'}</td>
                      <td className="p-3">{p.gateway}</td>
                      <td className="p-3 text-right font-mono-num">{formatBDT(p.amount)}</td>
                      <td className="p-3 font-semibold">{p.status}</td>
                      <td className="p-3 font-mono-num">{p.verified_at || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 10. SHIPPING ZONES */}
          {activeTab === 'shipping' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/shipping/zones', { method: 'POST', body: JSON.stringify(newZone) });
                  await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                  notify('Shipping zone updated', 'success');
                }}
                className="lg:col-span-4 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5 space-y-3 text-xs self-start"
              >
                <h2 className="text-sm font-bold">Configure Bangladesh Delivery Zone</h2>
                <select
                  value={newZone.division}
                  onChange={(e) =>
                    setNewZone({ ...newZone, division: e.target.value, district: BD_LOCATIONS[e.target.value]?.[0] || e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                >
                  {Object.keys(BD_LOCATIONS).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={newZone.district}
                  onChange={(e) => setNewZone({ ...newZone, district: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                >
                  {(BD_LOCATIONS[newZone.division] || [newZone.division]).map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={newZone.deliveryCharge}
                  onChange={(e) => setNewZone({ ...newZone, deliveryCharge: Number(e.target.value) })}
                  placeholder="Delivery Charge (BDT)"
                  className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                />
                <input
                  type="number"
                  value={newZone.freeShippingThreshold}
                  onChange={(e) => setNewZone({ ...newZone, freeShippingThreshold: Number(e.target.value) })}
                  placeholder="Free Shipping Threshold"
                  className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                />
                <button type="submit" className="w-full py-2.5 bg-[#006A4E] hover:bg-[#C8102E] text-white rounded-lg font-medium transition-colors">
                  Save Delivery Zone
                </button>
              </form>

              <div className="lg:col-span-8 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64]">
                    <tr>
                      <th className="p-3">Division</th>
                      <th className="p-3">District</th>
                      <th className="p-3 text-right">Charge</th>
                      <th className="p-3 text-right">Free Threshold</th>
                      <th className="p-3">ETA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                    {shippingData.zones.map((z) => (
                      <tr key={z.id}>
                        <td className="p-3 font-medium">{z.division}</td>
                        <td className="p-3">{z.district}</td>
                        <td className="p-3 text-right font-mono-num">{formatBDT(z.delivery_charge)}</td>
                        <td className="p-3 text-right font-mono-num">{formatBDT(z.free_shipping_threshold)}</td>
                        <td className="p-3">{z.estimated_days}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. REPORTS & ANALYTICS */}
          {activeTab === 'reports' && reportsData && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Sales & Inventory Performance Reports</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCSV(
                        'shokh-sales-report.csv',
                        ['Period', 'Orders', 'Revenue (BDT)'],
                        reportsData.monthlySales.map((r: any) => [r.period, r.orders, r.revenue])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextPDF(
                        'shokh-analytics-report.pdf',
                        'SHOKH Business Analytics Summary',
                        [
                          'Monthly Sales Breakdown:',
                          ...reportsData.monthlySales.map(
                            (r: any) => ` - ${r.period}: ${r.orders} orders | Revenue: BDT ${r.revenue}`
                          ),
                          '------------------------------------------------------------------',
                          'Product Performance:',
                          ...reportsData.productPerformance.map(
                            (p: any) => ` - ${p.name} (${p.sku}): ${p.units_sold} units | BDT ${p.revenue}`
                          ),
                        ]
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#006A4E] text-white rounded-lg text-xs font-medium hover:bg-[#C8102E]"
                  >
                    <Download className="w-3.5 h-3.5" /> Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h3 className="text-sm font-bold mb-3">Monthly Sales Summary</h3>
                  <table className="w-full text-xs">
                    <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64] text-left">
                      <tr>
                        <th className="py-2">Month</th>
                        <th className="py-2 text-right">Orders</th>
                        <th className="py-2 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                      {reportsData.monthlySales.map((m: any) => (
                        <tr key={m.period}>
                          <td className="py-2 font-mono-num">{m.period}</td>
                          <td className="py-2 text-right font-mono-num">{m.orders}</td>
                          <td className="py-2 text-right font-mono-num font-semibold">{formatBDT(m.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-5">
                  <h3 className="text-sm font-bold mb-3">Product Revenue Ranking</h3>
                  <table className="w-full text-xs">
                    <thead className="border-b border-[#DFE4DF] dark:border-[#1A352C] text-[#5A6C64] text-left">
                      <tr>
                        <th className="py-2">Product</th>
                        <th className="py-2 text-right">Units</th>
                        <th className="py-2 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#1A352C]">
                      {reportsData.productPerformance.map((p: any) => (
                        <tr key={p.sku}>
                          <td className="py-2">{p.name}</td>
                          <td className="py-2 text-right font-mono-num">{p.units_sold}</td>
                          <td className="py-2 text-right font-mono-num font-semibold">{formatBDT(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 12. SETTINGS & RBAC */}
          {activeTab === 'settings' && adminSettings && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch<{ settings: StoreSettings }>('/api/admin/settings', {
                    method: 'PUT',
                    body: JSON.stringify(adminSettings),
                  });
                  setAdminSettings(res.settings);
                  await Promise.all([loadAllAdminData(true), refreshStorefront()]);
                  notify('Store settings updated & synced', 'success');
                }}
                className="lg:col-span-6 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-6 space-y-4 text-xs"
              >
                <h2 className="text-sm font-bold">Store & Payment Configuration</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-medium">Store Name</label>
                    <input
                      type="text"
                      value={adminSettings.storeName}
                      onChange={(e) => setAdminSettings({ ...adminSettings, storeName: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Support Email</label>
                    <input
                      type="email"
                      value={adminSettings.storeEmail}
                      onChange={(e) => setAdminSettings({ ...adminSettings, storeEmail: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Support / WhatsApp Phone (01601378598)</label>
                    <input
                      type="text"
                      value={adminSettings.storePhone}
                      onChange={(e) => setAdminSettings({ ...adminSettings, storePhone: e.target.value })}
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Free Shipping Threshold (BDT)</label>
                    <input
                      type="number"
                      value={adminSettings.freeShippingThreshold}
                      onChange={(e) =>
                        setAdminSettings({ ...adminSettings, freeShippingThreshold: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block mb-1 font-medium">Announcement Bar Copy</label>
                  <input
                    type="text"
                    value={adminSettings.announcementText}
                    onChange={(e) => setAdminSettings({ ...adminSettings, announcementText: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded-lg"
                  />
                </div>

                <div className="pt-2 space-y-2">
                  <p className="font-semibold">Enabled Payment Methods</p>
                  <div className="flex flex-wrap gap-4">
                    {[
                      { k: 'codEnabled', l: 'Cash on Delivery' },
                      { k: 'whatsappEnabled', l: 'WhatsApp Payment Transfer' },
                      { k: 'bkashEnabled', l: 'bKash' },
                      { k: 'nagadEnabled', l: 'Nagad' },
                      { k: 'sslcommerzEnabled', l: 'SSLCommerz' },
                      { k: 'cardEnabled', l: 'Card' },
                    ].map((g) => (
                      <label key={g.k} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={Boolean((adminSettings.paymentGateways as any)[g.k] ?? true)}
                          onChange={(e) =>
                            setAdminSettings({
                              ...adminSettings,
                              paymentGateways: { ...adminSettings.paymentGateways, [g.k]: e.target.checked },
                            })
                          }
                          className="accent-[#006A4E]"
                        />
                        <span>{g.l}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <button type="submit" className="px-5 py-2.5 bg-[#006A4E] hover:bg-[#C8102E] text-white rounded-lg font-semibold transition-colors">
                  Save Store Settings
                </button>
              </form>

              <div className="lg:col-span-6 bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-xl p-6 space-y-4 text-xs">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#C8102E]" /> Role-Based Access Control (RBAC)
                </h2>
                <div className="space-y-3">
                  {rolesData.roles.map((r) => (
                    <div key={r.id} className="p-3 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg">
                      <div className="flex justify-between font-semibold">
                        <span>{r.name}</span>
                        <span className="font-mono-num text-[#5A6C64]">{r.permissions.length} perms</span>
                      </div>
                      <p className="text-[#5A6C64] mt-0.5">{r.description}</p>
                    </div>
                  ))}
                </div>

                {user?.roleSlug === 'super_admin' && customers.length > 0 && (
                  <div className="pt-3 border-t border-[#DFE4DF] dark:border-[#1A352C] space-y-2">
                    <p className="font-semibold">Assign Staff / User Roles (Super Admin Only)</p>
                    {customers.slice(0, 6).map((u) => (
                      <div key={u.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{u.email}</span>
                        <select
                          value={u.role_id}
                          onChange={async (e) => {
                            try {
                              await apiFetch(`/api/admin/users/${u.id}/role`, {
                                method: 'PUT',
                                body: JSON.stringify({ roleId: Number(e.target.value) }),
                              });
                              await loadAllAdminData(true);
                              notify('Role updated', 'success');
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Role update failed', 'error');
                            }
                          }}
                          className="px-2 py-1 border border-[#DFE4DF] dark:border-[#1A352C] dark:bg-[#132C24] rounded"
                        >
                          {rolesData.roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Inline Product Deletion Confirmation Modal */}
      {deleteProductTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div className="fixed inset-0 bg-[#081C15]/60 backdrop-blur-[2px]" onClick={() => !deletingBusy && setDeleteProductTarget(null)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#C8102E]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-[#081C15] dark:text-white">Delete Product</h3>
              </div>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeleteProductTarget(null)}
                className="text-[#5A6C64] hover:text-[#10201A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#2D3F38] dark:text-[#C7D3CC] leading-relaxed">
              Are you sure you want to permanently delete <strong>{deleteProductTarget.name}</strong> (SKU:{' '}
              <span className="font-mono-num">{deleteProductTarget.sku}</span>)? Historical order receipts remain preserved, and the catalog updates live for all visitors.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeleteProductTarget(null)}
                className="px-4 py-2 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={confirmDeleteProduct}
                className="px-4 py-2 bg-[#C8102E] hover:bg-[#A50D26] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {deletingBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Bulk Product Deletion Confirmation Modal */}
      {bulkDeleteOpen && selectedProductIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div className="fixed inset-0 bg-[#081C15]/60 backdrop-blur-[2px]" onClick={() => !deletingBusy && setBulkDeleteOpen(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#0D201A] border border-[#DFE4DF] dark:border-[#1A352C] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#C8102E]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-bold text-[#081C15] dark:text-white">Delete {selectedProductIds.length} Products</h3>
              </div>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setBulkDeleteOpen(false)}
                className="text-[#5A6C64] hover:text-[#10201A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#2D3F38] dark:text-[#C7D3CC] leading-relaxed">
              Permanently delete <strong className="font-mono-num">{selectedProductIds.length}</strong> selected product(s) from the SHOKH catalog? Past order history remains intact and the storefront updates immediately.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setBulkDeleteOpen(false)}
                className="px-4 py-2 border border-[#DFE4DF] dark:border-[#1A352C] rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={confirmBulkDeleteProducts}
                className="px-4 py-2 bg-[#C8102E] hover:bg-[#A50D26] text-white rounded-lg text-xs font-semibold disabled:opacity-60"
              >
                {deletingBusy ? 'Deleting...' : `Delete ${selectedProductIds.length} Products`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
