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
