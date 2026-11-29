'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Heart,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Star,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { useStore } from '@/components/providers/store-provider';
import { formatMoney } from '@/lib/format';
import { AcceptedPaymentStrip } from '@/components/ui/payment-logos';

export interface NavCategory {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

const PRESET_LOCATIONS = [
  'Ho Chi Minh City, VN',
  'Hanoi, VN',
  'Da Nang, VN',
  'Singapore, SG',
  'San Francisco, US',
];

const TRENDING_SEARCHES = ['Headphones', 'Laptop', 'Espresso', 'Mechanical Keyboard', 'Running Shoes'];

export function StoreHeader({ categories }: { categories: NavCategory[] }) {
  const router = useRouter();
  const { user, setUser, cart, wishlistIds, deliveryLocation, setDeliveryLocation, notify } =
    useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('');
  const [suggestions, setSuggestions] = useState<{
    products: Array<{
      id: string;
      name: string;
      slug: string;
      basePriceCents: number;
      ratingAvg?: string;
      brandName?: string;
      primaryImageUrl?: string;
    }>;
    categories: Array<{ id: string; name: string; slug: string }>;
  } | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [customLocation, setCustomLocation] = useState(deliveryLocation);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/products/suggestions?q=${encodeURIComponent(trimmed)}`);
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data);
        setShowSuggestions(true);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCat) params.set('category', selectedCat);
    router.push(`/search?${params.toString()}`);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setAccountMenuOpen(false);
    notify('Signed out of Amazoo', 'info');
    router.push('/');
    router.refresh();
  };

  const hasAdminRole = Boolean(user && user.roles.some((r) => r !== 'CUSTOMER'));

  return (
    <>
      <header className="sticky top-0 z-40 shadow-md">
        {/* Top Announcement Strip */}
        <div className="bg-[#090D16] px-4 py-1.5 text-[11px] text-slate-300">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Free Express Shipping on orders over <strong className="text-amber-400">$75</strong> ·
              Official Brand Warranty · Cards via Stripe, protected by NoosGuard
            </span>
            <div className="hidden items-center gap-4 sm:flex">
              <Link href="/account/orders" className="hover:text-white">
                Track Order
              </Link>
              <Link href="/help" className="hover:text-white">
                Help Center
              </Link>
            </div>
          </div>
        </div>

        {/* Primary Top Bar */}
        <div className="bg-[#0F172A] text-white">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-3 py-2.5 sm:px-5">
            {/* Brand Logo (Uploaded Mark + Wordmark) */}
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 hover:outline hover:outline-1 hover:outline-slate-600"
              aria-label="Amazoo Home"
            >
              <div className="flex h-9 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 shadow-sm">
                <img
                  src="/images/brand-logo.jpg"
                  alt="Amazoo Brand Mark"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="leading-none">
                <span className="text-xl font-black tracking-tight text-white">
                  amaz<span className="text-emerald-400">oo</span>
                </span>
                <span className="block text-[9px] font-bold uppercase tracking-widest text-amber-400">
                  Official Retail
                </span>
              </div>
            </Link>

            {/* Delivery Location Selector */}
            <button
              type="button"
              onClick={() => {
                setCustomLocation(deliveryLocation);
                setLocationModalOpen(true);
              }}
              className="hidden items-center gap-1.5 rounded-md px-2 py-1 text-left hover:outline hover:outline-1 hover:outline-slate-600 lg:flex"
            >
              <MapPin className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <div className="leading-tight">
                <span className="block text-[11px] text-slate-400">Deliver to</span>
                <span className="block max-w-[140px] truncate text-xs font-bold text-white">
                  {deliveryLocation}
                </span>
              </div>
            </button>

            {/* Search Bar */}
            <div ref={searchRef} className="relative order-last basis-full sm:order-none sm:basis-0 sm:flex-1">
              <form
                onSubmit={handleSearchSubmit}
                className="flex h-10 overflow-hidden rounded-lg border-2 border-transparent bg-white focus-within:border-amber-500"
              >
                <select
                  value={selectedCat}
                  onChange={(e) => setSelectedCat(e.target.value)}
                  aria-label="Search department"
                  className="hidden max-w-[145px] border-r border-slate-200 bg-slate-100 px-2.5 text-xs font-medium text-slate-700 focus:outline-none md:block"
                >
                  <option value="">All Departments</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setShowSuggestions(true)}
                  placeholder="Search Amazoo for headphones, laptops, espresso, gear..."
                  aria-label="Search Amazoo products"
                  className="w-full px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="flex items-center justify-center bg-amber-500 px-4 text-slate-950 transition hover:bg-amber-400"
                >
                  <Search className="h-5 w-5" />
                </button>
              </form>

              {/* Rich Autocomplete Dropdown */}
              {showSuggestions && (
                <div className="absolute left-0 right-0 top-11 z-50 rounded-xl border border-slate-200 bg-white py-2 text-slate-900 shadow-2xl">
                  {searchQuery.trim().length < 2 ? (
                    <div className="px-4 py-2">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Popular Searches
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {TRENDING_SEARCHES.map((term) => (
                          <Link
                            key={term}
                            href={`/search?q=${encodeURIComponent(term)}`}
                            onClick={() => setShowSuggestions(false)}
                            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700"
                          >
                            {term}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : suggestions &&
                    (suggestions.products.length > 0 || suggestions.categories.length > 0) ? (
                    <>
                      {suggestions.categories.map((cat) => (
                        <Link
                          key={cat.id}
                          href={`/categories/${cat.slug}`}
                          onClick={() => setShowSuggestions(false)}
                          className="flex items-center justify-between border-b border-slate-100 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-slate-50"
                        >
                          <span>Department: {cat.name}</span>
                          <span className="rounded bg-emerald-50 px-2 py-0.5">Category</span>
                        </Link>
                      ))}
                      {suggestions.products.map((prod) => (
                        <Link
                          key={prod.id}
                          href={`/products/${prod.slug}`}
                          onClick={() => setShowSuggestions(false)}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-slate-50"
                        >
                          {prod.primaryImageUrl && (
                            <img
                              src={prod.primaryImageUrl}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-md border border-slate-200 object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-slate-900">{prod.name}</p>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span>{prod.brandName}</span>
                              {prod.ratingAvg && (
                                <span className="flex items-center gap-0.5 text-amber-600 font-bold">
                                  <Star className="h-3 w-3 fill-current" />
                                  {Number(prod.ratingAvg).toFixed(1)}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 font-extrabold text-slate-950">
                            {formatMoney(prod.basePriceCents)}
                          </span>
                        </Link>
                      ))}
                    </>
                  ) : null}
                </div>
              )}
            </div>

            {/* Right Controls */}
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {hasAdminRole && (
                <Link
                  href="/admin"
                  className="hidden items-center gap-1.5 rounded-md border border-emerald-500/50 bg-emerald-600/20 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-600/30 xl:flex"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Admin Console
                </Link>
              )}

              {/* Account Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1 text-left hover:outline hover:outline-1 hover:outline-slate-600"
                >
                  <User className="h-4 w-4 text-slate-300 sm:hidden" />
                  <div className="hidden leading-tight sm:block">
                    <span className="block text-[11px] text-slate-300">
                      Hello, {user ? user.name.split(' ')[0] : 'Sign in'}
                    </span>
                    <span className="flex items-center gap-0.5 text-xs font-bold text-white">
                      Account & Lists <ChevronDown className="h-3 w-3" />
                    </span>
                  </div>
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 top-11 z-50 w-60 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl">
                    {user ? (
                      <>
                        <div className="border-b border-slate-100 px-3 py-2">
                          <p className="truncate text-sm font-bold">{user.name}</p>
                          <p className="truncate text-xs text-slate-500">{user.email}</p>
                        </div>
                        <div className="py-1 text-sm">
                          <Link
                            href="/account"
                            onClick={() => setAccountMenuOpen(false)}
                            className="block rounded-md px-3 py-1.5 hover:bg-slate-100"
                          >
                            Your Account
                          </Link>
                          <Link
                            href="/account/orders"
                            onClick={() => setAccountMenuOpen(false)}
                            className="block rounded-md px-3 py-1.5 hover:bg-slate-100"
                          >
                            Orders & Returns
                          </Link>
                          <Link
                            href="/account/addresses"
                            onClick={() => setAccountMenuOpen(false)}
                            className="block rounded-md px-3 py-1.5 hover:bg-slate-100"
                          >
                            Saved Addresses
                          </Link>
                          <Link
                            href="/account/wishlist"
                            onClick={() => setAccountMenuOpen(false)}
                            className="block rounded-md px-3 py-1.5 hover:bg-slate-100"
                          >
                            Wishlist ({wishlistIds.size})
                          </Link>
                          <Link
                            href="/account/security"
                            onClick={() => setAccountMenuOpen(false)}
                            className="block rounded-md px-3 py-1.5 hover:bg-slate-100"
                          >
                            Login & Security
                          </Link>
                          {hasAdminRole && (
                            <Link
                              href="/admin"
                              onClick={() => setAccountMenuOpen(false)}
                              className="mt-1 block rounded-md bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              Open Admin Dashboard
                            </Link>
                          )}
                        </div>
                        <div className="border-t border-slate-100 pt-1">
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                          >
                            <LogOut className="h-4 w-4" /> Sign Out
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2 p-2">
                        <Link
                          href="/login"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block w-full rounded-lg bg-amber-500 py-2 text-center text-sm font-bold text-slate-950 hover:bg-amber-400"
                        >
                          Sign In
                        </Link>
                        <p className="text-center text-xs text-slate-600">
                          New customer?{' '}
                          <Link
                            href="/register"
                            onClick={() => setAccountMenuOpen(false)}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            Create account
                          </Link>
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Orders Shortcut */}
              <Link
                href="/account/orders"
                className="hidden rounded-md px-2 py-1 leading-tight hover:outline hover:outline-1 hover:outline-slate-600 md:block"
              >
                <span className="block text-[11px] text-slate-300">Returns</span>
                <span className="flex items-center gap-1 text-xs font-bold text-white">
                  <Package className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  & Orders
                </span>
              </Link>

              {/* Wishlist Shortcut */}
              <Link
                href="/account/wishlist"
                aria-label="Wishlist"
                className="relative hidden rounded-md p-2 text-slate-200 hover:outline hover:outline-1 hover:outline-slate-600 sm:flex"
              >
                <Heart className="h-5 w-5" />
                {wishlistIds.size > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                    {wishlistIds.size}
                  </span>
                )}
              </Link>

              {/* Cart with Live Count & Subtotal */}
              <Link
                href="/cart"
                aria-label={`Shopping cart with ${cart.itemCount} items`}
                className="relative flex items-center gap-2 rounded-md px-2.5 py-1.5 hover:outline hover:outline-1 hover:outline-slate-600"
              >
                <div className="relative">
                  <ShoppingCart className="h-6 w-6 text-white" />
                  <span className="absolute -right-2 -top-2 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-amber-500 px-1 text-xs font-extrabold text-slate-950">
                    {cart.itemCount}
                  </span>
                </div>
                <div className="hidden leading-tight sm:block">
                  <span className="block text-[10px] text-slate-300">Cart</span>
                  <span className="block text-xs font-bold text-white">
                    {cart.subtotalCents > 0 ? formatMoney(cart.subtotalCents) : 'Empty'}
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>

        {/* Secondary Category & Navigation Strip */}
        <nav
          aria-label="Primary storefront navigation"
          className="bg-[#1E293B] text-xs font-medium text-slate-200"
        >
          <div className="mx-auto flex max-w-[1440px] items-center gap-4 overflow-x-auto px-3 py-2 sm:px-5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex shrink-0 items-center gap-1.5 rounded px-2 py-1 font-bold text-white hover:bg-slate-700"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              All Categories
            </button>
            <Link href="/search?deals=true" className="shrink-0 font-semibold text-amber-300 hover:text-amber-200">
              Today&apos;s Deals
            </Link>
            <Link href="/search?sort=best-selling" className="shrink-0 hover:text-amber-400">
              Best Sellers
            </Link>
            <Link href="/search?sort=newest" className="shrink-0 hover:text-amber-400">
              New Arrivals
            </Link>
            <Link href="/search?featured=true" className="shrink-0 hover:text-amber-400">
              Featured Collections
            </Link>
            {categories.slice(0, 5).map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="hidden shrink-0 hover:text-amber-400 lg:inline"
              >
                {cat.name}
              </Link>
            ))}
            <div className="ml-auto hidden items-center gap-3 xl:flex">
              <AcceptedPaymentStrip compact />
            </div>
            <Link href="/help" className="shrink-0 hover:text-emerald-400 xl:ml-2">
              Customer Service
            </Link>
          </div>
        </nav>
      </header>

      {/* Slide-out Categories Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-sm">
          <div className="flex h-full w-80 max-w-full flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <span className="text-base font-bold">Browse Amazoo Departments</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close categories drawer"
                className="rounded p-1 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {categories.map((cat) => (
                <div key={cat.id} className="border-b border-slate-100 pb-3">
                  <Link
                    href={`/categories/${cat.slug}`}
                    onClick={() => setDrawerOpen(false)}
                    className="block text-sm font-bold text-slate-900 hover:text-emerald-700"
                  >
                    {cat.name}
                  </Link>
                  {cat.children && cat.children.length > 0 && (
                    <div className="mt-1.5 space-y-1 pl-3">
                      {cat.children.map((sub) => (
                        <Link
                          key={sub.id}
                          href={`/categories/${sub.slug}`}
                          onClick={() => setDrawerOpen(false)}
                          className="block text-xs text-slate-600 hover:text-emerald-700"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Delivery Location Modal */}
      {locationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Choose Delivery Location</h2>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Delivery options and estimated arrival times adapt to your shipping destination.
            </p>
            <div className="mt-4 space-y-2">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    setDeliveryLocation(loc);
                    setLocationModalOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${
                    deliveryLocation === loc
                      ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-900'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{loc}</span>
                  {deliveryLocation === loc && (
                    <span className="text-xs font-bold text-emerald-700">Selected</span>
                  )}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customLocation.trim()) {
                  setDeliveryLocation(customLocation.trim());
                  setLocationModalOpen(false);
                }
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="Or enter city / postal region"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Apply
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
