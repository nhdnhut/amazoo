import { and, eq, notInArray, sql } from 'drizzle-orm';
import type { AmazooDb } from './index';
import { getDb, getDbState } from './index';
import {
  addresses,
  bankAccounts,
  brands,
  categories,
  inventory,
  inventoryMovements,
  orderEvents,
  orderItems,
  orders,
  paymentProviders,
  payments,
  paymentTransactions,
  permissions,
  productImages,
  products,
  productVariants,
  promotions,
  reviews,
  rolePermissions,
  roles,
  shipments,
  skus,
  storeSettings,
  userRoles,
  users,
} from './schema';
import { loadLocalEnv } from '@/lib/load-env';
import { getAppMode } from '@/lib/env';
import { hashPassword } from '@/lib/security/password';
import { encryptSecrets } from '@/lib/security/crypto';
import { generateVietQrArtifact } from '@/lib/payments/vietqr';
import { centsToVnd } from '@/lib/format';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '@/server/auth/permissions';
import { DEFAULT_SHIPPING_CONFIG } from '@/server/services/cart.service';
import { ensureRealProductAssets } from '../../scripts/generate-product-assets';

loadLocalEnv();

interface SeedVariantDef {
  name: string;
  options: Record<string, string>;
  priceCents: number;
  compareAtPriceCents?: number | null;
  skuCode: string;
  stock: number;
  lowStockThreshold?: number;
  isDefault?: boolean;
}

interface SeedProductDef {
  slug: string;
  name: string;
  categorySlug: string;
  brandSlug: string;
  shortDescription: string;
  description: string;
  specifications: Record<string, string>;
  isFeatured?: boolean;
  isDeal?: boolean;
  ratingAvg: string;
  reviewCount: number;
  soldCount: number;
  variants: SeedVariantDef[];
}

