import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { copy } from './copy.mjs';

const events = [
  { id: 'qyzyljar', title: 'QYZYLJAR MUSIC FEST', cover: 'IMG_3311.JPG.jpeg' },
  { id: 'otbasy', title: 'OTBASY ASTANA FEST', cover: 'IMG_3627.JPG.jpeg' },
  { id: 'samgau', title: 'SAMGAU', cover: 'IMG_3310.JPG.jpeg' },
  { id: 'events', title: 'EVENTS', cover: 'IMG_4663.JPG.jpeg' },
  { id: 'clubs', title: 'CLUBS', cover: 'IMG_3679.HEIC' },
];
const pages = ['index', ...events.map(event => event.id), 'about', 'contacts', 'telegram'];
const media = JSON.parse(readFileSync(new URL('./media-sizes.json', import.meta.url), 'utf8'));
const galleryOrder = JSON.parse(readFileSync(new URL('./gallery-order.json', import.meta.url), 'utf8'));
const descriptions = {
  qyzyljar: ['IMG_3314.JPG.jpeg'],
  otbasy: ['IMG_3625.JPG.jpeg', 'IMG_3633.JPG.jpeg', 'IMG_3634.JPG.jpeg'],
  samgau: ['IMG_3305.JPG.jpeg', 'IMG_3312.JPG.jpeg', 'IMG_3313.JPG.jpeg', 'IMG_3316.JPG.jpeg'],
  events: ['IMG_4662.JPG.jpeg'],
  clubs: ['IMG_2764.HEIC', 'IMG_2906.HEIC', 'IMG_3679.HEIC'],
  about: ['IMG_3323.PNG', 'IMG_4184.JPG.jpeg'],
};
const galleries = Object.fromEntries(Object.entries(media.gallery).map(([page, items]) => {
  const listed = galleryOrder[page] ?? [];
  const ordered = listed.map(source => {
    const item = items.find(entry => entry.source === source);
    if (!item) throw new Error(page + ': unknown gallery source ' + source);
    return item;
  });
  if (new Set(listed).size !== listed.length) throw new Error(page + ': duplicate gallery entries');
  return [page, [...ordered, ...items.filter(item => !listed.includes(item.source))]];
}));
const findMedia = (page, source) => media.gallery[page].find(item => item.source === source);
const homePhoto = findMedia('index', 'IMG_3773.JPG.jpeg');
const aboutPhoto = findMedia('about', 'IMG_4460.JPG.jpeg');
const langLabels = { ru: 'RU', kk: 'ҚАЗ', en: 'EN' };
const langNames = { ru: 'Русский', kk: 'Қазақша', en: 'English' };
const whatsapp = 'https://wa.me/77068086686';
const instagram = 'https://instagram.com/_eraassyl';
const telegram = 'https://t.me/dj_eraa';
const arrow = '<span aria-hidden="true">↗</span>';
const styles = ['Pop', 'Afro', 'Techno', 'Open format'];
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

