// Run after a preview build with installed Chrome: node --test tests/contact-browser.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { preview } from 'astro';

const require = createRequire(import.meta.resolve('@lhci/cli/package.json'));
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);

test('keyboard contact actions keep focus and copy feedback current', async (t) => {
  const server = await preview({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.stop());
  const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const home = new URL(server.urls.local[0]);

  for (const lang of ['cs', 'en']) {
    await t.test(lang, async (t) => {
      const page = await browser.newPage();
      t.after(() => page.close());
      await page.setViewport({ width: 320, height: 568 });
      if (lang === 'en')
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (request.method() !== 'GET') return request.abort();
        if (url.origin === home.origin) return request.continue();
        if (url.origin === 'https://www.google.com' && url.pathname === '/maps/embed')
          return request.respond({ contentType: 'text/html', body: '<title>Offline map</title>' });
        return request.abort();
      });
      const checkFocus = async (selector) => {
        const visible = await page.evaluate((selector) => {
          const element = document.activeElement;
          const rect = element.getBoundingClientRect();
          const header = document.querySelector('header').getBoundingClientRect();
          return (
            element.matches(selector) && rect.top >= header.bottom && rect.bottom <= innerHeight
          );
        }, selector);
        assert.ok(visible, `Expected visible focus on ${selector}`);
      };

      // The query keeps the preview from selecting a language based on the browser locale.
      await page.goto(new URL(lang === 'cs' ? '?keyboard' : 'en/', home).href);
      await page.focus('a[href$="#workshop"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#workshop');
      assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
      await page.keyboard.press('Tab');
      await checkFocus('.location-map__heading a');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await checkFocus('[data-map-close]');
      await page.keyboard.press('Enter');
      await checkFocus('[data-map-load]');

      const email = '[data-contact-copy][data-contact-kind="email"]';
      const phone = '[data-contact-copy][data-contact-kind="phone"]';
      const address = 'visitor@example.com';
      const number = '+420123456789';
      const manual = {
        status:
          lang === 'cs' ? 'Zkopírujte označený údaj ručně.' : 'Copy the selected value manually.',
        hidden: false,
        value: number,
        selected: number,
      };
      const success = {
        status: lang === 'cs' ? 'Telefonní číslo zkopírováno.' : 'Phone number copied.',
        hidden: true,
        value: '',
        selected: '',
      };
      const copyState = () =>
        page.evaluate(() => {
          const field = document.querySelector('[data-copy-fallback]');
          return {
            status: document.querySelector('[data-copy-status]').textContent,
            hidden: field.hidden,
            value: field.value,
            selected: field.value.slice(field.selectionStart, field.selectionEnd),
          };
        });

      await page.evaluate(
        ({ email, phone, address, number }) => {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
          document.querySelector(email).dataset.contactValue = btoa(address);
          const copy = document.querySelector(phone);
          copy.dataset.contactValue = btoa(number);
          copy.focus();
          copy.scrollIntoView({ block: 'end' });
        },
        { email, phone, address, number },
      );
      await page.keyboard.press('Enter');
      await checkFocus('[data-copy-fallback]');
      assert.deepEqual(await copyState(), manual);

      // Complete the phone write first, then settle the older email write with the opposite result.
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writes: [],
            writeText(value) {
              const write = Promise.withResolvers();
              this.writes.push({ value, ...write });
              return write.promise;
            },
          },
        });
      });
      const finishLast = (copied) =>
        page.evaluate((copied) => {
          const write = navigator.clipboard.writes.pop();
          if (copied) write.resolve();
          else write.reject(new DOMException('Denied', 'NotAllowedError'));
          return write.value;
        }, copied);
      for (const copied of [true, false]) {
        await t.test(copied ? 'late email failure' : 'late email success', async () => {
          await page.focus(email);
          await page.keyboard.press('Enter');
          await page.focus(phone);
          await page.keyboard.press('Enter');
          assert.deepEqual(await copyState(), { ...success, status: '' });
          assert.equal(await finishLast(copied), number);
          const expected = copied ? success : manual;
          const focused = copied ? phone : '[data-copy-fallback]';
          assert.deepEqual(await copyState(), expected);
          await checkFocus(focused);
          assert.equal(await finishLast(!copied), address);
          assert.deepEqual(await copyState(), expected);
          await checkFocus(focused);
        });
      }
    });
  }
});
