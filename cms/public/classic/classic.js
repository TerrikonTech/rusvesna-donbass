// Классическая версия: только необходимое поверх серверного HTML — меню на телефоне, печать,
// отправка формы с прогрессом загрузки и интерактивная карта (плоская, без 3D).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RVC = window.__RVC__ || {};
const ru = RVC.lang !== 'en';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = d => new Date(d).toLocaleDateString(ru ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const pre = ru ? '/classic' : '/classic/en';

// меню
const burger = $('.burger'), nav = $('#nav');
burger?.addEventListener('click', () => { const open = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', open); });

// на отдельном адресе версии без 3D (порт 8815 на VDS) ссылка «Версия с 3D» ведёт на соседний порт 8814
if (location.port === '8815') $$('[data-v3d]').forEach(a => (a.href = `${location.protocol}//${location.hostname}:8814${a.getAttribute('href')}`));

// выбор региона над лентой хронологии применяется сразу
$$('[data-autosubmit]').forEach(s => s.addEventListener('change', () => s.form.submit()));

// печать / PDF
$$('[data-print]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); print(); }));

// «Поделиться»: ВКонтакте и Telegram с адресом текущей страницы
$$('[data-share]').forEach(a => { a.href += encodeURIComponent(location.href) + (a.dataset.share === 'tg' ? '&text=' + encodeURIComponent(document.title) : ''); });

// форма «Прислать материал»
const form = $('#sform');
if (form) {
  form.ts.value = Date.now();
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.checkValidity()) return form.reportValidity();
    const out = $('#sresult'), btn = $('button[type=submit]', form);
    const show = (html, ok) => (out.innerHTML = `<p class="${ok ? 'ok' : 'err'}">${html}</p>`);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', form.action);
    xhr.upload.onprogress = ev => { if (ev.lengthComputable && form.files.files.length) show(`${ru ? 'Загрузка' : 'Uploading'}… ${Math.round(ev.loaded / ev.total * 100)}%`, true); };
    xhr.onload = () => {
      btn.disabled = false;
      let r = {}; try { r = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 200 && r.ok) { form.reset(); form.ts.value = Date.now(); show(ru ? 'Спасибо! Материал отправлен на модерацию. Редакция свяжется с вами, если понадобятся уточнения.' : 'Thank you! Your material has been sent for moderation.', true); }
      else show(esc(r.error || (ru ? 'Не удалось отправить. Попробуйте позже.' : 'Could not send. Please try again later.')));
    };
    xhr.onerror = () => { btn.disabled = false; show(ru ? 'Нет связи с сервером. Попробуйте позже.' : 'Network error.'); };
    btn.disabled = true;
    xhr.send(new FormData(form));
  });
}

// карта событий
if ($('#map') && window.maplibregl) {
  const { createMap } = await import('/js/map.js');
  const events = RVC.events || [], stands = RVC.stands || [];
  const card = $('#mcard');
  const close = () => { card.hidden = true; api.reset(); };
  const openEvent = ev => {
    const s = stands.find(x => x.id === ev.stand);
    card.innerHTML = `<button class="x" type="button" aria-label="${ru ? 'Закрыть' : 'Close'}">×</button>${s ? `<img src="${esc(s.img)}" alt="">` : ''}
      <time datetime="${ev.date}">${fmt(ev.date)}</time><h3>${esc((!ru && ev.tEn) || ev.t)}</h3>
      <p>${esc(ev.place)} · ${ev.lat.toFixed(2)}° ${ev.lon.toFixed(2)}°${ev.d ? '<br>' + esc(ev.d) : ''}</p>
      ${s ? `<a class="btn fill" href="${pre}/material/${s.slug}">${ru ? 'Открыть материал' : 'Open material'} →</a>` : ''}`;
    card.hidden = false; $('.x', card).onclick = close; api.focus(ev);
  };
  const openList = list => {
    card.innerHTML = `<button class="x" type="button" aria-label="${ru ? 'Закрыть' : 'Close'}">×</button><h3>${esc(list[0].place)}</h3><ol>${list.sort((a, b) => a.date.localeCompare(b.date)).map(e => `<li><button type="button" data-e="${e.id}"><time>${fmt(e.date)}</time><br>${esc((!ru && e.tEn) || e.t)}</button></li>`).join('')}</ol>`;
    card.hidden = false; $('.x', card).onclick = close;
    $$('[data-e]', card).forEach(b => (b.onclick = () => openEvent(events[+b.dataset.e])));
  };
  const api = createMap({ el: $('#map'), events, stands, lang: RVC.lang, onEvent: openEvent, onList: openList, flat: true });

  // фильтр по территории и периоду
  const reg = $('#mreg'), from = $('#mfrom'), to = $('#mto'), count = $('#mcount');
  const apply = () => {
    const fn = e => (!reg.value || e.region === reg.value) && e.date >= from.value && e.date <= to.value;
    const n = events.filter(fn).length;
    count.textContent = `${n} ${ru ? 'событий' : 'events'}`;
    api.filter(fn);
  };
  reg.addEventListener('change', () => { apply(); api.region(reg.value); });
  from.addEventListener('change', apply); to.addEventListener('change', apply);
  apply();
  const m = location.hash.match(/^#e(\d+)$/);
  if (m && events[+m[1]]) setTimeout(() => openEvent(events[+m[1]]), 600);
}

// ======================================================================
// правки по ОС заказчика (27.11.2026)
// ======================================================================
document.documentElement.classList.add('js');

// --- появление блоков при прокрутке -----------------------------------
const revealEls = $$('[data-reveal], .tl li');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  const watch = (root = document) => $$('[data-reveal], .tl li', root).forEach(el => { if (!el.classList.contains('in')) io.observe(el); });
  watch();
  window.__rvWatchReveal = watch;
} else {
  revealEls.forEach(el => el.classList.add('in'));
}

// --- бесконечная прокрутка хронологии + кнопка как резервный вариант --
const moreLink = $('[data-more]');
if (moreLink) {
  const list = $(moreLink.dataset.list || '.tl');
  let nextUrl = moreLink.getAttribute('href');
  let busy = false;
  const load = async () => {
    if (busy || !nextUrl || !list) return;
    busy = true;
    moreLink.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(nextUrl, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(res.status);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      // сервер отдаёт всю ленту заново — дописываем только то, чего ещё нет
      const known = list.children.length;
      $$('.tl li', doc).forEach((li, i) => { if (i < known) return; li.classList.add('in'); list.appendChild(li); });
      const nxt = $('[data-more]', doc);
      if (nxt && nxt.getAttribute('href') !== nextUrl) {
        nextUrl = nxt.getAttribute('href');
        moreLink.setAttribute('href', nextUrl);
        if (window.__rvWatchReveal) window.__rvWatchReveal();
      } else {
        nextUrl = null;
        moreLink.closest('.loadmore')?.remove();
        $('.infinite-hint')?.remove();
      }
    } catch (e) {
      /* сеть подвела — оставляем кнопку, она работает как обычная ссылка */
      moreLink.removeAttribute('aria-busy');
    }
    busy = false;
  };
  moreLink.addEventListener('click', e => { e.preventDefault(); load(); });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => { if (entries.some(en => en.isIntersecting)) load(); }, { rootMargin: '300px 0px' });
    io.observe(moreLink.closest('.loadmore') || moreLink);
  }
}

