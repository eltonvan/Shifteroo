/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // 2027 palette: Luminous Blue (WGSN/Coloro) for actions,
        // Aqua Splash (Pantone 14-4812) for surfaces. Hex values are screen
        // approximations, darkened where text needs the contrast.
        ink: '#0E1A36',          // headings, heavy text
        body: '#34405C',         // body text
        muted: '#58657F',        // meta / muted text
        paper: '#F6FAFB',        // app canvas
        parchment: '#EEF7F7',    // secondary wash
        wash: '#E1F2F1',         // sidebar / secondary wash
        pill: '#D3ECEB',         // pill navigation bg
        hairline: '#D3E4E5',     // subtle 1px borders
        accent: '#2148C8',       // Luminous Blue (buttons, links)
        aqua: '#9FD6D2',         // Aqua Splash
        terracotta: '#C2470A',   // signature accent: Energy Orange
        // Cool neutrals replacing Tailwind's warm stone scale
        stone: {
          50: '#F5F9FA', 100: '#EAF1F3', 200: '#D7E3E7', 300: '#BCCCD3',
          400: '#8495A5', 500: '#5E6E82', 600: '#46556B', 700: '#344258',
          800: '#1E2A41', 900: '#0E1A36',
        },
        // Compliance semantics
        amber: {
          100: '#FEF3C7',
          800: '#92400E',
        },
        sage: {
          50: '#E6F6EC',
          700: '#17663F',       // Meadowland Green
        },
      },
      fontFamily: {
        serif: ['"Newsreader Variable"', '"Newsreader"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.25rem',
        '4xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 3px rgba(14,26,54,0.04)',
        cardHover: '0 2px 8px rgba(14,26,54,0.09)',
        soft: '0 1px 2px rgba(14,26,54,0.06)',
      },
      letterSpacing: {
        tightest: '-0.02em',
      },
    },
  },
  plugins: [],
}
