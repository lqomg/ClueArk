/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Noto Sans SC"',
          'PingFang SC',
          'Microsoft YaHei',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        serif: [
          '"Noto Serif SC"',
          'Songti SC',
          'SimSun',
          'ui-serif',
          'serif',
        ],
        mono: [
          '"Noto Sans SC"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        ark: {
          bg: 'rgb(var(--ark-bg) / <alpha-value>)',
          sidebar: 'rgb(var(--ark-sidebar) / <alpha-value>)',
          content: 'rgb(var(--ark-content) / <alpha-value>)',
          surface: 'rgb(var(--ark-surface) / <alpha-value>)',
          'surface-high': 'rgb(var(--ark-surface-high) / <alpha-value>)',
          'surface-highest': 'rgb(var(--ark-surface-highest) / <alpha-value>)',
          btn: 'rgb(var(--ark-btn) / <alpha-value>)',
          'btn-hover': 'rgb(var(--ark-btn-hover) / <alpha-value>)',
          border: 'rgb(var(--ark-border) / <alpha-value>)',
          text: 'rgb(var(--ark-text) / <alpha-value>)',
          muted: 'rgb(var(--ark-muted) / <alpha-value>)',
          accent: 'rgb(var(--ark-accent) / <alpha-value>)',
          'on-accent': 'rgb(var(--ark-on-accent) / <alpha-value>)',
          danger: 'rgb(var(--ark-danger) / <alpha-value>)',
          warn: 'rgb(var(--ark-warn) / <alpha-value>)',
          'green-tint': 'rgb(var(--ark-green-tint) / <alpha-value>)',
          'green-text': 'rgb(var(--ark-green-text) / <alpha-value>)',
          live: 'rgb(var(--ark-live) / <alpha-value>)',
          gold: 'rgb(var(--ark-gold) / <alpha-value>)',
        },
      },
      borderRadius: {
        terminal: '0.4rem',
      },
    },
  },
  plugins: [],
};
