/**
 * @file z-text.js — что сказать гостю по ответу платы и время ворот словами: на
 * русском, казахском и английском.
 *
 * [24.12.2026] Отдельным файлом намеренно: код обмена с воротами (zmk-guest.js)
 * проверен на настоящей плате, и ради надписей его не трогаем. Экран (z.js)
 * берёт тексты отсюда.
 *
 * Работает в браузере (window.ZmkGuestText) и в Node (module.exports) — для
 * проверок.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const { R, RELAY } = node ? require('./zmk-guest.js') : root.ZmkGuest;
  const EPOCH_2000_MS = Date.UTC(2000, 0, 1);

  /** Язык страницы → язык дат браузера. Казахского нет во многих Chrome («M12
      25») — его дату складываем сами. */
  const DATE_LANG = { ru: 'ru-RU', en: 'en-GB' };
  const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

  /**
   * Время пропуска (секунды от 2000 по местному времени ворот) → текст «11
   * ноября, 14:30». Пояс не пересчитывается: время ворот — местное.
   * @param {number} t
   * @param {string} [lang] 'ru', 'kk' или 'en'.
   */
  function gateTimeText(t, lang = 'ru') {
    const d = new Date(EPOCH_2000_MS + t * 1000);
    if (lang === 'kk') {
      const two = (n) => String(n).padStart(2, '0');
      return d.getUTCDate() + ' ' + KK_MONTHS[d.getUTCMonth()] + ', ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
    }
    return new Intl.DateTimeFormat(DATE_LANG[lang] || DATE_LANG.ru, {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    }).format(d);
  }

  /**
   * Что сказать курьеру по ответу платы.
   *
   * [24.12.2026] На трёх языках: раньше итог был только по-русски.
   * @param {{code:number, relay:number}} r
   * @param {string} ble Имя ворот в эфире (подсказка).
   * @param {string} [lang] 'ru', 'kk' или 'en'.
   * @param {string} [kind] 'gate', 'door', 'gates' или 'switch' — что открывали.
   * @returns {{ok:boolean, text:string, retry:boolean}}
   */
  function replyText(r, ble, lang = 'ru', kind = 'gate') {
    const T = (ru, kk, en) => (lang === 'kk' ? kk : lang === 'en' ? en : ru);
    const pick = ble ? T('«' + ble + '»', '«' + ble + '»', '“' + ble + '”') : T('нужные ворота', 'керекті қақпаны', 'the right gate');
    const say = (ok, retry, ru, kk, en) => ({ ok, retry, text: T(ru, kk, en) });
    if (r.code === R.OK) {
      if (r.relay === RELAY.OK && kind === 'switch') return say(true, false, 'Готово.', 'Дайын.', 'Done.');
      if (r.relay === RELAY.OK && kind === 'door') return say(true, false, 'Открыто. Входите.', 'Ашылды. Кіріңіз.', 'Open. Come in.');
      if (r.relay === RELAY.OK) return say(true, false, 'Открыто. Проезжайте.', 'Ашылды. Өтіңіз.', 'Open. You can go through.');
      if (r.relay === RELAY.BUSY) {
        return say(true, true, 'Ворота уже открыты или ещё закрываются. Подождите и нажмите снова.',
          'Қақпа ашық тұр немесе әлі жабылып жатыр. Күтіп, қайта басыңыз.',
          'The gate is already open or still closing. Wait and tap again.');
      }
      return say(false, true, 'Пропуск принят, но ворота не открылись (код ' + r.relay + '). Попробуйте ещё раз.',
        'Рұқсатнама қабылданды, бірақ қақпа ашылмады (код ' + r.relay + '). Қайталап көріңіз.',
        'The pass was accepted, but the gate did not open (code ' + r.relay + '). Try again.');
    }
    switch (r.code) {
      case R.REMOTE:
        return say(false, false, 'Ворота сейчас не принимают открытие через интернет. Откройте у ворот (Android, Bluetooth) или попросите жильца.',
          'Қақпа қазір интернет арқылы ашылмайды. Қақпа жанында ашыңыз (Android, Bluetooth) немесе тұрғыннан сұраңыз.',
          'The gate does not open over the internet now. Open it at the gate (Android, Bluetooth) or ask the resident.');
      case R.BOUND:
        return say(false, false, 'Эту ссылку уже открыли на другом телефоне или в другом браузере. Пересланная ссылка не работает — попросите новую у того, кто её прислал.',
          'Бұл сілтеме басқа телефонда немесе басқа браузерде ашылған. Қайта жіберілген сілтеме жұмыс істемейді — жіберген адамнан жаңасын сұраңыз.',
          'This link was already opened on another phone or in another browser. A forwarded link does not work — ask the sender for a new one.');
      case R.NOT_YET:
        return say(false, false, 'Пропуск ещё не начал действовать по часам ворот.', 'Қақпа сағаты бойынша рұқсатнама әлі күшіне енген жоқ.',
          'The pass is not valid yet by the gate clock.');
      case R.EXPIRED:
        return say(false, false, 'Срок пропуска закончился. Попросите новый.', 'Рұқсатнама мерзімі бітті. Жаңасын сұраңыз.',
          'The pass has expired. Ask for a new one.');
      case R.USES:
        return say(false, false, 'Открытия по этому пропуску закончились.', 'Бұл рұқсатнамамен ашу саны бітті.', 'This pass has no openings left.');
      case R.SCHEDULE:
        return say(false, false, 'Сейчас проезд по пропуску закрыт (расписание жильца).', 'Қазір рұқсатнамамен өту жабық (тұрғын кестесі).',
          'The pass does not work at this time (the resident’s schedule).');
      case R.REVOKED:
      case R.RETIRED:
      case R.CHAIN:
        return say(false, false, 'Пропуск отозван или недействителен. Попросите новый.', 'Рұқсатнама қайтарылған немесе жарамсыз. Жаңасын сұраңыз.',
          'The pass was revoked or is not valid. Ask for a new one.');
      case R.DELEGATION:
      case R.RIGHTS:
        return say(false, false, 'Жильцу не разрешено выдавать такой пропуск. Пусть он обратится к администратору.',
          'Тұрғынға мұндай рұқсатнама беруге рұқсат жоқ. Ол әкімшіге хабарлассын.',
          'The resident is not allowed to issue such a pass. They should contact the administrator.');
      case R.DAYLIMIT:
        return say(false, false, 'У жильца закончился лимит пропусков на сутки.', 'Тұрғынның тәуліктік рұқсатнама шегі бітті.',
          'The resident has used up today’s passes.');
      case R.FULL:
        return say(false, false, 'На воротах сейчас слишком много пропусков. Попросите жильца открыть вам.',
          'Қақпада қазір рұқсатнама тым көп. Тұрғыннан ашып беруін сұраңыз.', 'The gate has too many passes now. Ask the resident to open it for you.');
      case R.GROUP:
      case R.GATE:
        return say(false, true, 'Это другие ворота. Нажмите «Открыть» снова и выберите ' + pick + '.',
          'Бұл басқа қақпа. «Ашу» батырмасын қайта басып, ' + pick + ' таңдаңыз.', 'This is another gate. Tap “Open” again and choose ' + pick + '.');
      case R.UNCLAIMED:
        return say(false, false, 'Ворота ещё не настроены администратором.', 'Қақпаны әкімші әлі баптамаған.', 'The administrator has not set up the gate yet.');
      case R.TYPE:
        return say(false, false, 'Ворота ещё не обновлены для пропусков гостей. Попросите жильца открыть вам.',
          'Қақпа қонақ рұқсатнамалары үшін әлі жаңартылмаған. Тұрғыннан ашып беруін сұраңыз.',
          'The gate is not updated for guest passes yet. Ask the resident to open it for you.');
      case R.BUSY:
      case R.RATE:
        return say(false, true, 'Ворота заняты. Подождите пару секунд и нажмите снова.', 'Қақпа бос емес. Бірнеше секунд күтіп, қайта басыңыз.',
          'The gate is busy. Wait a couple of seconds and tap again.');
      case R.NOCHAL:
      case R.LATE:
      case R.CHUNK:
      case R.HOLDER:
        return say(false, true, 'Связь прервалась. Подойдите ближе и нажмите снова.', 'Байланыс үзілді. Жақынырақ келіп, қайта басыңыз.',
          'Connection lost. Come closer and tap again.');
      case R.STORE:
      case R.NOSTORE:
        return say(false, true, 'Сбой памяти ворот. Нажмите снова; не выйдет — сообщите жильцу.', 'Қақпа жадының ақауы. Қайта басыңыз; болмаса — тұрғынға хабарлаңыз.',
          'Gate memory error. Tap again; if it fails, tell the resident.');
      // [28 дек. 2026, MAX-r12] Плату отключила служба ZMK (0x59): причина — дело дома.
      case 0x59:
        return say(false, false, 'Устройство отключено обслуживающей компанией. Сообщите жильцу.',
          'Құрылғыны қызмет көрсетуші компания өшірген. Тұрғынға хабарлаңыз.',
          'This device has been switched off by the service company. Tell the resident.');
      default:
        return say(false, false, 'Ворота отказали (код 0x' + r.code.toString(16) + '). Сообщите жильцу.', 'Қақпа бас тартты (код 0x' + r.code.toString(16) + '). Тұрғынға хабарлаңыз.',
          'The gate refused (code 0x' + r.code.toString(16) + '). Tell the resident.');
    }
  }

  const api = Object.freeze({ gateTimeText, replyText });
  if (node) module.exports = api;
  else root.ZmkGuestText = api;
})(typeof self !== 'undefined' ? self : this);
