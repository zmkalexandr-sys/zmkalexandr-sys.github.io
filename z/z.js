/**
 * @file z.js — экран страницы ссылок ZMK (/z/).
 *
 * «#g…» — пропуск гостя или курьера: кнопка «Открыть» по Bluetooth прямо из
 * Chrome на Android (обмен — zmk-guest.js). Остальное — «Скопировать ссылку»
 * для приложения ZMK.
 *
 * [ВАЖНО, 27.12.2026, РЕШЕНИЕ ВЛАДЕЛЬЦА] Экран гостя — как главная кнопка
 * приложения: одна круглая кнопка. Жилец разрешил через интернет — она
 * открывает через интернет (без списка устройств и на iPhone), а Bluetooth —
 * запасной кнопкой ниже; не разрешил — она открывает по Bluetooth. Телефон для
 * связи — администратора объекта, из ссылки; номера ZMK на странице нет.
 *
 * Ключ телефона гостя создаётся при первом заходе и хранится в IndexedDB
 * (неизвлекаемый CryptoKey). Хранилище не работает (инкогнито, запрет) —
 * кнопка не включается: иначе первое открытие «сожгло» бы ссылку ключом,
 * который пропадёт с закрытием вкладки.
 */
(function () {
  'use strict';
  const G = window.ZmkGuest;
  const X = window.ZmkGuestText;
  const S = window.ZmkGuestLink;
  const $ = (id) => document.getElementById(id);
  const DB_NAME = 'zmk-guest';
  const DB_STORE = 'keys';
  const KEEP_AFTER_S = 7 * 86400; // ключ живёт неделю после конца пропуска — и стирается

  // ── Язык страницы ───────────────────────────────────────────────────────
  const LANGS = ['ru', 'kk', 'en'];
  const LANG_KEY = 'zmk-lang';

  /** Язык: выбранный кнопкой, иначе — первый знакомый из языков телефона, иначе русский. */
  function pickLang() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (LANGS.includes(saved)) return saved;
    } catch (e) {
      console.info('[ZMK] выбор языка не прочитан:', e && e.name); // хранилище закрыто — язык телефона
    }
    for (const l of navigator.languages || [navigator.language || '']) {
      const two = String(l).slice(0, 2).toLowerCase();
      if (LANGS.includes(two)) return two;
    }
    return 'ru';
  }
  const LANG = pickLang();

  /** Надпись на языке страницы. @returns {string} */
  const T = (ru, kk, en) => (LANG === 'kk' ? kk : LANG === 'en' ? en : ru);

  /** Кнопки языка и постоянные надписи (в разметке они по-русски). */
  function applyLang() {
    document.documentElement.lang = LANG;
    for (const b of document.querySelectorAll('.langs button')) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === LANG));
      b.addEventListener('click', () => {
        if (b.dataset.lang === LANG) return;
        try {
          localStorage.setItem(LANG_KEY, b.dataset.lang);
        } catch (e) {
          console.info('[ZMK] выбор языка не записан:', e && e.name);
          return; // без хранилища перезагрузка вернула бы прежний язык
        }
        location.reload(); // адрес с «#…» остаётся тем же
      });
    }
    const put = (id, text) => { $(id).textContent = text; };
    document.title = T('Ссылка ZMK', 'ZMK сілтемесі', 'ZMK link');
    put('gkind', T('Пропуск', 'Рұқсатнама', 'Pass'));
    put('gtitle', T('Ворота', 'Қақпа', 'Gate')); // название из ссылки поставит guestMain
    put('gcopy', T('Скопировать ссылку', 'Сілтемені көшіру', 'Copy the link'));
    put('gonce', T('Ссылка сработает только на одном телефоне.', 'Сілтеме тек бір телефонда жұмыс істейді.', 'The link works on one phone only.'));
    put('cstep2', T('Откройте приложение ZMK → «Добавить устройство» → «Есть ссылка ZMK» → «Вставить».',
      'ZMK қолданбасын ашыңыз → «Құрылғы қосу» → «ZMK сілтемесі бар» → «Қою».',
      'Open the ZMK app → “Add a device” → “I have a ZMK link” → “Paste”.'));
    put('ctitle', T('Ссылка ZMK', 'ZMK сілтемесі', 'ZMK link'));
    put('lead', T('Эта ссылка открывается в приложении ZMK, а не в браузере.', 'Бұл сілтеме браузерде емес, ZMK қолданбасында ашылады.',
      'This link opens in the ZMK app, not in the browser.'));
    put('cstep1', T('Нажмите «Скопировать ссылку».', '«Сілтемені көшіру» батырмасын басыңыз.', 'Tap “Copy the link”.'));
    put('copy', T('Скопировать ссылку', 'Сілтемені көшіру', 'Copy the link'));
    put('play', T('Нет приложения? ZMK в Google Play', 'Қолданба жоқ па? ZMK — Google Play-де', 'No app? ZMK on Google Play'));
  }

  // ── Экран гостя: кнопка и её состояния ──────────────────────────────────
  /** Значки — те же линии, что у приложения (ZmkGlyph, zmk_look.dart), в квадрате 24×24. */
  const GLYPH = {
    gate: '<g transform="translate(0 -1.25)"><path d="M3.5 20.5v-12A1.5 1.5 0 0 1 5 7h2.5A1.5 1.5 0 0 1 9 8.5v12M2 20.5h8.5M9 9.1h11.1a1.4 1.4 0 0 1 0 2.8H9M13 9.1l-1.15 2.8M17 9.1l-1.15 2.8"/><circle cx="6.25" cy="10.5" r="1"/></g>',
    door: '<rect x="5" y="2" width="14" height="20" rx="1.5"/><circle cx="15.3" cy="12.4" r=".9" fill="currentColor"/>',
    gates: '<path d="M3.5 21V5M20.5 21V5M2.5 5h2M19.5 5h2M2 21h20M3.5 8.5q8.5 4 17 0M3.5 18.5h17M12 10.5v8M7.25 9.9v8.6M16.75 9.9v8.6"/>',
    switch: '<path d="M9 16.2C9 14.4 5.5 12.8 5.5 9.3a6.5 6.5 0 0 1 13 0c0 3.5-3.5 5.1-3.5 6.9zM9.2 19h5.6M10.2 21.6h3.6"/>',
    check: '<path stroke-width="3" d="M4 12.5 9.5 18 20 6"/>',
    net: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"/>',
    ble: '<path d="M7 8l10 8-5 4V4l5 4L7 16"/>',
  };
  /** Вид устройства из ссылки (0…3) → цвет, значок, слова. */
  const KINDS = ['gate', 'door', 'gates', 'switch'];
  let kind = 'gate';

  /** Значок в элемент. Рисунки — только из [GLYPH], данных ссылки в них нет. */
  function glyph(el, name) {
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + GLYPH[name] + '</svg>';
    el.hidden = false;
  }

  /** Надпись кнопки в покое — как в приложении. */
  const idleLabel = () => (kind === 'switch' ? T('ВКЛ / ВЫКЛ', 'ҚОСУ / ӨШІРУ', 'ON / OFF') : T('ОТКРЫТЬ', 'АШУ', 'OPEN'));

  /**
   * Состояние кнопки: 'idle' — ждёт, 'work' — идёт обмен, 'done' — открыто,
   * 'fail' — отказ, 'off' — из этого браузера не открыть.
   * @param {string} m @param {string} [label] Надпись; нет — обычная.
   */
  function mode(m, label) {
    document.body.dataset.mode = m;
    $('glabel').textContent = label || idleLabel();
    const icon = $('gicon');
    if (m === 'done') glyph(icon, 'check');
    else if (kind === 'switch' && m !== 'work') glyph(icon, 'switch');
    else icon.hidden = true;
  }

  /** Текст и вид строки под кнопкой. @param {string} [cls] '', 'ok', 'bad', 'warn', 'work' */
  function state(text, cls) {
    const s = $('gstate');
    s.className = 'chip' + (cls ? ' ' + cls : '');
    s.textContent = text;
    s.hidden = !text;
  }

  /** Отказ: оранжевая кнопка и причина словами. */
  function fail(text) {
    mode('fail');
    state(text, 'bad');
  }

  // ── Копирование ссылки (общая часть) ────────────────────────────────────
  /**
   * Копирует адрес страницы целиком. Запасной путь — выделение текста.
   * @param {function(boolean): void} done
   */
  function copyLink(done) {
    const link = location.href;
    const fallback = () => {
      const raw = $('raw');
      try {
        raw.value = link;
        raw.select();
        raw.setSelectionRange(0, link.length);
        done(document.execCommand('copy'));
      } catch (e) {
        console.warn('[ZMK] копирование не вышло:', e && e.name);
        done(false);
      }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(link).then(() => done(true), fallback);
    } else {
      fallback();
    }
  }

  /** Ссылки для приложения: «Скопировать ссылку». */
  function copyMain() {
    const msg = $('msg');
    const btn = $('copy');
    if (!location.hash || location.hash.length < 2) {
      btn.disabled = true;
      msg.className = 'note bad';
      msg.textContent = T('Ссылка неполная — попросите прислать её заново целиком.', 'Сілтеме толық емес — оны толығымен қайта жіберуді сұраңыз.',
        'The link is incomplete — ask for it to be sent again in full.');
      return;
    }
    // [MAX-r9] Ссылка «заявка из дома» (q) вставляется в настройки ворот, где
    // уже есть код дома: заявке нужен код дома, новое устройство его не знает.
    const ask = location.hash.charAt(1) === 'q';
    const where = ask
      ? T('ZMK → ⚙ ворот (где уже есть код дома) → «Есть ссылка ZMK» → «Вставить»',
        'ZMK → үй коды бар қақпаның ⚙ → «ZMK сілтемесі бар» → «Қою»',
        'ZMK → ⚙ of the gate that already has the house code → “I have a ZMK link” → “Paste”')
      : T('ZMK → «Добавить устройство» → «Есть ссылка ZMK» → «Вставить»',
        'ZMK → «Құрылғы қосу» → «ZMK сілтемесі бар» → «Қою»',
        'ZMK → “Add a device” → “I have a ZMK link” → “Paste”');
    if (ask) {
      $('lead').textContent = T('Это ссылка для заявки на пропуск из дома. Она открывается в приложении ZMK.',
        'Бұл — үйден рұқсатнамаға өтінім беру сілтемесі. Ол ZMK қолданбасында ашылады.',
        'This is a link to request a pass from home. It opens in the ZMK app.');
    }
    $('cstep2').textContent = T('Откройте ' + where + '.', where + ' ашыңыз.', 'Open ' + where + '.');
    btn.addEventListener('click', () =>
      copyLink((ok) => {
        msg.className = ok ? 'note ok' : 'note bad';
        msg.textContent = ok
          ? T('Скопировано. Теперь откройте ' + where + '.', 'Көшірілді. Енді ' + where + ' ашыңыз.', 'Copied. Now open ' + where + '.')
          : T('Не удалось скопировать. Нажмите и удерживайте адрес в строке браузера → «Копировать».',
            'Көшіру мүмкін болмады. Браузер жолындағы мекенжайды басып ұстап тұрыңыз → «Көшіру».',
            'Could not copy. Press and hold the address in the browser bar → “Copy”.');
      }),
    );
  }

  // ── Хранилище ключей (IndexedDB) ────────────────────────────────────────
  /** @returns {Promise<IDBDatabase>} */
  function dbOpen() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB нет'));
        return;
      }
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('IndexedDB не открылась'));
      r.onblocked = () => reject(new Error('IndexedDB занята другой вкладкой'));
    });
  }

  /**
   * Одна операция с хранилищем.
   * @param {IDBDatabase} db @param {'readonly'|'readwrite'} mode
   * @param {function(IDBObjectStore): IDBRequest} op
   */
  function dbDo(db, mode, op) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, mode);
      const req = op(tx.objectStore(DB_STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB: сбой'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB: отменено'));
    });
  }

  /** Стирает ключи пропусков, кончившихся больше недели назад. */
  async function dbSweep(db) {
    const now = G.phoneGateNow();
    const keys = await dbDo(db, 'readonly', (s) => s.getAllKeys());
    for (const k of keys) {
      const v = await dbDo(db, 'readonly', (s) => s.get(k));
      if (!v || typeof v.notAfter !== 'number' || v.notAfter + KEEP_AFTER_S < now) {
        await dbDo(db, 'readwrite', (s) => s.delete(k));
      }
    }
  }

  /**
   * Ключ этого телефона для пропуска: есть — тот же, нет — новый (и сразу в
   * хранилище, с чтением обратно: ключ, который не сохранился, не годится).
   * @returns {Promise<{privateKey: CryptoKey, pub: Uint8Array, bound: boolean, used: number}>}
   */
  async function keyFor(db, id, notAfter) {
    const old = await dbDo(db, 'readonly', (s) => s.get(id));
    if (old && old.privateKey && old.pub instanceof Uint8Array && old.pub.length === G.C.PUB_LEN) {
      return { privateKey: old.privateKey, pub: old.pub, bound: !!old.bound,
        used: Number.isInteger(old.used) && old.used > 0 ? old.used : 0 };
    }
    const k = await G.newKey(crypto.subtle);
    const rec = { privateKey: k.privateKey, publicKey: k.publicKey, pub: k.pub, bound: false, notAfter,
      created: Date.now() };
    await dbDo(db, 'readwrite', (s) => s.put(rec, id));
    const back = await dbDo(db, 'readonly', (s) => s.get(id));
    if (!back || !back.privateKey || !G.equal(back.pub, k.pub)) throw new Error('ключ не сохранился');
    return { privateKey: k.privateKey, pub: k.pub, bound: false, used: 0 };
  }

  /**
   * Плата приняла пропуск: он привязан к этому телефону, и открытий стало на
   * одно меньше. Только для надписей — решает и считает плата.
   * @returns {Promise<number>} Сколько раз открывали с этого телефона.
   */
  async function noteUse(db, id) {
    const v = await dbDo(db, 'readonly', (s) => s.get(id));
    if (!v) return 0;
    v.bound = true;
    v.used = (Number.isInteger(v.used) && v.used > 0 ? v.used : 0) + 1;
    await dbDo(db, 'readwrite', (s) => s.put(v, id));
    return v.used;
  }

  // ── Почему не открыть из этого браузера ─────────────────────────────────
  /** @returns {string|null} Текст причины или null — можно. */
  function whyNoBluetooth() {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (navigator.bluetooth && typeof navigator.bluetooth.requestDevice === 'function') return null;
    if (ios) {
      return T('На iPhone браузер не умеет Bluetooth — эта ссылка открывает ворота только с Android. Попросите того, кто прислал ссылку, открыть вам ворота.',
        'iPhone браузері Bluetooth-пен жұмыс істемейді — бұл сілтеме қақпаны тек Android-пен ашады. Сілтемені жіберген адамнан қақпаны ашып беруін сұраңыз.',
        'The iPhone browser cannot use Bluetooth — this link opens the gate only with Android. Ask the person who sent the link to open the gate for you.');
    }
    if (/; wv\)|FBAN|FBAV|Instagram|Line\//.test(ua)) {
      return T('Ссылка открылась внутри мессенджера. Нажмите ⋮ → «Открыть в Chrome» (или скопируйте ссылку и вставьте в Chrome).',
        'Сілтеме мессенджердің ішінде ашылды. ⋮ → «Chrome-да ашу» басыңыз (немесе сілтемені көшіріп, Chrome-ға қойыңыз).',
        'The link opened inside the messenger. Tap ⋮ → “Open in Chrome” (or copy the link and paste it into Chrome).');
    }
    return T('Этот браузер не умеет Bluetooth. Откройте ссылку в Google Chrome на Android.',
      'Бұл браузер Bluetooth-пен жұмыс істемейді. Сілтемені Android-тағы Google Chrome-да ашыңыз.',
      'This browser cannot use Bluetooth. Open the link in Google Chrome on Android.');
  }

  /**
   * Текст ошибки обмена.
   * @param {*} e
   * @param {string} ble
   */
  function errorText(e, ble) {
    const pick = pickName(ble);
    const again = T('Нажмите снова.', 'Қайта басыңыз.', 'Tap again.');
    if (e instanceof G.ZmkGuestError) {
      switch (e.code) {
        case 'gate':
          return T('Это другие ворота. Нажмите «Открыть» снова и выберите ' + pick + '.', 'Бұл басқа қақпа. «Ашу» батырмасын қайта басып, ' + pick + ' таңдаңыз.',
            'This is another gate. Tap “Open” again and choose ' + pick + '.');
        case 'old':
          return T('Ворота ещё не обновлены для пропусков гостей. Попросите жильца открыть вам.',
            'Қақпа қонақ рұқсатнамалары үшін әлі жаңартылмаған. Тұрғыннан ашып беруін сұраңыз.',
            'The gate is not updated for guest passes yet. Ask the resident to open it for you.');
        case 'unclaimed':
          return T('Ворота ещё не настроены администратором.', 'Қақпаны әкімші әлі баптамаған.', 'The administrator has not set up the gate yet.');
        case 'timeout':
          return T('Ворота не ответили. Подойдите ближе и нажмите снова.', 'Қақпа жауап бермеді. Жақынырақ келіп, қайта басыңыз.',
            'The gate did not answer. Come closer and tap again.');
        // [ВАЖНО, 14.12.2026, MAX-r8] Через интернет — итоги посредника.
        case 'net':
          return T('Нет интернета или сервер ZMK недоступен. Проверьте интернет и нажмите снова.',
            'Интернет жоқ немесе ZMK сервері қолжетімсіз. Интернетті тексеріп, қайта басыңыз.',
            'No internet or the ZMK server is unreachable. Check the internet and tap again.');
        case 'st-' + G.ST.NOBOARD:
          return T('Сервер не знает эти ворота. Попросите жильца открыть вам.', 'Сервер бұл қақпаны білмейді. Тұрғыннан ашып беруін сұраңыз.',
            'The server does not know this gate. Ask the resident to open it for you.');
        case 'st-' + G.ST.OFFLINE:
          return T('Ворота сейчас не на связи с интернетом. Откройте у ворот (Android, Bluetooth) или попросите жильца.',
            'Қақпа қазір интернетте емес. Қақпа жанында ашыңыз (Android, Bluetooth) немесе тұрғыннан сұраңыз.',
            'The gate is offline now. Open it at the gate (Android, Bluetooth) or ask the resident.');
        case 'st-' + G.ST.BUSY:
        case 'st-' + G.ST.RATE:
          return T('Ворота заняты. Подождите пару секунд и нажмите снова.', 'Қақпа бос емес. Бірнеше секунд күтіп, қайта басыңыз.',
            'The gate is busy. Wait a couple of seconds and tap again.');
        case 'st-' + G.ST.TIMEOUT:
          return T('Ворота не ответили. Возможно, уже открылись — посмотрите. Нет — нажмите снова.',
            'Қақпа жауап бермеді. Ашылып қойған болуы мүмкін — қараңыз. Ашылмаса — қайта басыңыз.',
            'The gate did not answer. It may have opened already — look. If not, tap again.');
        case 'st-' + G.ST.CLOSED: return T('Связь прервалась. ', 'Байланыс үзілді. ', 'Connection lost. ') + again;
        default: return T('Непонятный ответ ворот. ', 'Қақпаның жауабы түсініксіз. ', 'Unclear answer from the gate. ') + again;
      }
    }
    const name = e && e.name;
    if (name === 'NotFoundError') {
      return T('Ворота не выбраны. Нажмите «Открыть» и выберите ' + pick + '. Нет в списке — подойдите ближе; если кто-то рядом открывает с телефона, подождите полминуты.',
        'Қақпа таңдалмады. «Ашу» батырмасын басып, ' + pick + ' таңдаңыз. Тізімде жоқ болса — жақынырақ келіңіз; жақын маңда біреу телефонмен ашып жатса, жарты минут күтіңіз.',
        'No gate chosen. Tap “Open” and choose ' + pick + '. Not in the list — come closer; if someone nearby is opening from a phone, wait half a minute.');
    }
    if (name === 'NetworkError') {
      return T('Связь с воротами прервалась. Подойдите ближе и нажмите снова.', 'Қақпамен байланыс үзілді. Жақынырақ келіп, қайта басыңыз.',
        'Connection to the gate was lost. Come closer and tap again.');
    }
    if (name === 'SecurityError' || name === 'NotAllowedError') {
      return T('Браузер не дал доступ к Bluetooth. Разрешите «Устройства поблизости» для Chrome и нажмите снова.',
        'Браузер Bluetooth-қа рұқсат бермеді. Chrome үшін «Жақын маңдағы құрылғылар» рұқсатын беріп, қайта басыңыз.',
        'The browser has no access to Bluetooth. Allow “Nearby devices” for Chrome and tap again.');
    }
    if (name === 'NotSupportedError') {
      return T('Bluetooth на этом телефоне недоступен для браузера.', 'Бұл телефонда браузер Bluetooth-ты пайдалана алмайды.',
        'Bluetooth is not available to the browser on this phone.');
    }
    return T('Не получилось. Включите Bluetooth и нажмите снова.', 'Болмады. Bluetooth қосып, қайта басыңыз.', 'It did not work. Turn on Bluetooth and tap again.');
  }

  /** Имя ворот в списке браузера — в кавычках; неизвестно — «ворота ZMK». */
  function pickName(ble) {
    return ble ? T('«' + ble + '»', '«' + ble + '»', '“' + ble + '”') : T('ворота ZMK', 'ZMK қақпасын', 'the ZMK gate');
  }

  // ── Пропуск гостя ───────────────────────────────────────────────────────
  const DONE_MS = 5000; // «Открыто» на кнопке; нажатие за это время сожгло бы ещё одно открытие

  /** Кому звонить, если не открывается: администратор объекта; его номера в ссылке нет — тот, кто прислал. */
  function helpBlock(digits) {
    const box = $('ghelptext');
    box.textContent = '';
    if (digits) {
      const m = /^7([0-9]{3})([0-9]{3})([0-9]{2})([0-9]{2})$/.exec(digits);
      box.textContent = T('Не открывается? Позвоните администратору', 'Ашылмай ма? Әкімшіге қоңырау шалыңыз', 'Not opening? Call the administrator');
      $('gcalltext').textContent = m ? '+7 ' + m.slice(1).join(' ') : '+' + digits;
      $('gcall').href = 'tel:+' + digits;
      $('gwa').href = 'https://wa.me/' + digits;
      $('ghelpbtns').hidden = false;
    } else {
      box.textContent = T('Не открывается? Напишите тому, кто прислал ссылку.', 'Ашылмай ма? Сілтемені жіберген адамға жазыңыз.',
        'Not opening? Message the person who sent the link.');
    }
    $('ghelp').hidden = false;
  }

  /**
   * [ВАЖНО, 27.12.2026] Короткая ссылка «#s»: пропуск — с сервера ZMK (шифр;
   * ключ — в самой ссылке). Забранный остаётся в этом браузере до конца срока:
   * второй раз страница откроется, даже если сервер молчит.
   * @param {Uint8Array} k 16 байт из ссылки.
   */
  async function shortMain(k) {
    $('copyview').hidden = true;
    $('guest').hidden = false;
    $('gonce').hidden = true;
    glyph($('gtile'), kind);
    $('gopen').disabled = true;
    if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
      mode('off');
      state(T('Откройте ссылку по https:// в Google Chrome.', 'Сілтемені Google Chrome-да https:// арқылы ашыңыз.', 'Open the link over https:// in Google Chrome.'), 'bad');
      return;
    }
    mode('work', T('СВЯЗЬ', 'БАЙЛАНЫС', 'CONNECTING'));
    state(T('Загружаю пропуск…', 'Рұқсатнама жүктелуде…', 'Loading the pass…'), 'work');
    let db = null;
    let payload = null;
    let id = '';
    try {
      if (k.length !== S.KEY_LEN) throw new G.ZmkGuestError('link', 'ключ короткой ссылки');
      id = 's:' + G.hex(await S.idOf(k, crypto.subtle));
      try {
        db = await dbOpen();
        const old = await dbDo(db, 'readonly', (s) => s.get(id));
        if (old && old.payload instanceof Uint8Array) payload = old.payload;
      } catch (e) {
        console.warn('[ZMK] хранилище:', e && e.message); // не помнит — спросим сервер; о самом хранилище скажет guestMain
      }
      if (payload === null) {
        payload = await S.load(k, crypto.subtle);
        const g = (await G.parseGuestPayload(S.split(payload).core, crypto.subtle)).g;
        if (db !== null) {
          try {
            await dbDo(db, 'readwrite', (s) => s.put({ payload, notAfter: g.notAfter }, id));
          } catch (e) {
            console.warn('[ZMK] пропуск не запомнился:', e && e.message);
          }
        }
      }
    } catch (e) {
      console.warn('[ZMK] короткая ссылка:', e && e.code, e && e.message);
      const code = e instanceof G.ZmkGuestError ? e.code : 'net';
      mode('off');
      if (code === 'gone') {
        state(T('Срок ссылки закончился. Попросите новую у того, кто её прислал.', 'Сілтеме мерзімі бітті. Жіберген адамнан жаңасын сұраңыз.',
          'The link has expired. Ask the person who sent it for a new one.'), 'bad');
        return;
      }
      if (code === 'link') {
        state(T('Ссылка испорчена — попросите прислать её заново целиком.', 'Сілтеме бүлінген — оны толығымен қайта жіберуді сұраңыз.',
          'The link is damaged — ask for it to be sent again in full.'), 'bad');
        return;
      }
      state(code === 'busy'
        ? T('Слишком много запросов. Подождите минуту.', 'Сұраныс тым көп. Бір минут күтіңіз.', 'Too many requests. Wait a minute.')
        : T('Нет интернета или сервер ZMK недоступен. Проверьте интернет.', 'Интернет жоқ немесе ZMK сервері қолжетімсіз. Интернетті тексеріңіз.',
          'No internet or the ZMK server is unreachable. Check the internet.'), 'bad');
      const again = $('galt');
      again.textContent = T('Попробовать ещё раз', 'Қайталап көру', 'Try again');
      again.hidden = false;
      again.onclick = () => {
        again.hidden = true;
        again.onclick = null;
        run(shortMain(k));
      };
      return;
    }
    $('gonce').hidden = false;
    await guestMain(payload);
  }

  /** @param {Uint8Array} payload Байты ссылки после «#g». */
  async function guestMain(payload) {
    $('copyview').hidden = true;
    $('guest').hidden = false;
    const btn = $('gopen');
    const alt = $('galt');
    glyph($('gtile'), kind);
    mode('off');
    if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
      state(T('Откройте ссылку по https:// в Google Chrome.', 'Сілтемені Google Chrome-да https:// арқылы ашыңыз.', 'Open the link over https:// in Google Chrome.'), 'bad');
      return;
    }
    let link;
    try {
      const hint = S.split(payload);
      link = { ...(await G.parseGuestPayload(hint.core, crypto.subtle)), kind: hint.kind, help: hint.help };
    } catch (e) {
      console.warn('[ZMK] ссылка не разобралась:', e && e.message);
      state(T('Ссылка испорчена — попросите прислать её заново целиком.', 'Сілтеме бүлінген — оны толығымен қайта жіберуді сұраңыз.',
        'The link is damaged — ask for it to be sent again in full.'), 'bad');
      return;
    }
    kind = KINDS[link.kind] || 'gate';
    document.body.dataset.kind = kind;
    glyph($('gtile'), kind);
    mode('off');
    const courier = link.g.type === G.C.TYPE_COURIER;
    const title = courier ? T('Пропуск курьера', 'Курьер рұқсатнамасы', 'Courier pass') : T('Пропуск гостя', 'Қонақ рұқсатнамасы', 'Guest pass');
    $('gkind').textContent = courier ? T('Курьер', 'Курьер', 'Courier') : T('Гость', 'Қонақ', 'Guest');
    $('gkind').hidden = false;
    $('gtitle').textContent = link.label || title;
    document.title = title + (link.label ? ' · ' + link.label : '');
    const till = X.gateTimeText(link.g.notAfter, LANG);
    $('guntil').textContent = T('Пропуск до ' + till, 'Жарамды: ' + till + ' дейін', 'Pass valid until ' + till);
    helpBlock(link.help);
    /** Сколько открытий осталось — по счёту этого телефона (решает плата). */
    const left = (used) => {
      if (!link.g.maxUses) return;
      $('gleft').textContent = T('Осталось открытий: ', 'Қалған ашу саны: ', 'Openings left: ') + Math.max(0, link.g.maxUses - used);
      $('gleft').hidden = false;
    };
    left(0);
    const late = G.phoneGateNow() > link.g.notAfter + 300;

    // [ВАЖНО, 14.12.2026, MAX-r8, РЕШЕНИЕ ВЛАДЕЛЬЦА] Жилец разрешил через
    // интернет — открывается с любого телефона. Нет — только Bluetooth в Chrome
    // на Android.
    const remote = G.remoteAllowed(link.g);
    const why = whyNoBluetooth();
    const route = $('groute');
    /** Какой связью открывает большая кнопка. */
    const showRoute = (net) => {
      const i = document.createElement('span');
      glyph(i, net ? 'net' : 'ble');
      i.style.display = 'contents';
      route.replaceChildren(i, net ? T('Через интернет', 'Интернет арқылы', 'Over the internet') : T('По Bluetooth', 'Bluetooth арқылы', 'Over Bluetooth'));
    };
    if (why !== null && !remote) {
      state(why, 'warn');
      $('gcopy').hidden = false;
      $('gcopy').addEventListener('click', () =>
        copyLink((ok) => state(ok
          ? T('Ссылка скопирована. Вставьте её в Chrome.', 'Сілтеме көшірілді. Оны Chrome-ға қойыңыз.', 'Link copied. Paste it into Chrome.')
          : T('Не удалось скопировать — удерживайте адрес в строке браузера.', 'Көшіру мүмкін болмады — браузер жолындағы мекенжайды басып ұстаңыз.',
            'Could not copy — press and hold the address in the browser bar.'), ok ? 'ok' : 'bad')));
      return;
    }
    showRoute(remote);

    const id = G.hex(link.g.issuer) + ':' + link.g.serial;
    let db;
    let key;
    try {
      db = await dbOpen();
      await dbSweep(db);
      key = await keyFor(db, id, link.g.notAfter);
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().then(
          (p) => console.info('[ZMK] хранилище стойкое:', p),
          (e) => console.warn('[ZMK] persist:', e && e.name),
        );
      }
    } catch (e) {
      console.warn('[ZMK] хранилище:', e && e.message);
      state(T('Браузер не сохраняет данные (режим инкогнито?). Откройте ссылку в обычной вкладке браузера — иначе пропуск привяжется к ключу, который пропадёт.',
        'Браузер деректерді сақтамайды (инкогнито режимі ме?). Сілтемені браузердің кәдімгі қойындысында ашыңыз — әйтпесе рұқсатнама жоғалып кететін кілтке байланады.',
        'The browser does not save data (incognito mode?). Open the link in a normal tab — otherwise the pass binds to a key that will be lost.'), 'bad');
      return;
    }
    const boundText = T('Пропуск привязан к этому телефону.', 'Рұқсатнама осы телефонға байланған.', 'The pass is bound to this phone.');
    if (key.bound) $('gonce').textContent = boundText;
    left(key.used);

    /** Что сказать, пока ничего не нажали. */
    const ready = () => (remote
      ? (kind === 'switch'
        ? T('Нажмите, чтобы переключить', 'Ауыстыру үшін басыңыз', 'Tap to switch')
        : kind === 'door'
          ? T('Нажмите, когда будете у двери', 'Есік жанында болғанда басыңыз', 'Tap when you are at the door')
          : T('Нажмите, когда подъехали', 'Жақындағанда басыңыз', 'Tap when you have arrived'))
      : T('Включите Bluetooth, нажмите и выберите ' + pickName(link.ble), 'Bluetooth қосып, батырманы басыңыз да, ' + pickName(link.ble) + ' таңдаңыз',
        'Turn on Bluetooth, tap and choose ' + pickName(link.ble)));
    mode('idle');
    if (late) {
      state(T('Срок пропуска, похоже, закончился — можно попробовать.', 'Рұқсатнама мерзімі біткен сияқты — көріп көруге болады.',
        'The pass seems to have expired — you can still try.'), 'warn');
    } else {
      state(ready());
    }

    let busy = false;
    /** Обе кнопки — недоступны, пока идёт обмен. */
    function lock(on) {
      busy = on;
      btn.disabled = on;
      alt.disabled = on;
    }
    const step = (label, text) => {
      mode('work', label);
      state(text, 'work');
    };
    /** Итог платы — на экран; принят — ссылка привязана к этому телефону. */
    async function done(r) {
      const t = X.replyText(r, link.ble, LANG, kind);
      if (r.code === G.R.OK) {
        // Счёт — до паузы: закроют страницу — он уже записан. Сбой записи
        // открытому шлагбауму не мешает.
        try {
          left(await noteUse(db, id));
        } catch (e) {
          console.warn('[ZMK] счёт открытий не записан:', e && e.message);
        }
        $('gonce').textContent = boundText;
      } else if (r.code === G.R.USES) {
        left(link.g.maxUses);
      }
      if (!t.ok) {
        fail(t.text);
        return;
      }
      if (r.relay !== G.RELAY.OK) { // уже открыто или закрывается — не отказ, но и не «открыто»
        mode('idle');
        state(t.text, 'warn');
        return;
      }
      alt.classList.remove('hot');
      mode('done', kind === 'switch' ? T('ГОТОВО', 'ДАЙЫН', 'DONE') : T('ОТКРЫТО', 'АШЫЛДЫ', 'OPEN'));
      state(t.text, 'ok');
      if (typeof navigator.vibrate === 'function') navigator.vibrate(60);
      await new Promise((ok) => { setTimeout(ok, DONE_MS); });
      const now = new Date();
      now.setTime(now.getTime() - DONE_MS);
      const at = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      mode('idle');
      state(kind === 'switch' ? T('Сработало в ' + at, at + ' орындалды', 'Done at ' + at) : T('Открыто в ' + at, at + ' ашылды', 'Opened at ' + at));
    }

    /** Через интернет: любой телефон, без списка устройств. */
    async function byNet() {
      const ch = new G.RelayChannel(link.g.group, G.singleGate(link.g.gates));
      let r = null;
      try {
        step(T('СВЯЗЬ', 'БАЙЛАНЫС', 'CONNECTING'), T('Открываю через интернет…', 'Интернет арқылы ашып жатырмын…', 'Opening over the internet…'));
        r = await G.openWithLink(ch, link, key, crypto.subtle);
      } catch (e) {
        console.warn('[ZMK] через интернет:', e && e.code, e && e.message);
        fail(errorText(e, link.ble));
      } finally {
        // [НАЙДЕНО ПРИ ПРОВЕРКЕ, 27.12.2026] Место на плате (их два) освобождаем
        // сразу, а не после пяти секунд «Открыто»: иначе третий телефон в эти
        // секунды получал бы «занято». Человек закрытия не ждёт.
        ch.close().catch((e) => console.warn('[ZMK] сеанс не закрылся:', e && e.message));
      }
      if (r !== null) await done(r);
      // Через интернет не вышло, а рядом можно — показать, чем ещё открыть.
      alt.classList.toggle('hot', !alt.hidden && document.body.dataset.mode === 'fail');
    }

    /** По Bluetooth: Chrome на Android, у самых ворот. */
    async function byBluetooth() {
      let device = null;
      try {
        step(T('ВЫБОР', 'ТАҢДАУ', 'CHOOSE'), T('Выберите в списке ' + pickName(link.ble), 'Тізімнен ' + pickName(link.ble) + ' таңдаңыз', 'Choose ' + pickName(link.ble) + ' in the list'));
        // Первым делом — список устройств: браузер требует, чтобы это было
        // прямо от нажатия, без ожиданий перед ним.
        device = await navigator.bluetooth.requestDevice({ filters: [{ services: [G.C.SVC_UUID] }] });
        step(T('СВЯЗЬ', 'БАЙЛАНЫС', 'CONNECTING'), T('Подключаюсь…', 'Қосылып жатырмын…', 'Connecting…'));
        const server = await device.gatt.connect();
        const svc = await server.getPrimaryService(G.C.SVC_UUID);
        const chr = await svc.getCharacteristic(G.C.CHR_PASS_UUID);
        const ch = new G.Channel({ write: (c) => chr.writeValueWithResponse(c) });
        chr.addEventListener('characteristicvaluechanged', (ev) => {
          const v = ev.target.value;
          ch.onNotify(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        });
        await chr.startNotifications();
        step(T('ОТКРЫВАЮ', 'АШЫЛУДА', 'OPENING'), T('Проверяю пропуск…', 'Рұқсатнаманы тексеріп жатырмын…', 'Checking the pass…'));
        const r = await G.openWithLink(ch, link, key, crypto.subtle);
        if (device.gatt.connected) device.gatt.disconnect(); // ворота снова видны другим
        await done(r);
      } catch (e) {
        console.warn('[ZMK] открыть:', e && (e.code || e.name), e && e.message);
        fail(errorText(e, link.ble));
      } finally {
        if (device && device.gatt && device.gatt.connected) device.gatt.disconnect();
      }
    }

    /** Одно нажатие — один разговор с воротами. */
    const press = (how) => async () => {
      if (busy) return;
      lock(true);
      try {
        await how();
      } finally {
        lock(false);
      }
    };
    btn.addEventListener('click', press(remote ? byNet : byBluetooth));
    if (remote && why === null) {
      const i = document.createElement('span');
      glyph(i, 'ble');
      i.style.display = 'contents';
      alt.replaceChildren(i, T('Рядом — по Bluetooth', 'Жанында — Bluetooth арқылы', 'Nearby — over Bluetooth'));
      alt.hidden = false;
      alt.addEventListener('click', press(byBluetooth));
    }
    lock(false);
  }

  /** Непредвиденный сбой экрана — словами, а не молчащей кнопкой. @param {Promise<void>} p */
  function run(p) {
    p.catch((e) => {
      console.error('[ZMK] страница гостя:', e);
      mode('off');
      state(T('Сбой страницы. Обновите её.', 'Бет қатесі. Оны жаңартыңыз.', 'Page error. Reload it.'), 'bad');
    });
  }

  /** Скрипты страницы не догрузились (слабая связь у ворот) — сказать и дать обновить. */
  function halfLoaded() {
    $('ctitle').textContent = T('Страница загрузилась не полностью', 'Бет толық жүктелмеді', 'The page did not load completely');
    $('lead').textContent = T('Проверьте интернет и обновите страницу.', 'Интернетті тексеріп, бетті жаңартыңыз.', 'Check the internet and reload the page.');
    $('steps').hidden = true;
    $('play').hidden = true;
    const again = $('copy');
    again.textContent = T('Обновить', 'Жаңарту', 'Reload');
    again.addEventListener('click', () => location.reload()); // ссылка в адресе остаётся
  }

  applyLang();
  if (!G || !X || !S) {
    halfLoaded();
    return;
  }
  const frag = G.parseFragment(location.hash);
  if (frag !== null && frag.letter === 'g') {
    run(guestMain(frag.payload));
  } else if (frag !== null && frag.letter === 's') {
    run(shortMain(frag.payload));
  } else {
    copyMain();
  }
})();
