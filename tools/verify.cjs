const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const kit = process.env.DJ_MEDIA_TOOLS || path.join(os.tmpdir(), 'dj-era-tools', 'node_modules');
const { chromium } = require(path.join(kit, 'playwright-core'));
const albums = {
  index: 'General',
  qyzyljar: 'QYZYLJAR MUSIC FEST',
  otbasy: 'OTBASY ASTANA FEST',
  samgau: 'SAMGAU',
  events: 'EVENTS',
  clubs: 'CLUBS',
  about: 'ABOUT ME',
  telegram: 'Telegram',
};
const languages = ['ru', 'kk', 'en'];
const entries = [...Object.keys(albums), 'contacts'];
const filenames = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const ordering = require('./gallery-order.json');
const manifest = require('./media-sizes.json');
const supported = /\.(avif|gif|heic|heif|jpeg|jpg|png|tiff?|webp|m4v|mkv|mov|mp4|webm)$/i;
const heroFilename = 'IMG_3218.MP4';
const aboutPortrait = 'IMG_4460.JPG.jpeg';
const url = (entry, lang = 'ru') => pathToFileURL(path.resolve(lang === 'ru' ? '' : lang, entry + '.html')).href;

function inventory(folder, relative = '') {
  return fs.readdirSync(path.join(folder, relative), { withFileTypes: true }).flatMap(entry => {
    const name = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) return inventory(folder, name);
    return entry.isFile() && supported.test(name) ? [name] : [];
  });
}

const expected = Object.fromEntries(Object.entries(albums).map(([entry, folder]) => {
  const sources = inventory(folder).filter(source => entry !== 'index' || source !== heroFilename);
  if (entry === 'qyzyljar' && !sources.includes(heroFilename)) sources.push(heroFilename);
  sources.sort(filenames.compare);
  const explicit = ordering[entry] ?? [];
  const ordered = [...explicit, ...sources.filter(source => !explicit.includes(source))];
  assert.deepEqual(manifest.gallery[entry].map(asset => asset.source), sources);
  return [entry, entry === 'about' ? ordered.filter(source => source !== aboutPortrait) : ordered];
}));

