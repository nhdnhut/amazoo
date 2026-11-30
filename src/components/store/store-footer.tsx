'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AcceptedPaymentStrip } from '@/components/ui/payment-logos';

export function StoreFooter({ appMode }: { appMode: string }) {
  return (
    <footer className="mt-16 bg-[#0F172A] text-slate-300">
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="w-full bg-[#1E293B] py-3 text-center text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
      >
        Back to top
      </button>

      <div className="mx-auto grid max-w-[1440px] grid-cols-2 gap-8 px-6 py-12 md:grid-cols-4">
        <div>
          <h3 className="text-sm font-bold text-white">Shop Amazoo</h3>
          <ul className="mt-3 space-y-2 text-xs">
            <li>
              <Link href="/search?deals=true" className="hover:text-white hover:underline">
                Today&apos;s Deals
              </Link>
            </li>
            <li>
              <Link href="/search?sort=best-selling" className="hover:text-white hover:underline">
                Best Sellers
              </Link>
            </li>
            <li>
              <Link href="/search?sort=newest" className="hover:text-white hover:underline">
                New Arrivals
              </Link>
            </li>
            <li>
              <Link href="/search?featured=true" className="hover:text-white hover:underline">
                Featured Collections
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white">Your Account</h3>
          <ul className="mt-3 space-y-2 text-xs">
            <li>
              <Link href="/account" className="hover:text-white hover:underline">
                Account Overview
              </Link>
            </li>
            <li>
              <Link href="/account/orders" className="hover:text-white hover:underline">
                Orders & Tracking
              </Link>
            </li>
            <li>
              <Link href="/account/addresses" className="hover:text-white hover:underline">
                Delivery Addresses
              </Link>
            </li>
            <li>
              <Link href="/account/wishlist" className="hover:text-white hover:underline">
                Saved Wishlist
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white">Customer Service</h3>
          <ul className="mt-3 space-y-2 text-xs">
            <li>
              <Link href="/help" className="hover:text-white hover:underline">
                Help & FAQ Center
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-white hover:underline">
                Contact Support
              </Link>
            </li>
            <li>
              <Link href="/policies/returns" className="hover:text-white hover:underline">
                Returns & Refunds Policy
              </Link>
            </li>
            <li>
              <Link href="/admin" className="hover:text-emerald-400 hover:underline">
                Admin Operations Console
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-white">Accepted Payment Methods</h3>
          <div className="mt-3">
            <AcceptedPaymentStrip />
          </div>
          <ul className="mt-4 space-y-2 text-xs">
            <li>
              <Link href="/policies/privacy" className="hover:text-white hover:underline">
                Privacy Notice
              </Link>
            </li>
            <li>
              <Link href="/policies/terms" className="hover:text-white hover:underline">
                Conditions of Use
              </Link>
            </li>
            <li className="pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                {appMode === 'PRODUCTION' ? 'Live payments' : 'Stripe test mode · no card is charged'}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800 py-5 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} Amazoo. Card payments by Stripe, every order checked by NoosGuard.
      </div>
    </footer>
  );
}
