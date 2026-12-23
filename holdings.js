// Personal holdings. Browser storage only. Not a broker feed and not a committed position.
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

    function mount(doc) {
        var host = doc.getElementById('portfolio-root');
        if (!host) return;
        var storage = root.localStorage;
        var status = '';
        var ownerFilter = 'all';
        var openKey = '';
        var watchOpen = false;
        var refreshBusy = false;
        var refreshDetail = '';
        var refreshKind = '';
        var privateFile = { missing: true, doc: null, errors: [] };

        function loadPrivate() {
            return fetch(PRIVATE_URL, { cache: 'no-store' }).then(function (res) {
                if (res.status === 404) return { missing: true, doc: null, errors: [] };
                if (!res.ok) return { missing: false, doc: null, errors: ['private holdings file could not be read (' + res.status + ')'] };
                return res.json().then(function (doc) {
                    var v = validatePrivate(doc);
                    return { missing: false, doc: doc, errors: v.errors, rows: v.rows };
                });
            }).catch(function () {
                return { missing: false, doc: null, errors: ['private holdings file could not be read'] };
            });
        }

        function marketObservation() {
            function filed(data) {
                var p = data && data.market && data.market.price;
                return p && typeof p.value === 'number' ? p : null;
            }
            return Promise.all([
                fetch('model/tnz-market.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                fetch('model/tenaz-data.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; })
            ]).then(function (pair) {
                var chosen = root.KutunQuote ? root.KutunQuote.select(pair[0], filed(pair[1]), null, new Date().toISOString()) : null;
                if (!chosen || !chosen.ok) return {};
                return { 'tsx:TNZ': { value: chosen.value, date: chosen.date, source: chosen.source, currency: chosen.currency, live: false, status: chosen.status, timezone: chosen.timezone, retrievedAt: chosen.retrievedAt, basis: chosen.basis, rejectedIncomplete: chosen.rejectedIncomplete, refreshFailed: chosen.refreshFailed, calendarNote: chosen.calendarNote, yahooGap: chosen.yahooGap } };
            });
        }

        function el(tag, cls, text) {
            var n = doc.createElement(tag);
            if (cls) n.className = cls;
            if (text != null) n.textContent = text;
            return n;
        }

        function moneyShort(n, ccy) {
            if (!isNum(n)) return '—';
            return (ccy ? ccy + ' ' : '') + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
        function pctShort(x) {
            if (!isNum(x)) return '—';
            return (x * 100).toFixed(2) + '%';
        }
        function openResearch(row) {
            try { root.sessionStorage.setItem('kutun.theses.openId', row.thesisId); } catch (e) { /* hint */ }
            if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved(row.thesisId);
            if (typeof root.switchTab === 'function') root.switchTab('research');
        }
        function openReview() {
            if (typeof root.switchTab === 'function') root.switchTab('research');
            if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved('personal-tenaz-2026-12-16', 'review');
            else if (root.KutunReviewUI && root.KutunReviewUI.show) root.KutunReviewUI.show();
        }

        function paint(markets) {
            var browserBook = readBook(storage);
            var checked = privateFile.doc ? validatePrivate(privateFile.doc) : { ok: !privateFile.errors.length, errors: privateFile.errors || [], rows: [] };
            var lotsAll = fileToLots(checked.rows || []);
            var book = { owners: [], lots: lotsAll, watchlist: browserBook.ok ? browserBook.book.watchlist : [] };
            var seenOwners = {};
            lotsAll.forEach(function (lot) {
                if (!seenOwners[lot.ownerId]) { seenOwners[lot.ownerId] = true; book.owners.push({ id: lot.ownerId, name: ownerDisplayName(lot.ownerId) }); }
            });
            while (host.firstChild) host.removeChild(host.firstChild);

            var lots = book.lots.filter(function (lot) { return ownerFilter === 'all' || lot.ownerId === ownerFilter; });
            var rows = aggregate(lots, function (lot) { return markets[lot.instrumentId] || null; });
            var sample = null;
            rows.forEach(function (row) { if (!sample && markets[row.instrumentId]) sample = markets[row.instrumentId]; });

            var head = el('header', 'pf-head');
            head.appendChild(el('h1', 'pf-title', 'Portfolio'));
            var refreshBtn = el('button', 'thesis-btn', refreshBusy ? 'Refreshing' : 'Refresh');
            refreshBtn.type = 'button';
            refreshBtn.disabled = refreshBusy;
            refreshBtn.addEventListener('click', function () {
                if (refreshBusy) return;
                refreshBusy = true;
                status = 'Refreshing.';
                refreshKind = 'refreshing';
                refreshDetail = '';
                paint(markets);
                fetch('/refresh-tenaz-observation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
                    .then(function (res) { return res.json().then(function (body) { return { ok: res.ok && body && body.ok, error: (body && body.error) || '' }; }); })
                    .then(function (result) {
                        return marketObservation().then(function (nextMarkets) {
                            var quote = nextMarkets['tsx:TNZ'] || null;
                            var outcome = refreshOutcome(result, quote);
                            status = outcome.text;
                            refreshKind = outcome.kind;
                            refreshDetail = outcome.detail || '';
                            refreshBusy = false;
                            reload();
                        });
                    })
                    .catch(function () {
                        marketObservation().then(function (nextMarkets) {
                            var quote = nextMarkets['tsx:TNZ'] || null;
                            var outcome = refreshOutcome({ ok: false, error: 'The observation refresh request failed.' }, quote);
                            status = outcome.text;
                            refreshKind = outcome.kind;
                            refreshDetail = outcome.detail || '';
                            refreshBusy = false;
                            reload();
                        }).catch(function () {
                            refreshBusy = false;
                            refreshKind = 'failed';
                            status = 'Failed. No eligible holding price is available.';
                            refreshDetail = 'The observation refresh request failed.';
                            reload();
                        });
                    });
            });
            head.appendChild(refreshBtn);
            var more = doc.createElement('details');
            more.className = 'k-menu k-menu-right pf-more';
            more.appendChild(el('summary', 'thesis-btn', 'More'));
            var menu = el('div', 'k-menu-body');
            function menuButton(label, fn) {
                var b = el('button', 'thesis-btn', label);
                b.type = 'button';
                b.addEventListener('click', fn);
                menu.appendChild(b);
                return b;
            }
            menuButton('Reload private holdings', function () { reload(); });
            var fileEmpty = !lotsAll.length;
            var legacy = browserBook.ok ? browserBook.book : emptyBook();
            if (fileEmpty && legacy.lots && legacy.lots.length) {
                menuButton('Import browser holdings', function () {
                    var proposal = mergeImport(privateFile.doc || { schema: FILE_SCHEMA, holdings: [] }, legacy);
                    if (!proposal.ok) { status = proposal.error; paint(markets); return; }
                    fetch('/import-private-holdings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proposal.doc) }).then(function (res) {
                        return res.json().then(function (body) { return { code: res.status, body: body }; });
                    }).then(function (res) {
                        status = res.body && res.body.ok ? 'Imported holdings into the private file.' : ((res.body && res.body.error) || 'Import did not write the file.');
                        reload();
                    }).catch(function () { status = 'Import failed. The private file was not changed.'; paint(markets); });
                });
            }
            var exp = menuButton('Download holdings backup', function (event) {
                if (event && event.isTrusted === false) return;
            });
            exp.setAttribute('data-explicit-download', 'holdings');
            exp.addEventListener('click', function (event) {
                if (!event.isTrusted) return;
                var raw = JSON.stringify(privateFile.doc || { schema: FILE_SCHEMA, holdings: [] }, null, 2);
                var blob = new Blob([raw], { type: 'application/json' });
                var a = doc.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'holdings-private-backup.json';
                a.click();
                URL.revokeObjectURL(a.href);
            });
            menuButton('Validate market data', function () { runMarket('validate'); });
            menuButton('Refresh market data', function () { runMarket('run'); });
            if (book.owners.length > 1) {
                var filter = el('label', 'pf-filter', 'Owner ');
                var select = doc.createElement('select');
                select.className = 'thesis-field';
                var all = doc.createElement('option');
                all.value = 'all';
                all.textContent = 'All owners';
                select.appendChild(all);
                book.owners.forEach(function (o) {
                    var opt = doc.createElement('option');
                    opt.value = o.id;
                    opt.textContent = o.name;
                    select.appendChild(opt);
                });
                select.value = ownerFilter;
                select.addEventListener('change', function () { ownerFilter = select.value; paint(markets); });
                filter.appendChild(select);
                menu.appendChild(filter);
            }
            menu.appendChild(el('p', 'thesis-note', 'Holdings are read from the private project file. Market value is calculated from the eligible observation. This is not a brokerage connection.'));
            more.appendChild(menu);
            head.appendChild(more);
            host.appendChild(head);

            var refreshNote = el('p', 'pf-alert', '');
            refreshNote.hidden = true;
            host.appendChild(refreshNote);
            function runMarket(mode) {
                refreshNote.hidden = false;
                refreshNote.textContent = 'Market-data job started.';
                fetch('/refresh-market-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: mode }) }).then(function (res) {
                    return res.json().then(function (body) { return { code: res.status, body: body }; });
                }).then(function (res) {
                    refreshNote.textContent = res.body && res.body.error ? res.body.error : 'Market-data job started. The holding price is unchanged until the Tenaz observation is refreshed.';
                }).catch(function () { refreshNote.textContent = 'Market-data request failed. The last saved datasets are still shown.'; });
            }

            var alerts = [];
            (checked.errors || []).forEach(function (err) { alerts.push(err); });
            if (privateFile.missing) alerts.push('No private holdings file was found.');
            if (sample && sample.refreshFailed) alerts.push('Price refresh failed. The last saved observation is still shown.');
            if (sample && quoteStatus(sample, new Date().toISOString().slice(0, 10)) === 'stale') alerts.push('The holding price is stale.');
            if (refreshKind === 'partial' || refreshKind === 'failed') alerts.unshift(status);
            else if (alerts.length && status) alerts.unshift(status);
            if (status && (refreshKind === 'refreshing' || refreshKind === 'updated') && !alerts.length) {
                host.appendChild(el('p', 'pf-status', status));
            } else if (alerts.length || status) {
                var alertBox = el('div', 'pf-alert');
                alertBox.appendChild(el('p', '', alerts[0] || status));
                if (alerts.length > 1 || refreshDetail || (checked.errors || []).length) {
                    var moreErr = doc.createElement('details');
                    moreErr.appendChild(el('summary', '', 'Details'));
                    alerts.forEach(function (line) { moreErr.appendChild(el('p', '', line)); });
                    if (refreshDetail) moreErr.appendChild(el('p', '', refreshDetail));
                    alertBox.appendChild(moreErr);
                }
                host.appendChild(alertBox);
            }

            var value = 0, cost = 0, pnl = 0, priced = 0, feesUnknown = false;
            rows.forEach(function (row) {
                cost += row.cost || 0;
                if (row.feesUnknown) feesUnknown = true;
                if (isNum(row.marketValue)) { value += row.marketValue; pnl += row.pnl; priced += 1; }
            });
            var summary = el('section', 'pf-summary');
            [['Recorded holdings', priced ? moneyShort(value, rows[0] && rows[0].currency) : '—', ''], ['Cost before fees', rows.length ? moneyShort(cost, rows[0] && rows[0].currency) : '—', ''], ['Unrealized price P&L', priced ? (signedMoney(pnl, rows[0] && rows[0].currency) + '  ' + signedPct(cost ? pnl / cost : null)) : '—', priced ? outcomeTone(pnl) : 'flat']].forEach(function (pair) {
                var card = el('div', 'pf-stat');
                card.appendChild(el('div', 'pf-stat-label', pair[0]));
                card.appendChild(el('div', 'pf-stat-value' + (pair[2] ? ' pf-' + pair[2] : ''), pair[1]));
                summary.appendChild(card);
            });
            host.appendChild(summary);
            var quoteLine = sample
                ? (sample.date + ' · ' + (sample.status || 'dated observation') + (feesUnknown ? ' · Before fees' : '') + ' · Cash is not included')
                : 'No eligible price · Cash is not included';
            host.appendChild(el('p', 'pf-quote', quoteLine));
            if (sample) {
                var priceDetails = doc.createElement('details');
                priceDetails.className = 'pf-details';
                priceDetails.appendChild(el('summary', '', 'Price details'));
                priceDetails.appendChild(el('p', '', (sample.source || 'No quote source') + '. Currency ' + (sample.currency || '') + '. Basis ' + (sample.basis || 'raw close') + '. Timezone ' + (sample.timezone || '') + '. Retrieved ' + (sample.retrievedAt || 'unknown') + '.' + (sample.rejectedIncomplete ? ' Incomplete bar ' + sample.rejectedIncomplete.date + ' was not used.' : '') + (sample.yahooGap ? ' ' + sample.yahooGap : '')));
                host.appendChild(priceDetails);
            }

            var tableWrap = el('div', 'pf-table-wrap');
            var table = doc.createElement('table');
            table.className = 'hold-table pf-table';
            var headRow = doc.createElement('tr');
            ['Company', 'Shares', 'Bought', 'Entry price', 'Current price', 'Return'].forEach(function (h) { headRow.appendChild(el('th', '', h)); });
            table.appendChild(headRow);
            if (!rows.length && !privateFile.missing) {
                var empty = doc.createElement('tr');
                var emptyCell = el('td', '', 'No holding is stored.');
                emptyCell.colSpan = 6;
                empty.appendChild(emptyCell);
                table.appendChild(empty);
            }
            rows.forEach(function (row) {
                var tr = doc.createElement('tr');
                tr.className = 'pf-row';
                tr.tabIndex = 0;
                tr.setAttribute('aria-expanded', openKey === row.key ? 'true' : 'false');
                var holding = el('td', 'pf-holding');
                holding.appendChild(el('div', 'pf-name', row.name));
                holding.appendChild(el('div', 'pf-ticker', row.listing + ':' + row.ticker));
                tr.appendChild(holding);
                tr.appendChild(el('td', 'num', String(row.quantity)));
                tr.appendChild(el('td', '', row.lots.length > 1 ? (row.lots.length + ' lots') : row.lots[0].purchaseDate));
                tr.appendChild(el('td', 'num', moneyShort(row.entry, row.currency)));
                tr.appendChild(el('td', 'num', row.marketPrice == null ? '—' : moneyShort(row.marketPrice, row.currency)));
                var ret = el('td', 'num pf-' + outcomeTone(row.pnl));
                ret.appendChild(el('div', '', signedPct(row.priceChange)));
                ret.appendChild(el('div', 'pf-sub', row.pnl == null ? '—' : signedMoney(row.pnl, row.currency)));
                tr.appendChild(ret);
                function toggle() { openKey = openKey === row.key ? '' : row.key; paint(markets); }
                tr.addEventListener('click', toggle);
                tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } });
                table.appendChild(tr);
                if (openKey === row.key) {
                    var detail = doc.createElement('tr');
                    detail.className = 'pf-drawer';
                    var cell = doc.createElement('td');
                    cell.colSpan = 6;
                    var actions = el('div', 'thesis-actions');
                    function act(label, fn) {
                        var b = el('button', 'thesis-btn', label);
                        b.type = 'button';
                        b.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); });
                        actions.appendChild(b);
                    }
                    act('Open research', function () { openResearch(row); });
                    act('Open valuation', function () { if (typeof root.switchTab === 'function') root.switchTab('valuation'); });
                    act('Review position', function () { openReview(); });
                    cell.appendChild(actions);
                    cell.appendChild(el('p', 'pf-sub', 'Owner ' + ownerDisplayName(row.ownerId) + (row.account ? ' · ' + row.account : '') + '. Cost before fees ' + moneyShort(row.cost, row.currency) + '.'));
                    row.lots.forEach(function (lot) {
                        cell.appendChild(el('p', 'pf-sub', lot.purchaseDate + ' · ' + lot.quantity + ' shares at ' + moneyShort(lot.executionPrice, lot.currency) + ' · fees ' + (lot.fees == null ? 'unknown' : moneyShort(lot.fees, lot.currency))));
                    });
                    detail.appendChild(cell);
                    table.appendChild(detail);
                }
            });
            tableWrap.appendChild(table);
            host.appendChild(tableWrap);

            var own = ownershipShares(rows);
            var ownCard = el('section', 'pf-own');
            ownCard.appendChild(el('h2', '', 'Ownership of recorded portfolio'));
            if (!own.ok) {
                ownCard.appendChild(el('p', 'pf-sub', own.note));
            } else {
                var bar = el('div', 'pf-owner-bar');
                own.owners.forEach(function (o) {
                    var seg = el('div', 'pf-owner-seg', o.label + ' · ' + Math.round(o.share * 100) + '%');
                    seg.style.width = Math.max(8, o.share * 100) + '%';
                    bar.appendChild(seg);
                });
                ownCard.appendChild(bar);
                var chartRow = el('div', 'pf-chart-row');
                var donut = el('div', 'pf-donut');
                var canvas = doc.createElement('canvas');
                canvas.width = 148;
                canvas.height = 148;
                canvas.setAttribute('role', 'img');
                canvas.setAttribute('aria-label', own.owners.map(function (o) { return o.label + ' ' + Math.round(o.share * 100) + '%'; }).join(', '));
                donut.appendChild(canvas);
                if (own.owners.length === 1) donut.appendChild(el('div', 'pf-donut-label', Math.round(own.owners[0].share * 100) + '%'));
                chartRow.appendChild(donut);
                var legend = el('ul', 'pf-legend');
                own.owners.forEach(function (o) { legend.appendChild(el('li', '', o.label)); });
                chartRow.appendChild(legend);
                ownCard.appendChild(chartRow);
                ownCard.appendChild(el('p', 'pf-sr', own.owners.map(function (o) { return o.label + ' ' + Math.round(o.share * 100) + ' percent'; }).join('. ') + '.'));
                ownCard.appendChild(el('p', 'pf-sub', own.owners.length === 1 ? 'Share of recorded holdings value.' : 'Share of recorded holdings value by owner. This is not pooled-fund ownership.'));
                host.appendChild(ownCard);
                if (root.Chart) {
                    if (root.Chart.getChart) {
                        var priorChart = root.Chart.getChart(canvas);
                        if (priorChart) priorChart.destroy();
                    }
                    new root.Chart(canvas, {
                        type: 'doughnut',
                        data: { labels: own.owners.map(function (o) { return o.label; }), datasets: [{ data: own.owners.map(function (o) { return o.value; }), backgroundColor: ['#6d8fbf', '#7f8b99', '#c4a15a'], borderWidth: 0 }] },
                        options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { enabled: true } }, animation: false, responsive: false }
                    });
                }
            }
            if (!own.ok) host.appendChild(ownCard);

            var watch = el('section', 'pf-watch');
            watch.appendChild(el('h2', '', 'Watchlist'));
            if (!book.watchlist.length) watch.appendChild(el('p', 'pf-sub', 'Watchlist is empty.'));
            book.watchlist.forEach(function (w) { watch.appendChild(el('p', '', w.ticker + ' · ' + w.name)); });
            var add = el('button', 'thesis-btn', 'Add to watchlist');
            add.type = 'button';
            var form = el('div', 'pf-watch-form');
            form.hidden = !watchOpen;
            var ticker = doc.createElement('input');
            ticker.className = 'thesis-field';
            ticker.placeholder = 'Ticker';
            ticker.setAttribute('aria-label', 'Watchlist ticker');
            var name = doc.createElement('input');
            name.className = 'thesis-field';
            name.placeholder = 'Name';
            name.setAttribute('aria-label', 'Watchlist name');
            var saveW = el('button', 'thesis-btn', 'Save');
            saveW.type = 'button';
            saveW.addEventListener('click', function () {
                var again = readBook(storage);
                if (!again.ok) { status = again.error; paint(markets); return; }
                var step = addWatch(again.book, { ticker: ticker.value.trim(), name: name.value.trim() });
                var written = writeBook(storage, step.book);
                status = written.ok ? '' : written.error;
                watchOpen = false;
                paint(markets);
            });
            form.appendChild(ticker);
            form.appendChild(name);
            form.appendChild(saveW);
            add.addEventListener('click', function () { watchOpen = true; paint(markets); });
            watch.appendChild(add);
            watch.appendChild(form);
            host.appendChild(watch);
        }

        function reload() {
            Promise.all([marketObservation(), loadPrivate()]).then(function (pair) {
                privateFile = pair[1];
                paint(pair[0]);
            });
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
        reload();
    }

    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', function () { mount(document); });

    return {
        STORE: STORE, INSTRUMENT: INSTRUMENT, POSITION_ID: POSITION_ID, OWNER_ME: OWNER_ME,
        emptyBook: emptyBook, reportedTenazLot: reportedTenazLot, reportedTenazPosition: reportedTenazLot,
        migrate: migrate, validateBook: validateBook, readBook: readBook, writeBook: writeBook,
        addLot: addLot, addPosition: addLot, addOwner: addOwner, addWatch: addWatch,
        priceChange: priceChange, markLot: markLot, mark: markLot, aggregate: aggregate, mount: mount,
        validatePrivate: validatePrivate, fileToLots: fileToLots, legacyToPrivate: legacyToPrivate,
        mergeImport: mergeImport, publicExport: publicExport, costBeforeFees: costBeforeFees, quoteStatus: quoteStatus,
        ownerDisplayName: ownerDisplayName, ownershipShares: ownershipShares,
        outcomeTone: outcomeTone, signedMoney: signedMoney, signedPct: signedPct, refreshOutcome: refreshOutcome
    };
});