async function verifyVideo(page, selector) {
  const region = page.locator(selector).first();
  const handle = await region.elementHandle();
  const initial = await handle.evaluate(video => video.currentTime);
  await handle.evaluate(video => video.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(({ video, initial }) => !video.paused && video.currentTime > initial + 0.12, { video: handle, initial });
  assert.ok(await handle.evaluate(video => {
    const rect = video.getBoundingClientRect();
    return video.muted && video.playsInline && video.loop && !video.controls &&
      getComputedStyle(video).pointerEvents === 'none' &&
      (video.matches('.hero-video') || Math.abs(rect.width / rect.height - video.videoWidth / video.videoHeight) < 0.02);
  }), selector + ' on ' + page.url());
  return handle;
}

async function verify() {
  const browser = await chromium.launch({
    executablePath: path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
    headless: true,
  });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
      const mobile = viewport.width < 860;
      const page = await browser.newPage({ viewport, hasTouch: mobile });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => {
        if (request.url().startsWith('file:') && request.failure().errorText !== 'net::ERR_ABORTED') {
          errors.push(request.url() + ': ' + request.failure().errorText);
        }
      });
      for (const lang of languages) {
        for (const entry of entries) {
          await page.goto(url(entry, lang));
          assert.equal(await page.locator('html').getAttribute('lang'), lang);
          assert.deepEqual(await page.locator('.languages a').evaluateAll(links => links.map(link => link.href)),
            languages.map(language => url(entry, language)));
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
          assert.equal(await page.locator('dialog, .motion-toggle, video[controls], .gallery-video[poster], a:has(video)').count(), 0);
          const sources = await page.locator('[data-source]').evaluateAll(items => items.map(item => item.dataset.source));
          assert.deepEqual(sources, expected[entry] ?? [], page.url());
          if (entry === 'about') {
            const portrait = 'img[src$="' + aboutPortrait + '.webp"]';
            assert.equal(await page.locator(portrait).count(), 1);
            assert.equal(await page.locator('.about-portrait ' + portrait).count(), 1);
          }
          const broken = await page.locator('img').evaluateAll(async images => {
            await Promise.all(images.map(image => { image.loading = 'eager'; return image.decode().catch(() => {}); }));
            return images.filter(image => !image.naturalWidth).map(image => image.src);
          });
          assert.deepEqual(broken, [], page.url());
          assert.ok(await page.locator('.gallery img').evaluateAll(images => images.every(image => {
            const rect = image.getBoundingClientRect();
            return Math.abs(rect.width / rect.height - image.naturalWidth / image.naturalHeight) < 0.02;
          })), page.url());

          if (entry === 'index') {
            const hero = await page.locator('.hero-video').elementHandle();
            await page.waitForFunction(video => !video.paused && video.currentTime > 0.4 &&
              video.getVideoPlaybackQuality().totalVideoFrames > 10 && video.classList.contains('is-playing'), hero);
            assert.ok(await hero.evaluate(video => video.currentSrc === new URL(video.dataset.src, location.href).href &&
              video.currentSrc.endsWith('/assets/hero.mp4') && video.poster.endsWith('/assets/hero.webp') &&
              video.muted && video.loop && video.playsInline &&
              !video.controls && video.playbackRate === 0.85 && getComputedStyle(video).pointerEvents === 'none'));
            await hero.evaluate(video => { video.currentTime = video.duration - 0.2; });
            await page.waitForFunction(video => !video.seeking && video.currentTime < 1, hero);
            await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
            await page.waitForFunction(video => video.paused, hero);
            const stoppedAt = await hero.evaluate(video => video.currentTime);
            await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
            await page.waitForFunction(({ video, stoppedAt }) => !video.paused && video.currentTime > stoppedAt + 0.15,
              { video: hero, stoppedAt });
            await hero.dispose();
          }
          const assets = (expected[entry] ?? []).map(source => manifest.gallery[entry].find(asset => asset.source === source));
          for (const asset of assets.filter(asset => asset.kind === 'video')) {
            const selector = 'video[data-src$=' + JSON.stringify(asset.file.split('/').map(encodeURIComponent).join('/')) + ']';
            const handle = await verifyVideo(page, selector);
            assert.equal(await handle.evaluate(video => video.videoWidth), asset.width);
            assert.equal(await handle.evaluate(video => video.videoHeight), asset.height);
            if (entry === 'telegram') await page.setViewportSize({ width: viewport.width, height: 310 });
            await page.evaluate(telegram => scrollTo({ top: telegram ? document.body.scrollHeight : 0, behavior: 'instant' }), entry === 'telegram');
            await page.waitForFunction(video => video.paused, handle);
            await handle.dispose();
            if (entry === 'telegram') await page.setViewportSize(viewport);
          }
        }
      }
      await page.goto(url('qyzyljar'));
      const sample = await verifyVideo(page, '.gallery-video');
      const sampleArea = await sample.evaluate(video => {
        const rect = video.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: Math.max(80, rect.y) + 30 };
      });
      const beforeClick = await sample.evaluate(video => video.currentTime);
      if (mobile) await page.touchscreen.tap(sampleArea.x, sampleArea.y);
      else await page.mouse.click(sampleArea.x, sampleArea.y);
      await page.waitForFunction(({ video, beforeClick }) => !video.paused && video.currentTime > beforeClick + 0.1, { video: sample, beforeClick });
      assert.equal(page.url(), url('qyzyljar'));
      assert.equal(await page.locator('dialog, video[controls]').count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
      console.log('27 pages with every source asset and viewport playback at ' + viewport.width + 'px passed.');
    }
    const reduced = await browser.newPage({ reducedMotion: 'reduce' });
    await reduced.goto(url('index'));
    assert.ok(await reduced.locator('.hero-video').evaluate(video => video.paused && !video.src));
    await reduced.goto(url('qyzyljar'));
    const sample = reduced.locator('.gallery-video').first();
    await sample.evaluate(video => video.scrollIntoView({ block: 'center', behavior: 'instant' }));
    assert.ok(await sample.evaluate(video => video.paused));
    await reduced.close();

    const booking = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true });
    await booking.route('https://wa.me/**', route => route.fulfill({ body: 'Intercepted locally' }));

    async function submitBooking() {
      const [request] = await Promise.all([
        booking.waitForRequest('https://wa.me/**'),
        booking.locator('button[type=submit]').click(),
      ]);
      const target = new URL(request.url());
      assert.equal(target.origin + target.pathname, 'https://wa.me/77068086686');
      return target.searchParams.get('text').split('\n');
    }

    const dates = { ru: 'в начале марта', kk: 'наурыздың басында', en: 'early March' };
    const dateLabels = { ru: 'Дата: ', kk: 'Күні: ', en: 'Date: ' };
    const cityLabels = { ru: 'Город: ', kk: 'Қала: ', en: 'City: ' };
    const astana = { ru: 'Астана', kk: 'Астана', en: 'Astana' };
    const cities = { ru: 'Алматы & область', kk: 'Алматы & облыс', en: 'Almaty & region' };
    const formatLines = { ru: 'Формат: Клуб', kk: 'Форматы: Клуб', en: 'Event format: Club' };
    for (const lang of languages) {
      await booking.goto(url('contacts', lang));
      const date = booking.locator('[name=date]');
      const city = booking.locator('[name=city]');
      const custom = booking.locator('[name=customCity]');
      const format = booking.locator('[name=format]');
      assert.equal(await date.getAttribute('type'), 'text');
      assert.equal(await date.getAttribute('required'), null);
      assert.equal(await custom.isVisible(), false);
      await date.fill(dates[lang]);
      await city.first().focus();
      await booking.keyboard.press('Space');
      await booking.keyboard.press('ArrowRight');
      assert.ok(await city.nth(1).isChecked());
      assert.ok(await city.nth(1).evaluate(input => input.matches(':focus-visible') &&
        getComputedStyle(input.nextElementSibling).outlineStyle === 'solid'));
      await format.nth(2).check();
      const approximate = await submitBooking();
      assert.equal(approximate.length, 5);
      assert.deepEqual(approximate.slice(1, 4), [dateLabels[lang] + dates[lang], cityLabels[lang] + astana[lang], formatLines[lang]]);

      await booking.goto(url('contacts', lang));
      await city.last().check();
      assert.ok(await custom.isVisible());
      assert.ok(await custom.evaluate(input => input.required && !input.disabled && !input.checkValidity()));
      await custom.fill('   ');
      assert.ok(await custom.evaluate(input => !input.checkValidity()));
      await custom.fill(cities[lang]);
      await city.first().check();
      assert.ok(await custom.isDisabled() && !await custom.isVisible());
      await city.last().check();
      assert.equal(await custom.inputValue(), cities[lang]);
      await format.nth(2).check();
      assert.ok(await booking.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const noDate = await submitBooking();
      assert.equal(noDate.length, 4);
      assert.deepEqual(noDate.slice(1, 3), [cityLabels[lang] + cities[lang], formatLines[lang]]);
    }
    await booking.close();
    console.log('Localized mobile booking options, keyboard focus, and both WhatsApp link cases passed.');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
