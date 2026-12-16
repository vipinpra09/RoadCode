import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        navy: {
          950: '#070E23',
          900: '#0B1530',
          800: '#14224A',
          700: '#1E3166',
        },
        zuno: {
          blue: '#2563EB',
          violet: '#7C3AED',
        },
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(11, 21, 48, 0.06), 0 1px 4px -1px rgba(11, 21, 48, 0.04)',
        elevated: '0 12px 32px -8px rgba(11, 21, 48, 0.10), 0 4px 12px -4px rgba(37, 99, 235, 0.08)',
      },
    },
  },
  plugins: [],
};

export default config;
