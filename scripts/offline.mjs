// Package the same editor, solver and scene for a disconnected laptop.
// No function or database is emulated inside the HTML file.
import { build } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const { output } = await build({
  mode: "offline",
  build: {
    rollupOptions: { output: { inlineDynamicImports: true } },
    write: false,
    assetsInlineLimit: Infinity,
    modulePreload: false,
  },
});
const script = output.find((file) => file.type === "chunk" && file.isEntry);
const styles = output.find((file) => file.fileName.endsWith(".css"));
const template = output.find((file) => file.fileName === "index.html");
const mark =
  "data:image/svg+xml;base64," +
  (await readFile("public/mark.svg")).toString("base64");
const notices = await readFile("public/third-party-notices.txt", "utf8");
const html = template.source
  .replace(
    /<script[^>]+src="[^"]+\.js"[^>]*><\/script>/,
    () =>
      '<script type="module">' +
      script.code.replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*>/,
    () => "<style>" + styles.source + "</style>",
  )
  .replaceAll("/mark.svg", mark)
  .replace(
    "</body>",
    () =>
      '<script type="text/plain" id="notices">' + notices + "</script></body>",
  );
if (
  html.includes("/assets/") ||
  !html.includes(script.code.slice(0, 50)) ||
  !html.includes("<style>")
)
  throw Error("Check the offline HTML assets.");
await mkdir("offline", { recursive: true });
await writeFile("offline/FlipOrder.html", html);
console.log("Created offline/FlipOrder.html");