// --- лайтбокс: просмотр фото поверх страницы, без перехода ------------
const lbLinks = $$('a[data-lb]');
if (lbLinks.length) {
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.hidden = true;
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = `<div class="lb-top"><span class="lb-title"></span><button class="lb-x" type="button" aria-label="${ru ? 'Закрыть' : 'Close'}">×</button></div>
    <figure class="lb-fig"><button class="lb-arrow lb-prev" type="button" aria-label="${ru ? 'Предыдущее фото' : 'Previous'}">‹</button><img alt=""><button class="lb-arrow lb-next" type="button" aria-label="${ru ? 'Следующее фото' : 'Next'}">›</button></figure>
    <div class="lb-foot"><span class="lb-count"></span><span>${ru ? 'Стрелки ← → на клавиатуре, свайп на телефоне, Esc — закрыть' : 'Arrow keys, swipe on mobile, Esc to close'}</span><a class="lb-mat" href="#" hidden>${ru ? 'Открыть материал' : 'Open material'} →</a></div>`;
  document.body.appendChild(lb);
  const img = $('img', lb), title = $('.lb-title', lb), count = $('.lb-count', lb), matLink = $('.lb-mat', lb);
  let idx = 0, scrollY = 0, lastFocus = null;
  const show = i => {
    idx = (i + lbLinks.length) % lbLinks.length;
    const a = lbLinks[idx];
    const src = a.getAttribute('href');
    img.src = src;
    img.alt = a.dataset.lbTitle || a.getAttribute('aria-label') || '';
    title.textContent = a.dataset.lbTitle || '';
    count.textContent = `${idx + 1} / ${lbLinks.length}`;
    const href = a.dataset.lbHref;
    matLink.hidden = !href;
    if (href) matLink.href = href;
  };
  const open = i => {
    lastFocus = document.activeElement;
    scrollY = window.scrollY;
    show(i);
    lb.hidden = false;
    document.body.classList.add('lb-open');
    lb.style.top = `-${0}px`;
    $('.lb-x', lb).focus();
  };
  const close = () => {
    lb.hidden = true;
    document.body.classList.remove('lb-open');
    img.removeAttribute('src');
    window.scrollTo(0, scrollY);
    lastFocus?.focus?.();
  };
  lbLinks.forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); open(i); }));
  $('.lb-x', lb).addEventListener('click', close);
  $('.lb-prev', lb).addEventListener('click', () => show(idx - 1));
  $('.lb-next', lb).addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-fig')) close(); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') { show(idx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { show(idx - 1); e.preventDefault(); }
  });
  // свайпы на телефоне
  let tx = 0, ty = 0;
  lb.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  lb.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
  }, { passive: true });
}
