import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { artifactProblems, deployment, hasNoindexDirective, robotsText } from '../src/lib/seo.ts';
import { PRODUCTION_ORIGIN, ROUTES, pageUrl } from '../src/lib/urls.ts';

const origin = new URL(PRODUCTION_ORIGIN);
const routes = ROUTES.flatMap(({ cs, en }) => [
  { path: cs, language: 'cs', locale: 'en-US' },
  { path: en, language: 'en', locale: 'cs-CZ' },
]);

async function request(url, options = {}) {
  try {
    return await fetch(url, {
      redirect: 'manual',
      cache: 'no-cache',
      signal: AbortSignal.timeout(15_000),
      ...options,
    });
  } catch (cause) {
    throw new Error(`Could not fetch ${url}`, { cause });
  }
}

async function read(path, status, mime, locale) {
  const url = new URL(path, origin);
  const response = await request(url, { headers: locale && { 'Accept-Language': locale } });
  assert.equal(response.status, status, `${url} must directly return HTTP ${status}`);
  assert.equal(
    response.headers.get('content-type')?.split(';')[0],
    mime,
    `${url} must serve ${mime}`,
  );
  if (locale) {
    const robots = response.headers.get('x-robots-tag') ?? '';
    // Strip crawler prefixes while preserving the separate max-image-preview directive.
    const directives = robots.replace(/(^|,)\s*(?!max-image-preview\s*:)[\w-]+\s*:\s*/gi, '$1');
    assert(!hasNoindexDirective(directives), `${url}: X-Robots-Tag blocks indexing`);
    assert(!response.headers.has('refresh'), `${url}: Refresh header can redirect a canonical URL`);
  }
  return response.text();
}

const legacyPath = '/home/';
const [pages, legacy, missing, robots, sitemap] = await Promise.all([
  Promise.all(
    routes.map(async ({ path, locale }) => ({
      path: `${path.slice(1)}index.html`,
      html: await read(path, 200, 'text/html', locale),
    })),
  ),
  read(legacyPath, 200, 'text/html'),
  read(`/__seo-smoke-${randomUUID()}__/`, 404, 'text/html'),
  read('/robots.txt', 200, 'text/plain'),
  read('/sitemap.xml', 200, 'application/xml'),
]);
const problems = artifactProblems(
  'production',
  [...pages, { path: 'home/index.html', html: legacy }, { path: '404.html', html: missing }],
  robots,
  sitemap,
);
assert.equal(problems.length, 0, problems.join('\n'));
const robotsRules = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.split('#')[0].trim())
    .filter(Boolean);
assert.deepEqual(
  robotsRules(robots),
  robotsRules(robotsText(deployment('production'))),
  'Unexpected production robots.txt rules',
);
console.log(
  `HTTP and HTML checked for ${pages.length} canonical pages, robots.txt, sitemap.xml and a missing URL`,
);

const apex = origin.hostname.replace(/^www\./, '');
const variants = [`http://${origin.hostname}`, `https://${apex}`, `http://${apex}`];
const redirectPaths = ['/', pageUrl('contact'), pageUrl('contact', 'en')];
await Promise.all(
  redirectPaths.flatMap((path) =>
    variants.map(async (host) => {
      const url = new URL(path, host);
      const expected = new URL(path, origin).href;
      const response = await request(url, { redirect: 'follow' });
      await response.body?.cancel();
      assert(response.redirected, `${url} must redirect to ${expected}`);
      assert.equal(response.url, expected, `${url} redirected to the wrong URL`);
      assert.equal(response.status, 200, `${url} must end on HTTP 200`);
    }),
  ),
);
console.log(`Checked ${redirectPaths.length * variants.length} HTTP and apex redirects`);

// Reuse the Chrome driver resolved by Lighthouse.
const lhciRequire = createRequire(import.meta.resolve('@lhci/cli/package.json'));
const require = createRequire(lhciRequire.resolve('lighthouse/package.json'));
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);
const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  const validSitemap = await page.evaluate((xml) => {
    const sitemapDocument = new DOMParser().parseFromString(xml, 'application/xml');
    const root = sitemapDocument.documentElement;
    return (
      !sitemapDocument.querySelector('parsererror') &&
      root.localName === 'urlset' &&
      root.namespaceURI === 'http://www.sitemaps.org/schemas/sitemap/0.9'
    );
  }, sitemap);
  assert(validSitemap, 'sitemap.xml must be a well-formed sitemap URL set');

  const checkNavigation = async ({ path, language }) => {
    const url = new URL(path, origin).href;
    const response = await page.goto(url, { waitUntil: ['load', 'networkidle0'] });
    assert.equal(response?.status(), 200, `${url}: Chrome must receive HTTP 200`);
    assert.equal(page.url(), url, `${url}: unexpected browser redirect`);
    const rendered = await page.evaluate(() => ({
      language: document.documentElement.lang,
      canonicals: [...document.querySelectorAll('link[rel~="canonical" i]')].map((link) =>
        link.getAttribute('href'),
      ),
    }));
    assert.equal(rendered.language, language, `${url}: wrong page language`);
    assert.deepEqual(rendered.canonicals, [url], `${url}: wrong or duplicate canonical in Chrome`);
  };

  for (const language of ['cs', 'en']) {
    const localized = routes.filter((route) => route.language === language);
    const locale = localized[0].locale;
    await page.emulateLocale(locale);
    assert.equal(
      await page.evaluate(() => navigator.language),
      locale,
      'Chrome must use the opposite locale',
    );
    for (const route of localized) await checkNavigation(route);

    const savedLanguage = language === 'cs' ? 'en' : 'cs';
    await page.evaluate((value) => {
      localStorage.setItem(
        'skloservis-language',
        JSON.stringify({ value, expires: Date.now() + 60_000 }),
      );
    }, savedLanguage);
    await checkNavigation({ path: pageUrl('home', language), language });
    await page.evaluate(() => localStorage.removeItem('skloservis-language'));
  }

  await page.goto(new URL(legacyPath, origin).href);
  await page.waitForFunction(
    (root) => location.href === root && document.readyState === 'complete',
    {},
    origin.href,
  );
  console.log(
    `Chrome checked explicit language URLs for ${routes.length} pages and ${legacyPath} → /`,
  );
} finally {
  await browser.close();
}
