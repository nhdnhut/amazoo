'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { ProductCard, type ProductCardItem } from '@/components/store/product-card';
import { useStore } from '@/components/providers/store-provider';

const HERO_SLIDES = [
  {
    id: 'flagship-tech',
    badge: 'SEASONAL SHOWCASE',
    title: 'Precision Audio & Pro Studio Gear',
    subtitle:
      'Save up to 22% on studio ANC headphones, full-frame mirrorless optics, and flagship 5G smartphones.',
    ctaLabel: 'Shop Electronics',
    ctaHref: '/categories/electronics',
    bannerImg: '/images/banners/hero-1.jpg',
    promoCode: 'AUDIO15',
  },
  {
    id: 'espresso-home',
    badge: 'HOME & BARISTA',
    title: 'Craft Espresso & Smart Living',
    subtitle:
      'Upgrade your countertop with PID espresso systems, smart ceramic fryers, and Matter climate controls.',
    ctaLabel: 'Shop Home & Kitchen',
    ctaHref: '/categories/home-kitchen',
    bannerImg: '/images/banners/hero-2.jpg',
    promoCode: 'SAVE25',
  },
  {
    id: 'deals-event',
    badge: 'WORKSTATION SERIES',
    title: 'High-Output Laptops & OLED Displays',
    subtitle:
      'Pay by card on Stripe’s secure page; NoosGuard confirms the order on your own device first.',
    ctaLabel: 'Explore Computers',
    ctaHref: '/categories/computers-accessories',
    bannerImg: '/images/banners/hero-3.jpg',
    promoCode: 'WELCOME10',
  },
];

export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = HERO_SLIDES[index];

  return (
    <section
      aria-label="Promotional highlights"
      className="relative overflow-hidden rounded-2xl bg-[#0F172A] text-white shadow-xl"
    >
      <div className="relative min-h-[340px] sm:min-h-[390px]">
        <img
          src={slide.bannerImg}
          alt={slide.title}
          className="absolute inset-0 h-full w-full object-cover opacity-55 transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#0F172A]/75 to-transparent" />

        <div className="relative z-10 flex h-full max-w-2xl flex-col justify-center space-y-4 px-6 py-12 sm:px-12 sm:py-16">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold tracking-wider text-amber-300 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {slide.badge}
          </span>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
            {slide.title}
          </h1>
          <p className="text-sm leading-relaxed text-slate-200 sm:text-base">{slide.subtitle}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={slide.ctaHref}
              className="rounded-full bg-amber-400 px-6 py-2.5 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300"
            >
              {slide.ctaLabel}
            </Link>
            <span className="rounded-full border border-white/30 bg-slate-950/60 px-4 py-2 font-mono text-xs font-bold text-emerald-300 backdrop-blur-sm">
              Use code: {slide.promoCode}
            </span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="relative z-10 flex items-center justify-between border-t border-white/10 bg-[#0F172A]/90 px-6 py-2 text-xs">
        <div className="flex items-center gap-2">
          {HERO_SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show slide ${i + 1}`}
              className={`h-2 rounded-full transition-all ${
                i === index ? 'w-6 bg-amber-400' : 'w-2 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume banner rotation' : 'Pause banner rotation'}
            className="rounded p-1 hover:bg-white/10"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
            aria-label="Previous slide"
            className="rounded p-1 hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % HERO_SLIDES.length)}
            aria-label="Next slide"
            className="rounded p-1 hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function FlashDealsCountdown() {
  const [secondsLeft, setSecondsLeft] = useState(5 * 3600 + 42 * 60 + 19);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 5 * 3600));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const h = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const m = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const s = String(secondsLeft % 60).padStart(2, '0');

  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1 font-mono text-xs font-extrabold text-white">
      <Clock className="h-3.5 w-3.5" /> Ends in {h}:{m}:{s}
    </span>
  );
}

export function CopyPromoPill({ code }: { code: string }) {
  const { notify } = useStore();
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(code);
        notify(`Promo code ${code} copied`, 'success');
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-mono text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
    >
      {code} <Copy className="h-3.5 w-3.5" />
    </button>
  );
}

export function RecentlyViewedStrip({
  catalogProducts,
}: {
  catalogProducts: ProductCardItem[];
}) {
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('amazoo_recently_viewed');
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) setRecentSlugs(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const matched = recentSlugs
    .map((slug) => catalogProducts.find((p) => p.slug === slug))
    .filter((p): p is ProductCardItem => Boolean(p))
    .slice(0, 4);

  if (matched.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">Recently Viewed Products</h2>
        <Link href="/search" className="text-sm font-semibold text-emerald-700 hover:underline">
          Keep exploring →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {matched.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}
