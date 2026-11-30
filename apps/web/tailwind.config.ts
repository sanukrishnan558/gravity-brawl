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
          950: "#090d1a",
          900: "#10172b",
          800: "#192340",
          700: "#243258"
        },
        neon: {
          cyan: "#22d3ee",
          pink: "#f472b6",
          lime: "#a3e635",
          amber: "#fbbf24"
        }
      }
    }
  },
  plugins: []
};

export default config;
