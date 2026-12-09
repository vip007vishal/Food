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
    function splitChars(el) {
        if (el._cdOrig == null) el._cdOrig = el.innerHTML;
        var label = el.textContent;
        el.setAttribute('aria-label', label.trim());
        var out = [];
        var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = [], n;
        while ((n = walker.nextNode())) nodes.push(n);
        nodes.forEach(function (node) {
            var frag = document.createDocumentFragment();
            node.nodeValue.split('').forEach(function (chr) {
                if (chr === ' ') { frag.appendChild(document.createTextNode(' ')); return; }
                var s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true'); s.textContent = chr;
                frag.appendChild(s); out.push(s);
            });
            node.parentNode.replaceChild(frag, node);
        });
        splits.push(el);
        return out;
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
       2 Â· MENU â€” THE KITCHEN INDEX
       One catalogue (every dish exists once in the DOM, so a dish has one identity in the cart),
       filtered by chapter + search. DISH_IMAGES is the single dish â†’ photograph mapping.
       ================================================================== */
    var DISH_IMAGES = {
        'chicken-dinner-filled-burger': ['menu-images/chicken-dinner-filled-burger.webp', 'menu-images/thumb/chicken-dinner-filled-burger.webp', '50% 50%'],
        'classic-chicken-burger': ['menu-images/classic-chicken-burger.webp', 'menu-images/thumb/classic-chicken-burger.webp', '50% 50%'],
        'classic-grilled-chicken-burger': ['menu-images/classic-grilled-chicken-burger.webp', 'menu-images/thumb/classic-grilled-chicken-burger.webp', '50% 50%'],
        'juicy-cheesy-stuffed-burger': ['menu-images/juicy-cheesy-stuffed-burger.webp', 'menu-images/thumb/juicy-cheesy-stuffed-burger.webp', '50% 50%'],
        'sky-storm-tnt-burger': ['menu-images/sky-storm-tnt-burger.webp', 'menu-images/thumb/sky-storm-tnt-burger.webp', '50% 50%'],
        'sky-scraper-burger': ['menu-images/sky-scraper-burger.webp', 'menu-images/thumb/sky-scraper-burger.webp', '50% 50%'],
        'double-town-chicken-burger': ['menu-images/double-town-chicken-burger.webp', 'menu-images/thumb/double-town-chicken-burger.webp', '50% 50%'],
        'fried-chicken-1pc': ['menu-images/fried-chicken-1pc.webp', 'menu-images/thumb/fried-chicken-1pc.webp', '50% 50%'],
        'fried-chicken-2pc': ['menu-images/fried-chicken-2pc.webp', 'menu-images/thumb/fried-chicken-2pc.webp', '50% 50%'],
        'fried-chicken-3pc': ['menu-images/fried-chicken-3pc.webp', 'menu-images/thumb/fried-chicken-3pc.webp', '50% 50%'],
        'fried-chicken-4pc': ['menu-images/fried-chicken-4pc.webp', 'menu-images/thumb/fried-chicken-4pc.webp', '50% 50%'],
        'fried-chicken-5pc': ['menu-images/fried-chicken-5pc.webp', 'menu-images/thumb/fried-chicken-5pc.webp', '50% 50%'],
        'crispy-chicken-strips': ['menu-images/crispy-chicken-strips.webp', 'menu-images/thumb/crispy-chicken-strips.webp', '50% 50%'],
        'fried-chicken-8pc-mayo': ['menu-images/fried-chicken-8pc-mayo.webp', 'menu-images/thumb/fried-chicken-8pc-mayo.webp', '50% 50%'],
        'fried-chicken-bucket': ['menu-images/fried-chicken-bucket.webp', 'menu-images/thumb/fried-chicken-bucket.webp', '50% 50%'],
        'mega-combo': ['menu-images/mega-combo.webp', 'menu-images/thumb/mega-combo.webp', '50% 50%'],
        'grilled-chicken-pepsi-half': ['menu-images/grilled-chicken-pepsi-half.webp', 'menu-images/thumb/grilled-chicken-pepsi-half.webp', '50% 50%'],
        'grilled-chicken-pepsi-full': ['menu-images/grilled-chicken-pepsi-full.webp', 'menu-images/thumb/grilled-chicken-pepsi-full.webp', '50% 50%'],
        'veg-shawarma': ['menu-images/veg-shawarma.webp', 'menu-images/thumb/veg-shawarma.webp', '50% 50%'],
        'chicken-shawarma': ['menu-images/chicken-shawarma.webp', 'menu-images/thumb/chicken-shawarma.webp', '50% 50%'],
        'crispy-chicken-shawarma': ['menu-images/crispy-chicken-shawarma.webp', 'menu-images/thumb/crispy-chicken-shawarma.webp', '50% 50%'],
        'peri-peri-chicken-shawarma': ['menu-images/peri-peri-chicken-shawarma.webp', 'menu-images/thumb/peri-peri-chicken-shawarma.webp', '50% 50%'],
        'bbq-chicken-shawarma': ['menu-images/bbq-chicken-shawarma.webp', 'menu-images/thumb/bbq-chicken-shawarma.webp', '50% 50%'],
        'veg-schezwan-rice': ['menu-images/veg-schezwan-rice.webp', 'menu-images/thumb/veg-schezwan-rice.webp', '50% 50%'],
        'chicken-dinner-schezwan-rice': ['menu-images/chicken-dinner-schezwan-rice.webp', 'menu-images/thumb/chicken-dinner-schezwan-rice.webp', '50% 50%'],
        'chicken-dinner-special-rice': ['menu-images/chicken-dinner-special-rice.webp', 'menu-images/thumb/chicken-dinner-special-rice.webp', '50% 50%'],
        'grilled-chicken-rice': ['menu-images/grilled-chicken-rice.webp', 'menu-images/thumb/grilled-chicken-rice.webp', '50% 50%'],
        'veg-schezwan-quesadilla': ['menu-images/veg-schezwan-quesadilla.webp', 'menu-images/thumb/veg-schezwan-quesadilla.webp', '50% 50%'],
        'grilled-paneer-wrap': ['menu-images/grilled-paneer-wrap.webp', 'menu-images/thumb/grilled-paneer-wrap.webp', '50% 50%'],
        'grilled-chicken-wrap': ['menu-images/grilled-chicken-wrap.webp', 'menu-images/thumb/grilled-chicken-wrap.webp', '50% 50%'],
        'creamy-chicken-wrap': ['menu-images/creamy-chicken-wrap.webp', 'menu-images/thumb/creamy-chicken-wrap.webp', '50% 50%'],
        'chicken-quesadilla': ['menu-images/chicken-quesadilla.webp', 'menu-images/thumb/chicken-quesadilla.webp', '50% 50%'],
        'peri-peri-chicken-pizza': ['menu-images/peri-peri-chicken-pizza.webp', 'menu-images/thumb/peri-peri-chicken-pizza.webp', '50% 50%'],
        'chicken-mexicana-pizza': ['menu-images/chicken-mexicana-pizza.webp', 'menu-images/thumb/chicken-mexicana-pizza.webp', '50% 50%'],
        'bbq-chicken-pizza': ['menu-images/bbq-chicken-pizza.webp', 'menu-images/thumb/bbq-chicken-pizza.webp', '50% 50%'],
        'classic-bbq-chicken-pizza': ['menu-images/classic-bbq-chicken-pizza.webp', 'menu-images/thumb/classic-bbq-chicken-pizza.webp', '50% 50%'],
        'cottage-cheese-pizza': ['menu-images/cottage-cheese-pizza.webp', 'menu-images/thumb/cottage-cheese-pizza.webp', '50% 50%'],
        'margherita-pizza': ['menu-images/margherita-pizza.webp', 'menu-images/thumb/margherita-pizza.webp', '50% 50%'],
        'cheese-pizza': ['menu-images/cheese-pizza.webp', 'menu-images/thumb/cheese-pizza.webp', '50% 50%'],
        'corn-pizza': ['menu-images/corn-pizza.webp', 'menu-images/thumb/corn-pizza.webp', '50% 50%'],
        'classic-maggi': ['menu-images/classic-maggi.webp', 'menu-images/thumb/classic-maggi.webp', '50% 50%'],
        'maggi-with-cheese': ['menu-images/maggi-with-cheese.webp', 'menu-images/thumb/maggi-with-cheese.webp', '50% 50%'],
        'egg-maggi': ['menu-images/egg-maggi.webp', 'menu-images/thumb/egg-maggi.webp', '50% 50%'],
        'chicken-cheese-maggi': ['menu-images/chicken-cheese-maggi.webp', 'menu-images/thumb/chicken-cheese-maggi.webp', '50% 50%'],
        'chicken-alfredo': ['menu-images/chicken-alfredo.webp', 'menu-images/thumb/chicken-alfredo.webp', '50% 50%'],
        'white-sauce-pasta': ['menu-images/white-sauce-pasta.webp', 'menu-images/thumb/white-sauce-pasta.webp', '50% 50%'],
        'french-fries': ['menu-images/french-fries.webp', 'menu-images/thumb/french-fries.webp', '50% 50%'],
        'hot-spicy-french-fries': ['menu-images/hot-spicy-french-fries.webp', 'menu-images/thumb/hot-spicy-french-fries.webp', '50% 50%'],
        'loaded-baba-fries': ['menu-images/loaded-baba-fries.webp', 'menu-images/thumb/loaded-baba-fries.webp', '50% 50%'],
        'chicken-popcorn': ['menu-images/chicken-popcorn.webp', 'menu-images/thumb/chicken-popcorn.webp', '50% 50%'],
        'hot-crispy-wings': ['menu-images/hot-crispy-wings.webp', 'menu-images/thumb/hot-crispy-wings.webp', '50% 50%'],
        'mint-mojito': ['menu-images/mint-mojito.webp', 'menu-images/thumb/mint-mojito.webp', '50% 50%'],
        'blue-angel': ['menu-images/blue-angel.webp', 'menu-images/thumb/blue-angel.webp', '50% 50%'],
        'vanilla-shake': ['menu-images/vanilla-shake.webp', 'menu-images/thumb/vanilla-shake.webp', '50% 50%'],
        'rose-milk-shake': ['menu-images/rose-milk-shake.webp', 'menu-images/thumb/rose-milk-shake.webp', '50% 50%']
    };
    var kx = { cat: 'all', q: '', cur: null, shown: '', items: [], cats: [], tabs: [], stage: null, built: false };
    var menuRefreshT;
    function normCat(c) { return String(c || 'all').replace(/^menu-/, ''); }
    function menuRefresh(ms) { clearTimeout(menuRefreshT); menuRefreshT = setTimeout(function () { if (hasGSAP) ScrollTrigger.refresh(); }, ms || 500); }
    function isCompactMenu() { return window.matchMedia('(max-width: 960px)').matches; }
    function activateMenuTab(id, fromLink) { setCat(normCat(id), { fromLink: !!fromLink }); }   /* kept for [data-menu-cat] links */

    /* ---------- filtering ---------- */
    function applyFilter() {
        var toks = kx.q ? kx.q.split(' ') : [], vis = [], per = {}, total = 0;
        kx.items.forEach(function (li) {
            var ok = !toks.length || toks.every(function (t) { return li._hay.indexOf(t) > -1; });
            if (ok) { per[li._cat] = (per[li._cat] || 0) + 1; total++; }
            var show = ok && (kx.cat === 'all' || li._cat === kx.cat);
            li.classList.toggle('is-hidden', !show);
            if (show) vis.push(li);
        });
        kx.cats.forEach(function (sec) {
            var n = per[sec.getAttribute('data-cat')] || 0;
            sec.classList.toggle('is-hidden', !(kx.cat === 'all' || sec.getAttribute('data-cat') === kx.cat) || n === 0);
            var bc = sec.querySelector('.badge-count'); if (bc) bc.textContent = n + (n === 1 ? ' dish' : ' dishes');
        });
        kx.tabs.forEach(function (t) {
            var c = t.getAttribute('data-cat'), n = c === 'all' ? total : (per[c] || 0);
            t.querySelector('small').textContent = n;
            t.classList.toggle('is-zero', !!toks.length && n === 0);
        });
        var tab = kx.tabs.filter(function (t) { return t.getAttribute('data-cat') === kx.cat; })[0];
        document.getElementById('menu-body').setAttribute('data-view', kx.cat === 'all' ? 'all' : 'cat');
        document.getElementById('kx-no').textContent = tab ? tab.querySelector('.mt-no').textContent : '00';
        document.getElementById('kx-name').textContent = kx.cat === 'all' ? (toks.length ? 'Search results' : 'All dishes') : tab.querySelector('.mt-name').textContent;
        document.getElementById('kx-count').textContent = vis.length + (vis.length === 1 ? ' dish' : ' dishes');
        var empty = document.getElementById('menu-empty');
        if (toks.length && !vis.length) {
            empty.style.display = 'block';
            empty.innerHTML = (kx.cat !== 'all' && total) ? 'Nothing in this chapter matches &ndash; ' + total + ' in other chapters. <button type="button" class="menu-empty-all">Search every chapter</button>' : 'Nothing matches that search &ndash; try another dish.';
        } else empty.style.display = 'none';
        return vis;
    }

    /* ---------- chapter indicator ---------- */
    function moveInd(animate) {
        var bar = document.getElementById('menu-tabs'), a = bar && bar.querySelector('.menu-tab.active'), ind = bar && bar.querySelector('.tab-ind');
        if (!a || !ind) return;
        var to = isCompactMenu() ? { x: a.offsetLeft, y: 0, width: a.offsetWidth - 12, height: 3 } : { x: 0, y: a.offsetTop, width: 3, height: a.offsetHeight };
        if (window.gsap && motion && animate) gsap.to(ind, Object.assign({ duration: .7, ease: 'expo.out', overwrite: 'auto' }, to));
        else if (window.gsap) gsap.set(ind, to);
        else { ind.style.transform = 'translate(' + to.x + 'px,' + to.y + 'px)'; ind.style.width = to.width + 'px'; ind.style.height = to.height + 'px'; }
    }

    /* ---------- active dish: one photograph, swapped by clip-path ---------- */
    function stageShown() { return kx.stage && kx.stage.photo.offsetParent !== null; }
    function setStageImage(slug, mode) {
        var st = kx.stage, info = DISH_IMAGES[slug]; if (!info) return;
        var src = info[0], pos = info[2];
        if (!motion || !window.gsap || mode === 'instant') {
            if (st.tw) { st.tw.kill(); st.tw = null; }
            st.front.src = src; st.front.style.objectPosition = pos; st.front.style.visibility = 'visible'; st.back.style.visibility = 'hidden'; return;
        }
        if (st.tw) { st.tw.progress(1); st.tw = null; }
        var front = st.front, back = st.back, token = ++st.token;
        back.style.objectPosition = pos; back.src = src;
        var ready = new Promise(function (res) { var done = false, fin = function () { if (!done) { done = true; res(); } }; if (back.decode) back.decode().then(fin, fin); else back.onload = fin; setTimeout(fin, 700); });
        ready.then(function () {
            if (token !== st.token) return;
            back.style.visibility = 'visible';
            st.tw = gsap.timeline({ onComplete: function () {
                back.style.zIndex = 1; front.style.zIndex = 2; front.style.visibility = 'hidden';
                gsap.set([front, back], { clearProps: 'clipPath,transform' });
                st.front = back; st.back = front; st.tw = null;
            } });
            st.tw.fromTo(back, { clipPath: mode === 'shutter' ? 'inset(50% 0% 50% 0%)' : 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: mode === 'shutter' ? .85 : .7, ease: 'expo.inOut' }, 0)
                .fromTo(back, { scale: 1.16 }, { scale: 1, duration: 1.1, ease: 'expo.out' }, 0)
                .to(front, { scale: .96, duration: .7, ease: 'power2.in' }, 0);
        });
    }
    function setStageCaption(li, anim) {
        var els = { cat: document.getElementById('kx-pcat'), name: document.getElementById('kx-pname'), price: document.getElementById('kx-pprice'), tag: document.getElementById('kx-ptag'), no: document.getElementById('kx-pno') };
        els.cat.textContent = li._catName; els.name.textContent = li.getAttribute('data-name');
        els.price.textContent = li.querySelector('.menu-item-price').textContent; els.tag.textContent = li.getAttribute('data-tag') || '';
        els.no.textContent = 'No. ' + String(li._no).padStart(2, '0') + ' / ' + kx.items.length;
        if (anim && motion && window.gsap) gsap.fromTo([els.cat, els.name, els.price], { clipPath: 'inset(100% 0% 0% 0%)', y: 14 }, { clipPath: 'inset(-10% -2% -10% -2%)', y: 0, duration: .75, ease: 'power3.out', stagger: .06, clearProps: 'clipPath,transform', overwrite: 'auto' });
    }
    function setActive(li, o) {
        o = o || {};
        if (kx.cur && kx.cur !== li) kx.cur.classList.remove('is-active');
        if (!li) { kx.cur = null; return; }
        li.classList.add('is-active'); kx.cur = li;
        if (!kx.stage || !stageShown()) return;
        var slug = li.getAttribute('data-dish');
        if (kx.shown === slug && !o.force) return;
        var first = !kx.shown; kx.shown = slug;
        setStageImage(slug, first ? 'instant' : o.mode || 'wipe');
        setStageCaption(li, !first && !o.instant);
    }

    /* ---------- chapter switching ---------- */
    function setCat(cat, o) {
        o = o || {};
        var tab = kx.tabs.filter(function (t) { return t.getAttribute('data-cat') === cat; })[0];
        if (!tab) return;
        if (kx.cat === cat && !o.force) return;
        kx.cat = cat;
        kx.tabs.forEach(function (t) { var on = t === tab; t.classList.toggle('active', on); t.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        var bar = document.getElementById('menu-tabs');
        if (isCompactMenu() && bar) { var nav = bar.parentNode; nav.scrollTo({ left: tab.offsetLeft - 12, behavior: o.fromLink ? 'auto' : 'smooth' }); }
        var vis = applyFilter();
        moveInd(!o.fromLink);
        if (kx.cur) kx.cur.classList.remove('is-open');
        setActive(vis[0] || null, { mode: 'shutter', force: true });
        if (!o.fromLink && !o.quiet) {
            var top = document.getElementById('kx').getBoundingClientRect().top;
            if (top < 70) scrollToTarget(document.getElementById('kx'), { offset: -(isCompactMenu() ? 4 : 70), duration: .9 });
        }
        if (window.gsap && motion && !o.quiet) {
            gsap.fromTo(vis.slice(0, 14), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: .6, ease: 'power3.out', stagger: .035, clearProps: 'transform,opacity', overwrite: 'auto' });
            gsap.fromTo('#kx-chapter > *', { clipPath: 'inset(100% 0% 0% 0%)', y: 18 }, { clipPath: 'inset(-10% -2% -10% -2%)', y: 0, duration: .7, ease: 'power3.out', stagger: .06, clearProps: 'clipPath,transform', overwrite: 'auto' });
        }
        menuRefresh(700);
    }

    function initMenu() {
        var body = document.getElementById('menu-body'); if (!body) return;
        kx.items = Array.prototype.slice.call(body.querySelectorAll('.menu-item'));
        kx.cats = Array.prototype.slice.call(body.querySelectorAll('.menu-category'));
        kx.tabs = Array.prototype.slice.call(document.querySelectorAll('#menu-tabs .menu-tab'));
        var catName = {}; kx.cats.forEach(function (c) { catName[c.getAttribute('data-cat')] = c.querySelector('h3').textContent; });
        kx.items.forEach(function (li, i) {
            li._cat = li.getAttribute('data-cat'); li._catName = catName[li._cat]; li._no = i + 1;
            li._hay = (li.getAttribute('data-name') + ' ' + li._catName).toLowerCase();
            if (!DISH_IMAGES[li.getAttribute('data-dish')]) console.warn('menu: no photograph mapped for', li.getAttribute('data-dish'));
        });
        $('#menu-total').text(kx.items.length); $('#menu-chapters').text(kx.cats.length);
        var photo = document.getElementById('kx-photo');
        if (photo) {
            var imgs = photo.querySelectorAll('.kx-img');
            kx.stage = { photo: photo, front: imgs[0], back: imgs[1], tw: null, token: 0 };
            root.classList.add('kx-on');
        }
        /* indicator */
        var bar = document.getElementById('menu-tabs');
        if (bar && !bar.querySelector('.tab-ind')) { var ind = document.createElement('span'); ind.className = 'tab-ind'; ind.setAttribute('aria-hidden', 'true'); bar.insertBefore(ind, bar.firstChild); }
        var vis = applyFilter(); setActive(vis[0], { instant: true });
        var settle = function () { moveInd(false); if (kx.cur && kx.stage) { if (!kx.shown && stageShown()) setActive(kx.cur, { force: true, instant: true }); } };
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
        setTimeout(settle, 400);
        window.matchMedia('(max-width: 960px)').addEventListener('change', function () { settle(); });
        $(window).on('resize', function () { moveInd(false); });

        kx.tabs.forEach(function (t) { t.addEventListener('click', function () { setCat(t.getAttribute('data-cat')); }); });

        /* dish interaction: hover / keyboard focus update the stage; touch opens the row's own photo */
        $(document).on('pointerover', '#menu-body .menu-item', function (e) { if (e.pointerType && e.pointerType !== 'mouse') return; if (this !== kx.cur) setActive(this); })
            .on('focusin', '#menu-body .menu-item', function () { if (this !== kx.cur) setActive(this); })
            .on('click', '#menu-body .menu-item', function (e) {
                if ($(e.target).closest('button, a').length) return;
                if (isCompactMenu()) {
                    var li = this, open = !li.classList.contains('is-open');
                    kx.items.forEach(function (x) { x.classList.remove('is-open'); });
                    if (open) {
                        if (!li.querySelector('.mi-wide')) { var w = document.createElement('div'); w.className = 'mi-wide'; w.innerHTML = '<img alt="' + li.getAttribute('data-name').replace(/"/g, '&quot;') + '" width="960" height="720" decoding="async" src="' + DISH_IMAGES[li.getAttribute('data-dish')][0] + '" style="object-position:' + DISH_IMAGES[li.getAttribute('data-dish')][2] + '">'; li.appendChild(w); }
                        li.classList.add('is-open');
                    }
                    setActive(li);
                } else setActive(this);
            })
            .on('click', '.menu-empty-all', function () { setCat('all', { quiet: true }); });

        /* search: live, across every chapter; a query switches to All, chapters then narrow it */
        var $in = $('#menu-search-input'), $clear = $('#menu-search-clear');
        var run = function () {
            kx.q = $in.val().toLowerCase().replace(/\s+/g, ' ').trim();
            $clear.css('display', kx.q ? 'flex' : 'none');
            if (kx.q && kx.cat !== 'all') { setCat('all', { quiet: true, fromLink: true }); return; }
            var v = applyFilter();
            if (!kx.cur || kx.cur.classList.contains('is-hidden')) setActive(v[0] || null);
            menuRefresh(400);
        };
        $in.on('input', run).on('keydown', function (e) { if (e.key === 'Escape' && this.value) { this.value = ''; run(); } });
        $clear.on('click', function () { $in.val(''); run(); $in.trigger('focus'); });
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
        var lbl = document.createElement('span'); lbl.className = 'cursor-label'; ring.appendChild(lbl);
        var last = '';
        document.addEventListener('pointerover', function (e) {
            var t = e.target; if (!t || !t.closest) return;
            var s = t.closest('.add-to-cart-btn') ? ['add', 'Add +'] : t.closest('.rev-track') ? ['drag', 'Drag'] : t.closest('.gp') ? ['scroll', 'Scroll'] :
                t.closest('.menu-item') ? ['view', 'View'] : t.closest('.sig-fig, .about-img-a, .intro-img, .kx-photo') ? ['photo', ''] :
                    t.closest('a, button, input, .ticket') ? ['hover', ''] : ['', ''];
            if (s[0] === last) return; last = s[0];
            ring.setAttribute('data-state', s[0]); lbl.textContent = s[1];
        }, { passive: true });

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
    var buildAC = null, vel = 0, galOn = false, fxNodes = [], heroMoveOff = null, ctx = null, mm = null, embers = null, heroProgress = 0, lastW = 0;
    var EASE = 'expo.out';

    function heroInset(collapsed) {
        var vw = window.innerWidth, vh = window.innerHeight, mobile = vw <= 960;
        var mw = mobile ? vw : Math.min(vw * .52, vh * .82);
        var fw = mobile ? vw * .72 : Math.min(vw * .38, vh * .48);
        var x = (mw - fw) / 2;
        var top = mobile ? vh * .22 : vh * .27, bottom = mobile ? vh * .24 : vh * .12;
        if (collapsed) { top = bottom = vh / 2 - 2; }
        return 'inset(' + top + 'px ' + x + 'px ' + bottom + 'px ' + x + 'px round 8px)';
    }

    /* ---------- typography: flat, masked 2D reveals ----------
       No perspective, no rotateX/rotateY, no scale squeeze: the old 3D entrance foreshortened each word while its
       mask also clipped it, then snapped flat when the transform was removed. Each treatment below is ONE timeline
       on ONE trigger, only moves/clips in screen space, and clears its inline transform when it finishes.
         rise  – words climb out from under a baseline mask, staggered by line (default, paragraphs too)
                 · words inside .serif also get a left-to-right ink wipe
         track – large promo headings (data-tx="track" / .offers-title / .gal-title): rise + horizontal wipe
                 + letter-spacing that settles; skipped automatically if the line has no room to breathe */
    function typeReveal(el, words, mode) {
        if (!words.length) return;
        var treat = el.getAttribute('data-tx') || (el.classList.contains('offers-title') || el.classList.contains('gal-title') ? 'track' : 'rise');
        var display = el.classList.contains('display'), seen = {};
        words.forEach(function (w) { var l = w._line || 0; w._pos = seen[l] = (seen[l] == null ? 0 : seen[l] + 1); });
        var delay = function (i, t) { return (t._line || 0) * (display ? .12 : .09) + (t._pos || 0) * (display ? .05 : .035); };
        var serif = words.filter(function (w) { return w.closest('.serif'); });
        var tl = gsap.timeline({
            scrollTrigger: { trigger: el, start: 'top 86%', toggleActions: 'play none none none' },
            onComplete: function () { gsap.set(words, { clearProps: 'transform,clipPath' }); gsap.set(el, { clearProps: 'letterSpacing,clipPath' }); }
        });
        tl.fromTo(words, { yPercent: 112, xPercent: function (i) { return display ? (i % 2 ? 5 : -5) : 0; } },
            { yPercent: 0, xPercent: 0, duration: display ? 1.05 : .9, ease: 'power4.out', stagger: delay }, 0);
        if (serif.length) tl.fromTo(serif, { clipPath: 'inset(-30% 100% -30% -12%)' }, { clipPath: 'inset(-30% -14% -30% -12%)', duration: .95, ease: 'power3.inOut', stagger: delay }, .08);
        if (treat === 'track') {
            var cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), cur = parseFloat(cs.letterSpacing) || 0;
            var lastW = words[words.length - 1], room = el.clientWidth - (lastW.getBoundingClientRect().right - words[0].getBoundingClientRect().left);
            var extra = .07 * fs, oneLine = !lastW._line;
            if (oneLine && extra * el.textContent.length < room * .85) {
                tl.fromTo(el, { letterSpacing: (cur + extra) + 'px' }, { letterSpacing: cur + 'px', duration: 1.5, ease: 'power3.out' }, 0)
                    .fromTo(el, { clipPath: 'inset(-12% 100% -24% -2%)' }, { clipPath: 'inset(-12% -4% -24% -2%)', duration: 1.1, ease: 'power3.inOut' }, 0);
            }
        }
    }

    /* ---------- build every scroll-driven animation (re-run on width change) ---------- */
    function build() {
        if (buildAC) buildAC.abort(); buildAC = new AbortController();
        if (heroMoveOff) { heroMoveOff(); heroMoveOff = null; }
        if (ctx) { ctx.revert(); ctx = null; }
        if (mm) { mm.revert(); mm = null; }
        revertSplits();
        fxNodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); }); fxNodes = [];

        ctx = gsap.context(function () {
            var mobile = window.innerWidth <= 960;

            /* ---- text: split once, then reveal on scroll (flat 2D masked treatments, see typeReveal) ---- */
            document.querySelectorAll('[data-split]').forEach(function (el) {
                if (el.classList.contains('sig-name')) return;     // choreographed inside its signature timeline
                var words = splitWords(el);
                lineIndexes(words);
                typeReveal(el, words, el.getAttribute('data-split'));
            });

            /* ---- HERO: pinned, scroll-scrubbed storyline ---- */
            var hero = document.querySelector('.hero');
            /* timeline units → scroll distance. One unit = HERO_VH_PER_UNIT viewport heights, so the pin always
               lasts exactly as long as the timeline (hold + handoff included). */
            var HERO_VH_PER_UNIT = mobile ? .3 : .32, HERO_HANDOFF = 11.2;
            /* the intro rises from below the viewport to --intro-final-offset (css: 8svh, 16svh ≤960) over the
               handoff, so the pin must last exactly that much scroll after the handoff begins */
            var HERO_UNITS = HERO_HANDOFF + (1 - (mobile ? .16 : .08)) / HERO_VH_PER_UNIT;
            var tl = gsap.timeline({
                defaults: { ease: 'none' },
                scrollTrigger: {
                    trigger: hero, start: 'top top', end: function () { return '+=' + Math.round(window.innerHeight * HERO_VH_PER_UNIT * (tl ? tl.duration() : HERO_UNITS)); },
                    pin: true, scrub: .35, anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 3,
                    onUpdate: function (self) {
                        heroProgress = self.progress;
                        /* intro comes forward from the handoff on. Not a tweened z-index: ScrollTrigger restores the
                           pinned element's inline styles on release, and its pin-spacer holds a copy */
                        var fwd = self.progress * HERO_UNITS >= HERO_HANDOFF;
                        hero.classList.toggle('is-handoff', fwd);
                        if (self.pin && self.pin.parentNode !== hero.ownerDocument.body) self.pin.parentNode.style.zIndex = fwd ? 5 : 7;   /* the pin-spacer copies the hero's z-index and owns the stacking */
                    }
                }
            });
            tl.to('.hl-1', { xPercent: -65, opacity: 0, ease: 'power2.in', duration: 3 }, 0)
                .to('.hl-2', { xPercent: 65, opacity: 0, ease: 'power2.in', duration: 3 }, 0)
                .fromTo('.hero-media img', { scale: 1.08 }, { scale: 1, duration: 4, immediateRender: false }, 0)
                .to('.hero-pizza', { yPercent: -120, rotate: 50, scale: 1.3, opacity: 0, duration: 4 }, 0)
                .to('.hero-dot', { yPercent: -260, opacity: 0, duration: 3.2 }, 0)
                .to('.hero-badge', { yPercent: -340, opacity: 0, duration: 3.2 }, 0)
                .to('.hero-glow', { scale: 1.5, opacity: .5, duration: 6 }, 0)
                .to('.hero-ui', { autoAlpha: 0, yPercent: 40, duration: 1.6, ease: 'power2.in' }, 0)
                .to('.scroll-ind', { opacity: 0, duration: .8 }, 0)
                /* phase 2 – story */
                .to('.hero-shade', { opacity: .5, duration: 2 }, 2.4)
                .fromTo('.hero-story:not(.hero-story2) p i', { yPercent: 115 }, { yPercent: 0, stagger: .35, duration: 1.1, ease: 'power3.out' }, 2.8)
                .fromTo('.hero-story:not(.hero-story2) small', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1 }, 3.8)
                .to('.hero-story:not(.hero-story2) p i', { yPercent: -115, stagger: .2, duration: .9, ease: 'power3.in' }, 5.6)
                .to('.hero-story:not(.hero-story2) small', { opacity: 0, duration: .6 }, 5.6)
                /* phase 3 – burger wipe */
                .addLabel('burgerReveal', 5.6)
                .to('.hero-media2', { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.4, ease: 'power3.inOut' }, 'burgerReveal')
                .fromTo('.hero-media2 img', { scale: 1.2 }, { scale: 1, duration: 3.2 }, 'burgerReveal')
                .to('.hero-media img', { xPercent: -8, duration: 2.4 }, 'burgerReveal')
                /* phase 4 – statement: "Grilled. Fried." then "Stacked tall." (ends 8.85) */
                .addLabel('heroStatement', 7.4)
                .fromTo('.hero-story2 p i', { yPercent: 115 }, { yPercent: 0, stagger: .35, duration: 1.1, ease: 'power3.out' }, 'heroStatement')
                /* phase 5 – CTA only after the headline has settled (8.95 → 9.85) */
                .addLabel('ctaReveal', 8.95)
                .fromTo('.hero-story2 small', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .9, ease: 'power3.out' }, 'ctaReveal')
                /* phase 6 – hold: nothing fades, moves or covers the CTA (9.85 → 11.2) */
                .addLabel('ctaHold', 9.85)
                /* phase 7 – handoff: spans the scroll distance in which the intro rises over the pin */
                .addLabel('heroHandoff', HERO_HANDOFF)
                .to('.hero-story2', { autoAlpha: 0, yPercent: -20, duration: .9, ease: 'power2.in' }, 'heroHandoff')
                .to('.hero-media2 img', { scale: 1.12, duration: 1.4 }, 'heroHandoff')
                .to('.hero-shade', { opacity: .88, duration: 1.4, ease: 'power1.in' }, 'heroHandoff')
                .set({}, {}, HERO_UNITS);   /* pad the timeline to its exact length */
            tl.fromTo('.hero-media', { clipPath: function () { return heroInset(false); } }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: 3.4, ease: 'power2.inOut', immediateRender: false }, 0);
            gsap.set('.hero-media2', { clipPath: 'inset(0% 0% 0% 100%)' });

            /* hero: idle depth (floats breathe) + pointer parallax on desktop */
            gsap.utils.toArray('.hero-pizza, .hero-dot, .hero-badge').forEach(function (el, i) {
                gsap.to(el, { y: (i % 2 ? 1 : -1) * 16, duration: 3.4 + i * .7, ease: 'sine.inOut', yoyo: true, repeat: -1 });
            });
            if (finePointer && !mobile) {
                var layers = [['.hero-glow', 40], ['.hl-1', -10], ['.hl-2', 12]].map(function (l) {
                    var el = document.querySelector(l[0]); if (!el) return null;
                    return { qx: gsap.quickTo(el, 'x', { duration: 1.2, ease: 'power3' }), qy: gsap.quickTo(el, 'y', { duration: 1.2, ease: 'power3' }), d: l[1], sel: l[0] };
                }).filter(Boolean);
                var onMove = function (e) {
                    if (heroProgress > .05) return;
                    var nx = e.clientX / window.innerWidth - .5, ny = e.clientY / window.innerHeight - .5;
                    layers.forEach(function (l) { l.qx(nx * l.d); l.qy(ny * l.d * .6); });
                };
                window.addEventListener('pointermove', onMove, { signal: buildAC.signal, passive: true });
                heroMoveOff = function () { window.removeEventListener('pointermove', onMove); };
            }

            /* ---- scroll progress line ---- */
            ScrollTrigger.create({ start: 0, end: 'max', onUpdate: function (s) { gsap.set('#progress i', { scaleX: s.progress }); } });

            /* ---- scrubbed word colour in the intro statement ---- */
            document.querySelectorAll('[data-scrub-words]').forEach(function (el) {
                var words = splitWords(el);
                gsap.fromTo(words, { opacity: .16 }, {
                    opacity: 1, stagger: .12, ease: 'none',
                    scrollTrigger: { trigger: el, start: 'top 95%', end: 'bottom 100%', scrub: true }
                });
            });

            /* ---- image masks + parallax ---- */
            gsap.utils.toArray('[data-mask]:not(.sig-fig):not(.about-img-a):not(.intro-img)').forEach(function (el) {
                var img = el.querySelector('img');
                gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, {
                    clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut',
                    scrollTrigger: { trigger: el, start: 'top 86%', toggleActions: 'play none none none' }
                });
                if (img) {
                    gsap.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 86%' } });
                    gsap.fromTo(img, { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
                }
            });
            gsap.utils.toArray('[data-parallax]').forEach(function (el) {
                var d = parseFloat(el.getAttribute('data-parallax')) || -10;
                gsap.fromTo(el, { yPercent: -d }, { yPercent: d, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
            });
            gsap.utils.toArray('.sig-no').forEach(function (el) {
                gsap.fromTo(el, { xPercent: mobile ? -4 : -25 }, { xPercent: mobile ? 2 : 10, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
            });
            gsap.utils.toArray('.sig-tag').forEach(function (el) {
                gsap.from(el, { scale: 0, rotate: -40, duration: .9, ease: 'back.out(2.4)', scrollTrigger: { trigger: el, start: 'top 85%' } });
            });
            gsap.from('.about-sticker', { scale: 0, rotate: -90, duration: 1, ease: 'back.out(2)', scrollTrigger: { trigger: '.about-sticker', start: 'top 85%' } });

            /* ---- generic fades + section exits ---- */
            gsap.utils.toArray('[data-fade]').forEach(function (el) {
                gsap.from(el, { y: 40, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 86%' } });
            });
            gsap.utils.toArray('[data-exit]').forEach(function (el) {
                gsap.to(el, { opacity: .3, yPercent: -10, ease: 'none', scrollTrigger: { trigger: el, start: 'bottom -2%', end: 'bottom -45%', scrub: true } });
            });

            /* ---- offers: perforation wipe, stub slide, code typed in ---- */
            gsap.utils.toArray('.ticket').forEach(function (el, i) {
                var code = el.querySelector('.ticket-code'), stub = el.querySelector('.ticket-stub'), big = el.querySelector('.ticket-big');
                var chars = code ? splitChars(code) : [];
                var t = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 86%' } });
                t.fromTo(el, { clipPath: 'inset(0% 100% 0% 0%)', y: 40 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 1.2, ease: 'expo.inOut', clearProps: 'clipPath' }, i % 2 ? .12 : 0)
                    .from(stub, { x: -60, duration: 1.1, ease: 'expo.out' }, .35)
                    .from(chars, { opacity: 0, y: 8, duration: .4, stagger: .045, ease: 'power2.out' }, .6)
                    .fromTo(big, { clipPath: 'inset(-10% 100% -10% -6%)', scale: 1.2, transformOrigin: '0% 60%', opacity: 0 }, { clipPath: 'inset(-10% -8% -10% -6%)', scale: 1, opacity: 1, duration: 1.1, ease: 'power4.out', clearProps: 'clipPath,transform,opacity' }, .55);
            });

            /* ---- reviews cards ---- */
            gsap.from('.rev', { x: 120, opacity: 0, stagger: .12, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: '.rev-track', start: 'top 86%' } });

            /* ---- footer wordmark ---- */

            /* ---- intro: hot words ignite, image opens + light, stats count up once ---- */
            var hot = document.querySelector('.intro-title .hot');
            if (hot) gsap.fromTo(hot.querySelectorAll('.wi'), { color: '#F7F1E8' }, { color: '#F36B2B', stagger: .15, duration: .8, ease: 'power2.out', scrollTrigger: { trigger: '.intro-title', start: 'top 70%' } });
            gsap.utils.toArray('.stat b').forEach(function (b) {
                var raw = b.textContent.trim(), m = raw.match(/^([\d.]+)(.*)$/); if (!m) return;
                var end = parseFloat(m[1]), dec = (m[1].split('.')[1] || '').length, suf = m[2], o = { v: 0 };
                b.textContent = (0).toFixed(dec) + suf;
                ScrollTrigger.create({ trigger: b, start: 'top 86%', once: true, onEnter: function () {
                    gsap.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: function () { b.textContent = o.v.toFixed(dec) + suf; }, onComplete: function () { b.textContent = raw; } });
                } });
            });

            /* ---- signature dishes: four different chapters, not one preset ---- */
            var SVGNS = 'http://www.w3.org/2000/svg';
            gsap.utils.toArray('.sig-item').forEach(function (item, i) {
                var fig = item.querySelector('.sig-fig'), img = fig.querySelector('img'), no = item.querySelector('.sig-no');
                var words = splitWords(item.querySelector('.sig-name')), p = item.querySelector('.sig-text p');
                var price = item.querySelector('.sig-price'), btn = item.querySelector('.btn'), pb = price.querySelector('b');
                var cam = fig.querySelector('.sig-cam');
                if (!cam) { cam = document.createElement('div'); cam.className = 'sig-cam'; fig.insertBefore(cam, img); cam.appendChild(img); }
                var glow = document.createElement('i'); glow.className = 'sig-glow'; glow.setAttribute('aria-hidden', 'true');
                glow.style.setProperty('--gx', ['22%', '78%', '30%', '70%'][i % 4]); glow.style.setProperty('--gc', ['rgba(243,107,43,.26)', 'rgba(216,58,50,.22)', 'rgba(255,170,80,.2)', 'rgba(243,107,43,.22)'][i % 4]);
                item.insertBefore(glow, item.firstChild); fxNodes.push(glow);
                var t = gsap.timeline({ scrollTrigger: { trigger: item, start: 'top 82%', toggleActions: 'play none none none' } });
                t.fromTo(glow, { opacity: 0 }, { opacity: 1, duration: 2, ease: 'sine.inOut' }, 0);

                if (i === 0) {          /* camera aperture: tight circle → iris leaves turn → full frame */
                    var svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'sig-iris'); svg.setAttribute('viewBox', '-50 -50 100 100'); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('aria-hidden', 'true');
                    var leaves = [];
                    for (var k = 0; k < 6; k++) {
                        var g = document.createElementNS(SVGNS, 'g'); g.setAttribute('transform', 'rotate(' + (k * 60) + ')');
                        var pa = document.createElementNS(SVGNS, 'path'); pa.setAttribute('d', 'M0 0 L9 -22 L220 -22'); pa.setAttribute('fill', 'none'); pa.setAttribute('stroke', '#F36B2B'); pa.setAttribute('stroke-width', '.5'); pa.setAttribute('vector-effect', 'non-scaling-stroke');
                        g.appendChild(pa); svg.appendChild(g); leaves.push(pa);
                    }
                    fig.appendChild(svg); fxNodes.push(svg);
                    t.fromTo(fig, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(17% at 50% 50%)', duration: .8, ease: 'expo.out' }, .1)
                        .fromTo(svg, { rotation: -40, scale: .5, opacity: 0, svgOrigin: '0 0', transformOrigin: '50% 50%' }, { rotation: 20, scale: 1, opacity: 1, duration: .9, ease: 'power3.out' }, .15)
                        .to(leaves, { x: 60, duration: 1.2, ease: 'expo.inOut', stagger: .03 }, .7)
                        .to(fig, { clipPath: 'circle(95% at 50% 50%)', duration: 1.5, ease: 'expo.inOut' }, .8)
                        .to(svg, { opacity: 0, rotation: 80, duration: 1, ease: 'power2.in' }, 1.2);
                } else if (i === 1) {   /* diagonal blade from the right, image swings in with depth */
                    t.fromTo(fig, { clipPath: 'polygon(100% 0%, 100% 0%, 100% 100%, 100% 100%)' }, { clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', duration: 1.5, ease: 'expo.inOut' }, 0)
                        .fromTo(img, { scale: 1.35, rotateY: -14, transformPerspective: 900, xPercent: 8 }, { scale: 1, rotateY: 0, xPercent: 0, duration: 2.2, ease: 'expo.out' }, 0);
                } else if (i === 2) {   /* two shutters open from the centre line */
                    t.fromTo(fig, { clipPath: 'inset(50% 0% 50% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut' }, 0)
                        .fromTo(img, { scale: 1.5, yPercent: 10 }, { scale: 1, yPercent: 0, duration: 2.2, ease: 'expo.out' }, 0);
                } else {                /* plate opens from the lower corner */
                    t.fromTo(fig, { clipPath: 'circle(0% at 100% 100%)' }, { clipPath: 'circle(150% at 100% 100%)', duration: 1.7, ease: 'power3.inOut' }, 0)
                        .fromTo(img, { scale: 1.3, rotate: 4 }, { scale: 1, rotate: 0, duration: 2.2, ease: 'expo.out' }, 0);
                }
                /* oversized number: flat outline wipe, a different direction per plate */
                var nv = [{ f: { clipPath: 'inset(-6% 100% -6% -4%)', x: -70 } }, { f: { clipPath: 'inset(-6% -4% 100% -4%)', y: -56 } }, { f: { clipPath: 'inset(-6% -4% -6% 100%)', x: 80 } }, { f: { clipPath: 'inset(100% -4% -6% -4%)', y: 56 } }][i % 4];
                t.fromTo(no, nv.f, { clipPath: 'inset(-6% -6% -6% -4%)', x: 0, y: 0, duration: 1.3, ease: 'power4.out', clearProps: 'clipPath' }, .35)
                    .from(words, { yPercent: 112, xPercent: i % 2 ? 4 : -4, duration: 1, ease: 'power4.out', stagger: .09 }, .65)
                    .from(p, { opacity: 0, y: 26, duration: .9, ease: 'power3.out' }, 1.1)
                    .from(price, { opacity: 0, letterSpacing: '.3em', duration: 1, ease: 'power3.out' }, 1.2)
                    .from(pb, { scale: 1.5, transformOrigin: '0 100%', duration: .9, ease: 'back.out(2.2)' }, 1.3)
                    .from(btn, { opacity: 0, scale: .86, duration: .8, ease: 'back.out(2)' }, 1.5);
                /* decorative frame + spotlight ring + (selected) heat haze; the plate lights up near mid-viewport */
                var pf = document.createElementNS(SVGNS, 'svg'); pf.setAttribute('class', 'photo-frame'); pf.setAttribute('aria-hidden', 'true');
                pf.innerHTML = '<rect x="0" y="0" width="100%" height="100%" pathLength="1" rx="3"/>'; fig.appendChild(pf); fxNodes.push(pf);
                var sp = document.createElementNS(SVGNS, 'svg'); sp.setAttribute('class', 'sig-spot'); sp.setAttribute('viewBox', '0 0 100 100'); sp.setAttribute('aria-hidden', 'true');
                sp.innerHTML = '<circle cx="' + [58, 42, 55, 46][i % 4] + '" cy="50" r="30" pathLength="1"/>'; fig.appendChild(sp); fxNodes.push(sp);
                if (i % 2 === 0 && !mobile) { var hz = document.createElement('i'); hz.className = 'heat-haze'; hz.setAttribute('aria-hidden', 'true'); fig.appendChild(hz); fxNodes.push(hz); }
                ScrollTrigger.create({ trigger: item, start: 'top 62%', end: 'bottom 38%', onToggle: function (s) { item.classList.toggle('is-lit', s.isActive); } });
                /* scroll-linked camera push on the photograph, and a different speed for photo vs. text */
                gsap.fromTo(cam, { scale: 1 }, { scale: 1.1, ease: 'none', scrollTrigger: { trigger: fig, start: 'top 85%', end: 'bottom 20%', scrub: true } });
                gsap.fromTo(img, { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
                gsap.fromTo(fig, { y: i % 2 ? 36 : -36 }, { y: i % 2 ? -36 : 36, ease: 'none', scrollTrigger: { trigger: item, start: 'top bottom', end: 'bottom top', scrub: true } });
            });

            /* ---- about: list items cascade, sticker keeps turning with the scroll ---- */
            gsap.from('.about-list li', { opacity: 0, x: -24, stagger: .08, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '.about-list', start: 'top 86%' } });
            gsap.to('.about-sticker', { rotate: 14, ease: 'none', scrollTrigger: { trigger: '#about', start: 'top bottom', end: 'bottom top', scrub: true } });

            /* ---- offers: staggered rise + moving light ---- */
            document.querySelectorAll('.ticket').forEach(function (el) {
                el.addEventListener('pointermove', function (e) {
                    var r = el.getBoundingClientRect();
                    el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px');
                }, { signal: buildAC.signal, passive: true });
            });

            /* ---- visit: hours rows + contact lines cascade ---- */
            gsap.from('#timing-tbody tr', { opacity: 0, x: -30, stagger: .07, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '#timing-tbody', start: 'top 86%' } });
            gsap.from('.contact-detail', { opacity: 0, y: 24, stagger: .1, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '.contact-list', start: 'top 86%' } });

            /* ---- reviews: slider progress ---- */
            var rt = document.getElementById('rev-track'), rb = document.getElementById('rev-bar');
            if (rt && rb) {
                var upd = function () { var max = rt.scrollWidth - rt.clientWidth; gsap.set(rb, { scaleX: max > 4 ? Math.max(.12, rt.scrollLeft / max) : 1 }); };
                rt.addEventListener('scroll', upd, { passive: true, signal: buildAC.signal }); upd();
            }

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
            menuEntrance(mobile);
            fx(mobile);
        });

        /* ---- gallery: pinned horizontal on desktop, native swipe on mobile ---- */
        mm = gsap.matchMedia();
        mm.add('(min-width: 961px)', function () {
            var track = document.querySelector('.gal-track');
            var pin = document.querySelector('.gal-pin');
            var n = track.querySelectorAll('.gp').length;
            var dist = function () { return Math.max(0, track.scrollWidth - window.innerWidth); };
            var tween = gsap.to(track, {
                x: function () { return -dist(); }, ease: 'none',
                scrollTrigger: {
                    trigger: pin, start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: .4, invalidateOnRefresh: true, anticipatePin: 1, refreshPriority: 2,
                    onToggle: function (s) { galOn = s.isActive; },
                    onUpdate: function (s) {
                        gsap.set('#gal-bar', { scaleX: s.progress });
                        var cur = Math.min(n, Math.round(s.progress * (n - 1)) + 1);
                        document.getElementById('gal-cur').textContent = (cur < 10 ? '0' : '') + cur;
                    }
                }
            });
            track.querySelectorAll('.gp').forEach(function (fig, gi) {
                var img = fig.querySelector('img'), amp = [5, 9, 13][gi % 3];
                gsap.to(fig, { keyframes: { scale: [.93, 1.06, .93] }, ease: 'none', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left 92%', end: 'right 8%', scrub: true } });
                gsap.fromTo(img, { xPercent: -amp }, { xPercent: amp, ease: 'none', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
                gsap.from(fig, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left 92%', toggleActions: 'play none none none' } });
                gsap.fromTo(img, { scale: 1.18 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left right', end: 'center center', scrub: true } });
                var gf = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); gf.setAttribute('class', 'photo-frame'); gf.setAttribute('aria-hidden', 'true');
                gf.innerHTML = '<rect x="0" y="0" width="100%" height="100%" pathLength="1" rx="3"/>'; fig.appendChild(gf); fxNodes.push(gf);
                ScrollTrigger.create({ trigger: fig, containerAnimation: tween, start: 'left 66%', end: 'right 34%', onToggle: function (s) { fig.classList.toggle('is-focus', s.isActive); } });
                var cap = fig.querySelector('figcaption');
                if (cap) gsap.from(cap, { clipPath: 'inset(100% 0% 0% 0%)', y: 26, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: fig, containerAnimation: tween, start: 'left 70%', toggleActions: 'play none none none' } });
            });
        });
        ScrollTrigger.refresh();
    }


    /* ==================================================================
       4a · MENU ENTRANCE – kitchen-pass reveal (runs inside build()'s gsap.context)
       a flame line crosses the section boundary · count-up total · index opens tab by tab ·
       first dish photograph opens like a shutter · catalogue follows with a short stagger
       ================================================================== */
    function menuEntrance(mobile) {
        var menu = document.getElementById('menu'); if (!menu) return;
        var fl = menu.querySelector('.menu-flame');
        if (fl) {
            var line = fl.querySelector('i'), glyph = fl.querySelector('svg');
            gsap.timeline({ scrollTrigger: { trigger: menu, start: 'top 88%', toggleActions: 'play none none none' } })
                .fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 1.7, ease: 'expo.inOut' }, 0)
                .fromTo(glyph, { x: 0, opacity: 1 }, { x: function () { return fl.offsetWidth; }, duration: 1.7, ease: 'expo.inOut', immediateRender: false }, 0)
                .to(glyph, { opacity: 0, duration: .35, ease: 'power1.in' }, 1.4);
        }
        var tot = document.getElementById('menu-total');
        if (tot) {
            var N = kx.items.length, o = { v: 0 }; tot.textContent = '0';
            gsap.fromTo(tot, { clipPath: 'inset(100% 0% 0% 0%)', yPercent: 30 }, { clipPath: 'inset(-6% -4% -6% -4%)', yPercent: 0, duration: 1.1, ease: 'power4.out', clearProps: 'clipPath,transform', scrollTrigger: { trigger: tot, start: 'top 90%' } });
            ScrollTrigger.create({ trigger: tot, start: 'top 90%', once: true, onEnter: function () {
                gsap.to(o, { v: N, duration: 1.5, ease: 'power3.out', onUpdate: function () { tot.textContent = Math.round(o.v); }, onComplete: function () { tot.textContent = N; } });
            } });
        }
        gsap.from('.kx-edge-i', { clipPath: 'inset(100% 0% 0% 0%)', duration: 1.1, ease: 'expo.inOut', stagger: .1, clearProps: 'clipPath', scrollTrigger: { trigger: '.kx-edge', start: 'top 92%' } });
        gsap.from('.kx-edge-i img', { scale: 1.4, duration: 1.6, ease: 'expo.out', stagger: .1, clearProps: 'transform', scrollTrigger: { trigger: '.kx-edge', start: 'top 92%' } });

        var kxEl = document.getElementById('kx'); if (!kxEl) return;
        var rows = kx.items.filter(function (li) { return !li.classList.contains('is-hidden'); }).slice(0, 7);
        var tl = gsap.timeline({ scrollTrigger: { trigger: kxEl, start: 'top 76%', toggleActions: 'play none none none' } });
        tl.fromTo('#menu-tabs .menu-tab', { clipPath: 'inset(0% 100% 0% 0%)', x: -16 }, { clipPath: 'inset(0% -2% 0% -2%)', x: 0, duration: .8, ease: 'power3.out', stagger: .05, clearProps: 'clipPath,transform' }, 0)
            .fromTo('.menu-search-wrapper', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(-10% -2% -10% -2%)', duration: .9, ease: 'power3.inOut', clearProps: 'clipPath' }, .1)
            .fromTo('#kx-chapter > *', { clipPath: 'inset(100% 0% 0% 0%)', y: 18 }, { clipPath: 'inset(-10% -2% -10% -2%)', y: 0, duration: .8, ease: 'power3.out', stagger: .07, clearProps: 'clipPath,transform' }, .25)
            .fromTo(rows, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: .8, ease: 'power3.out', stagger: .07, clearProps: 'transform,opacity' }, .4);
        if (!mobile && kx.stage) {
            tl.fromTo('#kx-photo', { clipPath: 'inset(50% 0% 50% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'expo.inOut', clearProps: 'clipPath' }, .15)
                .fromTo(kx.stage.front, { scale: 1.22 }, { scale: 1, duration: 1.8, ease: 'expo.out', clearProps: 'transform' }, .15)
                .fromTo('.kx-cap > *', { clipPath: 'inset(100% 0% 0% 0%)', y: 16 }, { clipPath: 'inset(-10% -2% -10% -2%)', y: 0, duration: .8, ease: 'power3.out', stagger: .08, clearProps: 'clipPath,transform' }, .7);
        }
    }

    /* ==================================================================
       4b · FX LAYER – bespoke section motion (runs inside build()'s gsap.context)
       ================================================================== */
    function fx(mobile) {
        var SVGNS = 'http://www.w3.org/2000/svg';

        /* labels slide open horizontally */
        gsap.utils.toArray('.label').forEach(function (el) {
            gsap.from(el, { clipPath: 'inset(0% 100% 0% 0%)', x: -18, duration: 1.1, ease: 'power4.out', clearProps: 'clipPath,transform', scrollTrigger: { trigger: el, start: 'top 88%' } });
        });

        /* oversized numbers (stats): flat baseline reveal; the count-up lives in build() */
        gsap.utils.toArray('.stat b').forEach(function (b, i) {
            gsap.fromTo(b, { clipPath: 'inset(100% 0% 0% 0%)', yPercent: 45 }, { clipPath: 'inset(-6% -4% -6% -4%)', yPercent: 0, duration: 1, ease: 'power4.out', delay: i * .12, clearProps: 'clipPath,transform', scrollTrigger: { trigger: '.stats', start: 'top 86%' } });
        });

        /* intro: diagonal-blade image reveal, highlighted words track open, hand-drawn rule under the stats */
        var ii = document.querySelector('.intro-img');
        if (ii) {
            gsap.fromTo(ii, { clipPath: 'polygon(0% 0%, 32% 0%, 0% 100%, 0% 100%)' }, { clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: ii, start: 'top 85%' } });
            gsap.fromTo(ii.querySelector('img'), { scale: 1.35 }, { scale: 1, duration: 2.2, ease: 'expo.out', scrollTrigger: { trigger: ii, start: 'top 85%' } });
            gsap.fromTo(ii.querySelector('img'), { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: ii, start: 'top bottom', end: 'bottom top', scrub: true } });
        }
        var hot = document.querySelector('.intro-title .hot');
        if (hot) gsap.fromTo(hot, { letterSpacing: '.07em' }, { letterSpacing: '0em', duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.intro-title', start: 'top 70%' } });
        var st = document.querySelector('.intro .stats');
        if (st) {
            var sv = document.createElementNS(SVGNS, 'svg'); sv.setAttribute('class', 'draw-rule'); sv.setAttribute('viewBox', '0 0 400 14'); sv.setAttribute('preserveAspectRatio', 'none'); sv.setAttribute('aria-hidden', 'true');
            var sp = document.createElementNS(SVGNS, 'path'); sp.setAttribute('d', 'M0 7 C 50 0, 80 14, 140 7 S 250 0, 320 8 S 380 10, 400 6'); sp.setAttribute('vector-effect', 'non-scaling-stroke');
            sv.appendChild(sp); st.appendChild(sv); fxNodes.push(sv);
            var len = sp.getTotalLength ? sp.getTotalLength() : 600;
            gsap.fromTo(sp, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: st, start: 'top 95%', end: 'top 55%', scrub: true } });
        }

        /* flame ribbon: one continuous stroke drawn through the signature chapter, warming from orange to cream */
        var sig = document.getElementById('signature');
        if (sig && !mobile) {
            var rb = document.createElementNS(SVGNS, 'svg'); rb.setAttribute('class', 'ribbon'); var RW = sig.offsetWidth, RH = sig.offsetHeight; rb.setAttribute('viewBox', '0 0 ' + RW + ' ' + RH); rb.setAttribute('aria-hidden', 'true');
            rb.innerHTML = '<defs><linearGradient id="rbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F36B2B"/><stop offset=".55" stop-color="#FFB36B"/><stop offset="1" stop-color="#F7F1E8"/></linearGradient></defs>' +
                '<path d="' + scaleD('M-20 60 C 220 20, 380 190, 520 140 S 760 -10, 980 120 C 1060 170, 960 300, 780 330 S 330 330, 210 440 S 90 640, 300 700 S 780 650, 840 820 S 700 1000, 470 1060 S 140 1150, 260 1290 S 640 1420, 1020 1560', RW / 1000, RH / 1600) + '" fill="none" stroke="url(#rbg)" stroke-width="3.5" stroke-linecap="round"/>' +
                '<path d="' + scaleD('M-20 90 C 220 50, 380 220, 520 170 S 760 20, 980 150', RW / 1000, RH / 1600) + '" fill="none" stroke="#F36B2B" stroke-opacity=".35" stroke-width="1.5"/>';
            sig.appendChild(rb); fxNodes.push(rb);
            var rp = rb.querySelectorAll('path');
            rp.forEach(function (p) { var l = p.getTotalLength(); p.style.strokeDasharray = l; p.style.strokeDashoffset = l; p._l = l; });
            gsap.to(rp[0], { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: sig, start: 'top 70%', end: 'bottom 55%', scrub: true } });
            gsap.to(rp[1], { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: sig, start: 'top 70%', end: 'top 20%', scrub: true } });
            gsap.fromTo(rb, { opacity: 1 }, { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.sig-stack', start: 'bottom 85%', end: 'bottom 40%', scrub: true } });
        }

        /* oversized travelling words: outline → filled while crossing the viewport */
        gsap.utils.toArray('[data-travel]').forEach(function (el, i) {
            gsap.fromTo(el, { xPercent: i ? -22 : 14, '--fill': '0%' }, { xPercent: i ? 6 : -24, '--fill': '100%', ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom 12%', scrub: true } });
        });

        /* about: narrow slice opens across the frame while the copy slides in behind it */
        var ai = document.querySelector('.about-img-a');
        if (ai) {
            var at = gsap.timeline({ scrollTrigger: { trigger: ai, start: 'top 82%' } });
            at.fromTo(ai, { clipPath: 'inset(0% 40% 0% 40%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.7, ease: 'expo.inOut' }, 0)
                .fromTo(ai.querySelector('img'), { scale: 1.5, xPercent: -8 }, { scale: 1, xPercent: 0, duration: 2.2, ease: 'expo.out' }, 0)
                .from('.about-copy', { x: mobile ? 0 : 70, y: mobile ? 30 : 0, opacity: 0, duration: 1.4, ease: 'expo.out' }, .5);
            gsap.fromTo(ai.querySelector('img'), { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: ai, start: 'top bottom', end: 'bottom top', scrub: true } });
        }

        /* reviews: the active card gets its words in */
        /* flame edge: cream tongues lick up over the dark section boundary */
        [['signature', 'about'], ['reviews', 'timing']].forEach(function (pair) {
            var prev = document.getElementById(pair[0]); if (!prev || mobile) return;
            var fe = document.createElementNS(SVGNS, 'svg'); fe.setAttribute('class', 'flame-edge'); fe.setAttribute('viewBox', '0 0 1200 100'); fe.setAttribute('preserveAspectRatio', 'none'); fe.setAttribute('aria-hidden', 'true');
            fe.innerHTML = '<path d="M0 100 V70 C40 70 50 20 80 8 C95 40 120 50 140 70 C170 70 190 30 215 0 C240 35 262 52 290 72 C330 72 345 38 372 14 C395 44 420 56 445 74 C485 74 500 26 532 6 C552 38 578 56 600 72 C640 72 660 32 690 12 C706 42 732 58 760 72 C800 72 818 30 848 4 C866 38 890 56 915 74 C955 74 972 36 1000 14 C1018 44 1042 58 1070 72 C1110 72 1130 40 1150 20 C1165 46 1185 60 1200 66 V100 Z" fill="currentColor"/>';
            prev.appendChild(fe); fxNodes.push(fe);
            gsap.fromTo(fe, { scaleY: .12, transformOrigin: '50% 100%' }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: prev, start: 'bottom 125%', end: 'bottom 72%', scrub: true } });
            gsap.fromTo(fe.firstChild, { x: 0 }, { x: -60, ease: 'none', scrollTrigger: { trigger: prev, start: 'bottom 125%', end: 'bottom 30%', scrub: true } });
        });

        /* visit: a drawn route travels from the hours toward the store pin */
        var route = document.querySelector('.route path'), pin = document.querySelector('.route-pin');
        if (route && pin && !mobile) {
            var rsv = route.ownerSVGElement, rr = rsv.getBoundingClientRect();
            if (!route._d0) route._d0 = route.getAttribute('d');
            rsv.setAttribute('viewBox', '0 0 ' + rr.width.toFixed(0) + ' ' + rr.height.toFixed(0)); rsv.setAttribute('preserveAspectRatio', 'xMinYMin meet');
            route.setAttribute('d', scaleD(route._d0, rr.width / 100, rr.height / 100));
            var rl = route.getTotalLength(); route.style.strokeDasharray = rl + ' ' + rl; route.style.strokeDashoffset = rl;
            var rtop = parseFloat(getComputedStyle(rsv).top) || 0;
            gsap.set(pin, { left: 0, top: 0 });
            ScrollTrigger.create({ trigger: '.visit-grid', start: 'top 80%', end: 'top 25%', scrub: .2, animation: gsap.to({}, { duration: 1 }),
                onUpdate: function (s) {
                    var p = s.progress, pt = route.getPointAtLength(rl * p);
                    route.style.strokeDashoffset = rl * (1 - p);
                    gsap.set(pin, { x: pt.x, y: pt.y + rtop, opacity: p > .02 ? 1 : 0, scale: .6 + .4 * Math.min(1, p * 3) });
                    pin.classList.toggle('arrived', p > .98);
                } });
        }

        /* footer wordmark: ONE tween + ONE trigger drives rise, tracking, opacity and the outline→solid fill.
           Flat: no perspective or rotation. The wordmark sits above a short footer bar, so 'bottom bottom' is never
           reachable; the end is clamped to the real scroll limit so progress reaches 1 exactly when the page stops. */
        var fb = document.getElementById('footer-big');
        if (fb) {
            gsap.fromTo(fb,
                { yPercent: 14, opacity: .35, letterSpacing: function () { return (-.05 * parseFloat(getComputedStyle(fb).fontSize)) + 'px'; }, '--fill': '0%' },
                { yPercent: 0, opacity: 1, letterSpacing: function () { return (-.01 * parseFloat(getComputedStyle(fb).fontSize)) + 'px'; }, '--fill': '100%', ease: 'none', immediateRender: true,
                    scrollTrigger: {
                        trigger: fb, start: 'top 100%', invalidateOnRefresh: true, scrub: .15,
                        end: function (self) {
                            var room = ScrollTrigger.maxScroll(window) - self.start;
                            return '+=' + Math.max(80, Math.min(window.innerHeight * .8, room));
                        }
                    } });
        }
    }
    function scaleD(d, sx, sy) {
        var i = 0;
        return d.replace(/-?\d+(\.\d+)?/g, function (n) { return (parseFloat(n) * ((i++ % 2) ? sy : sx)).toFixed(1); });
    }
    /* ==================================================================
       4c · AMBIENT LIGHT, REVIEWS DRAG, MENU POLISH (registered once)
       ================================================================== */
    function initAmbient() {
        if (!motion) return;
        /* warm light that follows the pointer inside dark sections, brighter while scrolling */
        var lit = $('#signature, #offers, #reviews, .footer').addClass('lit').toArray();
        var cur = { x: 0, y: 0, t: null, li: 0 }, tgt = { x: 0, y: 0 };
        if (finePointer) {
            window.addEventListener('pointermove', function (e) {
                var hit = null;
                for (var i = 0; i < lit.length; i++) { var r = lit[i].getBoundingClientRect(); if (e.clientY >= r.top && e.clientY <= r.bottom) { hit = lit[i]; tgt.x = e.clientX - r.left; tgt.y = e.clientY - r.top; break; } }
                if (hit !== cur.t) { if (cur.t) cur.t.style.setProperty('--li', 0); cur.t = hit; if (hit) { cur.x = tgt.x; cur.y = tgt.y; } }
            }, { passive: true });
            gsap.ticker.add(function () {
                if (!cur.t || document.hidden) return;
                cur.x += (tgt.x - cur.x) * .08; cur.y += (tgt.y - cur.y) * .08;
                cur.li += (Math.min(1, .45 + Math.abs(vel) * .08) - cur.li) * .08;
                cur.t.style.setProperty('--lx', cur.x.toFixed(0) + 'px'); cur.t.style.setProperty('--ly', cur.y.toFixed(0) + 'px'); cur.t.style.setProperty('--li', cur.li.toFixed(2));
            });
            /* soft highlight sliding across photographs */
            $(document).on('pointermove', '.sig-fig, .about-img-a, .intro-img', function (e) {
                var r = this.getBoundingClientRect();
                this.style.setProperty('--px', ((e.clientX - r.left) / r.width * 100).toFixed(0) + '%'); this.style.setProperty('--py', ((e.clientY - r.top) / r.height * 100).toFixed(0) + '%');
            });
        }

        /* coupon applied: restrained confirmation on the ticket */
        $(document).on('click', '.coupon-apply-btn', function () {
            var t = $(this).closest('.ticket')[0]; if (!t) return;
            t.classList.add('is-applied');
            gsap.fromTo($(t).find('.ticket-big'), { scale: 1.25 }, { scale: 1, duration: .9, ease: 'elastic.out(1,.55)', overwrite: true });
            setTimeout(function () { t.classList.remove('is-applied'); }, 1400);
        });

        /* menu: selected-item highlight on add */
        $(document).on('click', '.menu-item button, .menu-item .add-btn', function () {
            var it = $(this).closest('.menu-item')[0]; if (!it || $(this).hasClass('fav-btn')) return;
            gsap.fromTo(it, { backgroundColor: 'rgba(243,107,43,.22)' }, { backgroundColor: 'rgba(243,107,43,0)', duration: 1.1, ease: 'power2.out', clearProps: 'backgroundColor' });
        });

        /* reviews: drag with inertia, active card scales and its words arrive */
        var tr = document.getElementById('rev-track');
        if (tr) {
            var cards = Array.prototype.slice.call(tr.querySelectorAll('.rev'));
            var activeCard = null;
            var sync = function () {
                var mid = tr.getBoundingClientRect().left + tr.clientWidth * .38, best = null, bd = 1e9;
                cards.forEach(function (c) {
                    var r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid), k = Math.max(0, 1 - d / (tr.clientWidth * .7));
                    c.style.setProperty('--k', k.toFixed(3));
                    if (d < bd) { bd = d; best = c; }
                });
                if (best && best !== activeCard) {
                    cards.forEach(function (c) { c.classList.toggle('is-active', c === best); });
                    activeCard = best;
                    var q = best.querySelector('blockquote');
                    if (q && !q._shown) { q._shown = true; gsap.fromTo(q, { clipPath: 'inset(0% 0% 100% 0%)', y: 14 }, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 1, ease: 'expo.out', clearProps: 'clipPath,transform' }); }
                }
            };
            var raf = 0;
            tr.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; sync(); }); }, { passive: true });
            sync(); setTimeout(sync, 1500);
            /* drag (mouse) with momentum, then snap to the nearest card */
            var down = false, sx = 0, sl = 0, lastX = 0, v = 0, moved = 0;
            tr.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; down = true; moved = 0; sx = lastX = e.clientX; sl = tr.scrollLeft; v = 0; tr.classList.add('is-drag'); gsap.killTweensOf(tr); });
            window.addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx)); tr.scrollLeft = sl - dx; v = e.clientX - lastX; lastX = e.clientX; });
            window.addEventListener('pointerup', function () {
                if (!down) return; down = false; tr.classList.remove('is-drag');
                var proj = tr.scrollLeft - v * 14, cw = cards[0].offsetWidth + 24, snap = Math.round(proj / cw) * cw;
                tr.style.scrollSnapType = 'none';
                gsap.to(tr, { scrollLeft: Math.max(0, Math.min(tr.scrollWidth - tr.clientWidth, snap)), duration: 1, ease: 'power3.out', onComplete: function () { tr.style.scrollSnapType = ''; } });
            });
            tr.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
            tr.addEventListener('keydown', function (e) {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tr.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * (cards[0].offsetWidth + 24), behavior: 'smooth' }); }
            });
        }
    }


    /* ==================================================================
       4d · PHASE 4 – photo interaction, food-to-cart, cart & coupon feedback (registered once)
       ================================================================== */
    function initPhase4() {
        if (!motion) return;

        /* --- interactive photography: tilt, focal drift and light, interpolated, desktop only --- */
        if (finePointer) {
            var cur = null, rect = null, dirty = true, q = null;
            window.addEventListener('scroll', function () { dirty = true; }, { passive: true });
            var SEL = '.sig-fig, .gp, .intro-img';
            var reset = function () { if (q) { q.rx(0); q.ry(0); q.x(0); q.y(0); } cur = null; q = null; };
            document.addEventListener('pointermove', function (e) {
                var f = e.target && e.target.closest ? e.target.closest(SEL) : null;
                if (f !== cur) {
                    reset(); cur = f; dirty = true;
                    if (f) {
                        var t = f.querySelector('.sig-cam') || f.querySelector('img'); if (!t) { cur = null; return; }
                        gsap.set(t, { transformPerspective: 900 });
                        q = { rx: gsap.quickTo(t, 'rotationX', { duration: .9, ease: 'power3' }), ry: gsap.quickTo(t, 'rotationY', { duration: .9, ease: 'power3' }), x: gsap.quickTo(t, 'x', { duration: 1.1, ease: 'power3' }), y: gsap.quickTo(t, 'y', { duration: 1.1, ease: 'power3' }) };
                    }
                }
                if (!cur) return;
                if (dirty) { rect = cur.getBoundingClientRect(); dirty = false; }
                var nx = (e.clientX - rect.left) / rect.width - .5, ny = (e.clientY - rect.top) / rect.height - .5;
                q.ry(nx * 6); q.rx(-ny * 5); q.x(-nx * 16); q.y(-ny * 12);
                cur.style.setProperty('--px', ((nx + .5) * 100).toFixed(0) + '%'); cur.style.setProperty('--py', ((ny + .5) * 100).toFixed(0) + '%');
            }, { passive: true });
            document.addEventListener('pointerleave', reset, true);
            document.documentElement.addEventListener('mouseleave', reset);
        }

        /* --- food → cart: purely decorative; the order.js click handler has already run --- */
        var flyBusy = 0;
        document.addEventListener('click', function (e) {
            var btn = e.target.closest ? e.target.closest('.add-to-cart-btn') : null;
            if (!btn || e.__cdFly) return; e.__cdFly = true;
            var now = Date.now(); if (now - flyBusy < 220) return; flyBusy = now;
            try { flyToCart(btn); } catch (err) { /* decorative only */ }
        });
        function visibleCart() {
            var els = [document.getElementById('nav-cart-btn'), document.getElementById('floating-cart-btn')];
            for (var i = 0; i < els.length; i++) { var el = els[i]; if (!el) continue; var r = el.getBoundingClientRect(); if (r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) return el; }
            return els[0];
        }
        function flyToCart(btn) {
            var cart = visibleCart(); if (!cart) return;
            var $it = $(btn).closest('.menu-item'), src = '';
            var own = $it.find('.mi-thumb img')[0];
            if (own) src = own.getAttribute('src');
            var a = btn.getBoundingClientRect(), b = cart.getBoundingClientRect();
            var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
            var el = document.createElement('div'); el.className = 'fly'; el.setAttribute('aria-hidden', 'true');
            el.innerHTML = src ? '<img alt="" src="' + src + '">' : '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z" fill="#171411"/></svg>';
            document.body.appendChild(el);
            var cx = (x0 + x1) / 2 + (x1 > x0 ? 40 : -40), cy = Math.min(y0, y1) - 150;
            var st = { p: 0 }, tick = 0;
            gsap.set(el, { x: x0, y: y0, scale: .5, rotation: -14, opacity: 0 });
            gsap.timeline({ onComplete: function () { el.remove(); } })
                .to(el, { opacity: 1, scale: 1, duration: .18, ease: 'power2.out' }, 0)
                .to(st, {
                    p: 1, duration: .85, ease: 'power2.inOut',
                    onUpdate: function () {
                        var p = st.p, m = 1 - p;
                        var x = m * m * x0 + 2 * m * p * cx + p * p * x1, y = m * m * y0 + 2 * m * p * cy + p * p * y1;
                        gsap.set(el, { x: x, y: y, rotation: -14 + p * 200, scale: 1 - .62 * p });
                        if ((tick++ % 3) === 0 && p < .92) spark(x, y);
                    }
                }, .05)
                .to(el, { opacity: 0, duration: .15 }, .8)
                .add(function () {
                    gsap.fromTo(cart, { scale: 1.28, rotation: -9 }, { scale: 1, rotation: 0, duration: .8, ease: 'elastic.out(1,.45)', overwrite: 'auto' });
                    var ring = document.createElement('i'); ring.className = 'cart-ring'; ring.style.left = x1 + 'px'; ring.style.top = y1 + 'px'; document.body.appendChild(ring);
                    gsap.fromTo(ring, { scale: .4, opacity: .9 }, { scale: 2.2, opacity: 0, duration: .7, ease: 'power2.out', onComplete: function () { ring.remove(); } });
                }, .88);
        }
        function spark(x, y) {
            var s = document.createElement('i'); s.className = 'spark'; document.body.appendChild(s);
            gsap.fromTo(s, { x: x - 3, y: y - 3, scale: 1, opacity: .95 }, { x: x - 3 + (Math.random() - .5) * 18, y: y - 3 + 14 + Math.random() * 12, scale: 0, opacity: 0, duration: .55 + Math.random() * .2, ease: 'power1.out', onComplete: function () { s.remove(); } });
        }

        /* --- cart drawer: receipt-style reveal, row feedback, total settle, coupon stamp --- */
        var drawer = document.getElementById('cart-drawer');
        if (drawer && window.MutationObserver) {
            var wasOpen = false, prev = {}, couponAt = 0;
            new MutationObserver(function () {
                var open = drawer.classList.contains('open');
                if (open && !wasOpen) {
                    gsap.from(drawer.querySelectorAll('.cart-item, .cart-coupon-section, .cart-bill-row, .cart-footer'), { y: 16, opacity: 0, clipPath: 'inset(0% 0% 100% 0%)', duration: .8, ease: 'expo.out', stagger: .06, delay: .18, clearProps: 'transform,opacity,clipPath' });
                    gsap.from('#bill-total', { y: 10, opacity: 0, duration: .9, ease: 'expo.out', delay: .5, clearProps: 'transform,opacity' });
                }
                wasOpen = open;
            }).observe(drawer, { attributes: true, attributeFilter: ['class'] });

            var list = document.getElementById('cart-items-list');
            if (list) new MutationObserver(function () {
                var now = {};
                list.querySelectorAll('.cart-item').forEach(function (row) {
                    var id = row.getAttribute('data-id'), n = parseInt((row.querySelector('.qty-num') || {}).textContent, 10) || 0; now[id] = n;
                    if (drawer.classList.contains('open') && wasOpen && prev.hasOwnProperty(id) && prev[id] !== n) {
                        gsap.fromTo(row, { backgroundColor: 'rgba(243,107,43,.16)' }, { backgroundColor: 'rgba(243,107,43,0)', duration: 1, ease: 'power2.out', clearProps: 'backgroundColor' });
                        gsap.fromTo(row.querySelector('.qty-num'), { scale: 1.7, y: n > prev[id] ? 6 : -6 }, { scale: 1, y: 0, duration: .6, ease: 'back.out(2.4)', clearProps: 'transform' });
                    }
                });
                prev = now;
            }).observe(list, { childList: true });

            var total = document.getElementById('bill-total');
            if (total) new MutationObserver(function () { if (wasOpen) gsap.fromTo(total, { y: 8, opacity: .35 }, { y: 0, opacity: 1, duration: .6, ease: 'expo.out', clearProps: 'transform,opacity', overwrite: 'auto' }); }).observe(total, { childList: true });

            $(document).on('click', '.coupon-apply-btn, #apply-coupon-btn', function () { couponAt = Date.now(); });
            var disc = document.getElementById('bill-discount');
            if (disc) new MutationObserver(function () {
                var amt = parseInt((disc.textContent || '').replace(/[^\d]/g, ''), 10) || 0;
                if (!amt || !couponAt || Date.now() - couponAt > 6000 || !wasOpen) return;      // only after the server-priced discount is real
                couponAt = 0;
                var bill = document.getElementById('cart-bill-section'); if (!bill) return;
                var m = ((document.getElementById('coupon-result') || {}).textContent || '').match(/Coupon\s+([A-Z0-9]+)/i);
                var st = document.createElement('div'); st.className = 'coupon-stamp'; st.setAttribute('aria-hidden', 'true'); st.innerHTML = '<b>' + (m ? m[1].toUpperCase() : 'APPLIED') + '</b><span>Applied</span>';
                bill.style.position = 'relative'; bill.appendChild(st);
                gsap.timeline({ onComplete: function () { st.remove(); } })
                    .fromTo(st, { scale: 2.6, rotation: -22, opacity: 0 }, { scale: 1, rotation: -9, opacity: 1, duration: .5, ease: 'back.out(2.2)' })
                    .fromTo('#bill-discount-row', { x: -14, opacity: .3 }, { x: 0, opacity: 1, duration: .7, ease: 'expo.out', clearProps: 'transform,opacity' }, .1)
                    .to(st, { opacity: 0, duration: .6, delay: 1.6 });
            }).observe(disc, { childList: true });
        }
    }

    /* ---------- one animation loop: Lenis ← GSAP ticker; marquee velocity ---------- */
    function initLenis() {
        if (!window.Lenis) return;
        lenis = new Lenis({ duration: 1.15, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }, smoothWheel: true, wheelMultiplier: .95, touchMultiplier: 1.3 });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
        gsap.ticker.lagSmoothing(0);
        var target = 1, cur = 1, lsCur = 0, galTilt = false;
        lenis.on('scroll', function (e) {
            var v = e.velocity || 0;
            target = (v < -0.1 ? -1 : 1) * (1 + Math.min(5, Math.abs(v) * .3));
        });
        gsap.ticker.add(function () {
            vel += ((lenis.velocity || 0) - vel) * .1;
            target += (Math.sign(target) - target) * .04;           // ease back to the base drift
            cur += (target - cur) * .12;
            var ls = Math.min(.07, Math.abs(cur) > 1.2 ? (Math.abs(cur) - 1) * .012 : 0);
            if (Math.abs(ls - lsCur) > .002) { lsCur = ls; document.querySelectorAll('[data-marquee]').forEach(function (m) { m.style.setProperty('--ls', ls.toFixed(3) + 'em'); }); }
            if (galOn) { var ry = Math.max(-9, Math.min(9, vel * -.55)); gsap.set('.gp', { rotateY: ry, transformPerspective: 1100 }); galTilt = true; }
            else if (galTilt) { galTilt = false; gsap.set('.gp', { rotateY: 0 }); }
            document.querySelectorAll('[data-marquee]').forEach(function (m) { if (m._marq) { m._marq.tween.timeScale(cur); gsap.set(m.querySelector('.marquee-track'), { skewX: Math.max(-8, Math.min(8, (cur - Math.sign(cur)) * -3 * Math.sign(cur))) }); } });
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
            var wind = Math.sin(time * .18) * .22 + .12;
            layers.forEach(function (o) {
                for (var i = 0; i < o.seed.length; i++) {
                    var sd = o.seed[i], k = i * 3;
                    o.pos[k + 1] += dt * o.L.spd * sd.s * boost * (1 + Math.min(2.2, Math.abs(vel) * .05));
                    o.pos[k] += (Math.sin(time * sd.s + sd.p) * .35 + wind + mx * 1.4 * o.L.spd) * dt;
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
            .add(function () { if (lenis) lenis.start(); document.body.classList.remove('is-loading'); ensureBuilt(); ScrollTrigger.refresh(); initEmbers(); jumpToHash(); }, 1.2);
    }

    /* deep links (#menu, #contact …): land on the section once the page is built */
    function jumpToHash() {
        var h = location.hash; if (!h || h.length < 2 || h === '#top') return;
        var el; try { el = document.querySelector(h); } catch (e) { return; }
        if (!el) return;
        var done = function () {
            var y = Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - (h === '#menu' ? 10 : 64));
            if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
        };
        done(); setTimeout(function () { ScrollTrigger.refresh(); done(); }, 2600);
    }

    var built = false;
    function ensureBuilt() { if (built) return; built = true; build(); lastW = window.innerWidth; }

    function boot() {
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.config({ ignoreMobileResize: true });
        window.scrollTo(0, 0);
        initLenis();
        initAmbient();
        initPhase4();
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
        var els = $('.ticket');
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
