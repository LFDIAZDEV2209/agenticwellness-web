#!/usr/bin/env node
// Verificación SEO del build de producción (dist/), sin dependencias.
// Falla (exit 1) si la metadata canónica/social, el JSON-LD, el sitemap o el
// robots no cumplen la spec `frontend/public-web-experience`, o si cualquier
// artefacto publicado (HTML, XML, TXT, JSON, JS, CSS) menciona la marca retirada.
// Única excepción: el buzón operativo histórico (ver ALLOWED_LEGACY_LITERAL).
// Uso: npm run check:seo
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ORIGIN = "https://vita.agenticwellness.ai";
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const LEGACY = /coppadresd/i;
// Excepción estrecha y temporal: buzón de contacto operativo actual hasta migrar
// el correo a agenticwellness.ai (follow-up en OPEN-ITEMS). Se elimina esta cadena
// literal exacta antes del escaneo; cualquier otra mención hace fallar el check.
const ALLOWED_LEGACY_LITERAL = "info@coppadresd.com";
const ALLOWED_LD_TYPES = new Set(["Organization", "WebSite"]);
const REQUIRED_ROUTES = ["/", "/membresia"];

const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);

function read(file) {
  const path = join(DIST, file);
  if (!existsSync(path)) {
    fail(`Falta dist/${file}`);
    return "";
  }
  return readFileSync(path, "utf8");
}

/** Devuelve el atributo `content`/`href` de la primera etiqueta que encaje. */
function tagAttr(html, tagRegex, attr) {
  const tag = html.match(tagRegex)?.[0];
  if (!tag) return null;
  return tag.match(new RegExp(`${attr}\\s*=\\s*"([^"]*)"`, "i"))?.[1] ?? null;
}
const meta = (html, key) =>
  tagAttr(
    html,
    new RegExp(`<meta[^>]+(?:name|property)\\s*=\\s*"${key}"[^>]*>`, "i"),
    "content",
  );

/** Comprueba que una URL absoluta del sitio apunta a un fichero existente en dist/. */
function assertLocalAsset(url, label) {
  if (!url?.startsWith(`${ORIGIN}/`)) {
    fail(`${label} debe ser absoluta en ${ORIGIN}: ${url ?? "(ausente)"}`);
    return;
  }
  const local = decodeURIComponent(new URL(url).pathname).replace(/^\//, "");
  if (!existsSync(join(DIST, local)))
    fail(`${label} no existe en dist/: ${local}`);
}

// ---------- index.html ----------
const html = read("index.html");
if (html) {
  const canonical = tagAttr(
    html,
    /<link[^>]+rel\s*=\s*"canonical"[^>]*>/i,
    "href",
  );
  if (canonical !== `${ORIGIN}/`)
    fail(`canonical debe ser ${ORIGIN}/ (hay: ${canonical ?? "ninguno"})`);
  if (meta(html, "og:url") !== `${ORIGIN}/`) fail(`og:url debe ser ${ORIGIN}/`);
  if (!meta(html, "description")) fail("Falta meta description");
  if (!meta(html, "og:site_name")) fail("Falta og:site_name");
  if (!meta(html, "og:image:alt")) fail("Falta og:image:alt");
  if (
    meta(html, "og:image:width") !== "1200" ||
    meta(html, "og:image:height") !== "630"
  )
    fail("og:image:width/height deben ser 1200×630");
  if (meta(html, "twitter:card") !== "summary_large_image")
    fail("twitter:card debe ser summary_large_image");
  assertLocalAsset(meta(html, "og:image"), "og:image");

  const blocks = [
    ...html.matchAll(
      /<script[^>]+type\s*=\s*"application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ];
  if (blocks.length === 0) fail("Falta JSON-LD");
  for (const [, raw] of blocks) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      fail(`JSON-LD no parsea: ${error.message}`);
      continue;
    }
    const nodes = Array.isArray(data["@graph"]) ? data["@graph"] : [data];
    const types = nodes.map((n) => n["@type"]);
    for (const type of types) {
      if (!ALLOWED_LD_TYPES.has(type))
        fail(`JSON-LD con @type no permitido: ${type}`);
    }
    for (const required of ALLOWED_LD_TYPES) {
      if (!types.includes(required)) fail(`JSON-LD sin ${required}`);
    }
    for (const node of nodes) {
      if (node.url !== `${ORIGIN}/`)
        fail(`JSON-LD ${node["@type"]} url debe ser ${ORIGIN}/`);
    }
  }

  // El preload condicional del hero debe apuntar a variantes reales del build.
  const preload = html.match(/data-hero-srcset\s*=\s*"([^"]+)"/i)?.[1];
  if (!preload) fail("Falta data-hero-srcset para el preload del hero");
  else
    for (const candidate of preload.split(",")) {
      const path = candidate.trim().split(/\s+/)[0];
      if (!existsSync(join(DIST, path.replace(/^\//, ""))))
        fail(`Variante de hero precargada inexistente: ${path}`);
    }
}

// ---------- sitemap.xml ----------
const sitemap = read("sitemap.xml");
if (sitemap) {
  const locs = [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(
    (m) => m[1],
  );
  if (locs.length === 0) fail("sitemap.xml sin <loc>");
  for (const loc of locs)
    if (!loc.startsWith(`${ORIGIN}/`))
      fail(`sitemap.xml con URL ajena: ${loc}`);
  for (const route of REQUIRED_ROUTES) {
    const expected = `${ORIGIN}${route}`;
    if (!locs.includes(expected)) fail(`sitemap.xml sin ${expected}`);
  }
}

// ---------- robots.txt ----------
const robots = read("robots.txt");
if (
  robots &&
  !robots
    .split(/\r?\n/)
    .some((l) => l.trim() === `Sitemap: ${ORIGIN}/sitemap.xml`)
)
  fail(`robots.txt debe declarar "Sitemap: ${ORIGIN}/sitemap.xml"`);

// ---------- marca retirada ----------
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
if (existsSync(DIST)) {
  for (const file of walk(DIST)) {
    const rel = relative(DIST, file).replaceAll("\\", "/");
    if (!/\.(html|xml|txt|json|webmanifest|js|css)$/i.test(rel)) continue;
    const content = readFileSync(file, "utf8");
    const allowed = content.split(ALLOWED_LEGACY_LITERAL).length - 1;
    const remaining = content.replaceAll(ALLOWED_LEGACY_LITERAL, "");
    const hits = remaining.match(new RegExp(LEGACY.source, "gi"))?.length ?? 0;
    if (hits > 0)
      fail(
        `Marca retirada en ${rel}: ${hits} referencia(s) fuera de la excepción`,
      );
    else if (allowed > 0)
      warnings.push(
        `${rel}: ${allowed}× ${ALLOWED_LEGACY_LITERAL} (excepción temporal del buzón)`,
      );
  }
}

for (const w of warnings) console.warn(`NOTA   ${w}`);
if (errors.length > 0) {
  for (const e of errors) console.error(`ERROR  ${e}`);
  console.error(`\ncheck-seo: ${errors.length} error(es).`);
  process.exit(1);
}
console.log("check-seo: OK");
