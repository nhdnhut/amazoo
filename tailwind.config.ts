import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        amazoo: {
          navy: '#0F172A',
          slate: '#1E293B',
          charcoal: '#232F3E',
          emerald: '#059669',
          emeraldHover: '#047857',
          amber: '#EA580C',
          amberHover: '#C2410C',
          gold: '#F59E0B',
          canvas: '#F3F4F6',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        heading: ['var(--font-heading)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