export const SEED_PRODUCTS: SeedProductDef[] = [
  {
    slug: 'sony-wh1000xm6-anc-headphones',
    name: 'SonicPro Studio WH-1000X Adaptive ANC Wireless Headphones',
    categorySlug: 'audio-headphones',
    brandSlug: 'sonicpro',
    shortDescription: 'Dual-processor active noise cancellation, 40-hour battery, lossless USB-C & LDAC audio.',
    description:
      'Engineered for uninterrupted focus and studio-grade clarity. Featuring eight beamforming microphones, carbon-fiber composite 40mm drivers, multipoint Bluetooth 5.4 pairing, and plush memory foam earcups built for all-day wear.',
    specifications: {
      Driver: '40mm Carbon Composite Dynamic',
      Battery: '40 Hours (ANC On) / 55 Hours (Off)',
      Connectivity: 'Bluetooth 5.4, USB-C Audio, 3.5mm',
      Weight: '252g',
      Charging: '10 min fast charge = 5 hours playback',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.85',
    reviewCount: 412,
    soldCount: 840,
    variants: [
      {
        name: 'Obsidian Black',
        options: { Color: 'Obsidian Black' },
        priceCents: 29900,
        compareAtPriceCents: 37900,
        skuCode: 'SP-WH1000-BLK',
        stock: 42,
        isDefault: true,
      },
      {
        name: 'Platinum Silver',
        options: { Color: 'Platinum Silver' },
        priceCents: 30900,
        compareAtPriceCents: 37900,
        skuCode: 'SP-WH1000-SLV',
        stock: 18,
      },
      {
        name: 'Midnight Forest',
        options: { Color: 'Midnight Forest' },
        priceCents: 30900,
        compareAtPriceCents: 37900,
        skuCode: 'SP-WH1000-GRN',
        stock: 3, // Low stock demonstration
        lowStockThreshold: 5,
      },
    ],
  },
  {
    slug: 'aero-pods-studio-earbuds',
    name: 'SonicPro AeroPods Studio Spatial Earbuds',
    categorySlug: 'audio-headphones',
    brandSlug: 'sonicpro',
    shortDescription: 'IP54 sweat-resistant wireless earbuds with adaptive transparency and wireless charging case.',
    description:
      'Compact acoustic precision with custom 11mm low-distortion transducers, dynamic head tracking spatial audio, and seamless device handoff.',
    specifications: {
      WaterResistance: 'IP54 Dust & Sweat Resistant',
      Battery: '8h Buds + 28h Mag-Charge Case',
      NoiseControl: 'Adaptive Hybrid ANC (-45dB)',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.70',
    reviewCount: 289,
    soldCount: 620,
    variants: [
      {
        name: 'Arctic White',
        options: { Color: 'Arctic White' },
        priceCents: 16900,
        compareAtPriceCents: 21900,
        skuCode: 'SP-AERO-WHT',
        stock: 54,
        isDefault: true,
      },
      {
        name: 'Graphite Slate',
        options: { Color: 'Graphite Slate' },
        priceCents: 16900,
        compareAtPriceCents: 21900,
        skuCode: 'SP-AERO-GRY',
        stock: 29,
      },
    ],
  },
  {
    slug: 'lumix-alpha-z8-mirrorless',
    name: 'OptiCam Alpha Z8 45MP Full-Frame Mirrorless Camera',
    categorySlug: 'cameras',
    brandSlug: 'opticam',
    shortDescription: '8K 30p RAW internal video, 5-axis 8-stop stabilization, dual CFexpress slots.',
    description:
      'Built for commercial photographers and hybrid filmmakers. Weather-sealed magnesium alloy chassis with stacked CMOS readout eliminating rolling shutter.',
    specifications: {
      Sensor: '45.7MP Stacked Full-Frame CMOS',
      Video: '8K 30p / 4K 120p 10-bit',
      Autofocus: '493-Point AI Subject Tracking',
      Stabilization: '8.0 Stops 5-Axis IBIS',
    },
    isFeatured: true,
    isDeal: false,
    ratingAvg: '4.92',
    reviewCount: 94,
    soldCount: 145,
    variants: [
      {
        name: 'Body Only',
        options: { Kit: 'Body Only' },
        priceCents: 249900,
        compareAtPriceCents: 279900,
        skuCode: 'OC-Z8-BODY',
        stock: 12,
        isDefault: true,
      },
      {
        name: '24-70mm f/2.8 Kit',
        options: { Kit: '24-70mm f/2.8 Lens Kit' },
        priceCents: 329900,
        compareAtPriceCents: 359900,
        skuCode: 'OC-Z8-KIT2470',
        stock: 4, // Low stock demonstration
        lowStockThreshold: 5,
      },
    ],
  },
  {
    slug: 'pulse-360-hifi-speaker',
    name: 'SonicPro Pulse 360 Smart Hi-Fi Room Speaker',
    categorySlug: 'audio-headphones',
    brandSlug: 'sonicpro',
    shortDescription: 'Room-calibrating omnidirectional spatial audio with Wi-Fi 6 & AirPlay 2.',
    description:
      'Automatic acoustic room tuning adapts bass and dispersion in seconds. Crafted with acoustic woven fabric and anodized aluminum controls.',
    specifications: {
      Amplifiers: '3x Class-D Digital Amps (120W)',
      Connectivity: 'Wi-Fi 6, Bluetooth 5.3, AirPlay 2',
      Dimensions: '215 x 145 x 145 mm',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.60',
    reviewCount: 138,
    soldCount: 310,
    variants: [
      {
        name: 'Charcoal',
        options: { Finish: 'Charcoal' },
        priceCents: 21900,
        compareAtPriceCents: 26900,
        skuCode: 'SP-PULSE-CHR',
        stock: 33,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'zenbook-pro-16-workstation',
    name: 'VeloceTech Pro 16 Studio Workstation Laptop (M4-Class 14-Core)',
    categorySlug: 'laptops',
    brandSlug: 'velocetech',
    shortDescription: '16.2" 3.2K 120Hz Mini-LED display, 32GB unified RAM, 1TB PCIe 5.0 NVMe.',
    description:
      'Uncompromised mobile compute power for software engineering, 3D rendering, and ML workloads in a CNC-milled unibody chassis.',
    specifications: {
      Display: '16.2" 3200x2000 120Hz 1000-nit Mini-LED',
      Processor: '14-Core ARM/x64 Studio Silicon',
      Memory: '32GB LPDDR5X',
      Storage: '1TB Gen5 NVMe SSD',
      Ports: '3x Thunderbolt 4, HDMI 2.1, SDXC',
    },
    isFeatured: true,
    isDeal: false,
    ratingAvg: '4.88',
    reviewCount: 205,
    soldCount: 390,
    variants: [
      {
        name: '32GB RAM / 1TB SSD - Space Gray',
        options: { Config: '32GB / 1TB', Color: 'Space Gray' },
        priceCents: 189900,
        compareAtPriceCents: 209900,
        skuCode: 'VT-PRO16-32-1T',
        stock: 22,
        isDefault: true,
      },
      {
        name: '64GB RAM / 2TB SSD - Space Gray',
        options: { Config: '64GB / 2TB', Color: 'Space Gray' },
        priceCents: 249900,
        compareAtPriceCents: null,
        skuCode: 'VT-PRO16-64-2T',
        stock: 9,
      },
    ],
  },
  {
    slug: 'ultrasharp-32-4k-oled-monitor',
    name: 'VeloceTech UltraSharp 32" 4K QD-OLED USB-C Hub Monitor',
    categorySlug: 'peripherals-keyboards',
    brandSlug: 'velocetech',
    shortDescription: '99% DCI-P3 factory calibrated, 140W USB-C power delivery, integrated KVM.',
    description:
      'True 0.03ms pixel response and infinite OLED contrast paired with single-cable 140W laptop charging and 2.5GbE Ethernet pass-through.',
    specifications: {
      Panel: '31.5" 3840x2160 QD-OLED 120Hz',
      ColorGamut: '99% DCI-P3, Delta-E < 1.5',
      PowerDelivery: '140W USB-C + Built-in KVM',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.78',
    reviewCount: 162,
    soldCount: 275,
    variants: [
      {
        name: '32-Inch 4K OLED',
        options: { Size: '32 inch' },
        priceCents: 89900,
        compareAtPriceCents: 109900,
        skuCode: 'VT-OLED32-4K',
        stock: 16,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'keychron-q1-pro-mechanical',
    name: 'KeyCraft Q1 Pro QMK/VIA Aluminum Wireless Mechanical Keyboard',
    categorySlug: 'peripherals-keyboards',
    brandSlug: 'keycraft',
    shortDescription: 'CNC aluminum gasket-mount 75% keyboard with hot-swappable tactile switches.',
    description:
      'Double-gasket acoustic design with PBT double-shot keycaps, programmable rotary encoder knob, and dual Mac/Windows layout switches.',
    specifications: {
      Layout: '75% Compact (84 Keys + Knob)',
      Body: 'Full CNC 6063 Aluminum',
      Firmware: 'QMK / VIA Open-Source Programmable',
      Battery: '4000mAh (Up to 300h wireless)',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.82',
    reviewCount: 344,
    soldCount: 730,
    variants: [
      {
        name: 'Carbon Black - Tactile Banana',
        options: { Color: 'Carbon Black', Switch: 'Tactile Banana' },
        priceCents: 17900,
        compareAtPriceCents: 20900,
        skuCode: 'KC-Q1P-BLK-TAC',
        stock: 46,
        isDefault: true,
      },
      {
        name: 'Shell White - Linear Red',
        options: { Color: 'Shell White', Switch: 'Linear Red' },
        priceCents: 17900,
        compareAtPriceCents: 20900,
        skuCode: 'KC-Q1P-WHT-LIN',
        stock: 27,
      },
    ],
  },
  {
    slug: 'nvme-shield-2tb-portable-ssd',
    name: 'VeloceTech NVMe Shield 2TB Rugged USB4 Portable SSD (3800MB/s)',
    categorySlug: 'peripherals-keyboards',
    brandSlug: 'velocetech',
    shortDescription: 'IP67 water & drop resistance with hardware AES-256 encryption.',
    description:
      'Sustained 4K ProRes external recording and rapid dataset transfers via 40Gbps USB4/Thunderbolt interface.',
    specifications: {
      SequentialRead: 'Up to 3,800 MB/s',
      Interface: 'USB4 / Thunderbolt 4 (40Gbps)',
      Durability: 'IP67 + 3m Drop Rated',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.74',
    reviewCount: 198,
    soldCount: 510,
    variants: [
      {
        name: '2TB Titanium',
        options: { Capacity: '2TB' },
        priceCents: 16900,
        compareAtPriceCents: 19900,
        skuCode: 'VT-SSD-2TB',
        stock: 60,
        isDefault: true,
      },
      {
        name: '4TB Titanium',
        options: { Capacity: '4TB' },
        priceCents: 29900,
        compareAtPriceCents: 34900,
        skuCode: 'VT-SSD-4TB',
        stock: 20,
      },
    ],
  },
  {
    slug: 'aether-16-pro-smartphone',
    name: 'AetherMobile Aether 16 Pro 5G Titanium Flagship Smartphone',
    categorySlug: 'smartphones',
    brandSlug: 'aethermobile',
    shortDescription: '6.7" 120Hz LTPO AMOLED, 50MP 5x Periscope Telephoto, 5200mAh silicon-carbon battery.',
    description:
      'Aerospace Grade 5 titanium frame housing a pro-grade triple camera array with RAW computational photography and 7 years of OS security updates.',
    specifications: {
      Display: '6.7" 120Hz LTPO AMOLED (2800 nits)',
      Camera: '50MP Main + 48MP Ultrawide + 50MP 5x Periscope',
      Battery: '5200mAh + 65W Wired / 30W Wireless',
    },
    isFeatured: true,
    isDeal: false,
    ratingAvg: '4.86',
    reviewCount: 518,
    soldCount: 950,
    variants: [
      {
        name: '256GB - Natural Titanium',
        options: { Storage: '256GB', Color: 'Natural Titanium' },
        priceCents: 99900,
        compareAtPriceCents: 109900,
        skuCode: 'AM-16P-256-TI',
        stock: 35,
        isDefault: true,
      },
      {
        name: '512GB - Obsidian Titanium',
        options: { Storage: '512GB', Color: 'Obsidian Titanium' },
        priceCents: 114900,
        compareAtPriceCents: null,
        skuCode: 'AM-16P-512-OB',
        stock: 19,
      },
    ],
  },
  {
    slug: 'aether-nova-lite-5g',
    name: 'AetherMobile Nova Lite 5G Unlocked Smartphone',
    categorySlug: 'smartphones',
    brandSlug: 'aethermobile',
    shortDescription: '120Hz OLED screen, 50MP OIS camera, Dual SIM + eSIM unlocked worldwide.',
    description:
      'Everyday flagship essentials at an unbeatable price point, complete with clean stock Android experience and rapid charging.',
    specifications: {
      Display: '6.5" 120Hz FHD+ OLED',
      Storage: '128GB / 256GB UFS 3.1',
      SIM: 'Dual Nano-SIM + eSIM',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.55',
    reviewCount: 240,
    soldCount: 670,
    variants: [
      {
        name: '128GB - Mint Emerald',
        options: { Storage: '128GB', Color: 'Mint Emerald' },
        priceCents: 34900,
        compareAtPriceCents: 42900,
        skuCode: 'AM-NOVA-128-GRN',
        stock: 52,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'aether-slate-pro-tablet',
    name: 'AetherMobile Slate Pro 11" Tandem OLED Productivity Tablet',
    categorySlug: 'computers-accessories',
    brandSlug: 'aethermobile',
    shortDescription: '5.1mm ultra-thin aluminum body with magnetic stylus support and desktop mode.',
    description:
      'Designed for sketching, annotating research papers, and on-the-go productivity with quad studio speakers.',
    specifications: {
      Display: '11" 2420x1668 Tandem OLED',
      Thickness: '5.1 mm',
      Weight: '444g',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.72',
    reviewCount: 112,
    soldCount: 230,
    variants: [
      {
        name: '256GB Wi-Fi - Silver',
        options: { Storage: '256GB' },
        priceCents: 74900,
        compareAtPriceCents: 79900,
        skuCode: 'AM-SLATE-256',
        stock: 21,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'barista-precision-espresso',
    name: 'CasaCraft Barista Precision PID Espresso Machine + Conical Grinder',
    categorySlug: 'coffee-espresso',
    brandSlug: 'casacraft',
    shortDescription: 'Dual-thermoblock 15-bar Italian pump with 30-setting built-in burr grinder.',
    description:
      'Pull cafe-quality espresso at home in 30 seconds. PID digital temperature control holds extraction steady within 1°C while microfoam steam wand textures silky milk.',
    specifications: {
      Pressure: '15-Bar Italian ULKA Pump + 9-Bar OPV',
      Grinder: 'Integrated Stainless Conical Burr (30 steps)',
      WaterTank: '2.0L Removable BPA-Free',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.84',
    reviewCount: 376,
    soldCount: 540,
    variants: [
      {
        name: 'Brushed Stainless Steel',
        options: { Finish: 'Brushed Stainless' },
        priceCents: 54900,
        compareAtPriceCents: 69900,
        skuCode: 'CC-ESP-STEEL',
        stock: 19,
        isDefault: true,
      },
      {
        name: 'Matte Black',
        options: { Finish: 'Matte Black' },
        priceCents: 56900,
        compareAtPriceCents: 69900,
        skuCode: 'CC-ESP-BLK',
        stock: 11,
      },
    ],
  },
  {
    slug: 'ceramic-smart-air-fryer',
    name: 'CasaCraft Ceramic 6.5QT Dual-Zone Smart Air Fryer',
    categorySlug: 'home-kitchen',
    brandSlug: 'casacraft',
    shortDescription: 'PFAS-free ceramic nonstick basket, 450°F crisp mode, dishwasher safe.',
    description:
      'Cook crispy mains and sides simultaneously with independent temperature zones and smart sync finish timing.',
    specifications: {
      Capacity: '6.5 Quarts',
      Coating: 'PFAS-Free Ceramic Nonstick',
      TempRange: '95°F – 450°F',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.68',
    reviewCount: 495,
    soldCount: 890,
    variants: [
      {
        name: 'Slate Stainless',
        options: { Color: 'Slate Stainless' },
        priceCents: 11900,
        compareAtPriceCents: 15900,
        skuCode: 'CC-AF-65QT',
        stock: 48,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'nestiq-matter-thermostat',
    name: 'CasaCraft NestIQ Matter Smart Learning Thermostat',
    categorySlug: 'smart-home',
    brandSlug: 'casacraft',
    shortDescription: 'Native Apple Home, Google Home, and Matter support with occupancy sensing.',
    description:
      'Reduces HVAC energy bills by up to 22% with adaptive eco-schedules and high-contrast glass OLED dial.',
    specifications: {
      Protocol: 'Matter over Thread + Wi-Fi',
      Compatibility: '95% 24V HVAC Systems',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.61',
    reviewCount: 147,
    soldCount: 315,
    variants: [
      {
        name: 'Mirror Black',
        options: { Finish: 'Mirror Black' },
        priceCents: 18900,
        compareAtPriceCents: null,
        skuCode: 'CC-THERM-BLK',
        stock: 34,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'alpine-gore-shell-jacket',
    name: 'NordicWear Alpine 3-Layer Waterproof Breathable Hardshell Jacket',
    categorySlug: 'fashion',
    brandSlug: 'nordicwear',
    shortDescription: '28,000mm waterproof membrane, taped seams, articulated storm hood.',
    description:
      'Engineered for heavy mountain squalls and daily wet-weather commuting without sacrificing breathability or mobility.',
    specifications: {
      Waterproof: '28,000mm 3-Layer Membrane',
      Seams: '100% Micro-Taped',
      Fit: 'Regular Articulated',
    },
    isFeatured: true,
    isDeal: false,
    ratingAvg: '4.79',
    reviewCount: 164,
    soldCount: 410,
    variants: [
      {
        name: 'Medium - Storm Charcoal',
        options: { Size: 'M', Color: 'Storm Charcoal' },
        priceCents: 22900,
        compareAtPriceCents: 27900,
        skuCode: 'NW-SHELL-M-CHR',
        stock: 28,
        isDefault: true,
      },
      {
        name: 'Large - Storm Charcoal',
        options: { Size: 'L', Color: 'Storm Charcoal' },
        priceCents: 22900,
        compareAtPriceCents: 27900,
        skuCode: 'NW-SHELL-L-CHR',
        stock: 22,
      },
      {
        name: 'Medium - Signal Amber',
        options: { Size: 'M', Color: 'Signal Amber' },
        priceCents: 22900,
        compareAtPriceCents: 27900,
        skuCode: 'NW-SHELL-M-AMB',
        stock: 4, // Low stock demonstration
        lowStockThreshold: 5,
      },
    ],
  },
  {
    slug: 'stride-carbon-running-shoes',
    name: 'TrailPeak Stride Carbon-Plated Marathon Running Shoes',
    categorySlug: 'fashion',
    brandSlug: 'trailpeak',
    shortDescription: 'Nitrogen-infused PEBA midsole with full-length spooned carbon fiber plate.',
    description:
      'Featherweight race-day responsiveness at 208 grams with breathable monofilament mesh upper and high-abrasion wet-grip outsole.',
    specifications: {
      Drop: '8mm (39mm Heel / 31mm Forefoot)',
      Weight: '208g (US Men 9)',
      Midsole: 'Dual-Density PEBA + Carbon Plate',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.81',
    reviewCount: 275,
    soldCount: 605,
    variants: [
      {
        name: 'US 9 - Emerald Volt',
        options: { Size: 'US 9', Color: 'Emerald Volt' },
        priceCents: 15900,
        compareAtPriceCents: 21000,
        skuCode: 'TP-STRIDE-9',
        stock: 31,
        isDefault: true,
      },
      {
        name: 'US 10 - Emerald Volt',
        options: { Size: 'US 10', Color: 'Emerald Volt' },
        priceCents: 15900,
        compareAtPriceCents: 21000,
        skuCode: 'TP-STRIDE-10',
        stock: 24,
      },
    ],
  },
  {
    slug: 'commuter-tech-backpack-28l',
    name: 'NordicWear 28L Ballistic Nylon Tech Commuter Backpack',
    categorySlug: 'fashion',
    brandSlug: 'nordicwear',
    shortDescription: '1680D Cordura ballistic shell, suspended 16" laptop vault, YKK AquaGuard zips.',
    description:
      'Stands upright on its own with organized tech caddy pockets, luggage pass-through, and hidden RFID travel sleeve.',
    specifications: {
      Capacity: '28 Liters',
      Material: '1680D Ballistic Nylon',
      LaptopFit: 'Up to 16.5-inch Laptop',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.76',
    reviewCount: 310,
    soldCount: 720,
    variants: [
      {
        name: 'Jet Black 28L',
        options: { Color: 'Jet Black' },
        priceCents: 13900,
        compareAtPriceCents: 16500,
        skuCode: 'NW-PACK-28L-BLK',
        stock: 44,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'designing-distributed-systems',
    name: 'Designing Resilient Distributed Systems (2nd Edition, Hardcover)',
    categorySlug: 'books',
    brandSlug: 'apexpress',
    shortDescription: 'Definitive engineering handbook on consensus, transactions, replication, and observability.',
    description:
      'Updated with production architectures for idempotent APIs, event sourcing, distributed locking, and multi-region PostgreSQL deployments.',
    specifications: {
      Format: 'Hardcover (612 Pages)',
      Publisher: 'ApexPress Technical',
      ISBN: '978-1-95400-112-4',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.94',
    reviewCount: 532,
    soldCount: 1120,
    variants: [
      {
        name: 'Hardcover Edition',
        options: { Format: 'Hardcover' },
        priceCents: 4900,
        compareAtPriceCents: 5900,
        skuCode: 'AP-DDS-HC',
        stock: 85,
        isDefault: true,
      },
      {
        name: 'Paperback Edition',
        options: { Format: 'Paperback' },
        priceCents: 3800,
        compareAtPriceCents: 4500,
        skuCode: 'AP-DDS-PB',
        stock: 110,
      },
    ],
  },
  {
    slug: 'modern-commerce-architecture',
    name: 'Modern High-Throughput E-Commerce Architecture & Payments',
    categorySlug: 'books',
    brandSlug: 'apexpress',
    shortDescription: 'Practical blueprint for inventory locking, ledger reconciliation, and payment adapters.',
    description:
      'Covers double-entry accounting ledgers, webhook verification security, VietQR/EMVCo integrations, and zero-downtime migrations.',
    specifications: {
      Format: 'Hardcover (440 Pages)',
      Publisher: 'ApexPress Technical',
      ISBN: '978-1-95400-204-6',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.88',
    reviewCount: 184,
    soldCount: 410,
    variants: [
      {
        name: 'Hardcover Edition',
        options: { Format: 'Hardcover' },
        priceCents: 4400,
        compareAtPriceCents: 5500,
        skuCode: 'AP-MCA-HC',
        stock: 64,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'botanical-vitamin-c-serum',
    name: 'LuminaSkin 15% Vitamin C + Ferulic Radiance Antioxidant Serum (30ml)',
    categorySlug: 'beauty',
    brandSlug: 'luminaskin',
    shortDescription: 'Stabilized L-ascorbic acid + Vitamin E + 0.5% Ferulic acid, fragrance-free.',
    description:
      'Dermatologist-formulated daily brightening serum sealed in UV-protective amber glass to protect potency and visibly even skin tone.',
    specifications: {
      Volume: '30 ml / 1.0 fl oz',
      ActiveIngredients: '15% L-Ascorbic Acid, 1% Tocopherol, 0.5% Ferulic Acid',
      Formulation: 'Vegan, Fragrance-Free, pH 3.3',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.77',
    reviewCount: 620,
    soldCount: 1340,
    variants: [
      {
        name: '30ml Standard Bottle',
        options: { Size: '30ml' },
        priceCents: 3800,
        compareAtPriceCents: 4800,
        skuCode: 'LS-VITC-30',
        stock: 92,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'ceramide-barrier-cleanser',
    name: 'LuminaSkin Triple-Ceramide Hydrating Cream Cleanser (240ml)',
    categorySlug: 'beauty',
    brandSlug: 'luminaskin',
    shortDescription: 'Gentle non-stripping pH 5.2 facial cleanser with Niacinamide & Hyaluronic Acid.',
    description:
      'Restores moisture barrier balance while lifting daily SPF and impurities without tightness.',
    specifications: {
      Volume: '240 ml',
      SkinType: 'Sensitive, Dry & Combination',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.73',
    reviewCount: 388,
    soldCount: 820,
    variants: [
      {
        name: '240ml Pump Bottle',
        options: { Size: '240ml' },
        priceCents: 2400,
        compareAtPriceCents: null,
        skuCode: 'LS-CLEANS-240',
        stock: 76,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'titan-gps-multisport-watch',
    name: 'TrailPeak Titan Dual-Band GPS Sapphire Multisport Watch',
    categorySlug: 'sports-outdoors',
    brandSlug: 'trailpeak',
    shortDescription: '30-day battery life, offline topographic maps, titanium bezel & sapphire lens.',
    description:
      'Built for ultra-trail runners, triathletes, and alpine expeditions with dual-frequency L1+L5 GNSS accuracy.',
    specifications: {
      Battery: 'Up to 30 Days Smartwatch / 85h GPS',
      Lens: 'Scratch-Proof Sapphire Crystal',
      WaterRating: '10 ATM (100m)',
    },
    isFeatured: true,
    isDeal: false,
    ratingAvg: '4.89',
    reviewCount: 214,
    soldCount: 365,
    variants: [
      {
        name: '47mm Titanium - Amber Strap',
        options: { Case: '47mm Titanium' },
        priceCents: 49900,
        compareAtPriceCents: 54900,
        skuCode: 'TP-TITAN-47',
        stock: 23,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'cast-iron-adjustable-kettlebell',
    name: 'TrailPeak Quick-Lock Adjustable Cast Iron Kettlebell (4–20kg)',
    categorySlug: 'sports-outdoors',
    brandSlug: 'trailpeak',
    shortDescription: '5 weight settings in one compact footprint with powder-coated competition handle.',
    description:
      'Swap between 4kg, 8kg, 12kg, 16kg, and 20kg in three seconds with zero rattle during swings and Turkish get-ups.',
    specifications: {
      WeightRange: '4kg to 20kg (5 Increments)',
      Material: 'Machined Cast Iron + Steel Lock Pin',
    },
    isFeatured: false,
    isDeal: true,
    ratingAvg: '4.71',
    reviewCount: 158,
    soldCount: 290,
    variants: [
      {
        name: '4kg – 20kg Unit',
        options: { Range: '4-20kg' },
        priceCents: 14900,
        compareAtPriceCents: 18900,
        skuCode: 'TP-KB-20KG',
        stock: 26,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'skyview-4k-foldable-drone',
    name: 'PlayForge SkyView 4K60 3-Axis Gimbal Foldable Camera Drone (249g)',
    categorySlug: 'toys-games',
    brandSlug: 'playforge',
    shortDescription: 'Sub-249g travel drone, 38-min flight battery, 10km HD video transmission.',
    description:
      'Capture stabilized cinematic aerials with tri-directional obstacle sensing and automated quick-shot flight paths.',
    specifications: {
      TakeoffWeight: '248g',
      Camera: '1/1.3" CMOS 4K 60fps HDR',
      FlightTime: '38 Minutes per Battery',
    },
    isFeatured: true,
    isDeal: true,
    ratingAvg: '4.80',
    reviewCount: 267,
    soldCount: 445,
    variants: [
      {
        name: 'Standard Single Battery',
        options: { Bundle: 'Standard' },
        priceCents: 44900,
        compareAtPriceCents: 52900,
        skuCode: 'PF-DRONE-STD',
        stock: 19,
        isDefault: true,
      },
      {
        name: 'Fly More 3-Battery Combo',
        options: { Bundle: 'Fly More Combo' },
        priceCents: 59900,
        compareAtPriceCents: 67900,
        skuCode: 'PF-DRONE-FLY',
        stock: 12,
      },
    ],
  },
  {
    slug: 'architect-modular-robotics-kit',
    name: 'PlayForge Architect 720-Piece Programmable STEM Robotics Kit',
    categorySlug: 'toys-games',
    brandSlug: 'playforge',
    shortDescription: 'Build 5 autonomous robots with Python/Scratch programming hub and ultrasonic sensors.',
    description:
      'Hands-on mechanical engineering and coding kit featuring precision geared motors, color/distance sensors, and rechargeable USB-C smart hub.',
    specifications: {
      Pieces: '720 Precision ABS Elements',
      AgeRecommendation: 'Ages 10+',
      Coding: 'Block Visual + MicroPython',
    },
    isFeatured: false,
    isDeal: false,
    ratingAvg: '4.86',
    reviewCount: 141,
    soldCount: 310,
    variants: [
      {
        name: 'Complete 720-Piece Kit',
        options: { Edition: 'Complete Kit' },
        priceCents: 12900,
        compareAtPriceCents: 14900,
        skuCode: 'PF-ROBO-720',
        stock: 38,
        isDefault: true,
      },
    ],
  },
];

export async function seedDatabase(db: AmazooDb, options: { includeDemoOrders?: boolean } = {}) {
  await ensureRealProductAssets(false);

  // 1. Seed Permissions & Roles
  const permIdByCode = new Map<string, string>();
  for (const p of ALL_PERMISSIONS) {
    const [existing] = await db
      .select()
      .from(permissions)
      .where(eq(permissions.code, p.code))
      .limit(1);
    if (existing) {
      permIdByCode.set(p.code, existing.id);
    } else {
      const [inserted] = await db.insert(permissions).values(p).returning();
      permIdByCode.set(p.code, inserted.id);
    }
  }

  const roleIdByCode = new Map<string, string>();
  for (const r of ROLE_DEFINITIONS) {
    let [roleRow] = await db.select().from(roles).where(eq(roles.code, r.code)).limit(1);
    if (!roleRow) {
      [roleRow] = await db
        .insert(roles)
        .values({
          code: r.code,
          name: r.name,
          description: r.description,
          isSystem: true,
        })
        .returning();
    }
    roleIdByCode.set(r.code, roleRow.id);

    for (const permCode of r.permissions) {
      const permId = permIdByCode.get(permCode);
      if (permId) {
        await db
          .insert(rolePermissions)
          .values({ roleId: roleRow.id, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  // 2. Seed Documented Development Accounts
  const accountSpecs = [
    { email: 'superadmin@amazoo.local', name: 'Elena Vance (Super Admin)', phone: '+1-555-0101', pass: 'AmazooAdmin!2026', role: 'SUPER_ADMIN' },
    { email: 'admin@amazoo.local', name: 'Marcus Sterling (Store Admin)', phone: '+1-555-0102', pass: 'AmazooOps!2026', role: 'ADMIN' },
    { email: 'orders@amazoo.local', name: 'Hannah Lin (Order Manager)', phone: '+1-555-0103', pass: 'AmazooOrder!2026', role: 'ORDER_MANAGER' },
    { email: 'catalog@amazoo.local', name: 'Devon Brooks (Product Manager)', phone: '+1-555-0104', pass: 'AmazooProd!2026', role: 'PRODUCT_MANAGER' },
    { email: 'finance@amazoo.local', name: 'Claire Nguyen (Finance Lead)', phone: '+1-555-0105', pass: 'AmazooFin!2026', role: 'FINANCE' },
    { email: 'alex.customer@amazoo.local', name: 'Alex Mercer', phone: '+84-901-234-567', pass: 'AmazooShop!2026', role: 'CUSTOMER' },
    { email: 'maria.customer@amazoo.local', name: 'Maria Santos', phone: '+84-909-876-543', pass: 'AmazooShop!2026', role: 'CUSTOMER' },
  ];

  // Public deployments: the documented passwords above are public. Set
  // AMAZOO_SEED_SUPERADMIN_PASSWORD (kept private) and AMAZOO_SEED_STAFF_PASSWORD
  // (shared with judges) so nobody can sign in with the README's credentials.
  const superPassword = process.env.AMAZOO_SEED_SUPERADMIN_PASSWORD;
  const staffPassword = process.env.AMAZOO_SEED_STAFF_PASSWORD;
  for (const acc of accountSpecs) {
    if (acc.role === 'SUPER_ADMIN' && superPassword) acc.pass = superPassword;
    else if (acc.role !== 'SUPER_ADMIN' && acc.role !== 'CUSTOMER' && staffPassword) acc.pass = staffPassword;
  }

  const userByEmail = new Map<string, string>();
  for (const acc of accountSpecs) {
    let [u] = await db.select().from(users).where(eq(users.email, acc.email)).limit(1);
    if (!u) {
      const passwordHash = await hashPassword(acc.pass);
      [u] = await db
        .insert(users)
        .values({
          email: acc.email,
          name: acc.name,
          phone: acc.phone,
          passwordHash,
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
          preferences: { deliveryLocation: 'Ho Chi Minh City, District 1', currency: 'USD' },
        })
        .returning();
    }
    userByEmail.set(acc.email, u.id);
    const roleId = roleIdByCode.get(acc.role);
    if (roleId) {
      await db
        .insert(userRoles)
        .values({ userId: u.id, roleId })
        .onConflictDoNothing();
    }
  }

  // Seed default addresses for sample customers if none exist
  const alexId = userByEmail.get('alex.customer@amazoo.local')!;
  const existingAlexAddr = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(eq(addresses.userId, alexId))
    .limit(1);
  if (existingAlexAddr.length === 0) {
    await db.insert(addresses).values([
      {
        userId: alexId,
        fullName: 'Alex Mercer',
        phone: '+84-901-234-567',
        province: 'Ho Chi Minh City',
        district: 'District 1',
        ward: 'Ben Nghe Ward',
        streetAddress: '68 Nguyen Hue Boulevard, Suite 1402',
        deliveryInstructions: 'Call on arrival at lobby reception.',
        isDefault: true,
      },
      {
        userId: alexId,
        fullName: 'Alex Mercer (Office)',
        phone: '+84-901-234-567',
        province: 'Ho Chi Minh City',
        district: 'Thu Duc City',
        ward: 'Thao Dien Ward',
        streetAddress: '12 Xuan Thuy Street',
        deliveryInstructions: 'Deliver between 9 AM and 5 PM.',
        isDefault: false,
      },
    ]);
  }

  // 3. Seed Categories (Top-level + Nested)
  const topCategories = [
    { slug: 'electronics', name: 'Electronics', description: 'Audio, photography, and consumer electronics.', sortOrder: 1 },
    { slug: 'computers-accessories', name: 'Computers & Accessories', description: 'Workstations, displays, storage, and peripherals.', sortOrder: 2 },
    { slug: 'smartphones', name: 'Smartphones', description: '5G flagship and everyday unlocked smartphones.', sortOrder: 3 },
    { slug: 'home-kitchen', name: 'Home & Kitchen', description: 'Espresso systems, culinary tools, and smart appliances.', sortOrder: 4 },
    { slug: 'fashion', name: 'Fashion', description: 'Technical outerwear, footwear, and everyday carry.', sortOrder: 5 },
    { slug: 'books', name: 'Books', description: 'Engineering, architecture, and curated non-fiction.', sortOrder: 6 },
    { slug: 'beauty', name: 'Beauty', description: 'Dermatologist-tested skincare and daily essentials.', sortOrder: 7 },
    { slug: 'sports-outdoors', name: 'Sports & Outdoors', description: 'GPS training gear and strength equipment.', sortOrder: 8 },
    { slug: 'toys-games', name: 'Toys & Games', description: 'STEM robotics kits and aerial photography drones.', sortOrder: 9 },
  ];

  const catIdBySlug = new Map<string, string>();
  for (const c of topCategories) {
    let [row] = await db.select().from(categories).where(eq(categories.slug, c.slug)).limit(1);
    const nextCatImg = `/images/categories/${c.slug}.jpg`;
    if (!row) {
      [row] = await db
        .insert(categories)
        .values({
          ...c,
          imageUrl: nextCatImg,
          isActive: true,
        })
        .returning();
    } else if (row.imageUrl !== nextCatImg) {
      [row] = await db
        .update(categories)
        .set({ imageUrl: nextCatImg, updatedAt: new Date() })
        .where(eq(categories.id, row.id))
        .returning();
    }
    catIdBySlug.set(c.slug, row.id);
  }

  const subCategories = [
    { slug: 'audio-headphones', name: 'Audio & Headphones', parentSlug: 'electronics', sortOrder: 1 },
    { slug: 'cameras', name: 'Cameras & Optics', parentSlug: 'electronics', sortOrder: 2 },
    { slug: 'laptops', name: 'Laptops & Workstations', parentSlug: 'computers-accessories', sortOrder: 1 },
    { slug: 'peripherals-keyboards', name: 'Monitors, Keyboards & SSDs', parentSlug: 'computers-accessories', sortOrder: 2 },
    { slug: 'coffee-espresso', name: 'Coffee & Espresso', parentSlug: 'home-kitchen', sortOrder: 1 },
    { slug: 'smart-home', name: 'Smart Home', parentSlug: 'home-kitchen', sortOrder: 2 },
  ];

  for (const sc of subCategories) {
    let [row] = await db.select().from(categories).where(eq(categories.slug, sc.slug)).limit(1);
    const nextSubImg = `/images/categories/${sc.parentSlug}.jpg`;
    if (!row) {
      [row] = await db
        .insert(categories)
        .values({
          name: sc.name,
          slug: sc.slug,
          parentId: catIdBySlug.get(sc.parentSlug) ?? null,
          sortOrder: sc.sortOrder,
          imageUrl: nextSubImg,
          isActive: true,
        })
        .returning();
    } else if (row.imageUrl !== nextSubImg) {
      [row] = await db
        .update(categories)
        .set({ imageUrl: nextSubImg, updatedAt: new Date() })
        .where(eq(categories.id, row.id))
        .returning();
    }
    catIdBySlug.set(sc.slug, row.id);
  }

  // 4. Seed Brands
  const brandSpecs = [
    { slug: 'sonicpro', name: 'SonicPro', description: 'Acoustic engineering & spatial audio' },
    { slug: 'opticam', name: 'OptiCam', description: 'Full-frame mirrorless cameras & optics' },
    { slug: 'velocetech', name: 'VeloceTech', description: 'Workstation compute & OLED monitors' },
    { slug: 'keycraft', name: 'KeyCraft', description: 'Custom aluminum mechanical keyboards' },
    { slug: 'aethermobile', name: 'AetherMobile', description: 'Flagship 5G devices & tablets' },
    { slug: 'casacraft', name: 'CasaCraft', description: 'Precision culinary & smart home tech' },
    { slug: 'nordicwear', name: 'NordicWear', description: 'All-weather technical apparel & packs' },
    { slug: 'trailpeak', name: 'TrailPeak', description: 'Performance running & fitness equipment' },
    { slug: 'apexpress', name: 'ApexPress', description: 'Systems architecture publishing' },
    { slug: 'luminaskin', name: 'LuminaSkin', description: 'Clinical botanical skincare' },
    { slug: 'playforge', name: 'PlayForge', description: 'STEM robotics & consumer drones' },
  ];

  const brandIdBySlug = new Map<string, string>();
  for (const b of brandSpecs) {
    let [row] = await db.select().from(brands).where(eq(brands.slug, b.slug)).limit(1);
    if (!row) {
      [row] = await db.insert(brands).values({ ...b, isActive: true }).returning();
    }
    brandIdBySlug.set(b.slug, row.id);
  }

  // 5. Seed Catalog Products, Images, Variants, SKUs, Inventory & Sample Reviews
  const seededSkuMap = new Map<string, { productId: string; variantId: string; skuId: string; priceCents: number; name: string; variantName: string; img: string }>();

  for (const p of SEED_PRODUCTS) {
    const [existingProd] = await db
      .select()
      .from(products)
      .where(eq(products.slug, p.slug))
      .limit(1);

    if (existingProd) {
      // Ensure existing product image URLs are upgraded to real .jpg photos
      await db.delete(productImages).where(eq(productImages.productId, existingProd.id));
      await db.insert(productImages).values([
        {
          productId: existingProd.id,
          url: `/images/products/${p.slug}-1.jpg`,
          altText: `${p.name} - Front View`,
          sortOrder: 0,
          isPrimary: true,
        },
        {
          productId: existingProd.id,
          url: `/images/products/${p.slug}-2.jpg`,
          altText: `${p.name} - Studio Angle`,
          sortOrder: 1,
          isPrimary: false,
        },
      ]);

      const firstVariant = await db
        .select({ vId: productVariants.id, sId: skus.id, sCode: skus.code, p: productVariants.priceCents, vn: productVariants.name })
        .from(productVariants)
        .innerJoin(skus, eq(skus.variantId, productVariants.id))
        .where(eq(productVariants.productId, existingProd.id))
        .limit(1);
      if (firstVariant[0]) {
        seededSkuMap.set(firstVariant[0].sCode, {
          productId: existingProd.id,
          variantId: firstVariant[0].vId,
          skuId: firstVariant[0].sId,
          priceCents: firstVariant[0].p,
          name: existingProd.name,
          variantName: firstVariant[0].vn,
          img: `/images/products/${p.slug}-1.jpg`,
        });
      }
      continue;
    }

    const defaultVar = p.variants.find((v) => v.isDefault) || p.variants[0];
    const [prod] = await db
      .insert(products)
      .values({
        categoryId: catIdBySlug.get(p.categorySlug)!,
        brandId: brandIdBySlug.get(p.brandSlug)!,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        specifications: p.specifications,
        basePriceCents: defaultVar.priceCents,
        compareAtPriceCents: defaultVar.compareAtPriceCents ?? null,
        status: 'PUBLISHED',
        isFeatured: Boolean(p.isFeatured),
        isDeal: Boolean(p.isDeal),
        ratingAvg: p.ratingAvg,
        reviewCount: p.reviewCount,
        soldCount: p.soldCount,
        seoTitle: `${p.name} | Amazoo`,
        seoDescription: p.shortDescription,
      })
      .returning();

    await db.insert(productImages).values([
      {
        productId: prod.id,
        url: `/images/products/${p.slug}-1.jpg`,
        altText: `${p.name} - Front View`,
        sortOrder: 0,
        isPrimary: true,
      },
      {
        productId: prod.id,
        url: `/images/products/${p.slug}-2.jpg`,
        altText: `${p.name} - Studio Angle`,
        sortOrder: 1,
        isPrimary: false,
      },
    ]);

    for (const v of p.variants) {
      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: prod.id,
          name: v.name,
          options: v.options,
          priceCents: v.priceCents,
          compareAtPriceCents: v.compareAtPriceCents ?? null,
          isDefault: Boolean(v.isDefault),
          isActive: true,
        })
        .returning();

      const [sku] = await db
        .insert(skus)
        .values({
          variantId: variant.id,
          productId: prod.id,
          code: v.skuCode,
          weightGrams: 450,
        })
        .returning();

      await db.insert(inventory).values({
        skuId: sku.id,
        onHand: v.stock,
        reserved: 0,
        sold: Math.floor(p.soldCount / p.variants.length),
        lowStockThreshold: v.lowStockThreshold ?? 5,
      });

      await db.insert(inventoryMovements).values({
        skuId: sku.id,
        type: 'INITIAL_SEED',
        quantityDelta: v.stock,
        previousOnHand: 0,
        newOnHand: v.stock,
        previousReserved: 0,
        newReserved: 0,
        referenceType: 'SEED',
        referenceId: prod.id,
        note: 'Initial catalog seed stock',
      });

      seededSkuMap.set(v.skuCode, {
        productId: prod.id,
        variantId: variant.id,
        skuId: sku.id,
        priceCents: v.priceCents,
        name: prod.name,
        variantName: v.name,
        img: `/images/products/${p.slug}-1.jpg`,
      });
    }

    // Seed 1 verified sample review on featured items
    await db.insert(reviews).values({
      productId: prod.id,
      userId: alexId,
      rating: 5,
      title: 'Exceeded expectations out of the box',
      comment: `Build quality and performance on the ${p.name} are standout in its price tier. Fast Amazoo delivery as well.`,
      isVerifiedPurchase: true,
    });
  }

  // 6. Seed Bank Account & Payment Providers (showing all operational states cleanly)
  let [defaultBank] = await db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.isDefault, true))
    .limit(1);

  if (!defaultBank) {
    [defaultBank] = await db
      .insert(bankAccounts)
      .values({
        bankCode: 'VCB',
        napasBin: '970436',
        bankName: 'Vietcombank (Demo Receiving Account)',
        accountNumber: '1038889999',
        accountHolderName: 'AMAZOO COMMERCE DEMO LTD',
        branch: 'Ho Chi Minh City Main Branch',
        currency: 'VND',
        enableVietQr: true,
        isActive: true,
        isDefault: true,
      })
      .returning();
  }

  // Remove any payment providers other than STRIPE, PAYPAL, CARD and PAYQR
  await db
    .delete(paymentProviders)
    .where(notInArray(paymentProviders.code, ['STRIPE', 'PAYPAL', 'CARD', 'PAYQR']));
  const paypalOn = Boolean(process.env.AMAZOO_PAYPAL_CLIENT_ID && process.env.AMAZOO_PAYPAL_CLIENT_SECRET);
  const paypalMode = paypalOn ? (process.env.AMAZOO_PAYPAL_ENV === 'live' ? 'PRODUCTION' : 'SANDBOX') : 'UNCONFIGURED';

  // Stripe is the card method whenever a Stripe key is set; the simulated card
  // gateway then leaves checkout (kept only for tests: AMAZOO_SANDBOX_CARD=true).
  const stripeSecret = process.env.STRIPE_SECRET_KEY ?? '';
  const stripeOn = /^sk_(test|live)_/.test(stripeSecret);
  const stripeMode = stripeOn ? (stripeSecret.startsWith('sk_live_') ? 'PRODUCTION' : 'SANDBOX') : 'UNCONFIGURED';
  const sandboxCard = !stripeOn || process.env.AMAZOO_SANDBOX_CARD === 'true';

  const providerSeeds = [
    {
      code: 'STRIPE',
      displayName: 'Visa / Mastercard (Stripe)',
      isEnabled: stripeOn,
      mode: stripeMode,
      instructions: 'Pay by card on Stripe’s secure page. Your device confirms the order with NoosGuard first; Amazoo never sees your card number.',
      supportedCurrencies: ['USD', 'VND'],
      publicConfig: { publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '' },
      secretConfig: {},
      sortOrder: 0,
    },
    {
      code: 'PAYPAL',
      displayName: 'PayPal',
      isEnabled: paypalOn,
      mode: paypalMode,
      instructions: 'Pay with your PayPal balance or a card on PayPal’s pages. Your device confirms the order with NoosGuard first.',
      supportedCurrencies: ['USD'],
      publicConfig: {},
      secretConfig: {},
      sortOrder: 1,
    },
    {
      code: 'CARD',
      displayName: 'Credit / Debit Card (Visa, Mastercard, Napas)',
      isEnabled: sandboxCard,
      mode: 'SANDBOX',
      instructions:
        'Pay securely with Visa, Mastercard, or domestic Napas ATM card via 3D Secure / OTP.',
      supportedCurrencies: ['USD', 'VND'],
      publicConfig: {
        merchantId: process.env.CARD_MERCHANT_ID || 'sandbox-amazoo-card-01',
        acceptedNetworks: ['VISA', 'MASTERCARD', 'NAPAS'],
      },
      secretConfig: {
        accessKey: process.env.CARD_ACCESS_KEY || 'sandbox-card-access-key',
        webhookSecret: process.env.CARD_WEBHOOK_SECRET || 'sandbox-card-hmac-key',
      },
      sortOrder: 1,
    },
    {
      code: 'PAYQR',
      displayName: 'PayQR — Instant Bank QR Transfer',
      // A simulated bank transfer: only offered while Stripe is not configured (local development).
      isEnabled: sandboxCard,
      mode: 'DEVELOPMENT_MOCK',
      instructions:
        'Scan the dynamic PayQR code with any banking app. Exact amount & reference are pre-filled.',
      supportedCurrencies: ['USD', 'VND'],
      publicConfig: { defaultBankAccountId: defaultBank.id },
      secretConfig: {
        webhookSecret: process.env.PAYQR_WEBHOOK_SECRET || 'sandbox-payqr-hmac-key',
      },
      sortOrder: 2,
    },
  ];

  for (const ps of providerSeeds) {
    const [existing] = await db
      .select({ id: paymentProviders.id })
      .from(paymentProviders)
      .where(eq(paymentProviders.code, ps.code))
      .limit(1);
    if (existing && ps.code === 'PAYPAL') {
      await db.update(paymentProviders).set({ isEnabled: paypalOn, mode: paypalMode, displayName: ps.displayName, instructions: ps.instructions, sortOrder: ps.sortOrder }).where(eq(paymentProviders.id, existing.id));
    }
    if (existing && (ps.code === 'STRIPE' || ps.code === 'CARD')) {
      // Follow the environment on every start (keys added or removed); keep stored secrets.
      await db
        .update(paymentProviders)
        .set(ps.code === 'STRIPE' ? { isEnabled: stripeOn, mode: stripeMode, publicConfig: ps.publicConfig, displayName: ps.displayName, instructions: ps.instructions, sortOrder: ps.sortOrder } : { isEnabled: sandboxCard })
        .where(eq(paymentProviders.id, existing.id));
    }
    if (!existing) {
      await db.insert(paymentProviders).values({
        code: ps.code,
        displayName: ps.displayName,
        isEnabled: ps.isEnabled,
        mode: ps.mode,
        instructions: ps.instructions,
        supportedCurrencies: ps.supportedCurrencies,
        publicConfig: ps.publicConfig,
        encryptedSecretConfig: ps.secretConfig ? encryptSecrets(ps.secretConfig) : null,
        sortOrder: ps.sortOrder,
      });
    }
  }

  // 7. Seed Promotions
  const now = new Date();
  const nextYear = new Date(now.getTime() + 365 * 86400_000);
  const lastWeek = new Date(now.getTime() - 7 * 86400_000);
  const promoDefs = [
    {
      code: 'WELCOME10',
      name: '10% Off Orders Over $50',
      description: 'New shopper welcome discount up to $30 off.',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maxDiscountCents: 3000,
      minOrderCents: 5000,
      usageLimit: 500,
      categoryId: null,
      startsAt: lastWeek,
      expiresAt: nextYear,
      isActive: true,
    },
    {
      code: 'SAVE25',
      name: '$25 Off $150+ Orders',
      description: 'Flat $25 savings on orders of $150 or more.',
      discountType: 'FIXED_AMOUNT',
      discountValue: 2500,
      maxDiscountCents: null,
      minOrderCents: 15000,
      usageLimit: 250,
      categoryId: null,
      startsAt: lastWeek,
      expiresAt: nextYear,
      isActive: true,
    },
    {
      code: 'AUDIO15',
      name: '15% Off Audio & Headphones',
      description: 'Exclusive savings on SonicPro headphones and speakers.',
      discountType: 'PERCENTAGE',
      discountValue: 15,
      maxDiscountCents: 6000,
      minOrderCents: 10000,
      usageLimit: 200,
      categoryId: catIdBySlug.get('audio-headphones') ?? null,
      startsAt: lastWeek,
      expiresAt: nextYear,
      isActive: true,
    },
  ];

  for (const pr of promoDefs) {
    const [existing] = await db
      .select({ id: promotions.id })
      .from(promotions)
      .where(eq(promotions.code, pr.code))
      .limit(1);
    if (!existing) {
      await db.insert(promotions).values(pr);
    }
  }

  // 8. Seed Store & Shipping Settings
  const defaultStoreSettings = [
    {
      key: 'store',
      value: {
        storeName: 'Amazoo',
        tagline: 'Modern Retail & Marketplace',
        supportEmail: 'support@amazoo.local',
        supportPhone: '+84-28-3822-9000',
        defaultCurrency: 'USD',
        usdToVndRate: 25000,
        demoBannerEnabled: true,
      },
    },
    {
      key: 'shipping',
      value: DEFAULT_SHIPPING_CONFIG as unknown as Record<string, unknown>,
    },
  ];
  for (const st of defaultStoreSettings) {
    await db
      .insert(storeSettings)
      .values(st)
      .onConflictDoNothing();
  }

  // 9. Seed Historical Demo Orders (strictly flagged isDemo = true in DEVELOPMENT mode)
  const shouldSeedDemoOrders = options.includeDemoOrders ?? getAppMode() === 'DEVELOPMENT';
  if (shouldSeedDemoOrders) {
    // Upgrade legacy demo orders that used obsolete payment methods
    await db
      .delete(orders)
      .where(and(eq(orders.isDemo, true), notInArray(orders.paymentMethod, ['CARD', 'PAYQR'])));

    // Upgrade any remaining .svg snapshots on demo order items
    await db.execute(
      sql`UPDATE order_items SET image_url_snapshot = regexp_replace(image_url_snapshot, '\\.svg$', '.jpg') WHERE image_url_snapshot LIKE '%.svg'`
    );

    const existingOrders = await db.select({ id: orders.id }).from(orders).limit(1);
    if (existingOrders.length === 0) {
      const mariaId = userByEmail.get('maria.customer@amazoo.local')!;
      const demoSpecs = [
        {
          orderNumber: 'AMZ-DEMO-1001',
          userId: alexId,
          name: 'Alex Mercer',
          email: 'alex.customer@amazoo.local',
          sku: 'SP-WH1000-BLK',
          qty: 1,
          fulfillmentStatus: 'DELIVERED',
          paymentStatus: 'PAID',
          paymentMethod: 'CARD',
          daysAgo: 5,
        },
        {
          orderNumber: 'AMZ-DEMO-1002',
          userId: mariaId,
          name: 'Maria Santos',
          email: 'maria.customer@amazoo.local',
          sku: 'VT-PRO16-32-1T',
          qty: 1,
          fulfillmentStatus: 'SHIPPED',
          paymentStatus: 'PAID',
          paymentMethod: 'PAYQR',
          daysAgo: 3,
        },
        {
          orderNumber: 'AMZ-DEMO-1003',
          userId: alexId,
          name: 'Alex Mercer',
          email: 'alex.customer@amazoo.local',
          sku: 'KC-Q1P-BLK-TAC',
          qty: 2,
          fulfillmentStatus: 'PROCESSING',
          paymentStatus: 'PENDING',
          paymentMethod: 'PAYQR',
          daysAgo: 1,
        },
        {
          orderNumber: 'AMZ-DEMO-1004',
          userId: mariaId,
          name: 'Maria Santos',
          email: 'maria.customer@amazoo.local',
          sku: 'CC-ESP-STEEL',
          qty: 1,
          fulfillmentStatus: 'PENDING',
          paymentStatus: 'PENDING',
          paymentMethod: 'PAYQR',
          daysAgo: 0,
        },
        {
          orderNumber: 'AMZ-DEMO-1005',
          userId: alexId,
          name: 'Alex Mercer',
          email: 'alex.customer@amazoo.local',
          sku: 'LS-VITC-30',
          qty: 2,
          fulfillmentStatus: 'DELIVERED',
          paymentStatus: 'PAID',
          paymentMethod: 'CARD',
          daysAgo: 6,
        },
        {
          orderNumber: 'AMZ-DEMO-1006',
          userId: mariaId,
          name: 'Maria Santos',
          email: 'maria.customer@amazoo.local',
          sku: 'AM-NOVA-128-GRN',
          qty: 1,
          fulfillmentStatus: 'CANCELLED',
          paymentStatus: 'FAILED',
          paymentMethod: 'CARD',
          daysAgo: 2,
        },
      ];

      for (const ds of demoSpecs) {
        const item = seededSkuMap.get(ds.sku);
        if (!item) continue;
        const placedAt = new Date(Date.now() - ds.daysAgo * 86400_000);
        const subtotal = item.priceCents * ds.qty;
        const shipping = subtotal >= 7500 ? 0 : 699;
        const tax = Math.round(subtotal * 0.08);
        const total = subtotal + shipping + tax;

        const [ord] = await db
          .insert(orders)
          .values({
            orderNumber: ds.orderNumber,
            idempotencyKey: `seed-${ds.orderNumber}`,
            userId: ds.userId,
            customerEmail: ds.email,
            customerName: ds.name,
            customerPhone: '+84-901-234-567',
            shippingAddressSnapshot: {
              fullName: ds.name,
              phone: '+84-901-234-567',
              province: 'Ho Chi Minh City',
              district: 'District 1',
              ward: 'Ben Nghe Ward',
              streetAddress: '68 Nguyen Hue Boulevard',
            },
            shippingMethod: 'STANDARD',
            fulfillmentStatus: ds.fulfillmentStatus,
            paymentStatus: ds.paymentStatus,
            paymentMethod: ds.paymentMethod,
            currency: 'USD',
            subtotalCents: subtotal,
            discountCents: 0,
            shippingCents: shipping,
            taxCents: tax,
            totalCents: total,
            isDemo: true,
            environmentMode: 'DEVELOPMENT',
            placedAt,
            updatedAt: placedAt,
          })
          .returning();

        await db.insert(orderItems).values({
          orderId: ord.id,
          productId: item.productId,
          variantId: item.variantId,
          skuId: item.skuId,
          productNameSnapshot: item.name,
          variantNameSnapshot: item.variantName,
          skuCodeSnapshot: ds.sku,
          imageUrlSnapshot: item.img,
          unitPriceCents: item.priceCents,
          quantity: ds.qty,
          lineTotalCents: subtotal,
        });

        let qrPayload: string | null = null;
        let qrDataUrl: string | null = null;
        if (ds.paymentMethod === 'PAYQR') {
          const qr = await generateVietQrArtifact({
            napasBin: defaultBank.napasBin,
            accountNumber: defaultBank.accountNumber,
            amountVnd: centsToVnd(total),
            transferReference: ds.orderNumber.replace(/[^A-Za-z0-9]/g, ''),
          });
          qrPayload = qr.payload;
          qrDataUrl = qr.dataUrl;
        }

        const [pay] = await db
          .insert(payments)
          .values({
            orderId: ord.id,
            providerCode: ds.paymentMethod,
            method: ds.paymentMethod,
            status: ds.paymentStatus,
            environmentMode: ds.paymentMethod === 'CARD' ? 'SANDBOX' : 'DEVELOPMENT_MOCK',
            amountCents: total,
            currency: 'USD',
            transferReference: ds.orderNumber.replace(/[^A-Za-z0-9]/g, ''),
            qrPayload,
            qrDataUrl,
            bankAccountSnapshot:
              ds.paymentMethod === 'PAYQR'
                ? {
                    bankCode: defaultBank.bankCode,
                    napasBin: defaultBank.napasBin,
                    bankName: defaultBank.bankName,
                    accountNumber: defaultBank.accountNumber,
                    accountHolderName: defaultBank.accountHolderName,
                    currency: defaultBank.currency,
                  }
                : null,
            paidAt: ds.paymentStatus === 'PAID' ? placedAt : null,
            createdAt: placedAt,
            updatedAt: placedAt,
          })
          .returning();

        await db.insert(paymentTransactions).values({
          paymentId: pay.id,
          orderId: ord.id,
          type: 'INITIATED',
          status: ds.paymentStatus,
          amountCents: total,
          currency: 'USD',
          providerTransactionRef: ds.orderNumber,
          signatureVerified: ds.paymentStatus === 'PAID',
          rawPayload: { seededDemo: true },
          createdAt: placedAt,
        });

        await db.insert(shipments).values({
          orderId: ord.id,
          carrier: 'Amazoo Express Logistics',
          shippingMethod: 'STANDARD',
          trackingNumber:
            ds.fulfillmentStatus === 'SHIPPED' || ds.fulfillmentStatus === 'DELIVERED'
              ? `AMZTRK-${ds.orderNumber}`
              : null,
          status:
            ds.fulfillmentStatus === 'DELIVERED'
              ? 'DELIVERED'
              : ds.fulfillmentStatus === 'SHIPPED'
                ? 'SHIPPED'
                : 'PREPARING',
        });

        await db.insert(orderEvents).values({
          orderId: ord.id,
          type: 'ORDER_CREATED',
          fromStatus: null,
          toStatus: ds.fulfillmentStatus,
          actorRole: 'SYSTEM_SEED',
          message: `Demo sample order ${ds.orderNumber} initialized (${ds.fulfillmentStatus}).`,
          createdAt: placedAt,
        });
      }
    }
  }
}

if (require.main === module) {
  (async () => {
    const db = await getDb();
    await seedDatabase(db);
    console.log('[amazoo] Database seed completed successfully.');
    const state = await getDbState();
    if (state.pglite) await state.pglite.close();
    if (state.pool) await state.pool.end();
    process.exit(0);
  })().catch((err) => {
    console.error('[amazoo] Seed failed:', err);
    process.exit(1);
  });
}
