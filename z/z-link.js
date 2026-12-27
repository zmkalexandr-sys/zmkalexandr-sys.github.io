/**
 * @file z-link.js — ссылка гостя: подсказки в её хвосте и короткая ссылка.
 *
 * [ВАЖНО, 27.12.2026] Отдельным файлом намеренно: код обмена с воротами
 * (zmk-guest.js) проверен на настоящей плате, его не трогаем.
 *
 * Хвост (приложение 2.13+), после имени платы: вид 1 ‖ длина 1 ‖ телефон
 * администратора цифрами. Без подписи: это подсказка человеку, открывает пропуск.
 *
 * Короткая ссылка — «#s» и 16 случайных байт K. Пропуск лежит на сервере ZMK
 * зашифрованным, ключ есть только в ссылке («#…» браузер никуда не отправляет):
 *   номер = HMAC(K, «ZMK-S1-id»)[0:12], шифр = HMAC(K, «ZMK-S1-enc»),
 *   метка = HMAC(HMAC(K, «ZMK-S1-mac»), байты шифра)[0:16];
 *   гамма — HMAC(шифр, «ZMKE» ‖ номер блока), блоки по 32 (zmkCodeCrypt приложения).
 * Эталон — lib/zmk_short_link.dart, проверка обеих сторон — test_guest_link.js.
 *
 * Работает в браузере (window.ZmkGuestLink) и в Node (module.exports).
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const G = node ? require('./zmk-guest.js') : root.ZmkGuest;
  const KIND_MAX = 3; // 0 шлагбаум, 1 дверь, 2 ворота, 3 выключатель
  const HELP_MAX = 15; // цифры E.164 без «+»
  const KEY_LEN = 16;
  const ID_LEN = 12;
  const TAG_LEN = 16;
  const BLOB_MAX = 640;
  const TIMEOUT_MS = 12000;

  /**
   * Делит ссылку: прежняя часть (её разбирает zmk-guest.js) и подсказки хвоста.
   * @param {Uint8Array} p Байты после «#g».
   * @returns {{core: Uint8Array, kind: number, help: string}}
   * @throws {ZmkGuestError} 'link' — хвост не той длины.
   */
  function split(p) {
    const plain = { core: p, kind: 0, help: '' };
    const at = G.C.LINK_PAYLOAD_BASE;
    if (p.length <= at || p[at] > G.C.LABEL_MAX) return plain;
    const b = at + 1 + p[at];
    if (b >= p.length || p[b] > G.C.BLE_MAX) return plain;
    const e = b + 1 + p[b];
    if (e >= p.length) return plain;
    const n = p[e + 1];
    if (n === undefined || n > HELP_MAX || e + 2 + n !== p.length) throw new G.ZmkGuestError('link', 'хвост');
    const digits = String.fromCharCode(...p.subarray(e + 2));
    return {
      core: p.slice(0, e),
      kind: p[e] <= KIND_MAX ? p[e] : 0,
      help: /^[1-9][0-9]{9,14}$/.test(digits) ? digits : '', // не номер — страница без телефона, пропуск ни при чём
    };
  }

  const text = (s) => new TextEncoder().encode(s);

  /** @returns {Promise<function(Uint8Array): Promise<Uint8Array>>} HMAC-SHA256 на ключе [k]. */
  async function hmac(subtle, k) {
    const key = await subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return async (d) => new Uint8Array(await subtle.sign('HMAC', key, d));
  }

  /** Номер записи на сервере. @param {Uint8Array} k @returns {Promise<Uint8Array>} */
  async function idOf(k, subtle) {
    return (await (await hmac(subtle, k))(text('ZMK-S1-id'))).slice(0, ID_LEN);
  }

  /**
   * Расшифровка записи. Метка не сошлась — null (чужая или испорченная).
   * @param {Uint8Array} k @param {Uint8Array} blob Шифр ‖ метка 16.
   */
  async function open(k, blob, subtle) {
    if (blob.length <= TAG_LEN || blob.length > BLOB_MAX) return null;
    const h = await hmac(subtle, k);
    const ct = blob.slice(0, blob.length - TAG_LEN);
    const tag = await (await hmac(subtle, await h(text('ZMK-S1-mac'))))(ct);
    let diff = 0;
    for (let i = 0; i < TAG_LEN; i++) diff |= tag[i] ^ blob[ct.length + i];
    if (diff !== 0) return null;
    const pad = await hmac(subtle, await h(text('ZMK-S1-enc')));
    const out = new Uint8Array(ct.length);
    for (let off = 0, n = 0; off < ct.length; off += 32, n++) {
      const g = await pad(new Uint8Array([0x5a, 0x4d, 0x4b, 0x45, n & 0xff]));
      for (let i = 0; i < 32 && off + i < ct.length; i++) out[off + i] = ct[off + i] ^ g[i];
    }
    return out;
  }

  /**
   * Пропуск короткой ссылки — с сервера ZMK.
   * @param {Uint8Array} k 16 байт из ссылки. @param {SubtleCrypto} subtle
   * @param {{url?: string, fetch?: typeof fetch}} [o] Подмены — для проверок.
   * @returns {Promise<Uint8Array>} То же, что после «#g».
   * @throws {ZmkGuestError} 'link' — ссылка не та, 'gone' — такой записи нет,
   *         'net' — нет интернета или сервер молчит, 'busy' — слишком часто.
   */
  async function load(k, subtle, o = {}) {
    if (!(k instanceof Uint8Array) || k.length !== KEY_LEN) throw new G.ZmkGuestError('link', 'ключ короткой ссылки');
    const body = new Uint8Array(2 + ID_LEN);
    body.set([1, 2]);
    body.set(await idOf(k, subtle), 2);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    let r;
    try {
      const rs = await (o.fetch || root.fetch.bind(root))((o.url || G.C.RELAY_URL) + '/s', {
        method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' },
        credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal,
      });
      if (!rs.ok) throw new Error('ответ ' + rs.status);
      r = new Uint8Array(await rs.arrayBuffer());
    } catch (e) {
      throw new G.ZmkGuestError('net', 'короткая ссылка: ' + (e && e.message));
    } finally {
      clearTimeout(timer);
    }
    if (r.length < 2 || r[0] !== 1) throw new G.ZmkGuestError('net', 'непонятный ответ сервера');
    if (r[1] === 2) throw new G.ZmkGuestError('gone', 'такой записи нет');
    if (r[1] === 7) throw new G.ZmkGuestError('busy', 'слишком часто');
    if (r[1] !== 0) throw new G.ZmkGuestError('net', 'сервер ответил ' + r[1]);
    const p = await open(k, r.slice(2), subtle);
    if (p === null) throw new G.ZmkGuestError('link', 'метка записи не сошлась');
    return p;
  }

  const api = Object.freeze({ split, idOf, open, load, KEY_LEN });
  if (node) module.exports = api;
  else root.ZmkGuestLink = api;
})(typeof self !== 'undefined' ? self : globalThis);
