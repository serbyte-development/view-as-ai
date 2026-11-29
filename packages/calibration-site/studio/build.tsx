import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { siteOrigin as origin } from "./config";
import { pages, Site } from "./Site";

const output = join(process.cwd(), "dist");

async function build() {
  await rm(output, { recursive: true, force: true });
  await mkdir(join(output, "assets"), { recursive: true });
  for (const page of pages) {
    const Page = page.component;
    const markup = renderToStaticMarkup(
      <Site {...page} origin={origin}>
        <Page />
      </Site>,
    );
    // React's automatic image hints would create a second source channel for image URLs.
    const html = `<!doctype html>${markup.replace(/<link rel="preload" as="image"[^>]*\/>/g, "")}\n`;
    const target = join(output, page.path.slice(1), "index.html");
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, html, "utf8");
  }
  for (const file of await readdir(join(process.cwd(), "studio/assets"))) {
    await copyFile(join(process.cwd(), "studio/assets", file), join(output, "assets", file));
  }
  await copyFile(join(output, "assets/interiors.svg"), join(output, "assets/detail-a.svg"));
  await copyFile(join(output, "assets/journal.svg"), join(output, "assets/detail-b.svg"));
  const escapedOrigin = origin
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
  await writeFile(
    join(output, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${escapedOrigin}${page.path}</loc></url>`).join("\n")}\n</urlset>\n`,
  );
  await writeFile(
    join(output, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`,
  );
  console.log(
    `Built ${pages.length} studio pages for ${origin}. Research files stay outside dist.`,
  );
}

void build();
