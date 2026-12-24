/**
 * @file z.js — экран страницы ссылок ZMK (/z/).
 *
 * «#g…» — пропуск гостя или курьера: кнопка «Открыть» по Bluetooth прямо из
 * Chrome на Android (обмен — zmk-guest.js). Остальное — «Скопировать ссылку»
 * для приложения ZMK.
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
    // Заголовок и шаг 2 — общие; у целой ссылки их уточнит guestMain.
    put('gkind', T('Пропуск', 'Рұқсатнама', 'Pass'));
    put('gtitle', T('Открыть ворота', 'Қақпаны ашу', 'Open the gate'));
    put('gstep2', T('Нажмите «Открыть» и выберите в списке ворота ZMK.', '«Ашу» батырмасын басып, тізімнен ZMK қақпасын таңдаңыз.',
      'Tap “Open” and choose the ZMK gate in the list.'));
    put('cstep2', T('Откройте приложение ZMK → «Добавить устройство» → «Есть ссылка ZMK» → «Вставить».',
      'ZMK қолданбасын ашыңыз → «Құрылғы қосу» → «ZMK сілтемесі бар» → «Қою».',
      'Open the ZMK app → “Add a device” → “I have a ZMK link” → “Paste”.'));
    put('gstep1', T('Подойдите к воротам и включите Bluetooth.', 'Қақпаға жақындап, Bluetooth қосыңыз.', 'Come to the gate and turn on Bluetooth.'));
    put('gopen', T('Открыть', 'Ашу', 'Open'));
    put('gnet', T('Открыть через интернет', 'Интернет арқылы ашу', 'Open over the internet'));
    put('gnetnote', T('Через интернет ворота откроются, где бы вы ни были, — нажимайте, когда подъехали.',
      'Интернет арқылы қақпа қай жерде болсаңыз да ашылады — жақындағанда басыңыз.',
      'Over the internet the gate opens wherever you are — tap when you have arrived.'));
    put('gcopy', T('Скопировать ссылку', 'Сілтемені көшіру', 'Copy the link'));
    put('gonce', T('Ссылка работает на одном телефоне — на том, где ворота откроют первый раз.',
      'Сілтеме бір телефонда ғана жұмыс істейді — қақпа алғаш ашылған телефонда.',
      'The link works on one phone only — the one that opens the gate first.'));
    put('ctitle', T('Ссылка ZMK', 'ZMK сілтемесі', 'ZMK link'));
    put('lead', T('Эта ссылка открывается в приложении ZMK, а не в браузере.', 'Бұл сілтеме браузерде емес, ZMK қолданбасында ашылады.',
      'This link opens in the ZMK app, not in the browser.'));
    put('cstep1', T('Нажмите «Скопировать ссылку».', '«Сілтемені көшіру» батырмасын басыңыз.', 'Tap “Copy the link”.'));
    put('copy', T('Скопировать ссылку', 'Сілтемені көшіру', 'Copy the link'));
    put('play', T('Нет приложения? ZMK в Google Play', 'Қолданба жоқ па? ZMK — Google Play-де', 'No app? ZMK on Google Play'));
    put('ask', T('Вопросы', 'Сұрақтар', 'Questions'));
  }

  /** Текст и вид строки состояния. @param {string} cls '', 'ok', 'bad', 'warn' */
  function state(text, cls) {
    const s = $('gstate');
    s.className = 'state' + (cls ? ' ' + cls : '');
    s.textContent = text;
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
   * @returns {Promise<{privateKey: CryptoKey, pub: Uint8Array, bound: boolean}>}
   */
  async function keyFor(db, id, notAfter) {
    const old = await dbDo(db, 'readonly', (s) => s.get(id));
    if (old && old.privateKey && old.pub instanceof Uint8Array && old.pub.length === G.C.PUB_LEN) {
      return { privateKey: old.privateKey, pub: old.pub, bound: !!old.bound };
    }
    const k = await G.newKey(crypto.subtle);
    const rec = { privateKey: k.privateKey, publicKey: k.publicKey, pub: k.pub, bound: false, notAfter,
      created: Date.now() };
    await dbDo(db, 'readwrite', (s) => s.put(rec, id));
    const back = await dbDo(db, 'readonly', (s) => s.get(id));
    if (!back || !back.privateKey || !G.equal(back.pub, k.pub)) throw new Error('ключ не сохранился');
    return { privateKey: k.privateKey, pub: k.pub, bound: false };
  }

  /** Пометка «привязан к этому телефону» — только для надписи. */
  async function markBound(db, id) {
    const v = await dbDo(db, 'readonly', (s) => s.get(id));
    if (!v || v.bound) return;
    v.bound = true;
    await dbDo(db, 'readwrite', (s) => s.put(v, id));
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
  /** @param {Uint8Array} payload Байты ссылки после «#g». */
  async function guestMain(payload) {
    $('copyview').hidden = true;
    $('guest').hidden = false;
    const btn = $('gopen');
    if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
      state(T('Откройте ссылку по https:// в Google Chrome.', 'Сілтемені Google Chrome-да https:// арқылы ашыңыз.', 'Open the link over https:// in Google Chrome.'), 'bad');
      return;
    }
    let link;
    try {
      link = await G.parseGuestPayload(payload, crypto.subtle);
    } catch (e) {
      console.warn('[ZMK] ссылка не разобралась:', e && e.message);
      state(T('Ссылка испорчена — попросите прислать её заново целиком.', 'Сілтеме бүлінген — оны толығымен қайта жіберуді сұраңыз.',
        'The link is damaged — ask for it to be sent again in full.'), 'bad');
      return;
    }
    const courier = link.g.type === G.C.TYPE_COURIER;
    $('gkind').textContent = courier ? T('Курьер', 'Курьер', 'Courier') : T('Гость', 'Қонақ', 'Guest');
    $('gtitle').textContent = courier ? T('Пропуск курьера', 'Курьер рұқсатнамасы', 'Courier pass') : T('Пропуск гостя', 'Қонақ рұқсатнамасы', 'Guest pass');
    if (link.label) {
      $('gname').textContent = link.label;
      $('gname').hidden = false;
    }
    $('gstep2').textContent = T('Нажмите «Открыть» и выберите в списке ' + pickName(link.ble) + '.', '«Ашу» батырмасын басып, тізімнен ' + pickName(link.ble) + ' таңдаңыз.',
      'Tap “Open” and choose ' + pickName(link.ble) + ' in the list.');
    const till = X.gateTimeText(link.g.notAfter, LANG);
    $('guntil').textContent = T('Действует до ' + till, 'Жарамды: ' + till + ' дейін', 'Valid until ' + till) +
      (link.g.maxUses ? T(' · открытий: ', ' · ашу саны: ', ' · openings: ') + link.g.maxUses : '');
    const late = G.phoneGateNow() > link.g.notAfter + 300;

    // [ВАЖНО, 14.12.2026, MAX-r8, РЕШЕНИЕ ВЛАДЕЛЬЦА] Жилец разрешил через
    // интернет — кнопка «Открыть через интернет» (и на iPhone). Нет — как было:
    // только Bluetooth в Chrome на Android.
    const remote = G.remoteAllowed(link.g);
    const why = whyNoBluetooth();
    if (why !== null && !remote) {
      state(why, 'warn');
      $('gopen').hidden = true;
      $('gcopy').hidden = false;
      $('gcopy').addEventListener('click', () =>
        copyLink((ok) => state(ok
          ? T('Ссылка скопирована. Вставьте её в Chrome.', 'Сілтеме көшірілді. Оны Chrome-ға қойыңыз.', 'Link copied. Paste it into Chrome.')
          : T('Не удалось скопировать — удерживайте адрес в строке браузера.', 'Көшіру мүмкін болмады — браузер жолындағы мекенжайды басып ұстаңыз.',
            'Could not copy — press and hold the address in the browser bar.'), ok ? 'ok' : 'bad')));
      return;
    }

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
    state(late ? T('Срок пропуска, похоже, закончился — можно попробовать.', 'Рұқсатнама мерзімі біткен сияқты — көріп көруге болады.',
      'The pass seems to have expired — you can still try.') : '', late ? 'warn' : '');

    const net = $('gnet');
    let busy = false;
    /** Обе кнопки — недоступны, пока идёт обмен. */
    function lock(on) {
      busy = on;
      btn.disabled = on;
      net.disabled = on;
    }
    /** Итог платы — на экран; принят — ссылка привязана к этому телефону. */
    async function done(r) {
      const t = X.replyText(r, link.ble, LANG);
      state(t.text, t.ok ? 'ok' : 'bad');
      if (r.code === G.R.OK) {
        await markBound(db, id);
        $('gonce').textContent = boundText;
      }
    }

    if (remote) {
      net.hidden = false;
      $('gnetnote').hidden = false;
      if (why !== null) {
        // Bluetooth недоступен (iPhone и др.) — только через интернет, главной кнопкой.
        btn.hidden = true;
        $('gsteps').hidden = true;
        net.className = 'btn big';
      }
      net.disabled = false;
      net.addEventListener('click', async () => {
        if (busy) return;
        lock(true);
        const ch = new G.RelayChannel(link.g.group, G.singleGate(link.g.gates));
        try {
          state(T('Открываю через интернет…', 'Интернет арқылы ашып жатырмын…', 'Opening over the internet…'));
          await done(await G.openWithLink(ch, link, key, crypto.subtle));
        } catch (e) {
          console.warn('[ZMK] через интернет:', e && e.code, e && e.message);
          state(errorText(e, link.ble), 'bad');
        } finally {
          await ch.close();
          lock(false);
        }
      });
    }
    if (why !== null) return;
    btn.disabled = false;

    btn.addEventListener('click', async () => {
      if (busy) return;
      lock(true);
      let device = null;
      try {
        state(T('Выберите ворота в списке…', 'Тізімнен қақпаны таңдаңыз…', 'Choose the gate in the list…'));
        // Первым делом — список устройств: браузер требует, чтобы это было
        // прямо от нажатия, без ожиданий перед ним.
        device = await navigator.bluetooth.requestDevice({ filters: [{ services: [G.C.SVC_UUID] }] });
        state(T('Подключаюсь…', 'Қосылып жатырмын…', 'Connecting…'));
        const server = await device.gatt.connect();
        const svc = await server.getPrimaryService(G.C.SVC_UUID);
        const chr = await svc.getCharacteristic(G.C.CHR_PASS_UUID);
        const ch = new G.Channel({ write: (c) => chr.writeValueWithResponse(c) });
        chr.addEventListener('characteristicvaluechanged', (ev) => {
          const v = ev.target.value;
          ch.onNotify(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        });
        await chr.startNotifications();
        state(T('Проверяю пропуск…', 'Рұқсатнаманы тексеріп жатырмын…', 'Checking the pass…'));
        await done(await G.openWithLink(ch, link, key, crypto.subtle));
      } catch (e) {
        console.warn('[ZMK] открыть:', e && (e.code || e.name), e && e.message);
        state(errorText(e, link.ble), 'bad');
      } finally {
        if (device && device.gatt && device.gatt.connected) device.gatt.disconnect(); // ворота снова видны другим
        lock(false);
      }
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
  if (!G || !X) {
    halfLoaded();
    return;
  }
  const frag = G.parseFragment(location.hash);
  if (frag !== null && frag.letter === 'g') {
    guestMain(frag.payload).catch((e) => {
      console.error('[ZMK] страница гостя:', e);
      state(T('Сбой страницы. Обновите её.', 'Бет қатесі. Оны жаңартыңыз.', 'Page error. Reload it.'), 'bad');
    });
  } else {
    copyMain();
  }
})();
