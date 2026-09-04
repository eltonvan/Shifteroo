/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        blackish: '#212121',
        lilac: {
          0: '#FFFFFF',
          50: '#ECE7F2',
          100: '#EDE6F6',
          200: '#D1BAD8',
          300: '#C1B8CF',
          400: '#AF9CCC',
          500: '#9A88B6',
          800: '#6B5B8A',
          900: '#4A3D6B',
          950: '#2D1F4E',
        },
      },
      fontFamily: {
        sans: ['"Manrope"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.25rem',
        '4xl': '2rem',
      },
      boxShadow: {
        'card': '0 2px 12px rgba(0,0,0,0.06)',
        'card-hover': '0 8px 24px rgba(0,0,0,0.10)',
        'banner': '0px 8px 12px 0 rgba(0,0,0,0.3)',
      },
    },
  },
  plugins: [],
}
