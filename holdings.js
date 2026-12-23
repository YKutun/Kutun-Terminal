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

        function paint(markets) {
            var browserBook = readBook(storage);
            var checked = privateFile.doc ? validatePrivate(privateFile.doc) : { ok: !privateFile.errors.length, errors: privateFile.errors || [], rows: [] };
            var lotsAll = fileToLots(checked.rows || []);
            var book = { owners: [], lots: lotsAll, watchlist: browserBook.ok ? browserBook.book.watchlist : [] };
            var seenOwners = {};
            lotsAll.forEach(function (lot) {
                if (!seenOwners[lot.ownerId]) { seenOwners[lot.ownerId] = true; book.owners.push({ id: lot.ownerId, name: lot.ownerId }); }
            });
            while (host.firstChild) host.removeChild(host.firstChild);
            host.appendChild(el('h2', '', 'Holdings'));
            host.appendChild(el('p', 'thesis-note', 'Holdings are read from data/private/holdings.json in this project folder. To add a trade, add one transaction to that file or ask Cursor to update it. Do not edit the calculated market value. OneDrive or a manual copy moves the file to another computer. GitHub does not carry it. Owner is whose capital it is. This is not a brokerage connection.'));
            if (status) host.appendChild(el('p', 'thesis-ok', status));
            (checked.errors || []).forEach(function (err) { host.appendChild(el('p', 'thesis-bad', err)); });

            var actions = el('div', 'thesis-actions');
            function button(label, primary, fn) {
                var b = el('button', 'thesis-btn' + (primary ? ' primary' : ''), label);
                b.type = 'button';
                b.addEventListener('click', fn);
                actions.appendChild(b);
                return b;
            }
            button('Reload private holdings', true, function () { reload(); });
            var fileEmpty = !lotsAll.length;
            var legacy = browserBook.ok ? browserBook.book : emptyBook();
            if (fileEmpty && legacy.lots && legacy.lots.length) {
                button('Import browser holdings into private file', false, function () {
                    var proposal = mergeImport(privateFile.doc || { schema: FILE_SCHEMA, holdings: [] }, legacy);
                    if (!proposal.ok) { status = proposal.error; paint(markets); return; }
                    fetch('/import-private-holdings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(proposal.doc) }).then(function (res) {
                        return res.json().then(function (body) { return { code: res.status, body: body }; });
                    }).then(function (res) {
                        status = res.body && res.body.ok ? ('Imported ' + res.body.count + ' transaction(s) into data/private/holdings.json. The file is now the source.') : ((res.body && res.body.error) || 'Import did not write the file.');
                        reload();
                    }).catch(function () { status = 'Import failed. The private file was not changed.'; paint(markets); });
                });
            }
            button('Save personal Tenaz thesis', false, function () {
                if (!root.KutunThesis || !root.KutunThesis.savePersonalTenaz) { status = 'Thesis storage is not available.'; paint(markets); return; }
                var saved = root.KutunThesis.savePersonalTenaz(storage, new Date().toISOString());
                status = !saved.ok ? ('Thesis was not saved. ' + saved.error) : (saved.already ? 'The personal thesis is already saved.' : 'Personal thesis saved in this browser.');
                paint(markets);
            });
            host.appendChild(actions);
            if (privateFile.missing && !lotsAll.length) host.appendChild(el('p', '', 'No private holdings file was found. Add data/private/holdings.json, then press Reload private holdings. See README_private_data.md.'));

            var filter = el('label', 'thesis-note', 'Owner ');
            var select = doc.createElement('select');
            select.className = 'thesis-field';
            select.style.maxWidth = '16rem';
            var all = doc.createElement('option');
            all.value = 'all';
            all.textContent = 'All owners, still attributed';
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
            host.appendChild(filter);

            var lots = book.lots.filter(function (lot) { return ownerFilter === 'all' || lot.ownerId === ownerFilter; });
            var rows = aggregate(lots, function (lot) { return markets[lot.instrumentId] || null; });
            if (!rows.length && !privateFile.missing) host.appendChild(el('p', '', 'No holding is stored for this filter. To add a trade, add one transaction to data/private/holdings.json. Do not edit the calculated market value.'));
            rows.forEach(function (row) {
                var owner = book.owners.filter(function (o) { return o.id === row.ownerId; })[0];
                host.appendChild(el('p', '', (owner ? owner.name : row.ownerId) + ' · ' + row.listing + ':' + row.ticker + ' · ' + row.quantity + ' shares · entry ' + money(row.entry, row.currency) + ' · market ' + (row.marketPrice == null ? 'unavailable' : money(row.marketPrice, row.currency) + ' on ' + row.marketDate) + ' · price change ' + (row.pnl == null ? 'unavailable' : money(row.pnl, row.currency) + ' (' + pct(row.priceChange) + ')') + ' before fees.'));
            });

            var table = doc.createElement('table');
            table.className = 'hold-table';
            var head = doc.createElement('tr');
            ['Owner', 'Account', 'Company', 'Ticker', 'Qty', 'Purchased', 'Entry', 'Cost before fees', 'Fees', 'Market', 'Market value', 'Price change', 'Links'].forEach(function (h) {
                head.appendChild(el('th', '', h));
            });
            table.appendChild(head);
            rows.forEach(function (row) {
                var owner = book.owners.filter(function (o) { return o.id === row.ownerId; })[0];
                var tr = doc.createElement('tr');
                var change = row.pnl == null ? '—' : (money(row.pnl, row.currency) + ' (' + pct(row.priceChange) + ')');
                var marketCell = row.marketPrice == null ? 'No observation' : (money(row.marketPrice, row.currency) + ' on ' + row.marketDate);
                [owner ? owner.name : row.ownerId, row.account || '—', row.name, row.listing + ':' + row.ticker, String(row.quantity), row.lots.length > 1 ? (row.lots.length + ' lots') : row.lots[0].purchaseDate, money(row.entry, row.currency), money(row.cost, row.currency), row.feesUnknown ? 'Unknown' : 'Entered', marketCell, row.marketValue == null ? '—' : money(row.marketValue, row.currency), change, ''].forEach(function (text, i) {
                    var td = el('td', '', i === 12 ? '' : text);
                    if (i === 12) {
                        var thesis = el('button', 'thesis-btn', 'Thesis');
                        thesis.type = 'button';
                        thesis.addEventListener('click', function () {
                            try { root.sessionStorage.setItem('kutun.theses.openId', row.thesisId); } catch (e) { /* hint */ }
                            if (root.KutunThesis && root.KutunThesis.openSaved) root.KutunThesis.openSaved(row.thesisId);
                            if (typeof root.switchTab === 'function') root.switchTab('research');
                        });
                        var val = el('button', 'thesis-btn', 'Valuation');
                        val.type = 'button';
                        val.addEventListener('click', function () { if (typeof root.switchTab === 'function') root.switchTab('valuation'); });
                        var time = el('button', 'thesis-btn', 'Timeline');
                        time.type = 'button';
                        time.addEventListener('click', function () {
                            if (typeof root.switchTab === 'function') root.switchTab('world');
                            if (root.KutunTimeline && root.KutunTimeline.show) root.KutunTimeline.show(row.instrumentId);
                        });
                        td.appendChild(thesis);
                        td.appendChild(val);
                        td.appendChild(time);
                    }
                    tr.appendChild(td);
                });
                table.appendChild(tr);
                var note = doc.createElement('tr');
                var freshness = quoteStatus(markets[row.instrumentId], new Date().toISOString().slice(0, 10));
                var obs = markets[row.instrumentId] || {};
                var noteCell = el('td', 'thesis-note', (row.marketSource || 'No quote source') + '. Currency ' + row.currency + '. Basis ' + (obs.basis || 'raw close') + '. Timezone ' + (obs.timezone || 'America/Toronto') + '. Retrieved ' + (obs.retrievedAt || 'unknown') + '. Quote status: ' + freshness + '. Price change is before fees and is not a total return. Intrinsic value is not used as the price.' + (obs.rejectedIncomplete ? ' Rejected incomplete bar ' + obs.rejectedIncomplete.date + '.' : '') + (obs.refreshFailed ? ' Refresh failed; last-good observation kept.' : '') + (obs.yahooGap ? ' ' + obs.yahooGap : ''));
                noteCell.colSpan = 13;
                note.appendChild(noteCell);
                table.appendChild(note);
                if (row.lots.length > 1) {
                    var toggle = doc.createElement('tr');
                    var cell = doc.createElement('td');
                    cell.colSpan = 13;
                    var details = doc.createElement('details');
                    if (openKey === row.key) details.open = true;
                    details.appendChild(el('summary', '', 'Lots'));
                    details.addEventListener('toggle', function () { openKey = details.open ? row.key : ''; });
                    row.lots.forEach(function (lot) {
                        var m = markLot(lot, markets[lot.instrumentId]);
                        details.appendChild(el('p', '', lot.purchaseDate + ' · ' + lot.quantity + ' @ ' + money(lot.executionPrice, lot.currency) + ' · cost ' + money(lot.consideration, lot.currency) + ' · fees ' + (lot.fees == null ? 'unknown' : money(lot.fees, lot.currency)) + ' · P&L before fees ' + (m.unrealizedBeforeFees == null ? '—' : money(m.unrealizedBeforeFees, lot.currency)) + ' · entered by ' + (lot.enteredBy || 'not recorded')));
                    });
                    cell.appendChild(details);
                    toggle.appendChild(cell);
                    table.appendChild(toggle);
                }
            });
            host.appendChild(table);
            host.appendChild(el('p', 'thesis-note', 'Combined view keeps each owner on their own rows. Two owners are not merged into one position. Allocation is not shown: there is no known portfolio denominator.'));

            var more = doc.createElement('details');
            more.appendChild(el('summary', '', 'Private backup and market-data refresh'));
            var exp = el('button', 'thesis-btn', 'Download private holdings backup');
            exp.type = 'button';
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
            more.appendChild(exp);
            var refreshNote = el('p', 'thesis-note', '');
            more.appendChild(refreshNote);
            function refresh(mode) {
                refreshNote.textContent = 'Refreshing…';
                fetch('/refresh-market-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: mode }) }).then(function (res) {
                    return res.json().then(function (body) { return { code: res.status, body: body }; });
                }).then(function (res) {
                    if (res.code === 404) { refreshNote.textContent = 'This server does not have the refresh route yet. Restart with py material_feed.py --serve 8765.'; return; }
                    refreshNote.textContent = res.body && res.body.error ? res.body.error : ('Started ' + mode + '. Results appear below when the job finishes.');
                    poll();
                }).catch(function () { refreshNote.textContent = 'Refresh request failed. The page is still showing the last saved datasets.'; });
            }
            function poll() {
                fetch('/refresh-market-data', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (body) {
                    if (!body) return;
                    var last = body.last;
                    if (body.running) { refreshNote.textContent = 'Refresh is running.'; setTimeout(poll, 1500); return; }
                    if (!last) { refreshNote.textContent = 'No refresh has finished in this server process.'; return; }
                    refreshNote.textContent = last.lines.join(' ');
                }).catch(function () { /* keep the last sentence */ });
            }
            var vbtn = el('button', 'thesis-btn', 'Validate market data');
            vbtn.type = 'button';
            vbtn.addEventListener('click', function () { refresh('validate'); });
            var rbtn = el('button', 'thesis-btn', 'Refresh market data');
            rbtn.type = 'button';
            rbtn.addEventListener('click', function () { refresh('run'); });
            more.appendChild(vbtn);
            more.appendChild(rbtn);
            host.appendChild(more);

            host.appendChild(el('h2', '', 'Watchlist'));
            host.appendChild(el('p', 'thesis-note', 'Names to follow. Not a holding and not the historical equity-terminal snapshot.'));
            if (!book.watchlist.length) host.appendChild(el('p', '', 'Watchlist is empty.'));
            book.watchlist.forEach(function (w) { host.appendChild(el('p', '', w.ticker + ' · ' + w.name)); });
            var row = el('div', 'thesis-actions');
            var ticker = doc.createElement('input');
            ticker.className = 'thesis-field';
            ticker.placeholder = 'Ticker';
            ticker.setAttribute('aria-label', 'Watchlist ticker');
            var name = doc.createElement('input');
            name.className = 'thesis-field';
            name.placeholder = 'Name';
            name.setAttribute('aria-label', 'Watchlist name');
            var saveW = el('button', 'thesis-btn', 'Add to watchlist');
            saveW.type = 'button';
            saveW.addEventListener('click', function () {
                var again = readBook(storage);
                if (!again.ok) { status = again.error; paint(markets); return; }
                var step = addWatch(again.book, { ticker: ticker.value.trim(), name: name.value.trim() });
                var written = writeBook(storage, step.book);
                status = written.ok ? (step.added ? 'Watchlist updated in this browser.' : 'Already on the watchlist.') : written.error;
                paint(markets);
            });
            row.appendChild(ticker);
            row.appendChild(name);
            row.appendChild(saveW);
            host.appendChild(row);
        }

        function reload() {
            Promise.all([marketObservation(), loadPrivate()]).then(function (pair) {
                privateFile = pair[1];
                paint(pair[0]);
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
        mergeImport: mergeImport, publicExport: publicExport, costBeforeFees: costBeforeFees, quoteStatus: quoteStatus
    };
});
