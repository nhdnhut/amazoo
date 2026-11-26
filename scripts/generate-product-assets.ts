import fs from 'node:fs';
import path from 'node:path';

interface PhotoPair {
  slug: string;
  angles: [string, string];
}

export const PRODUCT_PHOTO_IDS: PhotoPair[] = [
  { slug: 'sony-wh1000xm6-anc-headphones', angles: ['photo-1505740420928-5e560c06d30e', 'photo-1583394838336-acd977736f90'] },
  { slug: 'aero-pods-studio-earbuds', angles: ['photo-1590658268037-6bf12165a8df', 'photo-1606220588913-b3aacb4d2f46'] },
  { slug: 'lumix-alpha-z8-mirrorless', angles: ['photo-1516035069371-29a1b244cc32', 'photo-1502920917128-1aa500764cbd'] },
  { slug: 'pulse-360-hifi-speaker', angles: ['photo-1608043152269-423dbba4e7e1', 'photo-1545454675-3531b543be5d'] },
  { slug: 'zenbook-pro-16-workstation', angles: ['photo-1517336714731-489689fd1ca8', 'photo-1496181133206-80ce9b88a853'] },
  { slug: 'ultrasharp-32-4k-oled-monitor', angles: ['photo-1527443224154-c4a3942d3acf', 'photo-1585792180666-f7347c490ee2'] },
  { slug: 'keychron-q1-pro-mechanical', angles: ['photo-1595225476474-87563907a212', 'photo-1587829741301-dc798b83add3'] },
  { slug: 'nvme-shield-2tb-portable-ssd', angles: ['photo-1597872200969-2b65d56bd16b', 'photo-1531492746076-161ca9bcad58'] },
  { slug: 'aether-16-pro-smartphone', angles: ['photo-1511707171634-5f897ff02aa9', 'photo-1592899677977-9c10ca588bbd'] },
  { slug: 'aether-nova-lite-5g', angles: ['photo-1598327105666-5b89351aff97', 'photo-1580910051074-3eb694886505'] },
  { slug: 'aether-slate-pro-tablet', angles: ['photo-1544244015-0df4b3ffc6b0', 'photo-1561154464-82e9adf32764'] },
  { slug: 'barista-precision-espresso', angles: ['photo-1517668808822-9ebb02f2a0e6', 'photo-1495474472287-4d71bcdd2085'] },
  { slug: 'ceramic-smart-air-fryer', angles: ['photo-1585515320310-259814833e62', 'photo-1556911220-bff31c812dba'] },
  { slug: 'nestiq-matter-thermostat', angles: ['photo-1558002038-1055907df827', 'photo-1545259741-2ea3ebf61fa3'] },
  { slug: 'alpine-gore-shell-jacket', angles: ['photo-1591047139829-d91aecb6caea', 'photo-1544022613-e87ca75a784a'] },
  { slug: 'stride-carbon-running-shoes', angles: ['photo-1542291026-7eec264c27ff', 'photo-1608231387042-66d1773070a5'] },
  { slug: 'commuter-tech-backpack-28l', angles: ['photo-1553062407-98eeb64c6a62', 'photo-1622560480605-d83c853bc5c3'] },
  { slug: 'designing-distributed-systems', angles: ['photo-1544716278-ca5e3f4abd8c', 'photo-1532012197267-da84d127e765'] },
  { slug: 'modern-commerce-architecture', angles: ['photo-1512820790803-83ca734da794', 'photo-1495446815901-a7297e633e8d'] },
  { slug: 'botanical-vitamin-c-serum', angles: ['photo-1620916566398-39f1143ab7be', 'photo-1608248543803-ba4f8c70ae0b'] },
  { slug: 'ceramide-barrier-cleanser', angles: ['photo-1556228578-0d85b1a4d571', 'photo-1571781926291-c477ebfd024b'] },
  { slug: 'titan-gps-multisport-watch', angles: ['photo-1523275335684-37898b6baf30', 'photo-1579586337278-3befd40fd17a'] },
  { slug: 'cast-iron-adjustable-kettlebell', angles: ['photo-1517836357463-d25dfeac3438', 'photo-1583454110551-21f2fa2afe61'] },
  { slug: 'skyview-4k-foldable-drone', angles: ['photo-1507582020474-9a35b7d455d9', 'photo-1473968512647-3e447244af8f'] },
  { slug: 'architect-modular-robotics-kit', angles: ['photo-1585366119957-e9730b6d0f60', 'photo-1485827404703-89b55fcc595e'] },
];

