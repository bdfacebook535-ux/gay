import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Heart, LogOut, MapPin, Package, Shield, Trash2, User as UserIcon } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { BD_LOCATIONS, downloadOrderInvoicePDF, formatBDT } from '../lib/bdData';
import type { NotificationItem, Order, User, UserAddress } from '../types/shokh';

export const AccountPage: React.FC = () => {
  const {
    route,
    user,
    token,
    setSession,
    logout,
    products,
    wishlistIds,
    apiFetch,
    notify,
    navigate,
    setAuthModalOpen,
    subscribeDbEvents,
  } = useStore();

  const initialTab = new URLSearchParams(route.split('?')[1] || '').get('tab') || 'profile';
  const [tab, setTab] = useState<'profile' | 'orders' | 'wishlist' | 'addresses' | 'notifications' | 'password'>(
    initialTab as any
  );

  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Profile Form
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [verifyCode, setVerifyCode] = useState('');

  // Address Form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrDivision, setAddrDivision] = useState('Dhaka');
  const [addrDistrict, setAddrDistrict] = useState('Dhaka');
  const [addrArea, setAddrArea] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrZip, setAddrZip] = useState('');

  // Password Form
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');

  useEffect(() => {
    const t = new URLSearchParams(route.split('?')[1] || '').get('tab');
    if (t) setTab(t as any);
  }, [route]);

  const loadAccountData = useCallback(() => {
    if (!user) return;
    Promise.all([
      apiFetch<{ orders: Order[] }>('/api/account/orders'),
      apiFetch<{ addresses: UserAddress[] }>('/api/account/addresses'),
      apiFetch<{ notifications: NotificationItem[] }>('/api/account/notifications'),
    ])
      .then(([o, a, n]) => {
        setOrders(o.orders);
        setAddresses(a.addresses);
        setNotifications(n.notifications);
      })
      .catch(() => {});
  }, [apiFetch, user]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone || '');
    loadAccountData();
  }, [user, loadAccountData]);

  useEffect(() => {
    return subscribeDbEvents((ev) => {
      if (!user) return;
      if (
        ev.type === 'user:change' ||
        (ev.type === 'db:change' && (ev.entity === 'orders' || ev.entity === 'account'))
      ) {
        loadAccountData();
      }
    });
  }, [loadAccountData, subscribeDbEvents, user]);

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  if (!user) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-8 py-14 space-y-8">
        <div className="bg-white border border-[#DFE4DF] rounded-2xl p-8 text-center">
          <h1 className="text-2xl font-bold text-[#081C15]">SHOKH Account & Wishlist</h1>
          <p className="mt-2 text-sm text-[#5A6C64]">
            Sign in to sync your orders, saved Bangladesh addresses, notifications, and wishlist across devices.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="mt-5 px-6 py-3 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
          >
            Sign In / Create Account
          </button>
        </div>

        {wishlistProducts.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-[#081C15] mb-4">Saved Wishlist Items ({wishlistProducts.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </main>
    );
  }

  const updateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: User }>('/api/account/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, phone }),
      });
      setSession(token, res.user);
      notify('Profile updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const verifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode }),
      });
      setSession(token, res.user);
      setVerifyCode('');
      notify('Email verified!', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Verification failed', 'error');
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipientName: user.name,
          phone: user.phone || '+8801601378598',
          division: addrDivision,
          district: addrDistrict,
          area: addrArea,
          fullAddress: addrStreet,
          postalCode: addrZip,
          isDefault: addresses.length === 0,
        }),
      });
      const res = await apiFetch<{ addresses: UserAddress[] }>('/api/account/addresses');
      setAddresses(res.addresses);
      setAddrArea('');
      setAddrStreet('');
      setAddrZip('');
      notify('Address saved', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not save address', 'error');
    }
  };

  const deleteAddress = async (id: number) => {
    await apiFetch(`/api/account/addresses/${id}`, { method: 'DELETE' });
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      setCurPass('');
      setNewPass('');
      notify('Password updated successfully', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to change password', 'error');
    }
  };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-[#DFE4DF] rounded-2xl p-5 self-start space-y-1">
          <div className="pb-4 mb-3 border-b border-[#EFECE4]">
            <p className="text-sm font-bold text-[#081C15]">{user.name}</p>
            <p className="text-xs text-[#5A6C64] truncate">{user.email}</p>
          </div>
          {[
            { key: 'profile', label: 'Profile Info', icon: UserIcon },
            { key: 'orders', label: `My Orders (${orders.length})`, icon: Package },
            { key: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: Heart },
            { key: 'addresses', label: 'Saved Addresses', icon: MapPin },
            { key: 'notifications', label: `Notifications (${notifications.filter((n) => !n.isRead).length})`, icon: Bell },
            { key: 'password', label: 'Change Password', icon: Shield },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key as any)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === item.key ? 'bg-[#006A4E] text-white' : 'text-[#2D3F38] hover:bg-[#F7F6F1]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium text-[#C8102E] hover:bg-red-50 mt-3"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 bg-white border border-[#DFE4DF] rounded-2xl p-6 sm:p-8">
          {tab === 'profile' && (
            <div className="space-y-6 max-w-lg">
              <div>
                <h1 className="text-xl font-bold text-[#081C15]">Profile Information</h1>
                <p className="text-xs text-[#5A6C64] mt-1">
                  Role: {user.roleName} · Email Status: {user.emailVerified ? 'Verified' : 'Pending Verification'}
                </p>
              </div>

              {!user.emailVerified && (
                <form onSubmit={verifyEmail} className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <p className="text-xs font-semibold text-amber-900">Verify Your Email</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="6-digit verification code"
                      className="flex-1 px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-mono-num"
                    />
                    <button type="submit" className="px-4 py-2 bg-[#006A4E] text-white text-xs font-medium rounded-lg">
                      Verify
                    </button>
                  </div>
                </form>
              )}

              <form onSubmit={updateProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#2D3F38] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#2D3F38] mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+88016XXXXXXXX"
                    className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#006A4E]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E] transition-colors"
                >
                  Save Profile
                </button>
              </form>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <h1 className="text-xl font-bold text-[#081C15]">My Orders</h1>
              {orders.length === 0 ? (
                <p className="text-sm text-[#5A6C64]">You have not placed any orders yet.</p>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord) => (
                    <div key={ord.id} className="border border-[#DFE4DF] rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE4] text-xs">
                        <div>
                          <span className="font-mono-num font-bold text-sm text-[#10201A]">{ord.orderNumber}</span>
                          <span className="text-[#5A6C64] ml-3">{ord.createdAt.slice(0, 10)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#C8102E]">{ord.orderStatus}</span>
                          <button
                            type="button"
                            onClick={() => navigate(`/track?order=${ord.orderNumber}`)}
                            className="px-2.5 py-1 border border-[#DFE4DF] rounded hover:border-[#006A4E]"
                          >
                            Track
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadOrderInvoicePDF(ord)}
                            className="px-2.5 py-1 bg-[#006A4E] text-white rounded hover:bg-[#C8102E]"
                          >
                            Invoice PDF
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span>
                              {it.productName} ({it.variantLabel}) × {it.quantity}
                            </span>
                            <span className="font-mono-num">{formatBDT(it.totalPrice)}</span>
                          </div>
                        ))}
                        <div className="pt-2 border-t border-[#EFECE4] flex justify-between font-semibold text-sm">
                          <span>Total ({ord.paymentMethod})</span>
                          <span className="font-mono-num">{formatBDT(ord.totalAmount)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div>
              <h1 className="text-xl font-bold text-[#081C15] mb-4">Saved Wishlist ({wishlistProducts.length})</h1>
              {wishlistProducts.length === 0 ? (
                <p className="text-sm text-[#5A6C64]">Your wishlist is empty.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {wishlistProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'addresses' && (
            <div className="space-y-6">
              <h1 className="text-xl font-bold text-[#081C15]">Saved Bangladesh Addresses</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {addresses.map((a) => (
                  <div key={a.id} className="p-4 border border-[#DFE4DF] rounded-xl flex justify-between items-start text-xs">
                    <div>
                      <p className="font-bold text-[#10201A]">{a.label}</p>
                      <p className="text-[#2D3F38] mt-1">{a.fullAddress}</p>
                      <p className="text-[#5A6C64]">
                        {a.area}, {a.district}, {a.division} {a.postalCode}
                      </p>
                    </div>
                    <button type="button" onClick={() => deleteAddress(a.id)} className="text-[#8A9A92] hover:text-[#C8102E] p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={addAddress} className="pt-6 border-t border-[#DFE4DF] space-y-3 max-w-xl">
                <h2 className="text-sm font-semibold text-[#081C15]">Add New Address</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Label (Home/Office)"
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                  />
                  <select
                    value={addrDivision}
                    onChange={(e) => {
                      const d = e.target.value;
                      setAddrDivision(d);
                      setAddrDistrict(BD_LOCATIONS[d]?.[0] || d);
                    }}
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                  >
                    {Object.keys(BD_LOCATIONS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={addrDistrict}
                    onChange={(e) => setAddrDistrict(e.target.value)}
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                  >
                    {(BD_LOCATIONS[addrDivision] || [addrDivision]).map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={addrArea}
                    onChange={(e) => setAddrArea(e.target.value)}
                    placeholder="Area / Thana"
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="House / Road"
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={addrZip}
                    onChange={(e) => setAddrZip(e.target.value)}
                    placeholder="Postal Code"
                    className="px-3 py-2 border border-[#DFE4DF] rounded-lg text-xs font-mono-num"
                  />
                </div>
                <button type="submit" className="px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]">
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-bold text-[#081C15]">Notifications</h1>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/api/account/notifications/read-all', { method: 'POST' });
                    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                  }}
                  className="text-xs font-medium text-[#006A4E] hover:text-[#C8102E]"
                >
                  Mark all as read
                </button>
              </div>
              <div className="divide-y divide-[#EFECE4]">
                {notifications.length === 0 ? (
                  <p className="text-sm text-[#5A6C64] py-4">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`py-3 text-xs ${n.isRead ? 'opacity-65' : ''}`}>
                      <p className="font-semibold text-[#10201A]">{n.title}</p>
                      <p className="text-[#2D3F38] mt-0.5">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'password' && (
            <form onSubmit={changePassword} className="space-y-4 max-w-md">
              <h1 className="text-xl font-bold text-[#081C15]">Change Password</h1>
              <input
                type="password"
                required
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
                placeholder="Current password"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm"
              />
              <button type="submit" className="px-5 py-2.5 bg-[#006A4E] text-white text-xs font-medium rounded-lg hover:bg-[#C8102E]">
                Update Password
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
};
