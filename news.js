// News list for Overview and Macro. Reads live_news.json written by refresh_daily.py.
// Headlines, publishers and links come from outside: they are only ever set as text or as a checked http(s) URL.
(function (root, factory) {
    var api = factory(root);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunNews = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    var HOUR = 3600000;
    var WINDOWS = [{ id: '8h', label: '8 hours', hours: 8 }, { id: '24h', label: '24 hours', hours: 24 }, { id: '7d', label: '7 days', hours: 168 }];
    var SORTS = [{ id: 'importance', label: 'Importance' }, { id: 'time', label: 'Newest' }];
    var state = { window: '24h', sort: 'importance', category: '', doc: null, error: '' };

    function safeUrl(value) {
        try {
            var u = new URL(String(value));
            return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
        } catch (e) { return ''; }
    }

    // Nothing older than seven days or dated in the future is shown, even if the file is old.
    function select(doc, opts, now) {
        var hours = (WINDOWS.filter(function (w) { return w.id === opts.window; })[0] || WINDOWS[1]).hours;
        var rows = ((doc && doc.items) || []).map(function (item) { return { item: item, t: Date.parse(item.published_at) }; })
            .filter(function (r) { return isFinite(r.t) && r.t >= now - hours * HOUR && r.t <= now + 10 * 60000; })
            .filter(function (r) { return !opts.category || (r.item.categories || []).indexOf(opts.category) >= 0; });
        var score = function (r) { return (r.item.importance && r.item.importance.score) || 0; };
        rows.sort(function (a, b) { return opts.sort === 'time' ? b.t - a.t : (score(b) - score(a)) || (b.t - a.t); });
        return rows.map(function (r) { return r.item; });
    }

    function age(iso, now) {
        var min = Math.round((now - Date.parse(iso)) / 60000);
        if (!isFinite(min)) return 'time unknown';
        if (min < 60) return Math.max(0, min) + 'm ago';
        if (min < 48 * 60) return Math.floor(min / 60) + 'h ago';
        return Math.floor(min / 1440) + 'd ago';
    }

    function stamp(iso, precision) {
        var d = new Date(iso);
        if (precision === 'date') return iso.slice(0, 10);
        return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    }

    // One line that separates a failed file, a failed refresh, a partial one and a quiet one.
    function summary(doc, error, now) {
        if (error || !doc || !doc.providers) return { tone: 'bad', text: 'News file unavailable' + (error ? ' (' + error + ')' : '') + '. Run py refresh_daily.py.' };
        var bad = doc.providers.filter(function (p) { return p.status === 'failed'; }).length;
        var text = (doc.providers.length - bad) + ' of ' + doc.providers.length + ' sources answered · checked ' + age(doc.fetchedAt, now);
        if (doc.status === 'failed') return { tone: 'bad', text: 'Last refresh failed: no source answered ' + age(doc.fetchedAt, now) + '. Showing saved stories.' };
        if (now - Date.parse(doc.fetchedAt) > 36 * HOUR) return { tone: 'warn', text: text + '. Run py refresh_daily.py.' };
        return { tone: bad ? 'warn' : 'ok', text: text };
    }

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    function row(item, now) {
        var box = el('article', 'nw-item');
        var imp = item.importance || { tier: 'Low', score: 0, reasons: [] };
        var tag = el('span', 'nw-tier ' + String(imp.tier).toLowerCase(), imp.tier);
        tag.title = 'Score ' + imp.score + ': ' + (imp.reasons || []).map(function (r) { return r.reason + ' ' + (r.points > 0 ? '+' : '') + r.points; }).join(', ');
        box.appendChild(tag);
        var main = el('div', 'nw-main');
        var url = safeUrl(item.link);
        var title = el(url ? 'a' : 'span', 'nw-title', item.headline);
        if (url) { title.href = url; title.target = '_blank'; title.rel = 'noopener noreferrer'; }
        main.appendChild(title);
        var others = (item.alsoReported || []).map(function (r) { return r.publisher; }).filter(function (p, i, all) { return p !== item.publisher && all.indexOf(p) === i; });
        var meta = el('div', 'nw-meta', item.publisher + (item.official ? ' (official)' : '') + ' · ' + stamp(item.published_at, item.time_precision) + ' · ' + age(item.published_at, now) + (others.length ? ' · also ' + others.join(', ') : ''));
        main.appendChild(meta);
        box.appendChild(main);
        return box;
    }

    function segment(options, current, label, pick) {
        var seg = el('div', 'nw-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', label);
        options.forEach(function (o) {
            var b = el('button', 'nw-btn' + (o.id === current ? ' on' : ''), o.label);
            b.type = 'button';
            b.setAttribute('aria-pressed', o.id === current ? 'true' : 'false');
            b.addEventListener('click', function () { pick(o.id); });
            seg.appendChild(b);
        });
        return seg;
    }

    function sources(doc) {
        var box = el('details', 'nw-sources');
        box.appendChild(el('summary', '', 'Sources and ranking'));
        var table = el('table', 'k-table');
        var head = el('tr');
        ['Source', 'Status', 'Kept', 'Received', 'Last answered'].forEach(function (h) { head.appendChild(el('th', '', h)); });
        table.appendChild(head);
        doc.providers.forEach(function (p) {
            var tr = el('tr');
            tr.appendChild(el('td', '', p.publisher + ' · ' + p.id));
            var status = el('td', p.status === 'failed' ? 'neg' : p.status === 'empty' ? 'muted' : 'pos',
                p.status === 'failed' ? 'Failed: ' + p.error : p.status === 'empty' ? 'Answered, nothing relevant' : 'OK');
            tr.appendChild(status);
            tr.appendChild(el('td', 'num', String(p.itemCount)));
            tr.appendChild(el('td', 'num', String(p.received)));
            tr.appendChild(el('td', '', p.lastSuccess ? stamp(p.lastSuccess) : 'never'));
            table.appendChild(tr);
        });
        box.appendChild(table);
        box.appendChild(el('p', 'k-note', 'Importance is the sum of fixed rules applied to the headline: policy rate decisions 5; major data, conflict, sanctions, energy shocks and financial stress 4; related topics 2 to 3; official source 2; Tenaz 5, European gas 3, Canada 2; each other publisher 1 (up to 3); routine notices -3. High is 8 or more, Medium 4 to 7. Hover a label to see the rules that fired.'));
        return box;
    }

    function paint(host, full) {
        if (!host) return;
        var now = Date.now();
        while (host.firstChild) host.removeChild(host.firstChild);
        var bar = el('div', 'nw-bar');
        bar.appendChild(segment(WINDOWS, state.window, 'Published in the last', function (id) { state.window = id; render(); }));
        bar.appendChild(segment(SORTS, state.sort, 'Sort by', function (id) { state.sort = id; render(); }));
        if (full && state.doc && state.doc.items) {
            var cats = {};
            state.doc.items.forEach(function (i) { (i.categories || []).forEach(function (c) { cats[c] = true; }); });
            var pick = el('select', 'k-select');
            pick.setAttribute('aria-label', 'Topic');
            [''].concat(Object.keys(cats).sort()).forEach(function (c) {
                var o = el('option', '', c || 'All topics');
                o.value = c;
                pick.appendChild(o);
            });
            pick.value = state.category;
            pick.addEventListener('change', function () { state.category = pick.value; render(); });
            bar.appendChild(pick);
        }
        var line = summary(state.doc, state.error, now);
        bar.appendChild(el('span', 'nw-status ' + line.tone, line.text));
        host.appendChild(bar);

        var list = el('div', 'nw-list');
        var rows = select(state.doc, { window: state.window, sort: state.sort, category: full ? state.category : '' }, now);
        rows.forEach(function (item) { list.appendChild(row(item, now)); });
        if (!rows.length && state.doc && state.doc.items) {
            var latest = state.doc.items[0];
            list.appendChild(el('p', 'k-note', 'No stories in this window.' + (latest ? ' The newest saved story is from ' + stamp(latest.published_at) + '.' : '')));
        }
        if (full && state.doc && state.doc.providers) list.appendChild(sources(state.doc));
        host.appendChild(list);
    }

    function render() {
        paint(document.getElementById('global-news-feed'), false);
        paint(document.getElementById('macro-news-full'), true);
    }

    function show(doc, error) {
        state.doc = doc && !Array.isArray(doc) ? doc : null;
        state.error = error || '';
        render();
    }

    return { show: show, select: select, summary: summary, safeUrl: safeUrl, age: age, state: state, WINDOWS: WINDOWS };
});
