/* Sultangazi Smart: ortak menü, dil, video ve form.
   Türkçe metin HTML'in içinde, İngilizcesi aynı etiketteki data-en özelliğindedir.
   Özellikler için: data-en-placeholder, data-en-aria-label, data-en-content, data-en-alt. */
(function () {
  'use strict';
  var cfg = window.SITE_CONFIG || {}, root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- dil ---------- */
  var ATTRS = ['placeholder', 'aria-label', 'content', 'alt'], originals = new Map();
  function savedLang() {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'tr' || q === 'en') return q;
    try { return localStorage.getItem('ssLang') === 'en' ? 'en' : 'tr'; } catch (e) { return 'tr'; }
  }
  var lang = savedLang();
  root.lang = lang;
  if (lang === 'en') root.classList.add('lang-pending'); // Türkçe metin bir an görünmesin

  function t(tr, en) { return lang === 'en' ? en : tr; }
  function applyLang() {
    root.lang = lang;
    $$('[data-en]').forEach(function (el) {
      if (!originals.has(el)) originals.set(el, el.innerHTML);
      el.innerHTML = lang === 'en' ? el.getAttribute('data-en') : originals.get(el);
    });
    ATTRS.forEach(function (a) {
      $$('[data-en-' + a + ']').forEach(function (el) {
        if (!el.hasAttribute('data-tr-' + a)) el.setAttribute('data-tr-' + a, el.getAttribute(a) || '');
        el.setAttribute(a, el.getAttribute('data-' + lang + '-' + a));
      });
    });
    $$('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    $$('[data-kvkk]').forEach(function (a) {
      a.href = cfg.kvkkUrl || '#kvkk';
      if (!/^#/.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener'; }
    });
    root.classList.remove('lang-pending');
    dispatchEvent(new Event('resize')); // 3B sahne yerleşimi metin boyuna bağlı
  }
  function setLang(next) {
    if (next === lang) return;
    lang = next;
    try { localStorage.setItem('ssLang', lang); } catch (e) {}
    var u = new URL(location.href);
    if (lang === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
    try { history.replaceState(null, '', u); } catch (e) {}
    applyLang();
    dispatchEvent(new Event('langchange'));
  }

  /* ---------- üst menü ---------- */
  var here = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  var SOL = [
    ['vatandas', 'Vatandaş', 'Citizens', '7/24 erişilebilir iletişim', 'Communication, available 24/7'],
    ['belediyecilik', 'Belediyecilik', 'Municipal Services', 'Veriye dayalı yönetim', 'Data-driven management'],
    ['akilli-sehirler', 'Akıllı Şehirler', 'Smart Cities', 'Şehrin verisini anlayan teknoloji', 'Technology that understands city data']
  ];
  function on(p) { return p === here ? ' on" aria-current="page' : ''; }
  function link(p, tr, en) {
    return '<li><a class="nav-link' + on(p) + '" href="' + p + '.html" data-en="' + en + '">' + tr + '</a></li>';
  }
  var inSol = SOL.some(function (s) { return s[0] === here; });
  function header() {
    return '<header class="topbar" id="topbar">' +
      '<a class="brand" href="index.html" aria-label="Sultangazi Smart ana sayfa" data-en-aria-label="Sultangazi Smart home"><span class="lockup"><img class="sg-logo" src="assets/sultangazi-belediyesi-logo-white.png" width="720" height="511" alt="Sultangazi Belediyesi"></span></a>' +
      '<button class="burger" type="button" aria-expanded="false" aria-controls="nav" aria-label="Menü" data-en-aria-label="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path class="bars" d="M4 7h16M4 12h16M4 17h16"/><path class="x" d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<nav class="nav" id="nav" aria-label="Ana menü" data-en-aria-label="Main menu"><ul class="nav-list">' +
      link('index', 'Anasayfa', 'Home') +
      '<li class="has-sub"><button class="nav-link' + (inSol ? ' on' : '') + '" type="button" aria-expanded="false" aria-controls="subMenu"><span data-en="Sultangazi Smart Solutions">Sultangazi Smart Çözümleri</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>' +
      '<div class="sub-menu" id="subMenu"><ul>' + SOL.map(function (s) {
        return '<li><a class="' + on(s[0]) + '" href="' + s[0] + '.html"><span data-en="' + s[2] + '">' + s[1] + '</span><small data-en="' + s[4] + '">' + s[3] + '</small></a></li>';
      }).join('') + '</ul></div></li>' +
      link('iletisim', 'İletişim', 'Contact') +
      '</ul><div class="lang" role="group" aria-label="Dil" data-en-aria-label="Language"><button type="button" data-lang="tr" lang="tr" aria-label="Türkçe">TR</button><button type="button" data-lang="en" lang="en" aria-label="English">EN</button></div></nav></header>';
  }
  function footer() {
    return '<footer><div class="wrap"><div data-en="© 2026 Sultangazi Municipality · Sultangazi Smart">© 2026 T.C. Sultangazi Belediyesi · Sultangazi Smart</div>' +
      '<div class="links"><a href="tel:4442332">444 23 32</a><a href="https://www.sultangazi.bel.tr" target="_blank" rel="noopener">sultangazi.bel.tr</a>' +
      '<a href="iletisim.html" data-en="Contact">İletişim</a><a href="#kvkk" data-kvkk data-en="Privacy Notice (KVKK)">KVKK Aydınlatma Metni</a></div>' +
      '<div style="display:flex;align-items:center;gap:8px"><span data-en="AI infrastructure by">Yapay zeka altyapısı</span> <a class="bilgin" href="https://bilginai.com.tr" target="_blank" rel="noopener">bilgin<span>.ai</span></a></div></div></footer>';
  }
  function initNav() {
    var bar = $('#topbar'), sub = $('.has-sub'), subBtn = $('button', sub), burger = $('.burger');
    function openSub(v) { sub.classList.toggle('open', v); subBtn.setAttribute('aria-expanded', String(v)); }
    function openNav(v) { document.body.classList.toggle('nav-open', v); burger.setAttribute('aria-expanded', String(v)); if (!v) openSub(false); }
    var wide = matchMedia('(min-width:901px)'), hover = false;
    sub.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && wide.matches) { hover = true; openSub(true); } });
    sub.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && wide.matches) { hover = false; openSub(false); } });
    // fareyle üzerindeyken menü zaten açık; tıklama kapatmasın
    subBtn.addEventListener('click', function () { openSub(hover || !sub.classList.contains('open')); });
    sub.addEventListener('focusout', function (e) { if (wide.matches && !hover && !sub.contains(e.relatedTarget)) openSub(false); });
    document.addEventListener('click', function (e) { if (wide.matches && !sub.contains(e.target)) openSub(false); });
    burger.addEventListener('click', function () { openNav(!document.body.classList.contains('nav-open')); });
    wide.addEventListener('change', function () { openNav(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (sub.classList.contains('open')) { openSub(false); subBtn.focus(); }
      else if (document.body.classList.contains('nav-open')) { openNav(false); burger.focus(); }
    });
    $$('.lang button').forEach(function (b) { b.addEventListener('click', function () { setLang(b.dataset.lang); }); });
    var solid = function () { bar.classList.toggle('solid', scrollY > 40); };
    addEventListener('scroll', solid, { passive: true }); solid();
  }

  /* ---------- görünürken beliren öğeler ---------- */
  function initReveal() {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .15 });
    $$('.reveal').forEach(function (el) { io.observe(el); });
    var chat = $('#chatDemo');
    if (!chat) return;
    var cio = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      $$('.bubble', chat).forEach(function (b, i) { setTimeout(function () { b.classList.add('in'); }, reduce ? 0 : i * 700); });
      cio.disconnect();
    }, { threshold: .3 });
    cio.observe(chat);
  }

  /* ---------- tanıtım videosu: YouTube oynatıcısı sayfanın içinde ---------- */
  function videoId(url) {
    url = String(url || '').trim();
    var m = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/) || url.match(/^([\w-]{11})$/);
    return m ? m[1] : null;
  }
  function initVideo() {
    var box = $('#video');
    if (!box) return;
    var id = videoId(cfg.videoUrl);
    if (!id) {
      box.innerHTML = '<div class="video-poster"><span class="play"><img src="assets/sultangazi-smart-mark.png" alt=""></span><span data-en="Our introduction video is coming soon.">Tanıtım videomuz çok yakında burada.</span></div>';
      return;
    }
    box.innerHTML = '<button class="video-poster" type="button"><span class="play"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17a1 1 0 0 0 1.5.86l14-8.5a1 1 0 0 0 0-1.72l-14-8.5A1 1 0 0 0 6 3.5z"/></svg></span><span data-en="Watch the introduction video">Tanıtım videosunu izleyin</span></button>';
    $('button', box).addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.title = t('Sultangazi Smart tanıtım videosu', 'Sultangazi Smart introduction video');
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      // allow-popups bilerek yok: oynatıcıdaki bağlantılar ziyaretçiyi YouTube'a götüremez
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&fs=1&rel=0&hl=' + lang;
      box.replaceChildren(f);
      f.focus();
    });
  }

  /* ---------- iletişim formu ---------- */
  function initForm() {
    var form = $('#contactForm');
    if (!form) return;
    var status = $('.form-status', form), btn = $('button[type=submit]', form);
    var rules = {
      name: function (v) { return v.trim().length > 1 ? '' : t('Adınızı ve soyadınızı yazın.', 'Enter your full name.'); },
      email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : t('Geçerli bir e-posta adresi yazın. Örnek: ad@ornek.com', 'Enter a valid email address, such as name@example.com.'); },
      phone: function (v) { return !v.trim() || (/^[\d\s()+-]+$/.test(v) && v.replace(/\D/g, '').length >= 10) ? '' : t('Telefon numarasını alan koduyla yazın.', 'Enter the phone number with its area code.'); },
      subject: function (v) { return v ? '' : t('Bir konu seçin.', 'Choose a subject.'); },
      message: function (v) { return v.trim().length >= 10 ? '' : t('Mesajınızı en az 10 karakterle yazın.', 'Write a message of at least 10 characters.'); },
      kvkk: function (v, el) { return el.checked ? '' : t('Devam etmek için aydınlatma metnini okuduğunuzu onaylayın.', 'Confirm that you have read the privacy notice to continue.'); }
    };
    function show(el, msg) {
      if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      $('#' + el.id + '-err').textContent = msg;
    }
    function check(n) { var el = form.elements[n], m = rules[n](el.value, el); show(el, m); return !m; }
    function say(kind, msg) { status.className = 'form-status ' + kind; status.textContent = msg; }
    Object.keys(rules).forEach(function (n) {
      var el = form.elements[n], again = function () { if (el.hasAttribute('aria-invalid')) check(n); };
      el.addEventListener('input', again); el.addEventListener('change', again);
    });
    addEventListener('langchange', function () {
      Object.keys(rules).forEach(function (n) { if (form.elements[n].hasAttribute('aria-invalid')) check(n); });
      status.textContent = '';
    });
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      say('', '');
      var bad = Object.keys(rules).filter(function (n) { return !check(n); });
      if (bad.length) { form.elements[bad[0]].focus(); return; }
      if (form.elements.website.value) return; // bot tuzağı
      if (!cfg.formEndpoint) {
        say('bad', t('Form henüz hizmete açılmadı, mesajınız gönderilmedi. Bize 444 23 32 numarasından ulaşabilirsiniz.', 'The form is not in service yet, so your message was not sent. You can reach us on 444 23 32.'));
        return;
      }
      var data = { lang: lang };
      ['name', 'email', 'phone', 'subject', 'message'].forEach(function (n) { data[n] = form.elements[n].value.trim(); });
      data.kvkk = true;
      btn.disabled = true;
      try {
        var r = await fetch(cfg.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!r.ok) throw new Error(r.status);
        form.reset();
        say('ok', t('Mesajınız bize ulaştı. Teşekkür ederiz.', 'We have received your message. Thank you.'));
      } catch (err) {
        say('bad', t('Mesajınız gönderilemedi. Lütfen tekrar deneyin ya da 444 23 32 numarasını arayın.', 'Your message could not be sent. Please try again or call 444 23 32.'));
      } finally { btn.disabled = false; }
    });
  }

  window.SS = {
    reduce: reduce, t: t,
    // </main> sonrasında çağrılır
    init: function () {
      document.currentScript.insertAdjacentHTML('beforebegin', footer());
      initVideo(); applyLang(); initNav(); initReveal(); initForm();
    }
  };
  document.currentScript.insertAdjacentHTML('afterend', header());
})();