for (const [lang, t] of Object.entries(copy)) {
  const root = lang === 'ru' ? './' : '../';
  const asset = name => root + 'assets/' + name.split('/').map(encodeURIComponent).join('/');
  const link = (page, language = lang) => root + (language === 'ru' ? '' : language + '/') + page + '.html';
  if (lang !== 'ru') mkdirSync(lang, { recursive: true });

  for (const page of pages) {
    const event = events.find(item => item.id === page);
    const current = id => id === page ? ' aria-current="page"' : '';
    const navLink = (id, label) => `<a href="${link(id)}"${current(id)}>${label}</a>`;
    const button = (url, label, extra = '') => `<a class="button ${extra}" href="${url}">${label} ${arrow}</a>`;
    const category = item => item.id === 'qyzyljar' ? t.date : t.categories[events.indexOf(item)];
    const dimensions = ({ width, height }) => `width="${width}" height="${height}"`;
    const image = (item, { eager = false, alt = '' } = {}) => `<img src="${asset(item.file)}" ${dimensions(item)} alt="${escape(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
    const icon = name => `<img class="social-icon" src="${asset(name + '.svg')}" alt="" width="20" height="20">`;
    const pills = `<ul class="genres">${styles.map(style => `<li>${style}</li>`).join('')}</ul>`;
    const cards = (items, compact = false) => `<div class="cards${compact ? ' compact' : ''}">${items.map(item => `
      <a class="card" data-reveal href="${link(item.id)}">
        <div class="card-photo">${image(findMedia(item.id, item.cover))}</div>
        <div class="card-info"><div>${category(item) ? `<p class="eyebrow">${category(item)}</p>` : ''}<h3>${item.title}</h3></div><span class="round" aria-hidden="true">↗</span></div>
      </a>`).join('')}</div>`;
    const booking = `<section class="booking-band"><div class="wrap booking-inner" data-reveal><div><h2>${t.booking}</h2><p>${t.cities}</p></div>${button(link('contacts'), t.book, 'solid')}</div></section>`;

    const video = (item, label) => `<video class="gallery-video" data-src="${asset(item.file)}" ${dimensions(item)} aria-label="${escape(label)}" muted loop playsinline preload="none" disablepictureinpicture disableremoteplayback></video>`;
    const gallery = (id, items = galleries[id]) => {
      if (!items.length) return '';
      const title = events.find(item => item.id === id)?.title ?? (id === 'telegram' ? t.telegram : 'DJ ERA');
      const figures = items.map(item => {
        const position = descriptions[id]?.indexOf(item.source);
        const alt = t.photos[id]?.[position];
        const label = title + ' · ' + item.source.split('/').at(-1).replace(/\.[^.]+$/, '');
        const element = item.kind === 'photo' ? image(item, { alt: alt ?? label }) : video(item, label);
        return `<figure data-source="${escape(item.source)}" data-reveal>${element}</figure>`;
      });
      return `<section class="wrap section"><h2 data-reveal>${t.gallery}</h2><div class="gallery">${figures.join('')}</div></section>`;
    };

    let content;
    if (page === 'index') {
      content = `
      <section class="hero" aria-labelledby="hero-title">
        <video class="hero-video" muted loop playsinline preload="none" poster="${asset('hero.webp')}" data-src="${asset('hero.mp4')}" data-rate="0.85" aria-hidden="true" disablepictureinpicture disableremoteplayback></video>
        <div class="wrap hero-content"><p class="eyebrow hero-cities">${t.cities.toLocaleUpperCase(lang)}</p><h1 id="hero-title">${image(media.brand['logo-light.png'], { eager: true, alt: 'DJ ERA' })}</h1><p class="hero-service">${t.service}</p>
          <div class="actions">${button('#performances', t.watch, 'white')}${button(link('contacts'), t.book, 'outline')}</div>
        </div>
      </section>
      <section id="performances" class="wrap section"><div class="section-head" data-reveal><h2>${t.portfolio}</h2></div>${cards(events)}</section>
      <section class="about-strip"><div class="wrap split" data-reveal>
        <div class="about-photo">${image(homePhoto)}</div>
        <div><p class="eyebrow">DJ ERA / ${t.name}</p><h2>${t.about}</h2><p class="lead">${t.bio}</p>${pills}${button(link('about'), t.more, 'solid')}</div>
      </div></section>${gallery('index')}${booking}`;
    } else if (event) {
      const meta = category(event);
      content = `<section class="wrap section detail">
        <a class="back" href="${link('index')}#performances"><span aria-hidden="true">←</span> ${t.nav[1]}</a>
        ${meta ? `<p class="eyebrow">${meta}</p>` : ''}<h1>${event.title}</h1>
        <p class="lead">${t.performanceCopy[events.indexOf(event)]}</p>
        <div class="feature-photo">${image(findMedia(event.id, event.cover), { eager: true })}</div>
      </section>${gallery(event.id)}<section class="wrap section"><h2 data-reveal>${t.next}</h2>${cards(events.filter(item => item !== event), true)}</section>${booking}`;
    } else if (page === 'about') {
      content = `<section class="wrap section split detail">
        <div><p class="eyebrow">${t.name} · DJ ERA</p><h1>${t.nav[2]}</h1><p class="lead">${t.aboutBio}</p>${pills}<p class="lead">${t.setup}</p>${button(link('contacts'), t.book, 'solid')}</div>
        <div class="about-portrait">${image(aboutPhoto, { eager: true, alt: t.portrait })}</div>
      </section>${gallery('about', galleries.about.filter(item => item !== aboutPhoto))}${booking}`;
    } else if (page === 'telegram') {
      const recording = galleries.telegram[0];
      content = `<section class="wrap section telegram-page">
        <div class="telegram-copy"><p class="eyebrow">${t.name} · DJ ERA</p><h1>${t.telegram}</h1><p class="lead">${t.telegramLead}</p>
          <a class="button solid telegram-link" href="${telegram}">${icon('telegram')} ${t.openTelegram} ${arrow}</a>
        </div>
        ${recording?.kind === 'video' ? `<div class="telegram-device" data-source="${escape(recording.source)}"><div class="phone">${video(recording, t.telegram)}</div></div>` : ''}
      </section>${gallery('telegram', recording?.kind === 'video' ? galleries.telegram.slice(1) : galleries.telegram)}${booking}`;
    } else {
      const form = t.form;
      const choice = (name, label, value = label) =>
        `<label class="booking-choice"><input type="radio" name="${name}" value="${escape(value)}" required><span>${escape(label)}</span></label>`;
      content = `<section class="wrap section contact">
        <div><p class="eyebrow">DJ ERA · ${t.cities}</p><h1>${t.nav[3]}</h1><p class="lead">${t.contactLead}</p>
          <div class="contact-links"><a href="${whatsapp}"><div>${t.direct}<small>+7 706 808 6686</small></div>${arrow}</a><a href="${instagram}"><div>${t.instagram}<small>@_eraassyl</small></div>${arrow}</a></div>
        </div>
        <form class="booking-form" action="${whatsapp}" data-template="${escape(JSON.stringify(t.template))}">
          <label class="booking-field">
            <span class="booking-field-title">${form.date}<span class="booking-optional" aria-hidden="true">${form.optional}</span></span>
            <input type="text" name="date" placeholder="${escape(form.datePlaceholder)}" maxlength="120">
          </label>
          <fieldset class="booking-group">
            <legend>${form.city}</legend>
            <div class="booking-choices">
              ${form.cities.map(city => choice('city', city)).join('\n              ')}
              ${choice('city', form.otherCity, 'other')}
            </div>
            <label class="booking-field booking-custom-city" hidden>
              ${form.customCity}
              <input type="text" name="customCity" placeholder="${escape(form.cityPlaceholder)}" autocomplete="address-level2" pattern=".*\\S.*" maxlength="120" disabled>
            </label>
          </fieldset>
          <fieldset class="booking-group">
            <legend>${form.format}</legend>
            <div class="booking-choices">
              ${form.formats.map(format => choice('format', format)).join('\n              ')}
            </div>
          </fieldset>
          <button class="button solid" type="submit">${form.send} ${arrow}</button>
        </form>
      </section>`;
    }
    const title = event?.title || ({ about: t.nav[2], contacts: t.nav[3], telegram: t.telegram }[page] ?? t.service);
    const html = `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="description" content="${escape(t.service + '. ' + t.cities)}">
  <title>${page === 'index' ? 'DJ ERA | ' + title : title + ' | DJ ERA'}</title>
  <link rel="stylesheet" href="${asset('site.css')}">
  <script defer src="${asset('site.js')}"></script>
</head>
<body>
  <a class="skip" href="#main">${t.skip}</a>
  <header class="site-header">
    <div class="bar wrap">
      <a class="wordmark" href="${link('index')}">${image(media.brand['logo-dark.png'], { eager: true, alt: 'DJ ERA BLENDS' })}</a>
      <button class="menu-toggle" type="button" aria-controls="main-nav" aria-expanded="false"><span></span><span class="sr-only">${t.menu}</span></button>
      <nav class="main-nav" id="main-nav" aria-label="${t.menu}">
        ${navLink('index', t.nav[0])}
        <div class="performance-menu">
          <button class="performance-toggle${event ? ' active' : ''}" type="button" aria-expanded="false" aria-controls="performance-links">${t.nav[1]} <span aria-hidden="true"></span></button>
          <div class="dropdown" id="performance-links"><div class="wrap dropdown-inner">${events.map(item => navLink(item.id, item.title)).join('')}</div></div>
        </div>
        ${navLink('about', t.nav[2])}
        ${navLink('telegram', t.telegram)}
        ${navLink('contacts', t.nav[3])}
      </nav>
      <nav class="languages" aria-label="${t.language}">${Object.entries(langLabels).map(([code, label]) => `<a href="${link(page, code)}" lang="${code}" hreflang="${code}" aria-label="${langNames[code]}"${code === lang ? ' aria-current="true"' : ''}>${label}</a>`).join('')}</nav>
    </div>
  </header>
  <main id="main">${content}</main>
  <footer class="site-footer"><div class="wrap footer-inner">
    <a class="wordmark" href="${link('index')}">${image(media.brand['logo-dark.png'], { alt: 'DJ ERA BLENDS' })}</a>
    <p>${t.cities}</p>
    <div class="footer-links"><a href="${whatsapp}">${icon('whatsapp')} WhatsApp ${arrow}</a><a href="${instagram}">${icon('instagram')} Instagram ${arrow}</a></div>
  </div></footer>
</body>
</html>
`;
    writeFileSync((lang === 'ru' ? '' : lang + '/') + page + '.html', html);
  }
}
