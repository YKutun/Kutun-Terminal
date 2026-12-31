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
        var option = lot && (lot.instrumentType === 'call' || lot.instrumentType === 'put');
        var mult = option ? (lot.multiplier || 100) : 1;
        var value = px == null ? null : lot.quantity * mult * px;
        var pnl = value == null ? null : value - lot.consideration;
        return {
            marketPrice: px,
            marketDate: market && (market.timestamp || market.date) || '',
            marketSource: market && market.source || '',
            marketCurrency: market && market.currency || lot.currency,
            marketValue: value,
            unrealizedBeforeFees: pnl,
            priceChange: priceChange(lot.executionPrice, px),
            feesKnown: lot.fees != null,
            multiplier: mult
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
            var observedPx = market && isNum(market.value) ? market.value : null;
            var stale = !!(market && market.stale);
            var px = observedPx != null && market.ok !== false && !stale ? observedPx : null;
            var option = rows[0].instrumentType === 'call' || rows[0].instrumentType === 'put';
            var mult = option ? (rows[0].multiplier || 100) : 1;
            var value = px == null ? null : qty * mult * px;
            var observedValue = observedPx == null ? null : qty * mult * observedPx;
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
                entry: option ? rows[0].premiumPerShare || entry : entry,
                marketPrice: px,
                marketDate: market && (market.timestamp || market.date) || '',
                marketSource: market && market.source || '',
                marketValue: stale ? null : value,
                lastObservedValue: observedValue,
                pnl: value == null || stale ? null : value - cost,
                priceChange: priceChange(option ? (rows[0].premiumPerShare || entry) : entry, px),
                feesUnknown: rows.some(function (r) { return r.fees == null; }),
                thesisId: rows[0].thesisId,
                valuationModel: rows[0].valuationModel,
                instrumentType: option ? rows[0].instrumentType : 'equity',
                underlying: rows[0].underlying || rows[0].ticker,
                strike: rows[0].strike,
                expiry: rows[0].expiry,
                multiplier: mult,
                premiumPerShare: rows[0].premiumPerShare,
                premiumAtRisk: option ? cost : null,
                breakeven: option && isNum(rows[0].strike) && isNum(rows[0].premiumPerShare) ? rows[0].strike + rows[0].premiumPerShare : null,
                freshness: market && market.freshness || (px == null ? 'missing' : 'dated observation'),
                valuationComplete: px != null && !stale,
                quoteNote: market && market.reason || '',
                consideration: cost,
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
            var kind = row.instrument_type || 'equity';
            if (kind !== 'equity' && kind !== 'call' && kind !== 'put') { errors.push(where + ' instrument_type must be equity, call or put'); bad = true; }
            if (kind === 'call' || kind === 'put') {
                if (!isNum(row.strike)) { errors.push(where + ' strike is required for an option'); bad = true; }
                if (!validDate(row.expiry)) { errors.push(where + ' expiry is invalid'); bad = true; }
                if (row.multiplier != null && (!isNum(row.multiplier) || row.multiplier <= 0)) { errors.push(where + ' multiplier must be a positive number'); bad = true; }
            }
            if (!bad) rows.push(row);
        });
        return { ok: errors.length === 0, errors: errors, rows: rows };
    }

    function costBeforeFees(quantity, entry) {
        return Math.round((quantity * entry + 1e-9) * 100) / 100;
    }

    function optionMultiplier(row) {
        return isNum(row.multiplier) && row.multiplier > 0 ? row.multiplier : 100;
    }

    function optionConsideration(row) {
        if (isNum(row.total_paid)) return row.total_paid;
        var premium = isNum(row.premium_per_share) ? row.premium_per_share : row.entry_price;
        var fees = isNum(row.fees) ? row.fees : 0;
        return round2(row.quantity * optionMultiplier(row) * premium + fees);
    }

    function fileToLots(rows) {
        return rows.map(function (row) {
            var sell = row.side === 'sell';
            var qty = sell ? -row.quantity : row.quantity;
            var kind = row.instrument_type || 'equity';
            var option = kind === 'call' || kind === 'put';
            var underlying = row.underlying || row.ticker;
            return {
                id: row.id,
                instrumentId: option
                    ? String(row.exchange).toLowerCase() + ':' + underlying + ':' + kind + ':' + row.expiry + ':' + row.strike
                    : String(row.exchange).toLowerCase() + ':' + row.ticker,
                name: option ? (row.company + ' ' + row.expiry + ' ' + row.strike + ' ' + kind) : row.company,
                ticker: row.ticker,
                listing: row.exchange,
                currency: row.currency,
                ownerId: row.owner,
                account: row.account || '',
                enteredBy: '',
                purchaseDate: row.purchase_date,
                quantity: qty,
                executionPrice: row.entry_price,
                consideration: sell ? 0 : (option ? optionConsideration(row) : costBeforeFees(row.quantity, row.entry_price)),
                fees: row.fees,
                feesNote: row.fees_note || row.fee_note || (row.fees == null ? 'Unknown. Not assumed to be zero.' : ''),
                source: row.source,
                thesisId: row.exchange === 'TSX' && row.ticker === 'TNZ' ? 'personal-tenaz-2026-12-16' : '',
                valuationModel: underlying === 'TNZ' ? 'tenaz' : (underlying === 'CVE' ? 'cve' : ''),
                instrumentType: kind,
                underlying: underlying,
                underlyingExchange: row.underlying_exchange || (option ? 'TSX' : row.exchange),
                strike: option ? row.strike : null,
                expiry: option ? row.expiry : '',
                multiplier: option ? optionMultiplier(row) : 1,
                premiumPerShare: option ? (isNum(row.premium_per_share) ? row.premium_per_share : row.entry_price) : null,
                right: option ? kind : '',
                style: row.style || (option ? 'American' : ''),
                settlement: row.settlement || (option ? 'physical' : ''),
                totalPaid: option ? optionConsideration(row) : null,
                feeNote: row.fee_note || row.fees_note || ''
            };
        });
    }

    function legacyToPrivate(book) {
        var holdings = [];
        var seen = {};
        (book.lots || book.positions || []).forEach(function (lot) {
            if (!lot || !lot.id || seen[lot.id]) return;
            seen[lot.id] = true;
            var row = {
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
            };
            if (lot.instrumentType === 'call' || lot.instrumentType === 'put') {
                row.instrument_type = lot.instrumentType;
                row.company = lot.underlying === 'CVE' ? 'Cenovus Energy' : lot.name;
                row.underlying = lot.underlying || lot.ticker;
                row.underlying_exchange = lot.underlyingExchange || 'TSX';
                row.strike = lot.strike;
                row.expiry = lot.expiry;
                row.multiplier = lot.multiplier || 100;
                row.premium_per_share = lot.premiumPerShare;
                row.total_paid = lot.totalPaid || lot.consideration;
            }
            holdings.push(row);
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

    function appendHoldings(fileDoc, additions) {
        var current = fileDoc && Array.isArray(fileDoc.holdings) ? fileDoc.holdings.slice() : [];
        var seen = {};
        current.forEach(function (row) { if (row && row.id) seen[row.id] = true; });
        var added = [];
        (additions || []).forEach(function (row) {
            if (!row || !row.id || seen[row.id]) return;
            seen[row.id] = true;
            current.push(row);
            added.push(row.id);
        });
        var doc = { schema: FILE_SCHEMA, holdings: current };
        var check = validatePrivate(doc);
        if (!check.ok) return { ok: false, error: check.errors[0], doc: fileDoc, added: [] };
        return { ok: true, doc: doc, added: added };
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
        var markets = {}, equities = {}, benchmarks = {}, fx = {}, ledger = null, scenarios = null, view = 'overview', chart = null;
        var cveData = null, tenazData = null, optionQuotes = null, commodities = {}, cubaCase = null, scenarioId = 'wti-down';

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
            return Promise.all([
                read(PRIVATE_URL), read(WATCH_URL), read('model/tnz-market.json'), read('model/tenaz-data.json'),
                read('model/cve-market.json'), read('model/held-option-quotes.json'), read('model/cve-data.json')
            ]).then(function (f) {
                var check = f[0].doc ? validatePrivate(f[0].doc) : null;
                privateFile = { missing: !!f[0].missing, doc: f[0].doc || null, errors: check ? check.errors : f[0].error ? ['The private holdings file ' + f[0].error + '.'] : [], rows: check ? check.rows : [] };
                var list = f[1].doc && f[1].doc.schema === WATCH_SCHEMA && Array.isArray(f[1].doc.watchlist) ? f[1].doc.watchlist : null;
                watchFile = { rows: list || [], error: f[1].missing || list ? '' : 'The watchlist file could not be read, so it cannot be edited here.' };
                tenazData = f[3].doc || null;
                cveData = f[6].doc || null;
                optionQuotes = f[5].doc || null;
                var filed = f[3].doc && f[3].doc.market && f[3].doc.market.price;
                var tnz = root.KutunQuote ? root.KutunQuote.select(f[2].doc || null, filed && isNum(filed.value) ? filed : null, null, new Date().toISOString()) : null;
                var cve = root.KutunQuote && root.KutunQuote.selectListing ? root.KutunQuote.selectListing(f[4].doc || null, { instrument: 'tsx:CVE', currency: 'CAD', providerSymbol: 'CVE.TO' }, null, null, new Date().toISOString()) : null;
                markets = {};
                if (tnz && tnz.ok) markets['tsx:TNZ'] = tnz;
                if (cve && cve.ok) markets['tsx:CVE'] = cve;
                (privateFile.rows || []).forEach(function (row) {
                    if ((row.instrument_type === 'call' || row.instrument_type === 'put') && root.KutunExposure) {
                        var id = String(row.exchange).toLowerCase() + ':' + (row.underlying || row.ticker) + ':' + row.instrument_type + ':' + row.expiry + ':' + row.strike;
                        markets[id] = root.KutunExposure.optionQuote(optionQuotes, { underlying: row.underlying || row.ticker, kind: row.instrument_type, expiry: row.expiry, strike: row.strike }, new Date().toISOString());
                    }
                });
            }).then(function () {
                return Promise.all([
                    read('equity_data.json'),
                    read('benchmark_data.json'),
                    read('fx_data.json'),
                    read('data/private/ledger.json'),
                    read('portfolio/scenarios.json'),
                    read('commodities_data.json'),
                    read('world/cases/cuba-2026-12.json')
                ]).then(function (extra) {
                    equities = extra[0].doc || {};
                    benchmarks = extra[1].doc || {};
                    fx = extra[2].doc || {};
                    ledger = extra[3].doc && extra[3].doc.schema === 'kutun_ledger_v1' ? extra[3].doc : null;
                    scenarios = extra[4].doc && extra[4].doc.schema === 'kutun_portfolio_scenarios_v1' ? extra[4].doc : null;
                    commodities = extra[5].doc || {};
                    cubaCase = extra[6].doc || null;
                });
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
            var company = row.valuationModel === 'cve' ? 'CVE' : (row.valuationModel === 'tenaz' ? 'TNZ' : '');
            if (company && typeof root.switchTab === 'function') {
                if (history && history.pushState) history.pushState({ valuation: company }, '', '#valuation/' + company);
                else location.hash = '#valuation/' + company;
                Promise.resolve(root.switchTab('valuation')).then(function () {
                    if (root.KutunValuationUI && root.KutunValuationUI.openCompany) root.KutunValuationUI.openCompany(company);
                });
            }
            else openNotes(row);
        }
        function marketOf(lot) {
            if (lot.instrumentType === 'call' || lot.instrumentType === 'put') return markets[lot.instrumentId] || null;
            var m = markets[lot.instrumentId] || savedClose(equities, lot.ticker, lot.listing);
            return m && (!m.currency || m.currency === lot.currency) ? m : null;
        }

        function paint() {
            var lotsAll = fileToLots(privateFile.rows || []), owners = [];
            lotsAll.forEach(function (lot) { if (owners.indexOf(lot.ownerId) < 0) owners.push(lot.ownerId); });
            var colors = ownerColors(owners);
            var rows = aggregate(lotsAll.filter(function (lot) { return ownerFilter === 'all' || lot.ownerId === ownerFilter; }), marketOf);
            if (chart) { chart.destroy(); chart = null; }
            while (host.firstChild) host.removeChild(host.firstChild);

            var head = el('header', 'pf-head');
            head.appendChild(el('h1', 'pf-title', 'Portfolio'));
            var dates = rows.map(function (r) { return String(r.marketDate || '').slice(0, 10); }).filter(Boolean).sort();
            head.appendChild(el('span', 'pf-asof', dates.length ? 'Marks from ' + dates[0] + (dates[0] !== dates[dates.length - 1] ? ' to ' + dates[dates.length - 1] : '') : ''));
            if (owners.length > 1) {
                var select = el('select', 'k-select');
                select.setAttribute('aria-label', 'Owner');
                [['all', 'All owners']].concat(owners.map(function (id) { return [id, ownerDisplayName(id)]; })).forEach(function (o) { var opt = el('option', '', o[1]); opt.value = o[0]; select.appendChild(opt); });
                select.value = ownerFilter;
                select.addEventListener('change', function () { ownerFilter = select.value; paint(); });
                head.appendChild(select);
            }
            host.appendChild(head);

            var tabs = el('div', 'pf-tabs');
            [['overview', 'Overview'], ['performance', 'Performance'], ['risk', 'Risk'], ['scenarios', 'Scenarios']].forEach(function (pair) {
                var b = el('button', 'pf-tab' + (view === pair[0] ? ' on' : ''), pair[1]);
                b.type = 'button';
                b.addEventListener('click', function () { view = pair[0]; paint(); });
                tabs.appendChild(b);
            });
            host.appendChild(tabs);
            if (view === 'performance') { host.appendChild(performanceView(rows)); return; }
            if (view === 'risk') { host.appendChild(riskView(rows)); return; }
            if (view === 'scenarios') { host.appendChild(scenarioView(rows)); return; }

            var alerts = privateFile.errors.slice();
            var today = new Date().toISOString().slice(0, 10);
            if (rows.some(function (r) { return r.marketDate && quoteStatus({ value: 1, date: r.marketDate }, today) === 'stale'; })) alerts.push('A price is more than 7 days old. Run py refresh_daily.py.');
            if (rows.some(function (r) { return r.marketValue == null; })) alerts.push('A holding has no valid current mark. Missing quotes are not treated as zero, so the portfolio total is incomplete.');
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
            var summary = el('section', 'pf-summary pf-summary-wide');
            var marketParts = rows.map(function (r) { return cadAmount(r.marketValue, r.currency, r.marketDate); });
            var costParts = rows.map(function (r) { return cadAmount(r.cost, r.currency, (r.lots[0] && r.lots[0].purchaseDate) || r.marketDate); });
            var book = root.KutunExposure ? root.KutunExposure.bookTotals(rows) : { complete: marketParts.every(function (v) { return v != null; }) };
            var marketCad = book.complete && rows.length && marketParts.every(function (v) { return v != null; }) ? marketParts.reduce(function (s, v) { return s + v; }, 0) : null;
            var costCad = rows.length && costParts.every(function (v) { return v != null; }) ? costParts.reduce(function (s, v) { return s + v; }, 0) : null;
            var cash = ledger && ledger.cash ? cadAmount(ledger.cash.amount, ledger.cash.currency || 'CAD', ledger.cash.asOf || dates[dates.length - 1]) : null;
            var flows = ledger && Array.isArray(ledger.flows) ? ledger.flows : [];
            var contrib = root.KutunPortfolio ? root.KutunPortfolio.contributions(cadFlows(flows)) : { ok: false, reason: 'No deposits or withdrawals are recorded.' };
            var start = rows.map(function (r) { return r.lots[0] && r.lots[0].purchaseDate; }).filter(Boolean).sort()[0];
            var end = dates[dates.length - 1];
            var bench = benchmarks['S&P/TSX Composite'];
            var benchRet = bench && start && end && root.KutunPortfolio ? root.KutunPortfolio.benchmarkReturn(bench, start, end) : { ok: false };
            var posRet = marketCad != null && costCad ? marketCad / costCad - 1 : null;
            [
                ['Market value', marketCad == null ? (rows.length ? 'Incomplete' : 'Not recorded') : money(marketCad, 'CAD'), 'flat'],
                ['Cash', cash == null ? 'Not recorded' : money(cash, 'CAD'), 'flat'],
                ['Account value', marketCad != null && cash != null ? money(marketCad + cash, 'CAD') : 'Not recorded', 'flat'],
                ['Net contributions', contrib.ok ? money(contrib.value, 'CAD') : 'Not recorded', 'flat'],
                ['Investment P&L', marketCad != null && costCad != null ? signedMoney(marketCad - costCad, 'CAD') : 'Not recorded', marketCad != null && costCad != null ? outcomeTone(marketCad - costCad) : 'flat'],
                ['Portfolio return', posRet == null ? 'Not recorded' : signedPct(posRet), posRet == null ? 'flat' : outcomeTone(posRet)],
                ['Benchmark return', benchRet.ok ? signedPct(benchRet.value) : 'Not recorded', benchRet.ok ? outcomeTone(benchRet.value) : 'flat'],
                ['Relative performance', benchRet.ok && posRet != null ? signedPct(posRet - benchRet.value) : 'Not recorded', benchRet.ok && posRet != null ? outcomeTone(posRet - benchRet.value) : 'flat']
            ].forEach(function (s) {
                var card = el('div', 'pf-stat');
                card.appendChild(el('div', 'pf-stat-label', s[0]));
                card.appendChild(el('div', 'pf-stat-value pf-' + s[2], s[1]));
                summary.appendChild(card);
            });
            host.appendChild(summary);
            host.appendChild(el('p', 'pf-sub', (dates.length ? 'Latest eligible price date ' + dates[dates.length - 1] + '. ' : '') + 'Cash, contributions and account value stay blank until they are recorded. Share fees on Tenaz and Cenovus are unknown, not zero. The CVE call total paid is C$560.04; the C$5.60 premium and C$0.04 fee split is inferred pending confirmation.'));
            if (!book.complete && book.pricedOnly != null) host.appendChild(el('p', 'pf-sub', 'Priced holdings only: ' + money(book.pricedOnly, 'CAD') + '. This is not a complete portfolio value.'));

            var wrap = el('div', 'pf-table-wrap'), table = el('table', 'hold-table pf-table'), hr = el('tr');
            [['Holding'], ['Type'], ['Owner'], ['Qty', 1], ['Entry cost', 1], ['Price', 1], ['Market value', 1], ['Unrealized P&L', 1], ['Weight', 1], ['']].forEach(function (h) { hr.appendChild(el('th', h[1] ? 'num' : '', h[0])); });
            table.appendChild(hr);
            if (!rows.length) {
                var tr0 = el('tr'), td0 = el('td', 'pf-sub', privateFile.missing ? 'No holdings file was found at data/private/holdings.json.' : 'No holding is stored.');
                td0.colSpan = 10;
                tr0.appendChild(td0);
                table.appendChild(tr0);
            }
            rows.forEach(function (row) {
                var option = row.instrumentType === 'call' || row.instrumentType === 'put';
                var tr = el('tr', 'pf-row');
                tr.tabIndex = 0;
                tr.title = row.valuationModel ? 'Open valuation' : 'Open company notes';
                var name = el('td', 'pf-holding');
                name.appendChild(el('div', 'pf-name', row.name));
                name.appendChild(el('div', 'pf-ticker', option ? ('MX:' + row.underlying + ' ' + row.expiry + ' ' + row.strike + ' call · multiplier ' + row.multiplier) : (row.listing + ':' + row.ticker)));
                if (option) name.appendChild(el('div', 'pf-ticker', 'Premium at risk ' + money(row.premiumAtRisk, row.currency) + ' · expiry breakeven ' + money(row.breakeven, row.currency) + ' · delta unavailable'));
                name.appendChild(el('div', 'pf-ticker', row.freshness || ''));
                tr.appendChild(name);
                tr.appendChild(el('td', '', option ? 'Long call' : 'Equity'));
                var owner = el('td', 'pf-owner'), dot = el('i', 'pf-dot');
                dot.style.background = colors[row.ownerId];
                owner.appendChild(dot);
                owner.appendChild(doc.createTextNode(ownerDisplayName(row.ownerId)));
                if (row.account) owner.appendChild(el('div', 'pf-ticker', row.account));
                tr.appendChild(owner);
                tr.appendChild(el('td', 'num', option ? (row.quantity + ' contract') : String(row.quantity)));
                tr.appendChild(el('td', 'num', money(row.cost, row.currency)));
                var px = el('td', 'num', row.marketPrice == null && row.lastObservedValue == null ? 'Unavailable' : money(row.marketPrice != null ? row.marketPrice : (row.lots[0] && marketOf(row.lots[0]) && marketOf(row.lots[0]).value), row.currency));
                if (row.marketDate) px.title = row.marketDate + '. ' + row.marketSource;
                tr.appendChild(px);
                tr.appendChild(el('td', 'num', row.marketValue == null ? 'Unavailable' : money(row.marketValue, row.currency)));
                var ret = el('td', 'num pf-' + outcomeTone(row.pnl));
                ret.appendChild(el('div', '', row.pnl == null ? 'Unavailable' : signedMoney(row.pnl, row.currency)));
                ret.appendChild(el('div', 'pf-ret', row.priceChange == null || row.marketValue == null ? '' : signedPct(row.priceChange)));
                tr.appendChild(ret);
                tr.appendChild(el('td', 'num', !book.complete || row.marketValue == null || !book.marketValue ? '—' : (row.marketValue / book.marketValue * 100).toFixed(1) + '%'));
                var act = el('td', 'num');
                act.appendChild(button('Notes', function () { openNotes(row); }));
                tr.appendChild(act);
                tr.addEventListener('click', function () { openHolding(row); });
                tr.addEventListener('keydown', function (ev) { if (ev.target === tr && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openHolding(row); } });
                table.appendChild(tr);
            });
            wrap.appendChild(table);
            host.appendChild(wrap);
            host.appendChild(exposureNote(rows));

            var watched = watchlist();
            if (owners.length > 1 || watched) {
                var cols = el('div', 'pf-cols');
                if (owners.length > 1) cols.appendChild(ownership(rows, colors, ccys));
                if (watched) cols.appendChild(watched);
                host.appendChild(cols);
            }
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

        function cadAmount(amount, currency, date) {
            if (!isNum(amount)) return null;
            if (!root.KutunPortfolio) return String(currency || '').toUpperCase() === 'CAD' ? amount : null;
            var hit = root.KutunPortfolio.toCad(amount, currency, date || '', fx);
            return hit.ok ? hit.value : null;
        }

        function cadFlows(flows) {
            return (flows || []).map(function (f) {
                var cad = isNum(f.amountCad) ? f.amountCad : cadAmount(f.amount, f.currency || 'CAD', f.date);
                return { type: f.type, amountCad: cad, date: f.date };
            });
        }

        function priceMap(row) {
            if (row.instrumentType === 'call' || row.instrumentType === 'put') return null;
            var symbol = providerSymbol(row.ticker, row.listing);
            var hist = equities[symbol] && equities[symbol].historical_prices;
            return hist || null;
        }

        function exposureNote(rows) {
            var box = el('section', 'pf-panel');
            var X = root.KutunExposure;
            if (!X) return box;
            var spots = { CVE: markets['tsx:CVE'] && markets['tsx:CVE'].value, TNZ: markets['tsx:TNZ'] && markets['tsx:TNZ'].value };
            box.appendChild(el('h2', 'pf-name', 'Exposure'));
            X.exposures(rows, spots).forEach(function (item) {
                var line = el('div', 'pf-risk-row');
                line.appendChild(el('span', '', item.name));
                line.appendChild(el('b', '', (item.marketWeight == null ? 'Weight incomplete' : (item.marketWeight * 100).toFixed(1) + '% market') + ' · notional ' + (item.underlyingNotional == null ? 'unavailable' : money(item.underlyingNotional, 'CAD')) + ' · delta-adjusted ' + (item.instrumentType === 'call' || item.instrumentType === 'put' ? 'unavailable' : (item.deltaAdjusted == null ? 'unavailable' : money(item.deltaAdjusted, 'CAD')))));
                box.appendChild(line);
            });
            box.appendChild(el('p', 'pf-sub', 'Market-value weight, underlying notional and delta-adjusted exposure are different measures. Exchange delta is not published, so delta-adjusted exposure is left unavailable.'));
            return box;
        }

        function scenarioContext(rows) {
            var call = rows.filter(function (r) { return r.instrumentType === 'call'; })[0];
            var quote = call && call.lots[0] ? marketOf(call.lots[0]) : null;
            var cvePx = markets['tsx:CVE'] && markets['tsx:CVE'].value;
            var tenazInputs = root.KutunTenaz && tenazData ? root.KutunTenaz.buildDefaultInputs(tenazData) : null;
            var asOf = new Date().toISOString();
            var iv = null;
            if (quote && isNum(quote.value) && root.KutunExposure && call) {
                var spot = quote.underlyingLast || cvePx;
                var years = root.KutunExposure.yearsBetween(asOf.slice(0, 10), call.expiry);
                iv = root.KutunExposure.impliedVol('call', quote.value, spot, call.strike, years, 0.0356, cvePx ? 0.88 / cvePx : 0.023);
            }
            return {
                Cve: root.KutunCve,
                Tenaz: root.KutunTenaz,
                cveData: cveData,
                tenazData: tenazData,
                tenazInputs: tenazInputs,
                cvePrice: cvePx,
                optionSpot: quote && quote.underlyingLast || cvePx,
                optionQuote: quote && quote.ok !== false ? quote : (quote && isNum(quote.value) && !quote.stale ? quote : null),
                impliedVol: iv,
                asOfDate: asOf.slice(0, 10),
                rate: 0.0356,
                dividendYield: cvePx ? 0.88 / cvePx : 0.023
            };
        }

        function scenarioView(rows) {
            var box = el('section', 'pf-panel');
            var X = root.KutunExposure;
            if (!X) {
                box.appendChild(el('p', 'pf-alert', 'Scenario calculations are not loaded.'));
                return box;
            }
            var list = X.defaultScenarios();
            var current = list.filter(function (s) { return s.id === scenarioId; })[0] || list[0];
            var ctx = scenarioContext(rows);
            if (ctx.optionQuote && ctx.optionQuote.ok === false) ctx.optionQuote = null;
            var result = X.runScenario(rows, current, ctx);
            var all = list.map(function (sc) { return X.runScenario(rows, sc, ctx); });
            var summary = X.decisionSummary(rows, all, { CVE: ctx.cvePrice, TNZ: markets['tsx:TNZ'] && markets['tsx:TNZ'].value });
            var pick = el('div', 'pf-scenario-picks');
            list.forEach(function (sc) {
                var b = el('button', 'pf-tab' + (sc.id === current.id ? ' on' : ''), sc.label);
                b.type = 'button';
                b.addEventListener('click', function () { scenarioId = sc.id; paint(); });
                pick.appendChild(b);
            });
            box.appendChild(pick);
            box.appendChild(el('p', 'pf-sub', 'Assumptions: ' + current.label + '. Company engines are reused where the input exists. Results are research estimates, not executable prices.'));
            var table = el('table', 'hold-table pf-table'), hr = el('tr');
            [['Position'], ['Impact', 1], ['Status']].forEach(function (h) { hr.appendChild(el('th', h[1] ? 'num' : '', h[0])); });
            table.appendChild(hr);
            result.positions.forEach(function (p) {
                var tr = el('tr');
                tr.appendChild(el('td', '', p.name));
                tr.appendChild(el('td', 'num pf-' + outcomeTone(p.estimate), p.ok ? signedMoney(p.estimate, 'CAD') : 'Not modelled'));
                tr.appendChild(el('td', '', p.ok ? p.method : p.reason));
                table.appendChild(tr);
            });
            box.appendChild(table);
            box.appendChild(el('p', 'pf-sub', result.complete ? ('Aggregate modelled impact ' + signedMoney(result.aggregate, 'CAD') + '.') : ('Aggregate impact is incomplete. Modelled subset ' + (result.aggregate == null ? 'unavailable' : signedMoney(result.aggregate, 'CAD')) + '.')));
            result.limitations.forEach(function (line) { box.appendChild(el('p', 'pf-sub', line)); });

            var call = rows.filter(function (r) { return r.instrumentType === 'call'; })[0];
            if (call) {
                var spots = [30, 38.22, 45, 50.60, 60];
                if (isNum(ctx.cvePrice) && spots.indexOf(ctx.cvePrice) < 0) spots.push(ctx.cvePrice);
                spots.sort(function (a, b) { return a - b; });
                box.appendChild(el('h2', 'pf-name', 'CVE call expiry payoff'));
                box.appendChild(el('p', 'pf-sub', 'Expiry payoff is separate from the pre-expiry model estimate. Maximum loss is the premium at risk, ' + money(call.premiumAtRisk, 'CAD') + '.'));
                X.expiryTable(call, spots).forEach(function (row) {
                    var line = el('div', 'pf-risk-row');
                    line.appendChild(el('span', '', 'CVE ' + money(row.spot, 'CAD')));
                    line.appendChild(el('b', 'pf-' + outcomeTone(row.payoff), signedMoney(row.payoff, 'CAD')));
                    box.appendChild(line);
                });
            }

            box.appendChild(el('h2', 'pf-name', 'Scenario comparison'));
            all.forEach(function (sc) {
                var line = el('div', 'pf-risk-row');
                line.appendChild(el('span', '', sc.label));
                line.appendChild(el('b', '', sc.complete ? signedMoney(sc.aggregate, 'CAD') : (sc.aggregate == null ? 'Not modelled' : signedMoney(sc.aggregate, 'CAD') + ' incomplete')));
                box.appendChild(line);
            });
            if (summary.largestConcentration) box.appendChild(el('p', 'pf-sub', 'Largest concentration: ' + summary.largestConcentration.name + ' by ' + summary.largestConcentration.basis + '.'));
            box.appendChild(el('p', 'pf-sub', 'Main commodity exposure: ' + (summary.commodityExposure.join('; ') || 'None recorded') + '.'));
            box.appendChild(el('p', 'pf-sub', 'Option premium at risk: ' + money(summary.premiumAtRisk, 'CAD') + '.'));
            if (summary.worstScenario) box.appendChild(el('p', 'pf-sub', 'Largest modelled scenario loss: ' + summary.worstScenario.label + ' · ' + signedMoney(summary.worstScenario.aggregate, 'CAD') + '.'));
            summary.unmodelled.forEach(function (line) { box.appendChild(el('p', 'pf-sub', line)); });

            if (current.eventId && cubaCase) {
                var link = X.eventLink(cubaCase, rows, { wti: commodities['WTI Crude'], brent: commodities['Brent Crude'], natgas: commodities['Natural Gas'], usdcad: fx['USD/CAD'] });
                if (link.ok) {
                    box.appendChild(el('h2', 'pf-name', 'Event link'));
                    box.appendChild(el('p', 'pf-sub', link.name + ' · ' + link.date + '. Sources are the stored Cuba case records.'));
                    (link.sources || []).slice(0, 3).forEach(function (s) { box.appendChild(el('p', 'pf-sub', s.title + ' · ' + s.published)); });
                    (link.transmission || []).forEach(function (t) { box.appendChild(el('p', 'pf-sub', t.channel + ': ' + t.status + '. ' + t.note)); });
                    (link.affected || []).forEach(function (a) { box.appendChild(el('p', 'pf-sub', a.name + ': ' + a.note)); });
                    (link.observed || []).forEach(function (o) {
                        box.appendChild(el('p', 'pf-sub', o.series + ': ' + (o.ok ? ('baseline ' + o.baselineDate + ' to ' + o.latestDate + ' ' + signedPct(o.latestMove) + '. ' + o.note) : o.reason)));
                    });
                    box.appendChild(el('p', 'pf-sub', 'Invalidation: ' + link.invalidation));
                    box.appendChild(el('p', 'pf-sub', link.causation));
                }
            }
            return box;
        }

        function recordedCurve() {
            if (!ledger || !Array.isArray(ledger.valuations)) return null;
            var rows = ledger.valuations.filter(function (v) { return v && /^\d{4}-\d{2}-\d{2}$/.test(v.date) && isNum(v.accountValueCad); })
                .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
            if (rows.length < 2) return null;
            return { ok: true, account: true, labels: rows.map(function (v) { return v.date; }), values: rows.map(function (v) { return v.accountValueCad; }), start: rows[0].date };
        }

        function positionSeries(rows) {
            if (rows.length !== 1) return { ok: false, reason: 'Current holdings are not backfilled. An account curve needs recorded valuations in data/private/ledger.json.' };
            var row = rows[0];
            var hist = priceMap(row);
            if (!hist) return { ok: false, reason: 'No price history is saved for this holding.' };
            var start = row.lots.map(function (l) { return l.purchaseDate; }).sort()[0];
            var labels = Object.keys(hist).filter(function (d) { return d >= start && isNum(hist[d]); }).sort();
            var values = [];
            labels.forEach(function (d) {
                var cad = cadAmount(hist[d] * row.quantity, row.currency, d);
                if (cad != null) values.push(cad);
            });
            if (values.length !== labels.length) return { ok: false, reason: 'A CAD rate is missing for one or more dates in this window.' };
            if (labels.length < 2) return { ok: false, reason: 'Not enough prices since the purchase date.' };
            return { ok: true, account: false, labels: labels, values: values, start: start, quantity: row.quantity };
        }

        function accountReturns(series) {
            var P = root.KutunPortfolio;
            var none = { ok: false, reason: 'Not recorded' };
            if (!P || !ledger || !series || !series.account) return { twr: none, mwr: none };
            if (!Array.isArray(ledger.flows)) return { twr: { ok: false, reason: 'Cash flows are not recorded.' }, mwr: { ok: false, reason: 'Cash flows are not recorded.' } };
            var flowsOn = {};
            cadFlows(ledger.flows).forEach(function (f) {
                if ((f.type === 'deposit' || f.type === 'withdrawal') && isNum(f.amountCad)) {
                    flowsOn[f.date] = (flowsOn[f.date] || 0) + (f.type === 'deposit' ? f.amountCad : -f.amountCad);
                }
            });
            var twr = P.timeWeighted(series.labels, series.values, flowsOn);
            var mwrFlows = [];
            cadFlows(ledger.flows).forEach(function (f) {
                if (!isNum(f.amountCad) || !f.date) return;
                if (f.type === 'deposit') mwrFlows.push({ date: f.date, amount: -f.amountCad });
                if (f.type === 'withdrawal') mwrFlows.push({ date: f.date, amount: f.amountCad });
            });
            mwrFlows.push({ date: series.labels[series.labels.length - 1], amount: series.values[series.values.length - 1] });
            return { twr: twr, mwr: P.moneyWeighted(mwrFlows) };
        }

        function performanceView(rows) {
            var box = el('section', 'pf-panel');
            var P = root.KutunPortfolio;
            var series = recordedCurve() || positionSeries(rows);
            var rets = accountReturns(series.ok ? series : null);
            if (!series.ok) {
                box.appendChild(el('p', 'pf-alert', series.reason));
                box.appendChild(el('p', 'pf-sub', 'Account time-weighted and money-weighted returns need dated valuations and cash flows in data/private/ledger.json.'));
                return box;
            }
            var dd = P.drawdown(series.values);
            var vol = P.volatility(series.values);
            var bench = benchmarks['S&P/TSX Composite'];
            var br = bench ? P.benchmarkReturn(bench, series.labels[0], series.labels[series.labels.length - 1]) : { ok: false, reason: 'Benchmark file not loaded.' };
            var costCad = rows.length === 1 ? cadAmount(rows[0].cost, rows[0].currency, rows[0].lots[0] && rows[0].lots[0].purchaseDate) : null;
            var pos = costCad ? series.values[series.values.length - 1] / costCad - 1 : null;
            var grid = el('div', 'pf-summary pf-summary-wide');
            [
                ['Portfolio return', series.account ? 'See account returns' : (pos == null ? 'Not recorded' : signedPct(pos))],
                ['Benchmark return', br.ok ? signedPct(br.value) : br.reason],
                ['Drawdown', dd.ok ? signedPct(dd.maxDrawdown) : dd.reason],
                ['Recovery', dd.ok ? (dd.maxDrawdown === 0 ? 'No drawdown' : dd.recovered ? dd.recoverySteps + ' sessions' : 'Not recovered') : '—'],
                ['Volatility', vol.ok ? signedPct(vol.value) : vol.reason],
                ['Account TWR', rets.twr.ok ? signedPct(rets.twr.value) : rets.twr.reason],
                ['Account MWR', rets.mwr.ok ? signedPct(rets.mwr.value) : rets.mwr.reason]
            ].forEach(function (pair) {
                var card = el('div', 'pf-stat');
                card.appendChild(el('div', 'pf-stat-label', pair[0]));
                card.appendChild(el('div', 'pf-stat-value pf-flat', pair[1]));
                grid.appendChild(card);
            });
            box.appendChild(grid);
            box.appendChild(el('p', 'pf-sub', series.account
                ? 'Recorded account values from data/private/ledger.json.'
                : 'Market value of the current shares since ' + series.start + '. This is not an account equity curve. Cash flows are not recorded.'));
            var wrap = el('div', 'pf-chart'), canvas = el('canvas');
            wrap.appendChild(canvas);
            box.appendChild(wrap);
            if (root.Chart) {
                chart = new root.Chart(canvas, {
                    type: 'line',
                    data: { labels: series.labels, datasets: [{ data: series.values, borderColor: '#6d8fbf', pointRadius: 0, tension: 0.15 }] },
                    options: { animation: false, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8f8f8f', maxTicksLimit: 6 } }, y: { ticks: { color: '#8f8f8f' } } } }
                });
            }
            var details = el('details', 'pf-details');
            details.appendChild(el('summary', '', 'Method'));
            details.appendChild(el('p', '', 'Portfolio return uses the recorded average cost and the latest saved close. The benchmark is the S&P/TSX Composite, from the last close on or before the start date to the last close on or before the end date. Drawdown uses the series on this chart. Volatility needs 20 daily returns. Time-weighted and money-weighted account returns need deposits, withdrawals and dated account values in data/private/ledger.json. Current holdings are not projected backward.'));
            box.appendChild(details);
            return box;
        }

        function riskView(rows) {
            var box = el('section', 'pf-panel');
            var P = root.KutunPortfolio;
            var priced = rows.filter(function (r) { return isNum(r.marketValue); });
            var total = priced.reduce(function (s, r) { return s + r.marketValue; }, 0);
            var largest = priced.slice().sort(function (a, b) { return b.marketValue - a.marketValue; })[0];
            var series = recordedCurve() || positionSeries(rows);
            var dd = series.ok ? P.drawdown(series.values) : { ok: false, reason: series.reason };
            var vol = series.ok ? P.volatility(series.values) : { ok: false, reason: series.reason };
            var sectors = {};
            priced.forEach(function (r) {
                var meta = equities[providerSymbol(r.ticker, r.listing)];
                var sector = meta && meta.metadata && meta.metadata.sector ? meta.metadata.sector : 'Sector not recorded';
                sectors[sector] = (sectors[sector] || 0) + r.marketValue;
            });
            var currencies = {};
            priced.forEach(function (r) { currencies[r.currency] = (currencies[r.currency] || 0) + r.marketValue; });
            function line(label, value) {
                var row = el('div', 'pf-risk-row');
                row.appendChild(el('span', '', label));
                row.appendChild(el('b', '', value));
                box.appendChild(row);
            }
            line('Largest position', largest && total ? largest.name + ' · ' + (largest.marketValue / total * 100).toFixed(1) + '%' : 'No priced holding');
            line('Positions', String(priced.length));
            Object.keys(sectors).forEach(function (s) { line('Sector · ' + s, total ? (sectors[s] / total * 100).toFixed(1) + '%' : '—'); });
            Object.keys(currencies).forEach(function (c) { line('Currency · ' + c, total ? (currencies[c] / total * 100).toFixed(1) + '%' : '—'); });
            var cashCad = ledger && ledger.cash ? cadAmount(ledger.cash.amount, ledger.cash.currency || 'CAD', ledger.cash.asOf) : null;
            line('Cash allocation', cashCad == null || !total ? 'Not recorded' : (cashCad / (cashCad + total) * 100).toFixed(1) + '%');
            line('Drawdown', dd.ok ? signedPct(dd.maxDrawdown) : dd.reason);
            line('Volatility', vol.ok ? signedPct(vol.value) : vol.reason);
            var equityPriced = priced.filter(function (r) { return r.instrumentType !== 'call' && r.instrumentType !== 'put'; });
            if (equityPriced.length < 2) line('Correlation', 'Needs at least two equity holdings with price history.');
            else {
                var ranked = equityPriced.slice().sort(function (a, b) { return b.marketValue - a.marketValue; });
                var left = priceMap(ranked[0]), right = priceMap(ranked[1]);
                var corr = left && right ? P.correlation(P.seriesFromMap(left), P.seriesFromMap(right)) : { ok: false, reason: 'A price history is missing.' };
                line('Correlation · ' + ranked[0].ticker + ' / ' + ranked[1].ticker, corr.ok ? corr.value.toFixed(2) : corr.reason);
            }
            var list = scenarios && scenarios.scenarios || [];
            list.forEach(function (sc) {
                var weights = {};
                priced.forEach(function (r) { weights[r.ticker] = total ? r.marketValue / total : 0; });
                var hit = P.scenarioImpact(weights, sc, scenarios.exposures || {});
                line(sc.label, hit.ok ? signedPct(hit.value) : hit.reason);
            });
            line('Cuba case · Tenaz', 'Exposure not modelled');
            var links = el('p', 'pf-sub');
            var volLink = button('Market volatility', function () { if (typeof root.showFxVolatility === 'function') root.showFxVolatility(); });
            var caseLink = button('Cuba scenario', function () { if (typeof root.showMacroView === 'function') root.showMacroView('scenarios'); });
            links.appendChild(volLink);
            links.appendChild(caseLink);
            box.appendChild(links);
            var details = el('details', 'pf-details');
            details.appendChild(el('summary', '', 'Method'));
            details.appendChild(el('p', '', 'Scenario shocks are hypothetical and live in portfolio/scenarios.json. A stock is not assumed to move one-for-one with oil, gas or the TSX. The saved Tenaz beta is marked not usable, so those exposures are not modelled. The Cuba case has no documented Tenaz sensitivity.'));
            box.appendChild(details);
            return box;
        }

        function watchlist() {
            var card = el('section', 'pf-watch');
            if (!watchFile.rows.length) return null;
            var top = el('div', 'pf-watch-head');
            top.appendChild(el('h2', '', 'Watchlist'));
            card.appendChild(top);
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
                t.appendChild(tr);
            });
            card.appendChild(t);
            return card;
        }

        root.addEventListener('kutun-open-portfolio-risk', function () { view = 'risk'; paint(); });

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
        mergeImport: mergeImport, appendHoldings: appendHoldings, publicExport: publicExport, costBeforeFees: costBeforeFees, optionConsideration: optionConsideration, quoteStatus: quoteStatus,
        ownerDisplayName: ownerDisplayName, ownershipShares: ownershipShares,
        outcomeTone: outcomeTone, signedMoney: signedMoney, signedPct: signedPct, refreshOutcome: refreshOutcome,
        providerSymbol: providerSymbol, savedClose: savedClose, ownerColors: ownerColors, mergeWatch: mergeWatch
    };
});
