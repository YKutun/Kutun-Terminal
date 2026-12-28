// Portfolio page. data/private/holdings.json is the position record; data/private/watchlist.json is the watchlist. Not a broker feed.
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
    var OWNER_ME = 'me';

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function round2(n) { return Math.round(n * 100) / 100; }

    function emptyBook() {
        return { schema: 2, kind: 'kutun-holdings', owners: [{ id: OWNER_ME, name: 'Me' }], lots: [], watchlist: [] };
    }

    function reportedTenazLot() {
        return {
            id: POSITION_ID,
            instrumentId: INSTRUMENT,
            name: 'Tenaz Energy',
            ticker: 'TNZ',
            listing: 'TSX',
            currency: 'CAD',
            ownerId: OWNER_ME,
            account: '',
            enteredBy: '',
            purchaseDate: '2026-12-14',
            quantity: 10,
            executionPrice: 42.17,
            consideration: 421.70,
            fees: null,
            feesNote: 'Unknown. Not assumed to be zero.',
            source: 'user-reported transaction, not broker verified',
            thesisId: 'personal-tenaz-2026-12-16',
            valuationModel: 'tenaz'
        };
    }

    function ensureOwner(book, id, name) {
        if (!book.owners.some(function (o) { return o.id === id; })) book.owners.push({ id: id, name: name || id });
    }

    function lotFromLegacy(p) {
        return {
            id: p.id,
            instrumentId: p.instrumentId,
            name: p.name,
            ticker: p.ticker,
            listing: p.listing,
            currency: p.currency,
            ownerId: p.ownerId || OWNER_ME,
            account: p.account || '',
            enteredBy: p.enteredBy || '',
            purchaseDate: p.purchaseDate,
            quantity: p.quantity,
            executionPrice: p.executionPrice,
            consideration: p.consideration,
            fees: p.fees == null ? null : p.fees,
            feesNote: p.feesNote || (p.fees == null ? 'Unknown. Not assumed to be zero.' : ''),
            source: p.source,
            thesisId: p.thesisId || '',
            valuationModel: p.valuationModel || ''
        };
    }

    function migrate(doc) {
        if (!doc || doc.kind !== 'kutun-holdings') return { ok: false, error: 'not a holdings book' };
        if (doc.schema === 2 && Array.isArray(doc.lots)) {
            var book = clone(doc);
            if (!Array.isArray(book.owners)) book.owners = [];
            if (!Array.isArray(book.watchlist)) book.watchlist = [];
            ensureOwner(book, OWNER_ME, 'Me');
            return { ok: true, book: book, migrated: false };
        }
        if (doc.schema === 1 && Array.isArray(doc.positions)) {
            var next = emptyBook();
            next.watchlist = Array.isArray(doc.watchlist) ? clone(doc.watchlist) : [];
            doc.positions.forEach(function (p) { next.lots.push(lotFromLegacy(p)); });
            return { ok: true, book: next, migrated: true };
        }
        return { ok: false, error: 'holdings schema is not 1 or 2' };
    }

    function validateLot(p, errors) {
        if (!p || typeof p !== 'object') { errors.push('lot must be an object'); return; }
        ['id', 'instrumentId', 'name', 'ticker', 'listing', 'currency', 'ownerId', 'purchaseDate', 'source'].forEach(function (k) {
            if (typeof p[k] !== 'string' || !p[k].trim()) errors.push((p.id || 'lot') + ' ' + k + ' is required');
        });
        if (p.account != null && typeof p.account !== 'string') errors.push('account must be a string');
        if (p.enteredBy != null && typeof p.enteredBy !== 'string') errors.push('enteredBy must be a string');
        if (p.purchaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(p.purchaseDate)) errors.push('purchaseDate must be YYYY-MM-DD');
        if (!isNum(p.quantity) || p.quantity === 0) errors.push('quantity must be a non-zero number');
        if (!isNum(p.executionPrice) || p.executionPrice < 0) errors.push('executionPrice must be a number');
        if (!isNum(p.consideration)) errors.push('consideration must be a number');
        if (p.fees != null && !isNum(p.fees)) errors.push('fees must be a number or null');
    }

    function validateBook(doc) {
        var migrated = migrate(doc);
        if (!migrated.ok) return { ok: false, errors: [migrated.error] };
        var errors = [];
        var ids = {};
        migrated.book.lots.forEach(function (lot) {
            validateLot(lot, errors);
            if (ids[lot.id]) errors.push('duplicate lot ' + lot.id);
            ids[lot.id] = true;
        });
        return { ok: errors.length === 0, errors: errors, book: migrated.book, migrated: migrated.migrated };
    }

    function readBook(storage) {
        try {
            var raw = storage.getItem(STORE);
            if (!raw) return { ok: true, book: emptyBook(), empty: true, migrated: false };
            var doc = JSON.parse(raw);
            var v = validateBook(doc);
            if (!v.ok) return { ok: false, error: v.errors[0], book: emptyBook() };
            return { ok: true, book: v.book, empty: false, migrated: !!v.migrated };
        } catch (e) {
            return { ok: false, error: 'holdings could not be read', book: emptyBook() };
        }
    }

    function writeBook(storage, book) {
        var v = validateBook(book);
        if (!v.ok) return { ok: false, error: v.errors.join('; ') };
        var payload = JSON.stringify(v.book);
        try { storage.setItem(STORE, payload); } catch (e) { return { ok: false, error: 'storage write failed' }; }
        if (storage.getItem(STORE) !== payload) return { ok: false, error: 'storage readback mismatch' };
        return { ok: true, book: JSON.parse(payload) };
    }

    function addLot(book, lot) {
        var next = clone(book);
        if (next.schema !== 2) {
            var migrated = migrate(next);
            if (!migrated.ok) return { book: book, added: false, error: migrated.error };
            next = migrated.book;
        }
        var row = clone(lot);
        if (!row.ownerId) row.ownerId = OWNER_ME;
        if (row.account == null) row.account = '';
        if (row.enteredBy == null) row.enteredBy = '';
        ensureOwner(next, row.ownerId, row.ownerId === OWNER_ME ? 'Me' : row.ownerId);
        if (next.lots.some(function (p) { return p.id === row.id; })) return { book: next, added: false };
        var check = [];
        validateLot(row, check);
        if (check.length) return { book: next, added: false, error: check[0] };
        next.lots.push(row);
        return { book: next, added: true };
    }

    function addOwner(book, name) {
        var next = clone(book);
        var label = String(name || '').trim();
        if (!label) return { book: next, added: false, error: 'owner name is required' };
        var id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'owner';
        if (next.owners.some(function (o) { return o.id === id; })) return { book: next, added: false };
        next.owners.push({ id: id, name: label });
        return { book: next, added: true, id: id };
    }

    function addWatch(book, item) {
        var next = clone(book);
        if (!item || !item.ticker) return { book: next, added: false, error: 'ticker is required' };
        var id = item.instrumentId || ('watch:' + item.ticker);
        if (next.watchlist.some(function (w) { return w.id === id; })) return { book: next, added: false };
        next.watchlist.push({ id: id, instrumentId: id, ticker: item.ticker, name: item.name || item.ticker, note: item.note || '' });
        return { book: next, added: true };
    }

    function priceChange(entry, market) {
        if (!isNum(entry) || entry === 0 || !isNum(market)) return null;
        return (market - entry) / entry;
    }

    function markLot(lot, market) {
        var px = market && isNum(market.value) ? market.value : null;
        var value = px == null ? null : lot.quantity * px;
        var pnl = value == null ? null : value - lot.consideration;
        return {
            marketPrice: px,
            marketDate: market && market.date || '',
            marketSource: market && market.source || '',
            marketCurrency: market && market.currency || lot.currency,
            marketValue: value,
            unrealizedBeforeFees: pnl,
            priceChange: priceChange(lot.executionPrice, px),
            feesKnown: lot.fees != null
        };
    }

    function aggregate(lots, marketOf) {
        var groups = {};
        lots.forEach(function (lot) {
            var key = lot.ownerId + '|' + lot.instrumentId;
            if (!groups[key]) groups[key] = [];
            groups[key].push(lot);
        });
        return Object.keys(groups).map(function (key) {
            var rows = groups[key];
            var qty = rows.reduce(function (s, r) { return s + r.quantity; }, 0);
            var cost = rows.reduce(function (s, r) { return s + r.consideration; }, 0);
            var entry = qty ? cost / qty : null;
            var market = marketOf(rows[0]);
            var px = market && isNum(market.value) ? market.value : null;
            var value = px == null ? null : qty * px;
            return {
                key: key,
                ownerId: rows[0].ownerId,
                instrumentId: rows[0].instrumentId,
                name: rows[0].name,
                ticker: rows[0].ticker,
                listing: rows[0].listing,
                currency: rows[0].currency,
                account: rows.map(function (r) { return r.account; }).filter(Boolean).join(', '),
                quantity: qty,
                cost: cost,
                entry: entry,
                marketPrice: px,
                marketDate: market && market.date || '',
                marketSource: market && market.source || '',
                marketValue: value,
                pnl: value == null ? null : value - cost,
                priceChange: priceChange(entry, px),
                feesUnknown: rows.some(function (r) { return r.fees == null; }),
                thesisId: rows[0].thesisId,
                valuationModel: rows[0].valuationModel,
                lots: rows
            };
        });
    }

    function money(n, ccy) {
        if (!isNum(n)) return '—';
        return (ccy ? ccy + ' ' : '') + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function pct(x) {
        if (!isNum(x)) return '—';
        return (x * 100).toFixed(6) + '%';
    }

    var PRIVATE_URL = 'data/private/holdings.json';
    var FILE_SCHEMA = 'kutun_holdings_v1';

    function validDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
        var parts = value.split('-');
        var dt = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
        return dt.getUTCFullYear() === +parts[0] && dt.getUTCMonth() === +parts[1] - 1 && dt.getUTCDate() === +parts[2];
    }

    function validatePrivate(doc) {
        var errors = [];
        if (!doc || doc.schema !== FILE_SCHEMA) return { ok: false, errors: ['missing or unknown schema'], rows: [] };
        if (!Array.isArray(doc.holdings)) return { ok: false, errors: ['holdings must be a list'], rows: [] };
        var seen = {};
        var rows = [];
        doc.holdings.forEach(function (row, i) {
            var where = 'holdings[' + i + ']';
            var bad = false;
            if (!row || typeof row.id !== 'string' || !row.id.trim()) { errors.push(where + ' id is required'); bad = true; }
            else if (seen[row.id]) { errors.push('duplicate transaction id ' + row.id); bad = true; }
            else seen[row.id] = true;
            ['owner', 'company', 'ticker', 'exchange', 'source'].forEach(function (k) {
                if (typeof row[k] !== 'string' || !row[k].trim()) { errors.push(where + ' ' + k + ' is required'); bad = true; }
            });
            if (!isNum(row.quantity) || row.quantity <= 0) { errors.push(where + ' quantity must be positive'); bad = true; }
            if (!validDate(row.purchase_date)) { errors.push(where + ' purchase_date is invalid'); bad = true; }
            if (!isNum(row.entry_price)) { errors.push(where + ' entry_price must be a number'); bad = true; }
            if (typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)) { errors.push(where + ' currency is invalid'); bad = true; }
            if (row.fees != null && !isNum(row.fees)) { errors.push(where + ' fees must be a number or null'); bad = true; }
            if (row.side && row.side !== 'buy' && row.side !== 'sell') { errors.push(where + ' side must be buy or sell'); bad = true; }
            if (!bad) rows.push(row);
        });
        return { ok: errors.length === 0, errors: errors, rows: rows };
    }

    function costBeforeFees(quantity, entry) {
        return Math.round((quantity * entry + 1e-9) * 100) / 100;
    }

    function fileToLots(rows) {
        return rows.map(function (row) {
            var sell = row.side === 'sell';
            var qty = sell ? -row.quantity : row.quantity;
            return {
                id: row.id,
                instrumentId: String(row.exchange).toLowerCase() + ':' + row.ticker,
                name: row.company,
                ticker: row.ticker,
                listing: row.exchange,
                currency: row.currency,
                ownerId: row.owner,
                account: row.account || '',
                enteredBy: '',
                purchaseDate: row.purchase_date,
                quantity: qty,
                executionPrice: row.entry_price,
                consideration: sell ? 0 : costBeforeFees(row.quantity, row.entry_price),
                fees: row.fees,
                feesNote: row.fees == null ? 'Unknown. Not assumed to be zero.' : '',
                source: row.source,
                thesisId: row.exchange === 'TSX' && row.ticker === 'TNZ' ? 'personal-tenaz-2026-12-16' : '',
                valuationModel: row.ticker === 'TNZ' ? 'tenaz' : ''
            };
        });
    }

    function legacyToPrivate(book) {
        var holdings = [];
        var seen = {};
        (book.lots || book.positions || []).forEach(function (lot) {
            if (!lot || !lot.id || seen[lot.id]) return;
            seen[lot.id] = true;
            holdings.push({
                id: lot.id,
                owner: lot.ownerId === 'me' || !lot.ownerId ? 'Me' : lot.ownerId,
                account: lot.account || 'Personal',
                company: lot.name,
                ticker: lot.ticker,
                exchange: lot.listing,
                quantity: lot.quantity,
                purchase_date: lot.purchaseDate,
                entry_price: lot.executionPrice,
                currency: lot.currency,
                fees: lot.fees == null ? null : lot.fees,
                source: lot.source || 'user-reported'
            });
        });
        return { schema: FILE_SCHEMA, holdings: holdings };
    }

    function mergeImport(fileDoc, legacyBook) {
        var current = fileDoc && Array.isArray(fileDoc.holdings) ? fileDoc.holdings : [];
        if (current.length) return { ok: false, error: 'The private file already has holdings. Nothing was imported.', doc: fileDoc };
        var doc = legacyToPrivate(legacyBook);
        var check = validatePrivate(doc);
        if (!check.ok) return { ok: false, error: check.errors[0], doc: doc };
        return { ok: true, doc: { schema: FILE_SCHEMA, holdings: check.rows }, added: check.rows.length };
    }

    function publicExport(text, includePrivate) {
        if (!includePrivate) return 'Private holdings are omitted.';
        return text || '';
    }

    function ownerDisplayName(id) {
        if (id === 'Me' || id === 'me' || id === OWNER_ME) return 'Developer';
        return id || 'Unassigned';
    }

    function ownershipShares(rows) {
        var groups = {};
        var total = 0;
        var priced = 0;
        (rows || []).forEach(function (row) {
            if (!row || !isNum(row.marketValue)) return;
            priced += 1;
            total += row.marketValue;
            var id = row.ownerId || '';
            groups[id] = (groups[id] || 0) + row.marketValue;
        });
        if (!priced || total <= 0) return { ok: false, total: 0, owners: [], note: 'No recorded market value. Ownership is not shown.' };
        var owners = Object.keys(groups).map(function (id) {
            return { id: id, label: ownerDisplayName(id), value: groups[id], share: groups[id] / total };
        }).sort(function (a, b) { return b.value - a.value; });
        return {
            ok: true,
            total: total,
            owners: owners,
            note: 'Ownership of recorded portfolio. This is attribution of recorded assets, not future pooled-fund ownership.'
        };
    }

    function outcomeTone(value) {
        if (!isNum(value) || value === 0) return 'flat';
        return value > 0 ? 'pos' : 'neg';
    }

    function signedMoney(n, ccy) {
        if (!isNum(n)) return '—';
        var sign = n > 0 ? '+' : (n < 0 ? '−' : '');
        return sign + (ccy ? ccy + ' ' : '') + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function signedPct(x) {
        if (!isNum(x)) return '—';
        var sign = x > 0 ? '+' : (x < 0 ? '−' : '');
        return sign + Math.abs(x * 100).toFixed(2) + '%';
    }

    function refreshOutcome(result, quote) {
        var date = quote && quote.date ? quote.date : '';
        if (result && result.ok && date) {
            return { kind: 'updated', text: 'Updated · observation ' + date + '. This is a completed-session close, not a live quote.', date: date };
        }
        if (date) {
            return { kind: 'partial', text: 'Partial failure. Last saved price from ' + date + ' is still shown.', date: date, detail: (result && result.error) || 'The observation refresh did not finish.' };
        }
        return { kind: 'failed', text: 'Failed. No eligible holding price is available.', date: '', detail: (result && result.error) || 'The observation refresh failed and no last-good price is stored.' };
    }

    function quoteStatus(market, today) {
        if (!market || !isNum(market.value)) return 'unavailable';
        if (!market.date) return 'undated';
        var age = (Date.parse(today + 'T00:00:00Z') - Date.parse(market.date + 'T00:00:00Z')) / 86400000;
        if (!isFinite(age)) return 'undated';
        if (age > 7) return 'stale';
        return 'dated observation, not a live quote';
    }

    // ── prices ──
    // Same rule as refresh_daily.yahoo_symbol, so a saved close can be found for any held or watched name.
    function providerSymbol(ticker, exchange) {
        var t = String(ticker || '').trim().toUpperCase();
        if (!t || t.charAt(0) === '^' || t.indexOf('.') >= 0 || t.indexOf('=') >= 0) return t;
        return t + ({ TSX: '.TO', TSXV: '.V', 'TSX-V': '.V', NEO: '.NE', CSE: '.CN', LSE: '.L' }[String(exchange || '').trim().toUpperCase()] || '');
    }
    // Currency comes from the listing. London quotes may be in pence, so they are not priced here.
    function savedClose(equities, ticker, exchange) {
        var symbol = providerSymbol(ticker, exchange), row = equities && equities[symbol];
        var history = row && row.historical_prices;
        if (!history || /\.L$/.test(symbol)) return null;
        var days = Object.keys(history).sort(), last = days[days.length - 1], prior = days[days.length - 2];
        if (!isNum(history[last])) return null;
        return { value: history[last], date: last, change: isNum(history[prior]) && history[prior] > 0 ? history[last] / history[prior] - 1 : null,
            currency: /\.(TO|V|NE|CN)$/.test(symbol) ? 'CAD' : 'USD', source: 'Yahoo Finance daily close, ' + symbol, status: 'completed session, not a live quote' };
    }

    // One colour per owner, whatever the sort order or the number of owners shown.
    var OWNER_COLORS = ['#6d8fbf', '#c4a15a', '#5fa88f', '#b5789a', '#8f86c9', '#c07f5e', '#7f8b99', '#9aa84f'];
    function ownerColors(ids) {
        var out = {}, used = {};
        ids.slice().sort().forEach(function (id) {
            var h = 0;
            for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
            if (id === 'Me' || id === 'me') h = 0;
            for (var n = 0; n < OWNER_COLORS.length && used[h % OWNER_COLORS.length]; n++) h++;
            used[h % OWNER_COLORS.length] = true;
            out[id] = OWNER_COLORS[h % OWNER_COLORS.length];
        });
        return out;
    }

    // ── watchlist ──
    var WATCH_URL = 'data/private/watchlist.json';
    var WATCH_SCHEMA = 'kutun_watchlist_v1';
    var WATCH_MOVED = 'kutun.watchlist.moved';
    function mergeWatch(rows, extra) {
        var out = rows.slice(), seen = {};
        rows.forEach(function (r) { seen[r.ticker] = true; });
        (extra || []).forEach(function (w) {
            var t = String(w && w.ticker || '').trim().toUpperCase();
            if (!/^[A-Z0-9][A-Z0-9.\-=^]{0,14}$/.test(t) || seen[t]) return;
            seen[t] = true;
            out.push({ ticker: t, exchange: String(w.exchange || w.listing || ''), company: String(w.company || w.name || t).slice(0, 120) });
        });
        return out;
    }

    function mount(doc) {
        var host = doc.getElementById('portfolio-root');
        if (!host) return null;
        var storage = root.localStorage;
        var ownerFilter = 'all', watchOpen = false, status = '';
        var privateFile = { missing: true, doc: null, errors: [] };
        var watchFile = { rows: [], error: '' };
        var markets = {}, equities = {};

        function el(tag, cls, text) {
            var n = doc.createElement(tag);
            if (cls) n.className = cls;
            if (text != null) n.textContent = text;
            return n;
        }
        function button(label, fn, cls) {
            var b = el('button', cls || 'thesis-btn', label);
            b.type = 'button';
            b.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); });
            return b;
        }
        function read(url) {
            return fetch(url, { cache: 'no-store' }).then(function (res) {
                if (res.status === 404) return { missing: true };
                if (!res.ok) return { error: 'HTTP ' + res.status };
                return res.json().then(function (d) { return { doc: d }; });
            }).catch(function () { return { error: 'could not be read' }; });
        }
        function post(url, body) {
            return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
                return res.json().catch(function () { return {}; }).then(function (b) { return res.ok && b.ok ? { ok: true } : { ok: false, error: b.error || (b.errors || [])[0] || 'The server did not save the file (HTTP ' + res.status + ').' }; });
            }).catch(function () { return { ok: false, error: 'The local server did not answer. Nothing was saved.' }; });
        }

        function load() {
            return Promise.all([read(PRIVATE_URL), read(WATCH_URL), read('model/tnz-market.json'), read('model/tenaz-data.json')]).then(function (f) {
                var check = f[0].doc ? validatePrivate(f[0].doc) : null;
                privateFile = { missing: !!f[0].missing, doc: f[0].doc || null, errors: check ? check.errors : f[0].error ? ['The private holdings file ' + f[0].error + '.'] : [], rows: check ? check.rows : [] };
                var list = f[1].doc && f[1].doc.schema === WATCH_SCHEMA && Array.isArray(f[1].doc.watchlist) ? f[1].doc.watchlist : null;
                watchFile = { rows: list || [], error: f[1].missing || list ? '' : 'The watchlist file could not be read, so it cannot be edited here.' };
                var filed = f[3].doc && f[3].doc.market && f[3].doc.market.price;
                var tnz = root.KutunQuote ? root.KutunQuote.select(f[2].doc || null, filed && isNum(filed.value) ? filed : null, null, new Date().toISOString()) : null;
                markets = tnz && tnz.ok ? { 'tsx:TNZ': tnz } : {};
                return moveBrowserWatchlist();
            }).then(function () {
                var others = privateFile.rows.some(function (r) { return !(r.ticker === 'TNZ' && r.exchange === 'TSX'); });
                if (!others && !watchFile.rows.length) return null;
                return read('equity_data.json').then(function (e) { equities = e.doc || {}; });
            }).then(paint);
        }
        // The list used to live in this browser only. It is copied into the private file once; the browser copy stays.
        function moveBrowserWatchlist() {
            var old = readBook(storage);
            if (watchFile.error || !old.ok || !old.book.watchlist.length || storage.getItem(WATCH_MOVED)) return null;
            var rows = mergeWatch(watchFile.rows, old.book.watchlist);
            return post('/save-private-watchlist', { schema: WATCH_SCHEMA, watchlist: rows }).then(function (r) {
                if (!r.ok) { status = 'The browser watchlist was not copied: ' + r.error; return; }
                watchFile.rows = rows;
                try { storage.setItem(WATCH_MOVED, '1'); } catch (e) { /* copied again next time, without duplicates */ }
            });
        }
        function saveWatch(rows) {
            post('/save-private-watchlist', { schema: WATCH_SCHEMA, watchlist: rows }).then(function (r) {
                status = r.ok ? '' : r.error;
                if (r.ok) watchOpen = false;
                return load();
            });
        }

        function openNotes(row) {
            if (typeof root.switchTab !== 'function') return;
            Promise.resolve(root.switchTab('research')).then(function () {
                if (root.KutunThesis && root.KutunThesis.openFor) root.KutunThesis.openFor(row.thesisId, row.ticker);
            });
        }
        function openHolding(row) {
            if (row.valuationModel && typeof root.switchTab === 'function') root.switchTab('valuation');
            else openNotes(row);
        }
        function marketOf(lot) {
            var m = markets[lot.instrumentId] || savedClose(equities, lot.ticker, lot.listing);
            return m && (!m.currency || m.currency === lot.currency) ? m : null;
        }

        function paint() {
            var lotsAll = fileToLots(privateFile.rows || []), owners = [];
            lotsAll.forEach(function (lot) { if (owners.indexOf(lot.ownerId) < 0) owners.push(lot.ownerId); });
            var colors = ownerColors(owners);
            var rows = aggregate(lotsAll.filter(function (lot) { return ownerFilter === 'all' || lot.ownerId === ownerFilter; }), marketOf);
            while (host.firstChild) host.removeChild(host.firstChild);

            var head = el('header', 'pf-head');
            head.appendChild(el('h1', 'pf-title', 'Portfolio'));
            var dates = rows.map(function (r) { return r.marketDate; }).filter(Boolean).sort();
            head.appendChild(el('span', 'pf-asof', dates.length ? 'Closing prices of ' + dates[0] + (dates[0] !== dates[dates.length - 1] ? ' to ' + dates[dates.length - 1] : '') : ''));
            if (owners.length > 1) {
                var select = el('select', 'k-select');
                select.setAttribute('aria-label', 'Owner');
                [['all', 'All owners']].concat(owners.map(function (id) { return [id, ownerDisplayName(id)]; })).forEach(function (o) { var opt = el('option', '', o[1]); opt.value = o[0]; select.appendChild(opt); });
                select.value = ownerFilter;
                select.addEventListener('change', function () { ownerFilter = select.value; paint(); });
                head.appendChild(select);
            }
            host.appendChild(head);

            var alerts = privateFile.errors.slice();
            var today = new Date().toISOString().slice(0, 10);
            if (rows.some(function (r) { return r.marketDate && quoteStatus({ value: 1, date: r.marketDate }, today) === 'stale'; })) alerts.push('A price is more than 7 days old. Run py refresh_daily.py.');
            if (rows.some(function (r) { return r.marketPrice == null; })) alerts.push('A holding has no eligible price and is left out of market value.');
            if (status) alerts.push(status);
            if (watchFile.error) alerts.push(watchFile.error);
            alerts.forEach(function (a) { host.appendChild(el('p', 'pf-alert', a)); });

            // Amounts in different currencies are listed side by side, never added.
            var totals = {};
            rows.forEach(function (row) {
                var t = totals[row.currency] = totals[row.currency] || { value: 0, cost: 0, pnl: 0, pricedCost: 0, priced: 0 };
                t.cost += row.cost || 0;
                if (isNum(row.marketValue)) { t.value += row.marketValue; t.pnl += row.pnl; t.pricedCost += row.cost; t.priced += 1; }
            });
            var ccys = Object.keys(totals);
            var summary = el('section', 'pf-summary');
            [['Market value', function (t, c) { return [t.priced ? money(t.value, c) : '—', 'flat']; }],
                ['Cost before fees', function (t, c) { return [money(t.cost, c), 'flat']; }],
                ['Unrealized price return', function (t, c) { return t.priced ? [signedMoney(t.pnl, c) + '  ' + signedPct(t.pricedCost ? t.pnl / t.pricedCost : null), outcomeTone(t.pnl)] : ['—', 'flat']; }]
            ].forEach(function (s) {
                var card = el('div', 'pf-stat');
                card.appendChild(el('div', 'pf-stat-label', s[0]));
                if (!ccys.length) card.appendChild(el('div', 'pf-stat-value pf-flat', '—'));
                ccys.forEach(function (c) { var v = s[1](totals[c], c); card.appendChild(el('div', 'pf-stat-value pf-' + v[1], v[0])); });
                summary.appendChild(card);
            });
            host.appendChild(summary);

            var wrap = el('div', 'pf-table-wrap'), table = el('table', 'hold-table pf-table'), hr = el('tr');
            [['Company'], ['Owner'], ['Shares', 1], ['Entry date'], ['Entry price', 1], ['Current price', 1], ['Market value', 1], ['Return', 1], ['']].forEach(function (h) { hr.appendChild(el('th', h[1] ? 'num' : '', h[0])); });
            table.appendChild(hr);
            if (!rows.length) {
                var tr0 = el('tr'), td0 = el('td', 'pf-sub', privateFile.missing ? 'No holdings file was found at data/private/holdings.json.' : 'No holding is stored.');
                td0.colSpan = 9;
                var legacy = readBook(storage);
                if (legacy.ok && legacy.book.lots.length && !privateFile.errors.length) td0.appendChild(button('Import holdings saved in this browser', function () {
                    var proposal = mergeImport(privateFile.doc || { schema: FILE_SCHEMA, holdings: [] }, legacy.book);
                    if (!proposal.ok) { status = proposal.error; paint(); return; }
                    post('/import-private-holdings', proposal.doc).then(function (r) { status = r.ok ? '' : r.error; load(); });
                }));
                tr0.appendChild(td0);
                table.appendChild(tr0);
            }
            rows.forEach(function (row) {
                var tr = el('tr', 'pf-row');
                tr.tabIndex = 0;
                tr.title = row.valuationModel ? 'Open valuation' : 'Open company notes';
                var name = el('td', 'pf-holding');
                name.appendChild(el('div', 'pf-name', row.name));
                name.appendChild(el('div', 'pf-ticker', row.listing + ':' + row.ticker));
                tr.appendChild(name);
                var owner = el('td', 'pf-owner'), dot = el('i', 'pf-dot');
                dot.style.background = colors[row.ownerId];
                owner.appendChild(dot);
                owner.appendChild(doc.createTextNode(ownerDisplayName(row.ownerId)));
                tr.appendChild(owner);
                tr.appendChild(el('td', 'num', String(row.quantity)));
                var when = el('td', '', row.lots.length > 1 ? row.lots.length + ' lots' : row.lots[0].purchaseDate);
                if (row.lots.length > 1) when.title = row.lots.map(function (l) { return l.purchaseDate + ': ' + l.quantity + ' at ' + money(l.executionPrice, l.currency); }).join('\n');
                tr.appendChild(when);
                tr.appendChild(el('td', 'num', money(row.entry, row.currency)));
                var px = el('td', 'num', row.marketPrice == null ? '—' : money(row.marketPrice, row.currency));
                if (row.marketPrice != null) px.title = 'Close of ' + row.marketDate + '. ' + row.marketSource;
                tr.appendChild(px);
                tr.appendChild(el('td', 'num', money(row.marketValue, row.currency)));
                var ret = el('td', 'num pf-' + outcomeTone(row.pnl));
                ret.appendChild(el('div', '', signedPct(row.priceChange)));
                ret.appendChild(el('div', 'pf-ret', signedMoney(row.pnl, row.currency)));
                tr.appendChild(ret);
                var act = el('td', 'num');
                act.appendChild(button('Notes', function () { openNotes(row); }));
                tr.appendChild(act);
                tr.addEventListener('click', function () { openHolding(row); });
                tr.addEventListener('keydown', function (ev) { if (ev.target === tr && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openHolding(row); } });
                table.appendChild(tr);
            });
            wrap.appendChild(table);
            host.appendChild(wrap);

            var cols = el('div', 'pf-cols');
            cols.appendChild(ownership(rows, colors, ccys));
            cols.appendChild(watchlist());
            host.appendChild(cols);
        }

        function ownership(rows, colors, ccys) {
            var card = el('section', 'pf-own');
            card.appendChild(el('h2', '', 'Ownership by market value'));
            var own = ownershipShares(rows);
            if (ccys.length > 1) { card.appendChild(el('p', 'pf-sub', 'Holdings are in several currencies, so shares are not combined.')); return card; }
            if (!own.ok) { card.appendChild(el('p', 'pf-sub', own.note)); return card; }
            var row = el('div', 'pf-chart-row'), donut = el('div', 'pf-donut'), canvas = el('canvas');
            canvas.width = canvas.height = 148;
            canvas.setAttribute('role', 'img');
            canvas.setAttribute('aria-label', own.owners.map(function (o) { return o.label + ' ' + Math.round(o.share * 100) + '%'; }).join(', '));
            donut.appendChild(canvas);
            row.appendChild(donut);
            var legend = el('ul', 'pf-legend');
            own.owners.forEach(function (o) {
                var li = el('li'), dot = el('i', 'pf-dot');
                dot.style.background = colors[o.id];
                li.appendChild(dot);
                li.appendChild(doc.createTextNode(o.label));
                li.appendChild(el('b', '', (o.share * 100).toFixed(1) + '%'));
                li.appendChild(el('span', '', money(o.value, rows[0].currency)));
                legend.appendChild(li);
            });
            row.appendChild(legend);
            card.appendChild(row);
            if (root.Chart) new root.Chart(canvas, {
                type: 'doughnut',
                data: { labels: own.owners.map(function (o) { return o.label; }), datasets: [{ data: own.owners.map(function (o) { return o.value; }), backgroundColor: own.owners.map(function (o) { return colors[o.id]; }), borderWidth: 0 }] },
                options: { cutout: '68%', plugins: { legend: { display: false } }, animation: false, responsive: false }
            });
            return card;
        }

        function watchlist() {
            var card = el('section', 'pf-watch');
            var top = el('div', 'pf-watch-head');
            top.appendChild(el('h2', '', 'Watchlist'));
            if (!watchFile.error) top.appendChild(button(watchOpen ? 'Cancel' : 'Add', function () { watchOpen = !watchOpen; paint(); }));
            card.appendChild(top);
            if (watchOpen) {
                var form = el('form', 'pf-watch-form');
                var field = function (ph, label) { var i = el('input', 'thesis-field'); i.placeholder = ph; i.setAttribute('aria-label', label); form.appendChild(i); return i; };
                var ticker = field('Ticker', 'Watchlist ticker');
                var ex = el('select', 'k-select');
                ex.setAttribute('aria-label', 'Watchlist exchange');
                ['TSX', 'TSXV', 'NYSE', 'NASDAQ', 'CSE', 'LSE'].forEach(function (x) { var o = el('option', '', x); o.value = x; ex.appendChild(o); });
                form.appendChild(ex);
                var name = field('Company', 'Watchlist company');
                var save = el('button', 'thesis-btn primary', 'Save');
                save.type = 'submit';
                form.appendChild(save);
                form.addEventListener('submit', function (ev) {
                    ev.preventDefault();
                    var next = mergeWatch(watchFile.rows, [{ ticker: ticker.value, exchange: ex.value, company: name.value.trim() }]);
                    if (next.length === watchFile.rows.length) { status = 'Enter a ticker that is valid and not already listed.'; paint(); return; }
                    saveWatch(next);
                });
                card.appendChild(form);
            }
            if (!watchFile.rows.length) { card.appendChild(el('p', 'pf-sub', 'Watched names get a daily close and company announcements from the daily refresh.')); return card; }
            var t = el('table', 'k-table');
            watchFile.rows.forEach(function (w) {
                var tr = el('tr'), m = savedClose(equities, w.ticker, w.exchange);
                var n = el('td');
                n.appendChild(el('div', 'pf-name', w.company || w.ticker));
                n.appendChild(el('div', 'pf-ticker', (w.exchange ? w.exchange + ':' : '') + w.ticker));
                tr.appendChild(n);
                tr.appendChild(el('td', 'num', m ? money(m.value, m.currency) : 'No price yet'));
                tr.appendChild(el('td', 'num ' + (m && m.change ? outcomeTone(m.change) : ''), m ? signedPct(m.change) : ''));
                tr.appendChild(el('td', 'muted', m ? m.date : ''));
                var x = el('td', 'num');
                x.appendChild(button('Remove', function () { saveWatch(watchFile.rows.filter(function (r) { return r !== w; })); }));
                tr.appendChild(x);
                t.appendChild(tr);
            });
            card.appendChild(t);
            return card;
        }

        var pane = doc.getElementById('portfolio');
        if (pane) {
            pane.tabIndex = 0;
            doc.addEventListener('keydown', function (ev) {
                if (!pane.classList.contains('active')) return;
                var tag = ev.target && ev.target.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                if (ev.key === 'PageDown') { pane.scrollTop += Math.max(120, pane.clientHeight * 0.9); ev.preventDefault(); }
                else if (ev.key === 'PageUp') { pane.scrollTop -= Math.max(120, pane.clientHeight * 0.9); ev.preventDefault(); }
                else if (ev.key === 'End') { pane.scrollTop = pane.scrollHeight; ev.preventDefault(); }
                else if (ev.key === 'Home') { pane.scrollTop = 0; ev.preventDefault(); }
            });
        }
        return load();
    }

    return {
        STORE: STORE, INSTRUMENT: INSTRUMENT, POSITION_ID: POSITION_ID, OWNER_ME: OWNER_ME,
        emptyBook: emptyBook, reportedTenazLot: reportedTenazLot, reportedTenazPosition: reportedTenazLot,
        migrate: migrate, validateBook: validateBook, readBook: readBook, writeBook: writeBook,
        addLot: addLot, addPosition: addLot, addOwner: addOwner, addWatch: addWatch,
        priceChange: priceChange, markLot: markLot, mark: markLot, aggregate: aggregate, mount: mount,
        validatePrivate: validatePrivate, fileToLots: fileToLots, legacyToPrivate: legacyToPrivate,
        mergeImport: mergeImport, publicExport: publicExport, costBeforeFees: costBeforeFees, quoteStatus: quoteStatus,
        ownerDisplayName: ownerDisplayName, ownershipShares: ownershipShares,
        outcomeTone: outcomeTone, signedMoney: signedMoney, signedPct: signedPct, refreshOutcome: refreshOutcome,
        providerSymbol: providerSymbol, savedClose: savedClose, ownerColors: ownerColors, mergeWatch: mergeWatch
    };
});
