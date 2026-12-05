/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Themed: light in /admin, dark midnight on the public site (see index.css).
        ink: v('ink'), muted: v('muted'), line: v('line'), mist: v('mist'), surface: v('surface'),
        // JCI Davao brand (fixed)
        navy: '#0A0F29', jci: '#3A67B1', jcidark: '#24265C', orange: '#F58823', gold: '#EDBE38',
        // 2027 Frontier 79 brand book
        midnight: '#17133C',     // Midnight Blue
        frontier: '#204A91',     // Frontier Blue
        cyan: '#0099D0',         // Electric Cyan
        teal: '#5BB9B5',         // Frontier Teal
        signal: '#F2C500',       // Signal Yellow
        expedition: '#F58A20',   // Expedition Orange
        ivory: '#F5F2EA',        // Warm Ivory
        // Site tones derived from the palette
        night: '#08071C', horizon: '#5BB9B5', glow: '#F6CF5A',
      },
      fontFamily: {
        sans: ['Inter', '"Public Sans"', 'system-ui', 'sans-serif'],
        display: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
        label: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '0% 50%' }, '100%': { backgroundPosition: '200% 50%' } },
        twinkle: { '0%,100%': { opacity: '0.15', transform: 'scale(.8)' }, '50%': { opacity: '0.9', transform: 'scale(1)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        drift: { '0%,100%': { transform: 'translateX(0)' }, '50%': { transform: 'translateX(-2.5%)' } },
        glint: { '0%,100%': { transform: 'rotate(0deg) scale(1)', opacity: '.95' }, '50%': { transform: 'rotate(12deg) scale(1.06)', opacity: '1' } },
      },
      animation: {
        shimmer: 'shimmer 9s linear infinite',
        twinkle: 'twinkle 5s ease-in-out infinite',
        floaty: 'floaty 7s ease-in-out infinite',
        drift: 'drift 26s ease-in-out infinite',
        glint: 'glint 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
