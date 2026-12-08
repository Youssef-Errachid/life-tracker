export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#fbf6e9",
        ink: "#3b3a36",
        line: "#d9d2bd",
        done: "#9fcf9f",
        missed: "#e6a1a1",
        unset: "#e4e1d8",
      },
      fontFamily: { sans: ["Inter", "Noto Naskh Arabic", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};

