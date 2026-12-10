import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        card: 'var(--card)',
        line: 'var(--line)',
        warm: 'var(--warm-panel)',
        skeleton: 'var(--skeleton)',
        overlay: 'var(--overlay)',
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          subtle: 'var(--primary-subtle)',
          strong: 'var(--primary-strong)',
        },
        ink: 'var(--ink)',
        body: 'var(--body-text)',
        faint: 'var(--faint-text)',
        match: { DEFAULT: 'var(--match-bg)', fg: 'var(--match-fg)' },
        verified: { DEFAULT: 'var(--verified-bg)', fg: 'var(--verified-fg)' },
        warning: { DEFAULT: 'var(--warning-bg)', fg: 'var(--warning-fg)' },
        danger: { DEFAULT: 'var(--danger-bg)', fg: 'var(--danger-fg)' },
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '1.3' }],
        xs: ['12px', { lineHeight: '1.35' }],
        sm: ['13.5px', { lineHeight: '1.4' }],
        base: ['15.2px', { lineHeight: '1.5' }],
        md: ['17.1px', { lineHeight: '1.45' }],
        lg: ['19.2px', { lineHeight: '1.4' }],
        xl: ['21.6px', { lineHeight: '1.35' }],
        '2xl': ['24.3px', { lineHeight: '1.3' }],
        '3xl': ['32px', { lineHeight: '1.25' }],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        hover: '0 1px 3px rgba(0,0,0,0.05), 0 1px 2px rgba(0,0,0,0.03)',
        elevated: '0 10px 15px -3px rgba(0,0,0,0.08), 0 4px 6px -2px rgba(0,0,0,0.04)',
      },
      maxWidth: { shell: '1440px' },
    },
  },
  plugins: [],
};

export default config;
