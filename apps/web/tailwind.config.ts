import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        space: {
          950: "#060913",
          900: "#0d1426",
          800: "#151f38",
          700: "#223056"
        },
        neon: {
          cyan: "#22d3ee",
          blue: "#3b82f6",
          pink: "#e879f9",
          lime: "#a3e635",
          amber: "#fbbf24"
        }
      },
      boxShadow: {
        "neon-cyan": "0 0 24px rgba(34, 211, 238, 0.22)",
        "neon-amber": "0 0 24px rgba(251, 191, 36, 0.28)",
        "arcade-panel": "0 10px 32px rgba(2, 6, 23, 0.65)"
      }
    }
  },
  plugins: []
};

export default config;
