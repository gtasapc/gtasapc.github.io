(() => {
  'use strict';

  const REPO_SLUG = 'gtasapc/gtasapc';
  const RELEASES_FALLBACK_URL = `https://github.com/${REPO_SLUG}/releases/latest`;
  const CACHE_KEY_RELEASE = 'sapc_latest_release_v2';
  const CACHE_KEY_REPO = 'sapc_repo_meta_v2';
  const CACHE_TTL_MS = 5 * 60 * 1000;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------
     1. Load Choreography, Scroll Progress & Scroll Reveals
     ------------------------------------------------------------ */

  function initChoreography() {
    requestAnimationFrame(() => {
      document.body.classList.add('is-ready');
    });

    const progressBar = document.getElementById('scroll-progress');
    if (progressBar && !prefersReducedMotion) {
      let ticking = false;
      const updateProgress = () => {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = maxScroll > 0 ? Math.min(Math.max(window.scrollY / maxScroll, 0), 1) : 0;
        progressBar.style.transform = `scaleX(${ratio})`;
        ticking = false;
      };

      window.addEventListener(
        'scroll',
        () => {
          if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateProgress);
          }
        },
        { passive: true }
      );
      updateProgress();
    }

    const scrollItems = document.querySelectorAll('.scroll-wipe');
    if (scrollItems.length > 0) {
      if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        scrollItems.forEach((el) => el.classList.add('is-visible'));
      } else {
        const obs = new IntersectionObserver(
          (entries, observer) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
              }
            });
          },
          { rootMargin: '0px 0px -6% 0px', threshold: 0.04 }
        );
        scrollItems.forEach((el) => obs.observe(el));
      }
    }
  }

  /* ------------------------------------------------------------
     2. 2.5D Layered Pointer-Parallax Artwork Stage
     ------------------------------------------------------------ */

  function initArtParallax() {
    const stage = document.getElementById('art-stage');
    if (!stage || prefersReducedMotion) return;

    const layers = Array.from(stage.querySelectorAll('[data-depth]'));
    if (layers.length === 0) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let lastPointerTime = 0;
    let rafId = null;

    const MAX_SHIFT = 11;

    function tick(now) {
      if (document.hidden) {
        rafId = null;
        return;
      }

      // Gentle idle float when pointer hasn't moved recently (great on touch/mobile)
      if (now - lastPointerTime > 2600) {
        const t = now * 0.0011;
        targetX = Math.sin(t) * 0.28;
        targetY = Math.cos(t * 0.85) * 0.22;
      }

      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;

      for (let i = 0; i < layers.length; i += 1) {
        const layer = layers[i];
        const depth = parseFloat(layer.dataset.depth) || 1;
        const x = currentX * MAX_SHIFT * depth;
        const y = currentY * MAX_SHIFT * depth;
        layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener(
      'pointermove',
      (e) => {
        const vw = window.innerWidth || 1;
        const vh = window.innerHeight || 1;
        targetX = ((e.clientX / vw) * 2 - 1) * 0.9;
        targetY = ((e.clientY / vh) * 2 - 1) * 0.9;
        lastPointerTime = performance.now();
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    });

    rafId = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------
     3. Scroll-Velocity Kinetic Marquee Ribbon
     ------------------------------------------------------------ */

  function initMarquee() {
    const track = document.getElementById('marquee-track');
    const groupA = document.getElementById('marquee-group-a');
    if (!track || !groupA || prefersReducedMotion) return;

    let offset = 0;
    let lastTime = 0;
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;
    let rafId = null;

    const BASE_SPEED = 42; // px/sec

    window.addEventListener(
      'scroll',
      () => {
        const nowY = window.scrollY;
        const delta = Math.abs(nowY - lastScrollY);
        lastScrollY = nowY;
        scrollVelocity = Math.min(scrollVelocity + delta * 1.4, 240);
      },
      { passive: true }
    );

    function tick(now) {
      if (document.hidden) {
        rafId = null;
        return;
      }

      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      scrollVelocity *= Math.pow(0.08, dt);
      const loopWidth = groupA.offsetWidth;

      if (loopWidth > 0) {
        offset -= (BASE_SPEED + scrollVelocity) * dt;
        if (offset <= -loopWidth) {
          offset += loopWidth;
        }
        track.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null) {
        lastTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    });

    rafId = requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------
     4. Safe DOM Helpers & Cache
     ------------------------------------------------------------ */

  function readCache(key) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > CACHE_TTL_MS) {
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  }

  function writeCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(2)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const formatted = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const diffDays = Math.floor((Date.now() - date.getTime()) / 86400000);
    if (diffDays === 0) return `${formatted} · today`;
    if (diffDays === 1) return `${formatted} · 1 day ago`;
    if (diffDays > 1 && diffDays < 30) return `${formatted} · ${diffDays} days ago`;
    return formatted;
  }

  function extractUrl(body, pattern) {
    if (!body) return null;
    const match = body.match(pattern);
    return match ? match[0].replace(/[.,;:!?)]+$/, '') : null;
  }

  function appendInlineMarkdown(parent, text) {
    const tokenPattern = /(\*\*[^*]+\*\*|https?:\/\/[^\s<>()]+)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else {
        const cleanUrl = token.replace(/[.,;:!?)]+$/, '');
        const trailing = token.slice(cleanUrl.length);
        const link = document.createElement('a');
        link.href = cleanUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = cleanUrl.replace(/^https?:\/\//, '');
        parent.appendChild(link);
        if (trailing) {
          parent.appendChild(document.createTextNode(trailing));
        }
      }
      lastIndex = match.index + token.length;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderReleaseNotes(container, body, skipModsfire, skipVt) {
    container.replaceChildren();
    if (!body || !body.trim()) {
      const empty = document.createElement('p');
      empty.textContent = 'No changelog notes were published for this release.';
      container.appendChild(empty);
      return;
    }

    const lines = body.replace(/\r\n/g, '\n').split('\n');
    let currentList = null;

    const flushList = () => {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
      }
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        return;
      }

      // Skip standalone mirror/scan lines already surfaced in the top action bar
      if (skipVt && /^virustotal\s*:/i.test(line)) {
        flushList();
        return;
      }
      if (skipModsfire && /^modsfire\b/i.test(line) && /modsfire\.com\//i.test(line)) {
        flushList();
        return;
      }

      const bulletMatch = line.match(/^[-*]\s+(.*)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement('ul');
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, bulletMatch[1]);
        currentList.appendChild(li);
      } else {
        flushList();
        const p = document.createElement('p');
        appendInlineMarkdown(p, line);
        container.appendChild(p);
      }
    });

    flushList();
  }

  /* ------------------------------------------------------------
     5. GitHub Release, Modsfire Mirror & Repo Stars Fetcher
     ------------------------------------------------------------ */

  async function fetchJson(url) {
    const res = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function loadLatestRelease() {
    const cached = readCache(CACHE_KEY_RELEASE);
    if (cached) return cached;

    try {
      const latest = await fetchJson(`https://api.github.com/repos/${REPO_SLUG}/releases/latest`);
      writeCache(CACHE_KEY_RELEASE, latest);
      return latest;
    } catch (err) {
      if (err && err.status === 404) {
        const list = await fetchJson(`https://api.github.com/repos/${REPO_SLUG}/releases?per_page=1`);
        if (Array.isArray(list) && list.length > 0) {
          writeCache(CACHE_KEY_RELEASE, list[0]);
          return list[0];
        }
      }
      throw err;
    }
  }

  async function loadRepoMeta() {
    const cached = readCache(CACHE_KEY_REPO);
    if (cached) return cached;

    const repo = await fetchJson(`https://api.github.com/repos/${REPO_SLUG}`);
    writeCache(CACHE_KEY_REPO, repo);
    return repo;
  }

  function applyRelease(release) {
    const strip = document.getElementById('release-strip');
    const tagEl = document.getElementById('release-tag');
    const stampEl = document.getElementById('art-stamp');
    const dateEl = document.getElementById('release-date');
    const nameEl = document.getElementById('release-name');
    const downloadBtn = document.getElementById('release-download-btn');
    const modsfireBtn = document.getElementById('release-modsfire-btn');
    const assetMetaEl = document.getElementById('release-asset-meta');
    const pageLinkEl = document.getElementById('release-page-link');
    const vtLinkEl = document.getElementById('release-vt-link');
    const notesToggle = document.getElementById('release-notes-toggle');
    const notesContent = document.getElementById('release-notes-content');
    const notesSourceTag = document.getElementById('notes-source-tag');

    const rawTag = release.tag_name || 'Latest';
    const displayTag = /^\d/.test(rawTag) ? `v${rawTag}` : rawTag;

    let releaseName = release.name || '';
    if (releaseName.startsWith(`${rawTag}:`)) {
      releaseName = releaseName.slice(rawTag.length + 1).trim();
    } else if (releaseName === rawTag) {
      releaseName = '';
    }

    strip.classList.remove('is-loading');
    tagEl.textContent = displayTag;
    if (stampEl) stampEl.textContent = `SAPC ${displayTag}`;
    dateEl.textContent = formatDate(release.published_at);
    nameEl.textContent = releaseName || 'Public release build';

    const pageUrl = release.html_url || RELEASES_FALLBACK_URL;
    pageLinkEl.href = pageUrl;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const apkAsset =
      assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')) ||
      assets[0] ||
      null;

    if (apkAsset && apkAsset.browser_download_url) {
      downloadBtn.href = apkAsset.browser_download_url;
      const parts = [];
      if (apkAsset.name) parts.push(apkAsset.name);
      const sizeStr = formatBytes(apkAsset.size);
      if (sizeStr) parts.push(sizeStr);
      if (Number.isFinite(apkAsset.download_count)) {
        const countStr = apkAsset.download_count.toLocaleString('en-US');
        parts.push(`${countStr} download${apkAsset.download_count === 1 ? '' : 's'}`);
      }
      assetMetaEl.textContent = parts.join(' · ');
    } else {
      downloadBtn.href = pageUrl;
      assetMetaEl.textContent = 'View release files on GitHub';
    }

    const modsfireUrl = extractUrl(release.body, /https?:\/\/(?:www\.)?modsfire\.com\/[^\s<>)]+/i);
    if (modsfireUrl && modsfireBtn) {
      modsfireBtn.href = modsfireUrl;
      modsfireBtn.hidden = false;
    }

    const vtUrl = extractUrl(release.body, /https?:\/\/(?:www\.)?virustotal\.com\/[^\s<>)]+/i);
    if (vtUrl && vtLinkEl) {
      vtLinkEl.href = vtUrl;
      vtLinkEl.hidden = false;
    }

    if (notesSourceTag) {
      notesSourceTag.textContent = displayTag;
    }
    renderReleaseNotes(notesContent, release.body, Boolean(modsfireUrl), Boolean(vtUrl));
    notesToggle.disabled = false;
  }

  function applyReleaseFallback() {
    const strip = document.getElementById('release-strip');
    const tagEl = document.getElementById('release-tag');
    const dateEl = document.getElementById('release-date');
    const nameEl = document.getElementById('release-name');
    const downloadBtn = document.getElementById('release-download-btn');
    const assetMetaEl = document.getElementById('release-asset-meta');
    const pageLinkEl = document.getElementById('release-page-link');

    strip.classList.remove('is-loading');
    tagEl.textContent = 'LATEST';
    dateEl.textContent = 'GitHub';
    nameEl.textContent = 'Open GitHub Releases to download the APK';
    downloadBtn.href = RELEASES_FALLBACK_URL;
    pageLinkEl.href = RELEASES_FALLBACK_URL;
    assetMetaEl.textContent = 'Live GitHub API temporarily unavailable';
  }

  function initReleaseDrawer() {
    const toggle = document.getElementById('release-notes-toggle');
    const panel = document.getElementById('release-notes-panel');
    if (!toggle || !panel) return;

    toggle.addEventListener('click', () => {
      if (toggle.disabled) return;
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      const next = !isOpen;
      toggle.setAttribute('aria-expanded', String(next));
      panel.setAttribute('aria-hidden', String(!next));
      panel.classList.toggle('is-open', next);
    });
  }

  function initGitHubData() {
    initReleaseDrawer();

    loadLatestRelease()
      .then((release) => {
        if (release && typeof release === 'object') {
          applyRelease(release);
        } else {
          applyReleaseFallback();
        }
      })
      .catch(() => {
        applyReleaseFallback();
      });

    const starEls = document.querySelectorAll('[data-stars]');
    if (starEls.length > 0) {
      loadRepoMeta()
        .then((repo) => {
          if (repo && Number.isFinite(repo.stargazers_count)) {
            const count = repo.stargazers_count.toLocaleString('en-US');
            const label = `${count} GITHUB STAR${repo.stargazers_count === 1 ? '' : 'S'}`;
            starEls.forEach((el) => {
              el.textContent = label;
            });
          }
        })
        .catch(() => {
          // Leave clean default text
        });
    }
  }

  /* ------------------------------------------------------------
     6. Preview Lightbox
     ------------------------------------------------------------ */

  function initPreviewLightbox() {
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const counterEl = document.getElementById('lightbox-counter');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    const closeBtn = document.getElementById('lightbox-close');
    const triggers = Array.from(document.querySelectorAll('.preview-shot'));

    if (!lightbox || !lightboxImg || triggers.length === 0) return;

    const shots = triggers.map((btn) => {
      const img = btn.querySelector('img');
      return {
        src: img ? img.src : '',
        alt: img ? img.alt : 'SAPC preview screenshot',
      };
    });

    let activeIndex = 0;
    let lastTrigger = null;

    function showIndex(idx) {
      activeIndex = (idx + shots.length) % shots.length;
      const shot = shots[activeIndex];
      lightboxImg.src = shot.src;
      lightboxImg.alt = shot.alt;
      if (counterEl) {
        counterEl.textContent = `${activeIndex + 1} / ${shots.length}`;
      }
    }

    function openLightbox(idx, trigger) {
      lastTrigger = trigger || null;
      showIndex(idx);
      lightbox.hidden = false;
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => {
        lightbox.classList.add('is-open');
      });
      if (closeBtn) closeBtn.focus();
    }

    function closeLightbox() {
      lightbox.classList.remove('is-open');
      document.body.style.overflow = '';
      setTimeout(() => {
        if (!lightbox.classList.contains('is-open')) {
          lightbox.hidden = true;
        }
      }, prefersReducedMotion ? 0 : 200);
      if (lastTrigger) {
        lastTrigger.focus();
        lastTrigger = null;
      }
    }

    triggers.forEach((btn, idx) => {
      btn.addEventListener('click', () => openLightbox(idx, btn));
    });

    if (prevBtn) prevBtn.addEventListener('click', () => showIndex(activeIndex - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => showIndex(activeIndex + 1));
    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      if (lightbox.hidden) return;
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowLeft') {
        showIndex(activeIndex - 1);
      } else if (e.key === 'ArrowRight') {
        showIndex(activeIndex + 1);
      }
    });
  }

  /* ------------------------------------------------------------
     7. Seasonal Snowfall Engine (Dec 20 – Jan 20)
     ------------------------------------------------------------ */

  function isSnowSeason(now = new Date()) {
    const month = now.getMonth(); // 0 = Jan, 11 = Dec
    const day = now.getDate();
    return (month === 11 && day >= 20) || (month === 0 && day <= 20);
  }

  function resolveSnowEligibility() {
    const params = new URLSearchParams(window.location.search);
    const override = params.get('snow');
    if (override === '0') return false;
    if (override === '1') return true;
    return isSnowSeason();
  }

  function initSnowfall() {
    const canvas = document.getElementById('snow-canvas');
    const toggleBtn = document.getElementById('snow-toggle');
    if (!canvas || prefersReducedMotion) return;
    if (!resolveSnowEligibility()) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes = [];
    let rafId = null;
    let lastTime = 0;
    let enabled = true;
    let breezeTarget = 0;
    let breeze = 0;

    const layers = [
      { ratio: 0.45, radiusMin: 0.9, radiusMax: 1.5, speedMin: 18, speedMax: 30, alphaMin: 0.14, alphaMax: 0.28, swayAmp: 10 },
      { ratio: 0.35, radiusMin: 1.5, radiusMax: 2.3, speedMin: 30, speedMax: 46, alphaMin: 0.22, alphaMax: 0.40, swayAmp: 18 },
      { ratio: 0.20, radiusMin: 2.2, radiusMax: 3.3, speedMin: 46, speedMax: 68, alphaMin: 0.30, alphaMax: 0.52, swayAmp: 26 },
    ];

    function createFlake(layer, randomY = true) {
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -8 - Math.random() * 24,
        r: layer.radiusMin + Math.random() * (layer.radiusMax - layer.radiusMin),
        vy: layer.speedMin + Math.random() * (layer.speedMax - layer.speedMin),
        alpha: layer.alphaMin + Math.random() * (layer.alphaMax - layer.alphaMin),
        phase: Math.random() * Math.PI * 2,
        swayFreq: 0.35 + Math.random() * 0.55,
        swayAmp: layer.swayAmp * (0.7 + Math.random() * 0.6),
        breezeFactor: layer.radiusMax / 3.3,
      };
    }

    function buildFlakes() {
      const targetCount = Math.min(Math.max(Math.round(width / 15), 60), 110);
      flakes = [];
      layers.forEach((layer) => {
        const count = Math.round(targetCount * layer.ratio);
        for (let i = 0; i < count; i += 1) {
          flakes.push(createFlake(layer, true));
        }
      });
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildFlakes();
    }

    function tick(now) {
      if (!enabled || document.hidden) {
        rafId = null;
        return;
      }

      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      breeze += (breezeTarget - breeze) * Math.min(dt * 2.2, 1);
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.phase += f.swayFreq * dt;
        f.y += f.vy * dt;
        f.x += (Math.sin(f.phase) * f.swayAmp + breeze * f.breezeFactor) * dt;

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) {
          f.x = -10;
        } else if (f.x < -10) {
          f.x = width + 10;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 244, 236, ${f.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (!enabled || document.hidden || rafId !== null) return;
      lastTime = 0;
      canvas.classList.add('is-active');
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      canvas.classList.remove('is-active');
    }

    resize();
    start();

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    });

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!width) return;
        const normalized = (e.clientX / width) * 2 - 1;
        breezeTarget = normalized * 24;
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (enabled) {
        start();
      }
    });

    if (toggleBtn) {
      toggleBtn.hidden = false;
      toggleBtn.textContent = 'Snow: On';
      toggleBtn.addEventListener('click', () => {
        enabled = !enabled;
        toggleBtn.textContent = enabled ? 'Snow: On' : 'Snow: Off';
        if (enabled) {
          start();
        } else {
          stop();
        }
      });
    }
  }

  /* ------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------ */

  initChoreography();
  initArtParallax();
  initMarquee();
  initPreviewLightbox();
  initGitHubData();
  initSnowfall();
})();