export const CATEGORY_PHOTO_IDS: Array<{ slug: string; photoId: string }> = [
  { slug: 'electronics', photoId: 'photo-1498049794561-7780e7231661' },
  { slug: 'computers-accessories', photoId: 'photo-1517694712202-14dd9538aa97' },
  { slug: 'smartphones', photoId: 'photo-1511707171634-5f897ff02aa9' },
  { slug: 'home-kitchen', photoId: 'photo-1556911220-bff31c812dba' },
  { slug: 'fashion', photoId: 'photo-1445205170230-053b83016050' },
  { slug: 'books', photoId: 'photo-1507842217343-583bb7270b66' },
  { slug: 'beauty', photoId: 'photo-1596462502278-27bfdc403348' },
  { slug: 'sports-outdoors', photoId: 'photo-1517836357463-d25dfeac3438' },
  { slug: 'toys-games', photoId: 'photo-1507582020474-9a35b7d455d9' },
];

export const BANNER_PHOTO_IDS: Array<{ filename: string; photoId: string }> = [
  { filename: 'hero-1.jpg', photoId: 'photo-1505740420928-5e560c06d30e' },
  { filename: 'hero-2.jpg', photoId: 'photo-1495474472287-4d71bcdd2085' },
  { filename: 'hero-3.jpg', photoId: 'photo-1593642632823-8f785ba67e45' },
];

function isValidJpeg(buf: Buffer): boolean {
  return buf.length > 5000 && buf[0] === 0xff && buf[1] === 0xd8;
}

async function downloadJpeg(url: string, destPath: string, force: boolean): Promise<void> {
  if (!force && fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath);
    if (isValidJpeg(existing)) return;
  }

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      if (!isValidJpeg(buf)) {
        throw new Error(`Invalid JPEG magic bytes or too small (${buf.length} bytes) for ${url}`);
      }
      fs.writeFileSync(destPath, buf);
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export async function ensureRealProductAssets(force = false): Promise<void> {
  const prodDir = path.resolve(process.cwd(), 'public/images/products');
  const catDir = path.resolve(process.cwd(), 'public/images/categories');
  const bannerDir = path.resolve(process.cwd(), 'public/images/banners');
  fs.mkdirSync(prodDir, { recursive: true });
  fs.mkdirSync(catDir, { recursive: true });
  fs.mkdirSync(bannerDir, { recursive: true });

  const tasks: Array<{ url: string; dest: string }> = [];

  for (const p of PRODUCT_PHOTO_IDS) {
    tasks.push({
      url: `https://images.unsplash.com/${p.angles[0]}?auto=format&fit=crop&w=900&q=85`,
      dest: path.join(prodDir, `${p.slug}-1.jpg`),
    });
    tasks.push({
      url: `https://images.unsplash.com/${p.angles[1]}?auto=format&fit=crop&w=900&q=85`,
      dest: path.join(prodDir, `${p.slug}-2.jpg`),
    });
  }

  for (const c of CATEGORY_PHOTO_IDS) {
    tasks.push({
      url: `https://images.unsplash.com/${c.photoId}?auto=format&fit=crop&w=800&q=80`,
      dest: path.join(catDir, `${c.slug}.jpg`),
    });
  }

  for (const b of BANNER_PHOTO_IDS) {
    tasks.push({
      url: `https://images.unsplash.com/${b.photoId}?auto=format&fit=crop&w=1600&q=85`,
      dest: path.join(bannerDir, b.filename),
    });
  }

  // Check quickly if all files already exist & are valid before pooling
  const pending = force
    ? tasks
    : tasks.filter((t) => !fs.existsSync(t.dest) || !isValidJpeg(fs.readFileSync(t.dest)));

  if (pending.length === 0) return;

  const CONCURRENCY = 8;
  for (let i = 0; i < pending.length; i += CONCURRENCY) {
    const batch = pending.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((t) => downloadJpeg(t.url, t.dest, force)));
  }
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  ensureRealProductAssets(force)
    .then(() => {
      console.log('[amazoo] Downloaded & verified all real product, category, and banner JPEGs.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[amazoo] Photo download failed:', err);
      process.exit(1);
    });
}
