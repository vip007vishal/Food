/* =====================================================================
   CHICKEN DINNER — presentation + motion layer
   GSAP + ScrollTrigger + Lenis (single ticker) · jQuery for DOM behaviour
   · Three.js (embers, optional). Ordering logic lives in order.js.
   ===================================================================== */
(function ($) {
    'use strict';

    var root = document.documentElement;
    if (!$) {   // jQuery failed to load: keep the page usable, skip enhancements
        root.classList.add('static-hero', 'no-motion');
        document.addEventListener('DOMContentLoaded', function () { var p = document.getElementById('preloader'); if (p) p.remove(); document.body.classList.remove('is-loading'); });
        return;
    }
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var hasGSAP = !!(window.gsap && window.ScrollTrigger);
    var lenis = null;
    var motion = hasGSAP && !reduced;       // full cinematic mode
    var returning = false;
    try { returning = sessionStorage.getItem('cd_seen') === '1'; sessionStorage.setItem('cd_seen', '1'); } catch (e) { }

    if (!motion) root.classList.add('static-hero');
    if (reduced) root.classList.add('reduced');

    /* ------------------------------------------------------------------
       Helpers
       ------------------------------------------------------------------ */
    function scrollToTarget(target, opts) {
        opts = opts || {};
        var el = typeof target === 'string' ? document.querySelector(target) : target;
        if (target === 0 || target === '#top' || target === '#') {
            if (lenis) lenis.scrollTo(0, { duration: 1.4 }); else window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        if (!el) return;
        var offset = opts.offset != null ? opts.offset : -64;
        if (lenis) lenis.scrollTo(el, { offset: offset, duration: opts.duration || 1.5 });
        else window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset + offset, behavior: 'smooth' });
    }
    window.CD = { scrollTo: scrollToTarget };

    function istNow() {
        var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
        var o = {};
        parts.forEach(function (p) { o[p.type] = p.value; });
        return { day: o.weekday, mins: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
    }

    /* ------------------------------------------------------------------
       Text splitting (words are masked so they can rise from below)
       ------------------------------------------------------------------ */
    var splits = [];
    function splitWords(el) {
        if (el._cdOrig == null) el._cdOrig = el.innerHTML;
        var isHeading = /^H[1-6]$/.test(el.tagName);
        if (isHeading) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        var nodes = [], n;
        while ((n = walker.nextNode())) nodes.push(n);
        var words = [];
        nodes.forEach(function (node) {
            var txt = node.nodeValue;
            if (!txt.trim()) return;
            var frag = document.createDocumentFragment();
            txt.split(/(\s+)/).forEach(function (part) {
                if (!part) return;
                if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
                var w = document.createElement('span'); w.className = 'w';
                var wi = document.createElement('span'); wi.className = 'wi'; wi.textContent = part;
                if (isHeading) w.setAttribute('aria-hidden', 'true');
                w.appendChild(wi); frag.appendChild(w); words.push(wi);
            });
            node.parentNode.replaceChild(frag, node);
        });
        splits.push(el);
        return words;
    }
    function lineIndexes(words) {
        var last = null, idx = -1;
        words.forEach(function (w) {
            var top = Math.round(w.parentNode.offsetTop / 4);
            if (top !== last) { idx++; last = top; }
            w._line = idx;
        });
        return words;
    }
    function revertSplits() {
        splits.forEach(function (el) {
            if (el._cdOrig != null) { el.innerHTML = el._cdOrig; el._cdOrig = null; }
            el.removeAttribute('aria-label');
        });
        splits = [];
    }

    /* ==================================================================
       1 · BASIC BEHAVIOUR (works with or without the animation libs)
       ================================================================== */
    function initBasics() {
        /* nav: compact state, mobile toggle, active link */
        var $nav = $('#site-header');
        var $toggle = $('#nav-toggle'), $links = $('#nav-links');
        function onScroll() {
            var y = window.pageYOffset;
            $nav.toggleClass('is-compact', y > 60);
            $('#back-to-top').toggleClass('visible', y > 900);
        }
        $(window).on('scroll', onScroll); onScroll();

        function closeNav() {
            $links.removeClass('active'); $toggle.removeClass('open').attr('aria-expanded', 'false');
            $('body').removeClass('nav-open'); if (lenis) lenis.start();
        }
        $toggle.on('click', function () {
            var open = !$links.hasClass('active');
            $links.toggleClass('active', open); $toggle.toggleClass('open', open).attr('aria-expanded', String(open));
            $('body').toggleClass('nav-open', open);
            if (lenis) { open ? lenis.stop() : lenis.start(); }
        });
        $(document).on('keydown', function (e) { if (e.key === 'Escape') closeNav(); });

        /* anchor links → Lenis-aware smooth scroll */
        $(document).on('click', 'a[href^="#"]', function (e) {
            var href = this.getAttribute('href');
            var cat = this.getAttribute('data-menu-cat');
            if (cat) activateMenuTab(cat, true);
            if (href === '#' || href === '#top') { e.preventDefault(); closeNav(); scrollToTarget(0); return; }
            var target = document.querySelector(href);
            if (!target) return;
            e.preventDefault();
            var wasOpen = $links.hasClass('active');
            closeNav();
            setTimeout(function () { scrollToTarget(target, { offset: href === '#menu' ? -10 : -64 }); }, wasOpen ? 60 : 0);
        });

        /* active section indicator */
        var $ind = $('.nav-indicator');
        var sections = ['about', 'menu', 'gallery', 'offers', 'reviews', 'timing', 'contact'];
        function moveIndicator($a) {
            if (!$a || !$a.length || !$ind.length) return;
            var l = $a[0].offsetLeft + 12, w = $a[0].offsetWidth - 24;
            if (window.gsap && motion) gsap.to($ind[0], { x: l, width: w, duration: .6, ease: 'power3.out', overwrite: true });
            else $ind.css({ transform: 'translateX(' + l + 'px)', width: w });
        }
        if ('IntersectionObserver' in window) {
            var current = null;
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (!en.isIntersecting) return;
                    var id = en.target.id; if (id === 'contact') id = 'timing';
                    if (id === current) return; current = id;
                    $('.nav-links a').removeClass('active');
                    var $a = $('.nav-links a[href="#' + id + '"]').addClass('active');
                    moveIndicator($a);
                });
            }, { rootMargin: '-45% 0px -50% 0px' });
            sections.forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });
            var heroEl = document.getElementById('top');
            if (heroEl) new IntersectionObserver(function (en) {
                if (en[0].isIntersecting) { current = null; $('.nav-links a').removeClass('active'); $ind.css('width', 0); }
            }, { threshold: .5 }).observe(heroEl);
        }

        $('#back-to-top').on('click', function () { scrollToTarget(0); });

        /* hero + delivery CTAs share the existing order flow */
        $('#delivery-cta-btn').on('click', function () { $('#hero-order-now-btn').trigger('click'); });

        /* open / closed (IST) */
        var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        var t = istNow(), open = t.mins >= 11 * 60 && t.mins < 22 * 60 + 30;
        $('#open-pill').text(open ? 'Open now' : 'Closed now').toggleClass('closed', !open);
        $('#hero-open-text').text(open ? 'Open now · closes 10:30 PM' : 'Closed · opens 11 AM');
        $('#hero-open-dot').toggleClass('closed', !open);
        $('#timing-tbody tr').each(function () {
            var $d = $(this).find('.day-col');
            if ($d.text().trim() === t.day) { $(this).addClass('today-row'); $d.append('<span class="today-badge">Today</span>'); }
        });

        /* copy address */
        $('#copy-address-btn').on('click', function () {
            var btn = this, txt = $('#address-text').text().replace(/\s+/g, ' ').trim(), old = btn.textContent;
            function done() { btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = old; }, 1800); }
            if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done();
        });

        /* reviews slider */
        var track = document.getElementById('rev-track');
        function revStep(dir) {
            var card = track.querySelector('.rev'); if (!card) return;
            track.scrollBy({ left: dir * (card.offsetWidth + 24), behavior: 'smooth' });
        }
        $('#rev-prev').on('click', function () { revStep(-1); });
        $('#rev-next').on('click', function () { revStep(1); });

        /* favourite hearts */
        $(document).on('click', '.fav-btn', function (e) {
            e.stopPropagation();
            var on = $(this).toggleClass('active').hasClass('active');
            this.textContent = on ? '♥' : '♡';
            if (window.gsap && on) gsap.fromTo(this, { scale: 1.5 }, { scale: 1, duration: .5, ease: 'back.out(3)' });
        });

        /* data-lenis-prevent so overlays scroll natively; pause Lenis while any overlay is open */
        var $ov = $('.order-overlay, .confirmation-overlay, #cart-drawer, #cart-overlay');
        $ov.attr('data-lenis-prevent', '');
        $('#cart-items-list').attr('data-lenis-prevent', '');
        if ('MutationObserver' in window) {
            var syncLock = function () {
                var anyOpen = $('.order-overlay.open, .confirmation-overlay.open, #cart-drawer.open').length > 0;
                if (lenis) { anyOpen ? lenis.stop() : lenis.start(); }
            };
            var mo = new MutationObserver(syncLock);
            $ov.each(function () { mo.observe(this, { attributes: true, attributeFilter: ['class'] }); });

            /* animated cart count */
            var cc = new MutationObserver(function () {
                if (window.gsap && motion) gsap.fromTo('.nav-cart-count', { scale: 1.8 }, { scale: 1, duration: .6, ease: 'elastic.out(1,.5)', overwrite: true });
            });
            $('.nav-cart-count').each(function () { cc.observe(this, { childList: true, characterData: true, subtree: true }); });
        }
    }

    /* ==================================================================
       2 · MENU (category switching, search, banners)
       ================================================================== */
    var BANNERS = {
        'menu-burger': ['burger.webp', '50% 40%', 'Stacked tall.'],
        'menu-chicken': ['grill.webp', '50% 78%', 'Crisp outside, juicy inside.'],
        'menu-bucket': ['grill.webp', '50% 28%', 'Made for sharing.'],
        'menu-shawarma': ['shawarma.webp', '40% 62%', 'Rolled to order.'],
        'menu-pizza': ['pizzas.webp', '50% 50%', 'Fresh from the oven.'],
        'menu-rice': ['pasta.webp', '50% 45%', 'Comfort in a bowl.'],
        'menu-snacks': ['fries.webp', '50% 40%', 'Crunch on the side.'],
        'menu-drinks': ['mojito.webp', '60% 40%', 'Cool down.']
    };
    var menuRefreshT;
    function activateMenuTab(id, fromLink) {
        var $tab = $('.menu-tab[data-target="' + id + '"]');
        if (!$tab.length) return;
        var $new = $('#' + id), $old = $('.menu-section-block.active');
        $('.menu-tab').removeClass('active').attr('aria-pressed', 'false');
        $tab.addClass('active').attr('aria-pressed', 'true');
        var bar = document.getElementById('menu-tabs');
        if (bar) bar.scrollTo({ left: $tab[0].offsetLeft - (bar.clientWidth - $tab[0].offsetWidth) / 2, behavior: 'smooth' });
        if ($old[0] === $new[0]) return;
        $old.removeClass('active'); $new.addClass('active');
        $('#menu-empty').hide();
        if (id !== 'menu-all' || !$('#menu-search-input').val()) { $('#menu-all .is-hidden').removeClass('is-hidden'); }
        if (!fromLink) {
            var top = document.getElementById('menu-body').getBoundingClientRect().top;
            if (top < 140) scrollToTarget(document.getElementById('menu-nav'), { offset: -80, duration: 1 });
        }
        if (window.gsap && motion) {
            gsap.fromTo($new.find('.menu-cat-header, .menu-item'), { y: 18, opacity: 0 },
                { y: 0, opacity: 1, duration: .5, ease: 'power3.out', stagger: { each: .012, amount: .45 }, clearProps: 'transform,opacity', overwrite: 'auto' });
            var img = $new.find('.menu-banner img')[0];
            if (img) gsap.fromTo(img, { scale: 1.25 }, { scale: 1, duration: 1.4, ease: 'power3.out' });
        }
        clearTimeout(menuRefreshT);
        menuRefreshT = setTimeout(function () { if (hasGSAP) ScrollTrigger.refresh(); }, 700);
    }
    function initMenu() {
        // counts
        $('.menu-tab').each(function () {
            var id = $(this).data('target');
            var n = $('#' + id + ' .menu-item').length;
            $(this).find('small').text(id === 'menu-all' ? $('#menu-all .menu-item').length : n);
        });
        // banners
        $.each(BANNERS, function (id, b) {
            var $blk = $('#' + id);
            if ($blk.length) $blk.prepend('<figure class="menu-banner" aria-hidden="true"><img src="' + b[0] + '" alt="" loading="lazy" decoding="async" style="object-position:' + b[1] + '"><span>' + b[2] + '</span></figure>');
        });
        $('.menu-tab').on('click', function () { activateMenuTab($(this).data('target')); });

        // search
        var $in = $('#menu-search-input'), $clear = $('#menu-search-clear'), $empty = $('#menu-empty');
        $in.on('input', function () {
            var q = this.value.toLowerCase().trim();
            $clear.css('display', q ? 'flex' : 'none');
            if (q) activateMenuTab('menu-all', true);
            var any = false;
            $('#menu-all .menu-item').each(function () {
                var hit = $(this).find('.menu-item-name').text().toLowerCase().indexOf(q) > -1;
                $(this).toggleClass('is-hidden', !hit); if (hit) any = true;
            });
            $('#menu-all .menu-category').each(function () {
                $(this).toggleClass('is-hidden', $(this).find('.menu-item:not(.is-hidden)').length === 0);
            });
            $empty.toggle(!!q && !any);
            clearTimeout(menuRefreshT);
            menuRefreshT = setTimeout(function () { if (hasGSAP) ScrollTrigger.refresh(); }, 400);
        });
        $clear.on('click', function () { $in.val('').trigger('input').trigger('focus'); });
    }

    /* ==================================================================
       3 · CURSOR RING + MAGNETIC BUTTONS (fine pointers only)
       ================================================================== */
    function initPointer() {
        if (!motion || !finePointer) return;
        var ring = document.getElementById('cursor-ring');
        var xTo = gsap.quickTo(ring, 'x', { duration: .45, ease: 'power3' });
        var yTo = gsap.quickTo(ring, 'y', { duration: .45, ease: 'power3' });
        $(window).on('pointermove', function (e) { ring.classList.add('is-on'); xTo(e.clientX); yTo(e.clientY); });
        $(document).on('mouseleave', function () { ring.classList.remove('is-on'); });
        $(document).on('mouseenter', 'a, button, .gp, .pick, .ticket, input', function () { ring.classList.add('is-hover'); })
            .on('mouseleave', 'a, button, .gp, .pick, .ticket, input', function () { ring.classList.remove('is-hover'); });

        $('.magnetic').each(function () {
            var el = this;
            var mx = gsap.quickTo(el, 'x', { duration: .5, ease: 'power3' }), my = gsap.quickTo(el, 'y', { duration: .5, ease: 'power3' });
            el.addEventListener('pointermove', function (e) {
                var r = el.getBoundingClientRect();
                mx((e.clientX - (r.left + r.width / 2)) * .22); my((e.clientY - (r.top + r.height / 2)) * .3);
            });
            el.addEventListener('pointerleave', function () { mx(0); my(0); });
        });
        $('.ticket').each(function () {
            var el = this;
            el.addEventListener('pointermove', function (e) {
                var r = el.getBoundingClientRect();
                gsap.to(el, { rotateY: ((e.clientX - r.left) / r.width - .5) * 8, rotateX: -((e.clientY - r.top) / r.height - .5) * 8, duration: .5, ease: 'power3.out', transformPerspective: 900 });
            });
            el.addEventListener('pointerleave', function () { gsap.to(el, { rotateX: 0, rotateY: 0, duration: .8, ease: 'power3.out' }); });
        });
    }

    /* ==================================================================
       4 · MOTION
       ================================================================== */
    var ctx = null, mm = null, embers = null, heroProgress = 0, lastW = 0;
    var EASE = 'expo.out';

    function heroInset(collapsed) {
        var vw = window.innerWidth, vh = window.innerHeight, mobile = vw <= 900;
        var mw = mobile ? vw : Math.min(vw * .52, vh * .82);
        var fw = mobile ? vw * .72 : Math.min(vw * .38, vh * .48);
        var x = (mw - fw) / 2;
        var top = mobile ? vh * .22 : vh * .27, bottom = mobile ? vh * .24 : vh * .12;
        if (collapsed) { top = bottom = vh / 2 - 2; }
        return 'inset(' + top + 'px ' + x + 'px ' + bottom + 'px ' + x + 'px round 8px)';
    }

    /* ---------- build every scroll-driven animation (re-run on width change) ---------- */
    function build() {
        if (ctx) { ctx.revert(); ctx = null; }
        if (mm) { mm.revert(); mm = null; }
        revertSplits();

        ctx = gsap.context(function () {
            var mobile = window.innerWidth <= 900;

            /* ---- text: split once, then reveal on scroll ---- */
            document.querySelectorAll('[data-split]').forEach(function (el) {
                var mode = el.getAttribute('data-split');
                var words = splitWords(el);
                if (mode === 'lines') lineIndexes(words);
                gsap.from(words, {
                    yPercent: 115, duration: 1.15, ease: EASE,
                    stagger: mode === 'lines' ? function (i, t) { return (t._line || 0) * .1; } : .06,
                    scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }
                });
            });

            /* ---- HERO: pinned, scroll-scrubbed storyline ---- */
            var hero = document.querySelector('.hero');
            var tl = gsap.timeline({
                defaults: { ease: 'none' },
                scrollTrigger: {
                    trigger: hero, start: 'top top', end: function () { return '+=' + Math.round(window.innerHeight * (mobile ? 3 : 3.4)); },
                    pin: true, scrub: .7, anticipatePin: 1, invalidateOnRefresh: true,
                    onUpdate: function (self) { heroProgress = self.progress; }
                }
            });
            tl.to('.hl-1', { xPercent: -65, opacity: 0, ease: 'power2.in', duration: 3 }, 0)
                .to('.hl-2', { xPercent: 65, opacity: 0, ease: 'power2.in', duration: 3 }, 0)
                .fromTo('.hero-media img', { scale: 1.08 }, { scale: 1, duration: 4, immediateRender: false }, 0)
                .to('.hero-pizza', { yPercent: -120, rotate: 50, scale: 1.3, opacity: 0, duration: 4 }, 0)
                .to('.hero-dot', { yPercent: -260, opacity: 0, duration: 3.2 }, 0)
                .to('.hero-badge', { yPercent: -340, opacity: 0, duration: 3.2 }, 0)
                .to('.hero-glow', { scale: 1.5, opacity: .5, duration: 6 }, 0)
                .to('.hero-ui', { opacity: 0, yPercent: 40, duration: 1.6, ease: 'power2.in' }, 0)
                .to('.scroll-ind', { opacity: 0, duration: .8 }, 0)
                /* phase 2 – story */
                .to('.hero-shade', { opacity: .5, duration: 2 }, 2.4)
                .fromTo('.hero-story:not(.hero-story2) p i', { yPercent: 115 }, { yPercent: 0, stagger: .35, duration: 1.1, ease: 'power3.out' }, 2.8)
                .fromTo('.hero-story:not(.hero-story2) small', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1 }, 3.8)
                .to('.hero-story:not(.hero-story2) p i', { yPercent: -115, stagger: .2, duration: .9, ease: 'power3.in' }, 5.6)
                .to('.hero-story:not(.hero-story2) small', { opacity: 0, duration: .6 }, 5.6)
                /* phase 3 – burger wipe */
                .to('.hero-media2', { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.4, ease: 'power3.inOut' }, 5.6)
                .fromTo('.hero-media2 img', { scale: 1.2 }, { scale: 1, duration: 3.2 }, 5.6)
                .to('.hero-media img', { xPercent: -8, duration: 2.4 }, 5.6)
                .fromTo('.hero-story2 p i', { yPercent: 115 }, { yPercent: 0, stagger: .35, duration: 1.1, ease: 'power3.out' }, 7.4)
                .fromTo('.hero-story2 small', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .8 }, 8.4)
                /* phase 4 – hand over to the cream intro */
                .to('.hero-story2', { opacity: 0, yPercent: -20, duration: 1, ease: 'power2.in' }, 9.6)
                .to('.hero-curtain', { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.8, ease: 'power2.inOut' }, 9.6);
            tl.fromTo('.hero-media', { clipPath: function () { return heroInset(false); } }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: 3.4, ease: 'power2.inOut', immediateRender: false }, 0);
            gsap.set('.hero-media2', { clipPath: 'inset(0% 0% 0% 100%)' });
            gsap.set('.hero-curtain', { clipPath: 'inset(100% 0% 0% 0%)' });

            /* ---- scrubbed word colour in the intro statement ---- */
            document.querySelectorAll('[data-scrub-words]').forEach(function (el) {
                var words = splitWords(el);
                gsap.fromTo(words, { opacity: .14 }, {
                    opacity: 1, stagger: .12, ease: 'none',
                    scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 45%', scrub: true }
                });
            });

            /* ---- image masks + parallax ---- */
            gsap.utils.toArray('[data-mask]').forEach(function (el) {
                var img = el.querySelector('img');
                gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, {
                    clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut',
                    scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' }
                });
                if (img) {
                    gsap.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
                    gsap.fromTo(img, { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
                }
            });
            gsap.utils.toArray('[data-parallax]').forEach(function (el) {
                var d = parseFloat(el.getAttribute('data-parallax')) || -10;
                gsap.fromTo(el, { yPercent: -d }, { yPercent: d, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
            });
            gsap.utils.toArray('.sig-no').forEach(function (el) {
                gsap.fromTo(el, { xPercent: -25 }, { xPercent: 10, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
            });
            gsap.utils.toArray('.sig-tag').forEach(function (el) {
                gsap.from(el, { scale: 0, rotate: -40, duration: .9, ease: 'back.out(2.4)', scrollTrigger: { trigger: el, start: 'top 85%' } });
            });
            gsap.from('.about-sticker', { scale: 0, rotate: -90, duration: 1, ease: 'back.out(2)', scrollTrigger: { trigger: '.about-sticker', start: 'top 85%' } });

            /* ---- generic fades + section exits ---- */
            gsap.utils.toArray('[data-fade]').forEach(function (el) {
                gsap.from(el, { y: 40, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
            });
            gsap.utils.toArray('[data-exit]').forEach(function (el) {
                gsap.to(el, { opacity: .12, yPercent: -12, ease: 'none', scrollTrigger: { trigger: el, start: 'bottom 10%', end: 'bottom -30%', scrub: true } });
            });

            /* ---- offers: tickets fly in, straighten ---- */
            gsap.utils.toArray('.ticket').forEach(function (el, i) {
                gsap.from(el, { y: 140, rotate: i % 2 ? 5 : -5, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
            });

            /* ---- menu picks ---- */
            gsap.utils.toArray('.pick').forEach(function (el) {
                var im = el.querySelector(':scope > img');
                gsap.from(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.3, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 90%' } });
                if (im) gsap.fromTo(im, { yPercent: -6, scale: 1.12 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
            });

            /* ---- reviews cards ---- */
            gsap.from('.rev', { x: 120, opacity: 0, stagger: .12, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: '.rev-track', start: 'top 85%' } });

            /* ---- footer wordmark ---- */
            gsap.fromTo('#footer-big', { yPercent: 40, opacity: .2 }, { yPercent: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: '#footer-big', start: 'top bottom', end: 'bottom bottom', scrub: true } });

            /* ---- marquees: constant drift + scroll-velocity boost + direction flip ---- */
            gsap.utils.toArray('[data-marquee]').forEach(function (m) {
                var track = m.querySelector('.marquee-track');
                var dir = parseFloat(m.getAttribute('data-marquee')) || 1;
                var t = dir > 0 ? gsap.fromTo(track, { xPercent: 0 }, { xPercent: -50, duration: 26, ease: 'none', repeat: -1 })
                    : gsap.fromTo(track, { xPercent: -50 }, { xPercent: 0, duration: 32, ease: 'none', repeat: -1 });
                var vis = true;
                ScrollTrigger.create({ trigger: m, start: 'top bottom', end: 'bottom top', onToggle: function (s) { vis = s.isActive; vis ? t.play() : t.pause(); } });
                m._marq = { tween: t, dir: dir };
            });
        });

        /* ---- gallery: pinned horizontal on desktop, native swipe on mobile ---- */
        mm = gsap.matchMedia();
        mm.add('(min-width: 900px)', function () {
            var track = document.querySelector('.gal-track');
            var pin = document.querySelector('.gal-pin');
            var n = track.querySelectorAll('.gp').length;
            var dist = function () { return Math.max(0, track.scrollWidth - window.innerWidth); };
            var tween = gsap.to(track, {
                x: function () { return -dist(); }, ease: 'none',
                scrollTrigger: {
                    trigger: pin, start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
                    onUpdate: function (s) {
                        gsap.set('#gal-bar', { scaleX: s.progress });
                        var cur = Math.min(n, Math.round(s.progress * (n - 1)) + 1);
                        document.getElementById('gal-cur').textContent = (cur < 10 ? '0' : '') + cur;
                    }
                }
            });
            track.querySelectorAll('.gp').forEach(function (fig) {
                var img = fig.querySelector('img');
                gsap.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
                gsap.from(fig, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left 92%', toggleActions: 'play none none none' } });
            });
        });
        ScrollTrigger.refresh();
    }

    /* ---------- one animation loop: Lenis ← GSAP ticker; marquee velocity ---------- */
    function initLenis() {
        if (!window.Lenis) return;
        lenis = new Lenis({ duration: 1.15, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }, smoothWheel: true, wheelMultiplier: .95, touchMultiplier: 1.3 });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
        gsap.ticker.lagSmoothing(0);
        var target = 1, cur = 1;
        lenis.on('scroll', function (e) {
            var v = e.velocity || 0;
            target = (v < -0.1 ? -1 : 1) * (1 + Math.min(5, Math.abs(v) * .3));
        });
        gsap.ticker.add(function () {
            target += (Math.sign(target) - target) * .04;           // ease back to the base drift
            cur += (target - cur) * .12;
            document.querySelectorAll('[data-marquee]').forEach(function (m) { if (m._marq) m._marq.tween.timeScale(cur); });
        });
        lenis.stop();   // locked until the intro finishes
    }

    /* ---------- hero embers (Three.js, loaded only when it can pay for itself) ---------- */
    function initEmbers() {
        var low = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.connection && navigator.connection.saveData);
        if (!motion || low) return;
        var canvas = document.getElementById('embers');
        try { var probe = document.createElement('canvas'); if (!(probe.getContext('webgl') || probe.getContext('experimental-webgl'))) return; } catch (e) { return; }
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js';
        s.async = true;
        s.onload = function () { try { startEmbers(canvas); } catch (e) { canvas.style.display = 'none'; } };
        s.onerror = function () { canvas.style.display = 'none'; };
        document.head.appendChild(s);
    }
    function startEmbers(canvas) {
        var THREE = window.THREE; if (!THREE) return;
        var hero = document.querySelector('.hero');
        var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        var scene = new THREE.Scene();
        var camera = new THREE.PerspectiveCamera(50, 1, .1, 50); camera.position.z = 8;
        // soft round sprite
        var c = document.createElement('canvas'); c.width = c.height = 64;
        var g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,230,190,1)'); grad.addColorStop(.25, 'rgba(255,150,70,.9)'); grad.addColorStop(1, 'rgba(243,107,43,0)');
        g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
        var tex = new THREE.CanvasTexture(c);
        var mobile = window.innerWidth < 700;
        var layers = [{ n: mobile ? 36 : 80, size: .09, op: .55, spd: .5, z: -2 }, { n: mobile ? 22 : 46, size: .17, op: .85, spd: .9, z: 1.5 }].map(function (L) {
            var pos = new Float32Array(L.n * 3), seed = [];
            for (var i = 0; i < L.n; i++) { pos[i * 3] = (Math.random() - .5) * 20; pos[i * 3 + 1] = (Math.random() - .5) * 12; pos[i * 3 + 2] = L.z + (Math.random() - .5) * 2; seed.push({ s: .4 + Math.random(), p: Math.random() * 6.28 }); }
            var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            var mat = new THREE.PointsMaterial({ map: tex, size: L.size, transparent: true, opacity: L.op, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
            var pts = new THREE.Points(geo, mat); scene.add(pts);
            return { L: L, pos: pos, seed: seed, geo: geo, mat: mat };
        });
        function resize() {
            var w = hero.clientWidth, h = hero.clientHeight;
            renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        }
        resize(); window.addEventListener('resize', resize);
        var mx = 0, my = 0;
        window.addEventListener('pointermove', function (e) { mx = (e.clientX / window.innerWidth - .5); my = (e.clientY / window.innerHeight - .5); }, { passive: true });
        var halfH = Math.tan(25 * Math.PI / 180) * 8, last = 0;
        gsap.ticker.add(function (time) {
            if (document.hidden || heroProgress > .86) return;       // paused when hero is covered / tab hidden
            var dt = Math.min(.05, time - last); last = time;
            var boost = 1 + heroProgress * 1.6;
            layers.forEach(function (o) {
                for (var i = 0; i < o.seed.length; i++) {
                    var sd = o.seed[i], k = i * 3;
                    o.pos[k + 1] += dt * o.L.spd * sd.s * boost;
                    o.pos[k] += Math.sin(time * sd.s + sd.p) * dt * .35;
                    if (o.pos[k + 1] > halfH * 1.15) { o.pos[k + 1] = -halfH * 1.15; o.pos[k] = (Math.random() - .5) * 20; }
                }
                o.geo.attributes.position.needsUpdate = true;
                o.mat.opacity = o.L.op * (.8 + .2 * Math.sin(time * 2 + o.L.z));
            });
            camera.position.x += (mx * 1.2 - camera.position.x) * .04; camera.position.y += (-my * .8 - camera.position.y) * .04;
            renderer.render(scene, camera);
        });
    }

    /* ---------- preloader → hero entrance ---------- */
    function preloadCritical() {
        var urls = ['grill.webp', 'pizza.webp'];
        var loads = urls.map(function (u) {
            return new Promise(function (res) { var im = new Image(); im.onload = im.onerror = function () { res(); }; im.src = u; if (im.decode) im.decode().then(res, res); });
        });
        var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        var timeout = new Promise(function (res) { setTimeout(res, 3500); });
        return Promise.race([Promise.all(loads.concat([fonts])), timeout]);
    }

    function prepHeroStates() {
        gsap.set('.hw', { yPercent: 112 });
        gsap.set('.hl .tag', { opacity: 0, y: 14 });
        gsap.set('.hero-media', { clipPath: heroInset(true) });
        gsap.set('.hero-media img', { scale: 1.3 });
        gsap.set('.hero-float', { opacity: 0, scale: .6 });
        gsap.set('.hero-ui', { opacity: 0, y: 30 });
        gsap.set('.scroll-ind', { opacity: 0 });
        gsap.set('.nav-bar', { yPercent: -140 });
        gsap.set('.hero-story p i, .hero-story small', { yPercent: 115, opacity: 1 });
        gsap.set('.hero-story small', { opacity: 0, yPercent: 0 });
    }

    function runPreloader() {
        var speed = returning ? 2.4 : 1;
        var counter = { v: 0 }, $count = document.getElementById('pl-count');
        var pre = document.getElementById('preloader');
        var ready = false;
        preloadCritical().then(function () { ready = true; });

        var tl = gsap.timeline({ defaults: { ease: 'power3.out' } }); tl.timeScale(speed);
        tl.to('.pl-flame path', { strokeDashoffset: 0, duration: 1, ease: 'power2.inOut' }, 0)
            .to('.pl-flame .fill', { opacity: 1, duration: .5 }, .7)
            .set('.pl-line', { opacity: 1 }, .35)
            .to('.pl-line', { scaleX: 1, duration: .7, ease: 'expo.out' }, .35)
            .set('.pl-line', { transformOrigin: 'right' })
            .to('.pl-line', { scaleX: 0, duration: .6, ease: 'expo.inOut' }, 1.05)
            .to('.pl-word i', { yPercent: 0, duration: 1.1, stagger: .12, ease: 'expo.out' }, .75)
            .to('.pl-sub', { opacity: 1, duration: .8 }, 1.3)
            .to(counter, { v: 100, duration: 1.8, ease: 'power1.inOut', onUpdate: function () { $count.textContent = String(Math.round(counter.v)).padStart(3, '0'); } }, 0);
        tl.addLabel('hold', 1.9);

        function finish() {
            var out = gsap.timeline({ defaults: { ease: 'expo.inOut' } }); out.timeScale(speed);
            out.to('.pl-word i', { yPercent: -110, duration: .8, stagger: .08 }, 0)
                .to('.pl-flame, .pl-sub, .pl-count, .pl-skip', { opacity: 0, duration: .4 }, 0)
                .to(pre, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1 }, .35)
                .add(heroEntrance, .55)
                .add(function () { pre.remove(); document.body.classList.remove('is-loading'); ensureBuilt(); }, 1.6);
        }
        function waitThenFinish() {
            if (tl.progress() >= 1 && ready) finish(); else setTimeout(waitThenFinish, 60);
        }
        tl.eventCallback('onComplete', waitThenFinish);
        setTimeout(function () { if (document.getElementById('preloader')) { ready = true; tl.progress(1); } }, 6000);   // hard failsafe
    }

    function heroEntrance() {
        var tl = gsap.timeline({ defaults: { ease: EASE } });
        tl.to('.nav-bar', { yPercent: 0, duration: 1.2 }, .9)
            .to('.hero-media', { clipPath: function () { return heroInset(false); }, duration: 1.7, ease: 'expo.inOut' }, 0)
            .to('.hero-media img', { scale: 1.08, duration: 2.2 }, 0)
            .to('.hw', { yPercent: 0, duration: 1.5, stagger: .15 }, .35)
            .to('.hl .tag', { opacity: 1, y: 0, duration: 1 }, 1)
            .to('.hero-float', { opacity: 1, scale: 1, duration: 1.4, stagger: .12 }, .8)
            .to('.hero-ui', { opacity: 1, y: 0, duration: 1.1 }, 1.1)
            .to('.scroll-ind', { opacity: 1, duration: 1 }, 1.5)
            .add(function () { gsap.set('.nav-bar', { clearProps: 'transform' }); }, 2.2)
            .add(function () { if (lenis) lenis.start(); document.body.classList.remove('is-loading'); ensureBuilt(); ScrollTrigger.refresh(); initEmbers(); }, 1.2);
        // gentle idle float on decor (transform-only, hero pauses it via scrub overrides)
        gsap.to('.hero-dot', { y: '+=14', duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    var built = false;
    function ensureBuilt() { if (built) return; built = true; build(); lastW = window.innerWidth; }

    function boot() {
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.config({ ignoreMobileResize: true });
        window.scrollTo(0, 0);
        initLenis();
        prepHeroStates();
        runPreloader();
        var rt;
        $(window).on('resize', function () {
            clearTimeout(rt);
            rt = setTimeout(function () {
                if (window.innerWidth === lastW) return;       // ignore mobile URL-bar height changes
                lastW = window.innerWidth; build(); ScrollTrigger.refresh();
            }, 280);
        });
        window.addEventListener('load', function () { ScrollTrigger.refresh(); });
    }

    function bootStatic() {
        // no animation libs or reduced motion: everything is already visible, just drop the loader
        $('#preloader').remove(); $('body').removeClass('is-loading');
        if (hasGSAP) { /* reduced motion: keep native smooth scrolling */ }
        var els = $('.pick, .ticket');
        els.css({ opacity: 1 });
    }

    /* ---------- go ---------- */
    $(function () {
        try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { }
        initMenu();
        initBasics();
        if (motion) { boot(); initPointer(); } else { bootStatic(); }
    });
})(window.jQuery);
