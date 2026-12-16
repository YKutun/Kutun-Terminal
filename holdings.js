// Personal holdings and a separate watchlist. Browser storage only. Not a tracked source file.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.KutunHoldings = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    'use strict';

    var root = typeof window !== 'undefined' ? window : globalThis;

    var STORE = 'kutun.holdings.v1';
    var POSITION_ID = 'user-tnz-2026-12-14';
    var INSTRUMENT = 'tsx:TNZ';

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    function emptyBook() {
        return { schema: 1, kind: 'kutun-holdings', positions: [], watchlist: [] };
    }

    function reportedTenazPosition() {
        return {
            id: POSITION_ID,
            instrumentId: INSTRUMENT,
            name: 'Tenaz Energy',
            ticker: 'TNZ',
            listing: 'TSX',
            currency: 'CAD',
            purchaseDate: '2026-12-14',
            quantity: 10,
            executionPrice: 42.17,
            consideration: 421.70,
            fees: null,
            feesNote: 'Unknown. Not assumed to be zero.',
            source: 'user-reported transaction, not broker verified',
            recordedAsOf: '2026-12-16',
            thesisId: 'personal-tenaz-2026-12-16',
            valuationModel: 'tenaz'
        };
    }

    function validatePosition(p, errors) {
        if (!p || typeof p !== 'object') { errors.push('position must be an object'); return; }
        ['id', 'instrumentId', 'name', 'ticker', 'listing', 'currency', 'purchaseDate', 'source'].forEach(function (k) {
            if (typeof p[k] !== 'string' || !p[k].trim()) errors.push(p.id + ' ' + k + ' is required');
        });
        if (p.purchaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(p.purchaseDate)) errors.push('purchaseDate must be YYYY-MM-DD');
        if (!isNum(p.quantity) || p.quantity === 0) errors.push('quantity must be a non-zero number');
        if (!isNum(p.executionPrice) || p.executionPrice < 0) errors.push('executionPrice must be a number');
        if (!isNum(p.consideration)) errors.push('consideration must be a number');
        if (p.fees != null && !isNum(p.fees)) errors.push('fees must be a number or null');
    }

    function validateBook(doc) {
        var errors = [];
        if (!doc || doc.kind !== 'kutun-holdings' || doc.schema !== 1) errors.push('not a holdings book');
        if (!Array.isArray(doc.positions)) errors.push('positions must be an array');
        else doc.positions.forEach(function (p) { validatePosition(p, errors); });
        if (!Array.isArray(doc.watchlist)) errors.push('watchlist must be an array');
        var ids = {};
        (doc.positions || []).forEach(function (p) {
            if (ids[p.id]) errors.push('duplicate position ' + p.id);
            ids[p.id] = true;
        });
        return { ok: errors.length === 0, errors: errors };
    }

    function readBook(storage) {
        try {
            var raw = storage.getItem(STORE);
            if (!raw) return { ok: true, book: emptyBook(), empty: true };
            var doc = JSON.parse(raw);
            var v = validateBook(doc);
            if (!v.ok) return { ok: false, error: v.errors[0], book: emptyBook() };
            return { ok: true, book: doc, empty: false };
        } catch (e) {
            return { ok: false, error: 'holdings could not be read', book: emptyBook() };
        }
    }

    function writeBook(storage, book) {
        var v = validateBook(book);
        if (!v.ok) return { ok: false, error: v.errors.join('; ') };
        var payload = JSON.stringify(book);
        try { storage.setItem(STORE, payload); } catch (e) { return { ok: false, error: 'storage write failed' }; }
        var back = storage.getItem(STORE);
        if (back !== payload) return { ok: false, error: 'storage readback mismatch' };
        return { ok: true, book: JSON.parse(back) };
    }

    function addPosition(book, position) {
        var next = clone(book);
        if (next.positions.some(function (p) { return p.id === position.id; })) return { book: next, added: false };
        var check = [];
        validatePosition(position, check);
        if (check.length) return { book: next, added: false, error: check[0] };
        next.positions.push(clone(position));
        return { book: next, added: true };
    }

    function addWatch(book, item) {
        var next = clone(book);
        if (!item || !item.ticker) return { book: next, added: false, error: 'ticker is required' };
        var id = item.instrumentId || ('watch:' + item.ticker);
        if (next.watchlist.some(function (w) { return w.id === id; })) return { book: next, added: false };
        next.watchlist.push({ id: id, instrumentId: id, ticker: item.ticker, name: item.name || item.ticker, note: item.note || '' });
        return { book: next, added: true };
    }

    // Market value uses a dated market observation. Intrinsic value is never the price.
    function mark(position, market) {
        var qty = position.quantity;
        var px = market && isNum(market.value) ? market.value : null;
        var value = px == null ? null : qty * px;
        var pnl = value == null ? null : value - position.consideration;
        return {
            marketPrice: px,
            marketDate: market && market.date || '',
            marketSource: market && market.source || '',
            marketValue: value,
            unrealizedBeforeFees: pnl,
            feesKnown: position.fees != null
        };
    }

    function mount(doc) {
        var host = doc.getElementById('portfolio-root');
        if (!host) return;
        var storage = root.localStorage;
        var status = '';

        function marketObservation() {
            return fetch('model/tenaz-data.json', { cache: 'no-store' }).then(function (res) {
                return res.ok ? res.json() : null;
            }).then(function (data) {
                var p = data && data.market && data.market.price;
                if (!p || typeof p.value !== 'number') return null;
                return { value: p.value, date: p.date, source: p.source, currency: p.currency };
            }).catch(function () { return null; });
        }

        function paint(market) {
            var loaded = readBook(storage);
            while (host.firstChild) host.removeChild(host.firstChild);
            function p(cls, text) { var n = doc.createElement('p'); n.className = cls || 'thesis-note'; n.textContent = text; host.appendChild(n); return n; }
            function h(text) { var n = doc.createElement('h2'); n.textContent = text; host.appendChild(n); return n; }
            h('Holdings and watchlist');
            p('thesis-note', 'Personal positions are in this browser only, under localStorage key ' + STORE + ' for http://127.0.0.1:8765. They are not in the project files and do not travel with git. Another browser, another port, or a cleared site store will not have them. Export is the backup.');
            if (!loaded.ok) p('thesis-bad', loaded.error + ' Nothing was overwritten.');
            if (status) p('thesis-ok', status);
            var book = loaded.book;
            var actions = doc.createElement('div');
            actions.className = 'thesis-actions';
            var add = doc.createElement('button');
            add.type = 'button';
            add.className = 'thesis-btn primary';
            add.textContent = 'Add my reported Tenaz position';
            add.addEventListener('click', function () {
                var again = readBook(storage);
                if (!again.ok) { status = again.error; paint(market); return; }
                var step = addPosition(again.book, reportedTenazPosition());
                if (step.error) { status = step.error; paint(market); return; }
                var written = writeBook(storage, step.book);
                status = !written.ok ? written.error : (step.added ? 'Saved in this browser. Fees are still unknown.' : 'That position is already in this browser. It was not duplicated.');
                paint(market);
            });
            var thesisBtn = doc.createElement('button');
            thesisBtn.type = 'button';
            thesisBtn.className = 'thesis-btn';
            thesisBtn.textContent = 'Save personal Tenaz thesis';
            thesisBtn.addEventListener('click', function () {
                if (!root.KutunThesis || !root.KutunThesis.savePersonalTenaz) { status = 'Thesis storage is not available.'; paint(market); return; }
                var saved = root.KutunThesis.savePersonalTenaz(storage, new Date().toISOString());
                status = !saved.ok ? ('Thesis was not saved. ' + saved.error) : (saved.already ? 'The personal thesis is already saved. The read-only example was not changed.' : 'Personal thesis saved in this browser. It is editable. The read-only example is separate.');
                paint(market);
            });
            var exp = doc.createElement('button');
            exp.type = 'button';
            exp.className = 'thesis-btn';
            exp.textContent = 'Download holdings backup';
            exp.setAttribute('data-explicit-download', 'holdings');
            exp.addEventListener('click', function (event) {
                if (!event.isTrusted) return;
                var raw = storage.getItem(STORE) || JSON.stringify(emptyBook());
                var blob = new Blob([raw], { type: 'application/json' });
                var a = doc.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'kutun-holdings.json';
                a.click();
                URL.revokeObjectURL(a.href);
            });
            actions.appendChild(add);
            actions.appendChild(thesisBtn);
            actions.appendChild(exp);
            host.appendChild(actions);
            var file = doc.createElement('input');
            file.type = 'file';
            file.accept = 'application/json,.json';
            file.setAttribute('aria-label', 'Restore holdings backup');
            file.addEventListener('change', function () {
                var f = file.files && file.files[0];
                file.value = '';
                if (!f) return;
                var reader = new FileReader();
                reader.onload = function () {
                    try {
                        var docu = JSON.parse(String(reader.result || ''));
                        var v = validateBook(docu);
                        if (!v.ok) { status = 'Restore rejected. ' + v.errors[0]; paint(market); return; }
                        var written = writeBook(storage, docu);
                        status = written.ok ? 'Holdings backup restored in this browser.' : written.error;
                    } catch (e) { status = 'That file is not readable JSON. Nothing was changed.'; }
                    paint(market);
                };
                reader.readAsText(f);
            });
            var fileLabel = doc.createElement('label');
            fileLabel.className = 'thesis-note';
            fileLabel.textContent = 'Restore holdings backup';
            fileLabel.appendChild(file);
            host.appendChild(fileLabel);

            h('Holdings');
            if (!book.positions.length) p('', 'No personal holding is stored in this browser yet. The reported Tenaz purchase is not saved until you use the button above.');
            book.positions.forEach(function (pos) {
                var card = doc.createElement('button');
                card.type = 'button';
                card.className = 'thesis-card';
                card.style.textAlign = 'left';
                card.style.whiteSpace = 'pre-wrap';
                var m = mark(pos, pos.instrumentId === 'tsx:TNZ' ? market : null);
                var lines = [
                    pos.name + ' · ' + pos.listing + ':' + pos.ticker + ' · ' + pos.instrumentId,
                    'Quantity ' + pos.quantity + ' · execution ' + pos.currency + ' ' + pos.executionPrice + ' on ' + pos.purchaseDate,
                    'Consideration ' + pos.currency + ' ' + pos.consideration.toFixed(2) + ' before fees. Fees: ' + (pos.fees == null ? 'unknown, not assumed zero' : String(pos.fees)),
                    m.marketPrice == null ? 'No dated market price for this instrument.' : ('Market ' + pos.currency + ' ' + m.marketPrice + ' on ' + m.marketDate + '. Market value ' + m.marketValue.toFixed(2) + '. Unrealized price P&L before fees ' + m.unrealizedBeforeFees.toFixed(2) + '.'),
                    'Source: ' + pos.source + '. This price is not the model value.'
                ];
                card.textContent = lines.join('\n');
                card.addEventListener('click', function () {
                    try { root.sessionStorage.setItem('kutun.theses.openId', pos.thesisId); } catch (e) { /* hint only */ }
                    if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved(pos.thesisId);
                    if (typeof root.switchTab === 'function') root.switchTab('research');
                });
                host.appendChild(card);
                var val = doc.createElement('button');
                val.type = 'button';
                val.className = 'thesis-btn';
                val.textContent = 'Open valuation';
                val.addEventListener('click', function () { if (typeof root.switchTab === 'function') root.switchTab('valuation'); });
                host.appendChild(val);
            });
            p('thesis-note', 'One tab is on screen at a time. The holding opens the research thesis. Open valuation is the linked model. Portfolio allocation is not shown: there is no known portfolio denominator.');

            h('Watchlist');
            p('thesis-note', 'This list is names you choose to follow. It is not the historical equity-terminal snapshot and it is not a holding.');
            if (!book.watchlist.length) p('', 'Watchlist is empty.');
            book.watchlist.forEach(function (w) { p('', w.ticker + ' · ' + w.name); });
            var row = doc.createElement('div');
            row.className = 'thesis-actions';
            var ticker = doc.createElement('input');
            ticker.className = 'thesis-field';
            ticker.placeholder = 'Ticker';
            ticker.setAttribute('aria-label', 'Watchlist ticker');
            var name = doc.createElement('input');
            name.className = 'thesis-field';
            name.placeholder = 'Name';
            name.setAttribute('aria-label', 'Watchlist name');
            var saveW = doc.createElement('button');
            saveW.type = 'button';
            saveW.className = 'thesis-btn';
            saveW.textContent = 'Add to watchlist';
            saveW.addEventListener('click', function () {
                var again = readBook(storage);
                if (!again.ok) { status = again.error; paint(market); return; }
                var step = addWatch(again.book, { ticker: ticker.value.trim(), name: name.value.trim() });
                if (!step.added && !step.error) { status = 'Already on the watchlist.'; paint(market); return; }
                var written = writeBook(storage, step.book);
                status = written.ok ? 'Watchlist updated in this browser.' : written.error;
                paint(market);
            });
            row.appendChild(ticker);
            row.appendChild(name);
            row.appendChild(saveW);
            host.appendChild(row);
        }

        marketObservation().then(function (market) { paint(market); });
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () { mount(document); });
    }

    return {
        STORE: STORE, INSTRUMENT: INSTRUMENT, POSITION_ID: POSITION_ID,
        emptyBook: emptyBook, reportedTenazPosition: reportedTenazPosition,
        validateBook: validateBook, readBook: readBook, writeBook: writeBook,
        addPosition: addPosition, addWatch: addWatch, mark: mark, mount: mount
    };
});
