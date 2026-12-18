(() => {
  const nav = document.querySelector('.main-nav');
  const header = nav.closest('.site-header');
  const menu = document.querySelector('.menu-toggle');
  const performances = document.querySelector('.performance-menu');
  const toggle = document.querySelector('.performance-toggle');
  const links = [...document.querySelectorAll('.dropdown a')];
  const mobile = matchMedia('(max-width: 860px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pinned = false;
  let closeTimer;
  let previousY = Math.max(0, scrollY);
  let travel = 0;
  let headerFrame = 0;

  function setPerformances(open) {
    clearTimeout(closeTimer);
    performances.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) header.classList.remove('is-hidden');
    if (!open) pinned = false;
  }

  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    menu.setAttribute('aria-expanded', String(open));
    if (open) header.classList.remove('is-hidden');
    if (!open) setPerformances(false);
  }

  toggle.addEventListener('pointerenter', event => {
    if (!mobile.matches && event.pointerType === 'mouse') setPerformances(true);
  });
  performances.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  performances.addEventListener('pointerleave', event => {
    if (!mobile.matches && event.pointerType === 'mouse' && !pinned &&
        !performances.querySelector('.dropdown :focus')) {
      closeTimer = setTimeout(() => setPerformances(false), 160);
    }
  });
  toggle.addEventListener('click', () => {
    const open = mobile.matches ? toggle.getAttribute('aria-expanded') === 'true' : pinned;
    setPerformances(!open);
    pinned = !open;
  });
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  mobile.addEventListener('change', () => setMenu(false));
  header.addEventListener('focusin', () => {
    header.classList.remove('is-hidden');
    travel = 0;
  });
  addEventListener('scroll', () => {
    if (headerFrame) return;
    headerFrame = requestAnimationFrame(() => {
      headerFrame = 0;
      const y = Math.max(0, scrollY);
      const delta = y - previousY;
      previousY = y;
      if (y < 12 || header.querySelector(':focus-visible') ||
          nav.classList.contains('is-open') || performances.classList.contains('is-open')) {
        header.classList.remove('is-hidden');
        travel = 0;
        return;
      }
      if (!delta) return;
      travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
      if (travel > 24 && y > header.offsetHeight) {
        header.classList.add('is-hidden');
        travel = 0;
      } else if (travel < -14) {
        header.classList.remove('is-hidden');
        travel = 0;
      }
    });
  }, { passive: true });

  performances.addEventListener('focusout', event => {
    if (!performances.contains(event.relatedTarget) && !performances.matches(':hover')) setPerformances(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!performances.contains(event.target)) setPerformances(false);
    if (!event.target.closest('.site-header')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (toggle.getAttribute('aria-expanded') === 'true') {
        setPerformances(false);
        if (performances.contains(document.activeElement)) toggle.focus();
      } else if (menu.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menu.focus();
      }
    }
    if (!performances.contains(event.target) || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const previous = event.key === 'ArrowUp';
    const index = links.indexOf(event.target);
    const next = index === -1 ? (previous ? links.length - 1 : 0) :
      (index + (previous ? -1 : 1) + links.length) % links.length;
    setPerformances(true);
    links[next].focus();
  });

  if ('IntersectionObserver' in window && !reduced.matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach(element => {
      if (element.getBoundingClientRect().top <= innerHeight) return;
      element.classList.add('reveal-pending');
      observer.observe(element);
    });
  }

  const videos = [...document.querySelectorAll('video[data-src]')];
  if (videos.length) {
    const hero = document.querySelector('.hero-video');
    const heroSection = hero?.closest('.hero');
    const visible = new Set();
    let frame = 0;

    function updatePlayback() {
      frame = 0;
      const top = header.classList.contains('is-hidden') ? 0 : header.offsetHeight;
      const available = innerHeight - top;
      for (const video of videos) {
        const isHero = video === hero;
        const bounds = (isHero ? heroSection : video).getBoundingClientRect();
        const visibleHeight = Math.min(innerHeight, bounds.bottom) - Math.max(top, bounds.top);
        const eligible = !document.hidden && available > 0 && bounds.height > 0 &&
          (isHero ? visibleHeight > 0 : visibleHeight >= 0.56 * Math.min(bounds.height, available));

        if (!eligible || reduced.matches) {
          if (visible.delete(video)) video.pause();
          if (reduced.matches) {
            video.classList.remove('is-playing');
            if (eligible && !video.hasAttribute('src') && !isHero) {
              video.preload = 'metadata';
              video.src = video.dataset.src;
            }
          }
          continue;
        }
        if (visible.has(video)) continue;
        visible.add(video);
        video.muted = true;
        const rate = Number(video.dataset.rate ?? 1);
        video.defaultPlaybackRate = rate;
        video.playbackRate = rate;
        if (!video.hasAttribute('src')) {
          if (isHero) video.preload = 'auto';
          video.src = video.dataset.src;
        }
        video.play().catch(() => {});
      }
    }

    function schedulePlayback() {
      if (!frame) frame = requestAnimationFrame(updatePlayback);
    }

    for (const video of videos) {
      video.addEventListener('playing', () => {
        if (!visible.has(video)) {
          video.pause();
          return;
        }
        if (video !== hero) return;
        if ('requestVideoFrameCallback' in video) {
          video.requestVideoFrameCallback(() => {
            if (visible.has(video) && !video.error) video.classList.add('is-playing');
          });
        } else {
          video.classList.add('is-playing');
        }
      });
      video.addEventListener('error', () => video.classList.remove('is-playing'));
    }
    addEventListener('scroll', schedulePlayback, { passive: true });
    addEventListener('resize', schedulePlayback);
    addEventListener('load', schedulePlayback);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) updatePlayback();
      else schedulePlayback();
    });
    reduced.addEventListener('change', updatePlayback);
    schedulePlayback();
  }

  const form = document.querySelector('.booking-form');
  if (!form) return;

  const customCity = form.elements.customCity;
  const customCityField = customCity.closest('label');

  function syncCustomCity() {
    const show = form.elements.city.value === 'other';
    customCityField.hidden = !show;
    customCity.disabled = !show;
    customCity.required = show;
  }

  form.addEventListener('change', syncCustomCity);
  addEventListener('pageshow', syncCustomCity);
  syncCustomCity();

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const [greeting, dateLabel, cityLabel, formatLabel, datedClosing, flexibleClosing] = JSON.parse(form.dataset.template);
    const date = data.get('date').trim();
    const city = data.get('city') === 'other' ? data.get('customCity').trim() : data.get('city');
    const message = [
      greeting,
      ...(date ? [dateLabel + date] : []),
      cityLabel + city,
      formatLabel + data.get('format'),
      date ? datedClosing : flexibleClosing,
    ].join('\n');
    location.assign(form.action + '?text=' + encodeURIComponent(message));
  });
})();
