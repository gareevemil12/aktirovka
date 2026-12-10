'use strict';

/* Данные готовит GitHub Actions каждые 10 минут — сервера нет.
   Сначала raw (обновляется сразу после коммита), потом Pages, потом копия рядом. */
const SOURCES = [
  'https://raw.githubusercontent.com/gareevemil12/aktirovka/main/data.json',
  'https://gareevemil12.github.io/aktirovka/data.json',
  'data.json'
];

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

let data = null;
let swReady = null;

/* ---------- данные ---------- */

/* Запрашиваем все источники сразу и берём самый свежий:
   raw обновляется моментально, Pages — с задержкой в минуту-две. */
/* Запрашиваем все источники сразу и берём самый свежий:
   raw кэшируется на ~5 минут, Pages — на пару минут,
   а API GitHub отдаёт файл без кэша. */
const API = 'https://api.github.com/repos/gareevemil12/aktirovka/contents/data.json';

async function load() {
  const got = await Promise.all(
    SOURCES.map((u) => fetchJson(u).catch(() => null)).concat(fetchApi().catch(() => null))
  );
  let best = null;
  for (const j of got) {
    if (j && (!best || (j.ts || 0) > (best.ts || 0))) best = j;
  }
  if (best) return best;
  throw new Error('нет связи');
}

async function fetchApi() {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(API + '?ref=main&t=' + Date.now(), {
      cache: 'no-store',
      headers: { 'Accept': 'application/vnd.github.raw' },
      signal: c.signal
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && 'sig' in j) return j;
    throw new Error('пустой ответ');
  } finally {
    clearTimeout(t);
  }
}

async function fetchJson(url) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(url + '?v=' + Date.now(), { cache: 'no-store', signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && 'sig' in j) return j;
    throw new Error('пустой ответ');
  } finally {
    clearTimeout(t);
  }
}

/* ---------- отрисовка ---------- */

