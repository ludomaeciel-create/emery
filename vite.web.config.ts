// Emery Lab as a web app for phones and tablets (no PC needed to build and run
// the ready-made projects; compiling your own code still needs the Emery app).
//
//   npm run lab:web       → dist-web/ (index.html, the lab, an offline cache)
//   npm run lab:phone     → the lab on your Wi-Fi, to open on a phone now (online only)
//
// dist-web/ is plain static files: it works on GitHub Pages, Netlify, Cloudflare
// Pages or any web server. Over HTTPS it installs and works offline.

import { defineConfig, type Plugin } from "vite";
import { copyFileSync, readdirSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const OUT = resolve(__dirname, "dist-web");

/** index.html, the app manifest, the icons, and a service worker that keeps every file for offline. */
function webApp(): Plugin {
  return {
    name: "emery-lab-web",
    closeBundle() {
      // The lab is the home page.
      copyFileSync(join(OUT, "lab.html"), join(OUT, "index.html"));
      for (const f of ["icon-192.png", "icon-512.png"]) copyFileSync(resolve(__dirname, "public-web", f), join(OUT, f));
      writeFileSync(join(OUT, "manifest.webmanifest"), JSON.stringify({
        name: "Emery Lab",
        short_name: "Emery Lab",
        description: "An offline electronics lab: build circuits with an Arduino Uno, run the code, test it.",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "any",
        background_color: "#121a25",
        theme_color: "#121a25",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      }, null, 2));
      // Every file the lab needs, so it opens with no internet after the first visit.
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p);
          else if (!f.endsWith(".map") && f !== "sw.js") files.push("./" + relative(OUT, p).split("\\").join("/"));
        }
      };
      walk(OUT);
      const version = Date.now().toString(36);
      const sw = readFileSync(resolve(__dirname, "src/lab/sw.template.js"), "utf8")
        .replace("__VERSION__", version)
        .replace("__FILES__", JSON.stringify(["./", ...files]));
      writeFileSync(join(OUT, "sw.js"), sw);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [webApp()],
  clearScreen: false,
  server: { host: true, port: 5174 },
  build: {
    target: "es2020",
    outDir: OUT,
    emptyOutDir: true,
    rollupOptions: { input: { lab: resolve(__dirname, "lab.html") } },
  },
});


