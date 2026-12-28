// Страница /d/: ссылка «дома» → приложение ZMK. Данные ссылки никуда не уходят
// и на странице не показываются.
'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  // Только наши виды ссылок и только допустимые знаки: дальше эта строка
  // становится адресом кнопки.
  var OURS = /^#[ht][A-Za-z0-9_-]{24,700}$/;

  function show() {
    var hash = location.hash || '';
    var ok = OURS.test(hash);
    $('ok').hidden = !ok;
    $('bad').hidden = ok;
    if (!ok) return;
    $('open').href = 'zmk://d/' + hash;
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    $('ios').hidden = !ios;
    $('store').hidden = ios;
  }

  // Приложение не открылось — страница осталась на виду: сказать, что делать.
  $('open').addEventListener('click', function () {
    var h = $('hint');
    h.textContent = '';
    setTimeout(function () {
      if (document.hidden) return;
      h.textContent = 'Не открылось? Сначала установите или обновите приложение (шаг 1). · Ашылмады ма? Алдымен қолданбаны орнатыңыз немесе жаңартыңыз (1-қадам).';
      h.className = 'note warn';
    }, 1800);
  });

  function copied(yes) {
    var m = $('msg');
    m.textContent = yes
      ? 'Ссылка скопирована · Сілтеме көшірілді'
      : 'Не скопировалось — нажмите и держите адрес страницы, затем «Копировать». · Көшірілмеді — бет мекенжайын басып ұстап, «Көшіру» таңдаңыз.';
    m.className = yes ? 'note' : 'note warn';
  }

  function byHand(text) {
    var t = $('raw');
    t.value = text;
    t.select();
    try { return document.execCommand('copy'); } catch (e) { return false; }
  }

  $('copy').addEventListener('click', function () {
    // [28.12.2026] Копируем всегда прежний адрес, и на zmk.aimag.app тоже: его
    // понимают все версии приложения, и ссылки «дома» пока выдаются только на нём.
    var text = 'https://zmkalexandr-sys.github.io/d/' + location.hash;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { copied(true); }, function () { copied(byHand(text)); });
    } else {
      copied(byHand(text));
    }
  });

  window.addEventListener('hashchange', show);
  show();
})();