function hhmm(ts) {
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function age(ts) {
  const min = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (min < 1) return 'только что';
  if (min < 60) return min + ' мин назад';
  const h = Math.round(min / 60);
  return h + ' ч назад';
}

function render(j) {
  const st = $('status');

  $('when').textContent = 'город проверен ' + hhmm(j.ts || Date.now()) + ' · ' + age(j.ts || Date.now());
  $('when').classList.toggle('old', (Date.now() - (j.ts || 0)) > 25 * 60000);

  if (j.error) {
    st.className = 'card';
    st.innerHTML = '<div class="statusTitle">Не получилось проверить</div>' +
      '<div class="statusSub">' + (j.error || 'нет связи') + '. Данные — с прошлой удачной проверки.</div>';
  } else if (j.active) {
    st.className = 'card on';
    st.innerHTML = '<div class="statusTitle"><span class="dot"></span>Актировка</div>' +
      '<div class="statusSub">' + [j.classes && (j.classes + ' классы'), j.shift, j.at && ('объявлено в ' + j.at)].filter(Boolean).join(' · ') + '</div>';
  } else {
    st.className = 'card';
    st.innerHTML = '<div class="statusTitle"><span class="dot quiet"></span>Актировки нет</div>' +
      '<div class="statusSub">' + (j.date ? 'на ' + j.date : 'по данным города') + ' отмены занятий не объявлено</div>';
  }

  if ((Date.now() - (j.ts || 0)) > 25 * 60000) {
    st.innerHTML += '<p class="stale">Данные давно не обновлялись — ' +
      '<a href="https://sgnorilsk.ru/pogoda/" target="_blank" rel="noopener">проверьте на сайте города</a>.</p>';
  }

  const chips = $('chips');
  if (j.rows && j.rows.length) {
    chips.innerHTML = j.rows.map((r) => '<span>' + esc(r[0]) + ' · ' + esc(r[1]) + '</span>').join('');
    $('districts').classList.remove('hide');
  } else {
    $('districts').classList.add('hide');
  }

  const w = $('weather');
  const hasW = j.now || j.wind || j.temp;
  w.classList.toggle('hide', !hasW);
  if (hasW) {
    $('wNow').textContent = j.now ? j.now.replace('-', '−') + '°' : '—';
    $('wWind').textContent = j.wind || '—';
    $('wTemp').textContent = j.temp ? j.temp.replace(/-/g, '−') + '°' : '—';
  }

  if (j.text) {
    $('official').classList.remove('hide');
    $('officialText').textContent = j.text;
  } else {
    $('official').classList.add('hide');
  }

  renderHistory();
  updateBell();
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ---------- уведомления ---------- */

function canNotify() {
  return 'Notification' in window && 'serviceWorker' in navigator;
}

function updateBell() {
  const card = $('bellCard');
  if (!canNotify()) { card.classList.add('hide'); return; }
  const p = Notification.permission;
  if (p === 'granted') {
    card.classList.add('hide');
    return;
  }
  card.classList.remove('hide');
  const btn = $('bellBtn');
  if (p === 'denied') {
    $('bellText').textContent = 'Уведомления запрещены в настройках сайта. Включите их там — или поставьте приложение.';
    btn.textContent = 'Как включить';
  } else {
    $('bellText').textContent = 'Разрешите — и напишем в шторку, когда занятия отменят.';
    btn.textContent = 'Включить уведомления';
  }
}

async function askNotify() {
  if (!canNotify()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const p = await Notification.requestPermission();
    updateBell();
    return p === 'granted';
  } catch (e) { return false; }
}

async function notify(title, body, tag) {
  if (!canNotify() || Notification.permission !== 'granted') return;
  try {
    const reg = await (swReady || navigator.serviceWorker.ready);
    await reg.showNotification(title, {
      body,
      tag: tag || 'akt',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      vibrate: [200, 90, 200],
      data: { url: './' }
    });
  } catch (e) { /* тихо: не смогли — не страшно */ }
}

/* ---------- история ---------- */

function pushHistory(j) {
  const hist = store.get('akt:hist', []);
  if (!j.sig) return;
  if (hist.length && hist[0].sig === j.sig) {
    hist[0].ts = j.ts;
  } else {
    hist.unshift({ sig: j.sig, ts: j.ts, active: !!j.active, date: j.date, shift: j.shift, classes: j.classes, at: j.at });
    if (hist.length > 40) hist.length = 40;
  }
  store.set('akt:hist', hist);
}

function renderHistory() {
  const hist = store.get('akt:hist', []).slice(0, 6);
  if (!hist.length) { $('history').classList.add('hide'); return; }
  $('history').classList.remove('hide');
  $('histList').innerHTML = hist.map((h) => {
    const d = new Date(h.ts);
    const day = String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0');
    const what = h.active
      ? (h.classes ? h.classes + ' кл.' : 'актировка') + (h.shift ? ' · ' + h.shift : '')
      : 'актировки нет';
    return '<li><em>' + day + ' ' + hhmm(h.ts) + '</em><b>' + esc(what) + '</b></li>';
  }).join('');
}

/* ---------- обновление ---------- */

let busy = false;
let gen = 0;              // номер текущей работы: клик по ↻ отменяет фоновое ожидание
let lastDispatch = Number(store.get('akt:disp', 0)) || 0;

/* Токен умеет только одно: попросить GitHub проверить город прямо сейчас.
   Он ограничен этим репозиторием и разрешением Actions.
   Сам токен лежит в token.js — этот файл не попадает в git. */
const TOKEN = (typeof window !== 'undefined' && window.AKT_TOKEN) || '';
const DISPATCH = 'https://api.github.com/repos/gareevemil12/aktirovka/actions/workflows/data.yml/dispatches';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function triggerCheck() {
  if (!TOKEN) return false;
  try {
    const r = await fetch(DISPATCH, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + TOKEN,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ ref: 'main' })
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

function apply(j) {
  data = j;
  store.set('akt:last', j);
  render(j);
  pushHistory(j);

  const notified = store.get('akt:notified', '');
  if (j.active && j.sig !== notified) {
    store.set('akt:notified', j.sig);
    const body = [j.classes && (j.classes + ' классы'), j.shift, j.at && ('объявлено в ' + j.at)]
      .filter(Boolean).join(' · ') || 'Занятия отменены';
    notify('Актировка', body);
  }
}

/* Просим GitHub проверить город и ждём, пока в файле появится свежее время.
   GitHub не любит частые запросы, поэтому не чаще раза в ~1,5 минуты.
   Возвращает true, если данные обновились. */
async function followUp(baseTs, my, userAsked) {
  if (!TOKEN) return false;

  if (Date.now() - lastDispatch > 90000) {
    lastDispatch = Date.now();
    store.set('akt:disp', lastDispatch);
    if (!(await triggerCheck())) return false;
  }

  const waitMs = userAsked ? 45000 : 40000;
  const start = Date.now();

  while (Date.now() - start < waitMs) {
    await sleep(7000);
    if (my !== gen) return false;          // человек нажал ↻ — его ход
    if (document.hidden) return false;     // свернули страницу — не тратим батарею
    const k = await load().catch(() => null);
    if (k && (k.ts || 0) > baseTs) {
      apply(k);
      return true;
    }
  }
  return false;
}

async function refresh(userAsked) {
  const btn = $('reloadBtn');

  // Нажали ↻, пока фоновая проверка ждала GitHub: отменяем её и начинаем сразу.
  if (busy) {
    if (!userAsked) return null;
    gen++;
  }

  const my = ++gen;
  busy = true;

  let base = data ? (data.ts || 0) : 0;
  let ok = false;

  if (userAsked) {
    btn.classList.add('spin');
    $('when').textContent = 'обновляем…';
  }

  try {
    try {
      const j = await load();
      base = j.ts || 0;
      apply(j);
      ok = true;
    } catch (e) {
      const prev = store.get('akt:last', null);
      if (prev) {
        render(Object.assign({}, prev, { error: 'нет связи' }));
        $('when').textContent = 'нет связи · данные за ' + hhmm(prev.ts);
      } else {
        $('status').className = 'card';
        $('status').innerHTML = '<div class="statusTitle">Нет данных</div>' +
          '<div class="statusSub">Проверьте интернет и нажмите кнопку обновления ↗</div>';
        $('when').textContent = 'нет связи';
      }
    }

    // данные несвежие (или нажали ↻) — просим GitHub проверить город сейчас
    if (ok && (userAsked || Date.now() - base > 2.5 * 60 * 1000)) {
      if (userAsked) $('when').textContent = 'проверяем город…';
      const fresh = await followUp(base, my, userAsked);
      if (my === gen) {
        if (fresh) {
          $('when').textContent = 'город проверен ' + hhmm(data.ts) + ' · ' + age(data.ts);
        } else if (userAsked) {
          $('when').textContent = 'город проверен ' + hhmm(base) + ' · ' + age(base);
        }
      }
    }
  } finally {
    if (my === gen) {
      busy = false;
      btn.classList.remove('spin');
    }
  }

  return ok ? data : null;
}

/* ---------- установка на экран «Домой» ---------- */

let installEvent = null;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  $('installCard').classList.remove('hide');
  $('installBtn').textContent = 'Установить как приложение';
});

window.addEventListener('appinstalled', () => {
  installEvent = null;
  $('installCard').classList.add('hide');
  store.set('akt:installed', true);
});

function installText() {
  if (standalone) return '';
  if (isIOS) return 'В Safari: кнопка «Поделиться» → «На экран „Домой“».';
  return 'Добавьте на экран «Домой» — откроется без адресной строки, как приложение.';
}

async function doInstall() {
  if (installEvent) {
    installEvent.prompt();
    const r = await installEvent.userChoice;
    if (r && r.outcome === 'accepted') store.set('akt:installed', true);
    installEvent = null;
    return;
  }
  if (isIOS) {
    sheet('📲', 'На экран «Домой»', 'В Safari нажмите «Поделиться» (квадрат со стрелкой) → «На экран „Домой“» → «Добавить». Значок появится среди приложений.', 'Понятно');
    return;
  }
  sheet('📲', 'На экран «Домой»', 'Откройте меню браузера (⋮) → «Добавить на главный экран» или «Установить приложение».', 'Понятно');
}

/* ---------- нижний лист ---------- */

function sheet(icon, title, body, okText, okAction) {
  $('sheetIcon').textContent = icon;
  $('sheetTitle').textContent = title;
  $('sheetBody').textContent = body;
  $('sheetOk').textContent = okText || 'Понятно';
  $('sheet').hidden = false;
  $('sheetOk').onclick = async () => {
    $('sheet').hidden = true;
    if (okAction) okAction();
  };
}

async function firstRun() {
  if (store.get('akt:intro', false)) return;
  store.set('akt:intro', true);

  if (canNotify() && Notification.permission === 'default') {
    sheet('🔔', 'Уведомления', 'Разрешите — и мы напишем в шторку, когда занятия отменят из-за мороза.', 'Разрешить', async () => {
      const ok = await askNotify();
      if (ok) setTimeout(() => secondStep(), 400);
      else secondStep();
      if (ok) notify('Уведомления включены', 'Как только объявят актировку — сразу пришлём.');
    });
  } else {
    secondStep();
  }
}

function secondStep() {
  if (standalone || store.get('akt:installed', false)) return;
  sheet('📲', 'Поставить как приложение', installText(), isIOS ? 'Понятно' : 'Установить', () => doInstall());
}

/* ---------- запуск ---------- */

function boot() {
  $('reloadBtn').onclick = () => refresh(true);
  $('bellBtn').onclick = async () => {
    const ok = await askNotify();
    if (!ok && Notification.permission === 'denied') {
      sheet('🔔', 'Уведомления запрещены', 'Откройте настройки сайта в браузере и разрешите уведомления. Или поставьте приложение — в нём уведомления работают всегда.', 'Понятно');
    } else if (ok) {
      notify('Уведомления включены', 'Как только объявят актировку — сразу пришлём.');
    }
  };
  $('installBtn').onclick = doInstall;
  $('moreBtn').onclick = () => {
    const p = $('officialText');
    p.classList.toggle('open');
    $('moreBtn').textContent = p.classList.contains('open') ? 'Свернуть' : 'Показать полностью';
  };
  $('sheetSkip').onclick = () => { $('sheet').hidden = true; };
  $('sheetOk').onclick = () => { $('sheet').hidden = true; };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((r) => { swReady = r; }).catch(() => {});
  }

  $('installText').textContent = installText();
  if (standalone || store.get('akt:installed', false)) $('installCard').classList.add('hide');
  else $('installCard').classList.remove('hide');

  refresh(false).then(firstRun);

  // пока страница открыта — сами тянем свежее каждые 2 минуты
  setInterval(() => { if (!document.hidden) refresh(false); }, 2 * 60 * 1000);

  // вернулись на вкладку — сразу проверяем
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh(false);
  });

  // обновляем «N мин назад» без запроса
  setInterval(() => {
    if (data && !busy) $('when').textContent = 'город проверен ' + hhmm(data.ts) + ' · ' + age(data.ts);
  }, 30 * 1000);
}

document.addEventListener('DOMContentLoaded', boot);
