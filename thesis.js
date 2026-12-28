// ============================================================
// thesis.js — Stage 3A Domino Thesis Workspace
// Local research notes only. No market facts, targets, or advice.
// Persistence: versioned localStorage plus JSON export/import.
// Personal theses are not part of the source repository.
// ============================================================
(function (root) {
    'use strict';

    var SCHEMA = 1;
    var KIND = 'kutun-theses';
    var STORAGE_KEY = 'kutun.theses.v1';
    var OPEN_KEY = 'kutun.theses.openId';
    var CASE_JOURNAL_KEY = 'kutun.caseJournal.v1';
    var STATUSES = ['draft', 'monitoring', 'invalidated', 'archived'];
    var CLAIM_KINDS = ['sourced', 'assumption'];
    var DECISIONS = ['', 'buy', 'pass', 'watch'];
    var ORDER_LABELS = ['First-order effect', 'Second-order effect', 'Third-order effect'];

    function clone(v) {
        return JSON.parse(JSON.stringify(v));
    }

    function nowIso(clock) {
        var d = typeof clock === 'function' ? clock() : new Date();
        return d.toISOString();
    }

    function createId(rng) {
        if (typeof rng === 'function') return rng();
        if (root.crypto && typeof root.crypto.randomUUID === 'function') return 'thesis-' + root.crypto.randomUUID();
        return 'thesis-' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2);
    }

    function emptyLink() {
        return { effect: '', mechanism: '' };
    }

    function emptyClaim(kind) {
        return { kind: kind || 'sourced', text: '', sourceUrl: '', sourceDate: '', note: '' };
    }

    function blankThesis(iso, id) {
        return {
            id: id,
            createdAt: iso,
            updatedAt: iso,
            title: '',
            status: 'draft',
            development: '',
            geography: '',
            industryExposure: '',
            links: [emptyLink(), emptyLink(), emptyLink()],
            beneficiaries: '',
            adverselyAffected: '',
            timing: '',
            catalysts: '',
            evidence: [emptyClaim('sourced')],
            counterevidence: [emptyClaim('sourced')],
            marketExpectations: '',
            supportConditions: '',
            invalidateConditions: '',
            nextReviewDate: '',
            ticker: '',
            aliases: [],
            drivers: defaultDrivers(),
            revisions: [],
            journal: [],
            holding: null,
            example: false
        };
    }

    var DRIVER_STEPS = [
        ['development', 'Development'],
        ['operating', 'Operating driver'],
        ['financial', 'Financial impact'],
        ['valuation', 'Valuation or market expectations'],
        ['price', 'Price implication']
    ];

    function emptyDriver(step, branch) {
        return {
            id: step + '-' + (branch || 'main'),
            step: step,
            branch: branch || 'main',
            evidence: '',
            observationDate: '',
            assumption: '',
            metric: '',
            direction: '',
            timing: '',
            invalidation: '',
            inputState: 'missing'
        };
    }

    function defaultDrivers() {
        return DRIVER_STEPS.map(function (pair) { return emptyDriver(pair[0], 'main'); });
    }

    function stableJson(value) {
        if (Array.isArray(value)) return value.map(stableJson);
        if (value && typeof value === 'object') {
            var out = {};
            Object.keys(value).sort().forEach(function (key) { out[key] = stableJson(value[key]); });
            return out;
        }
        return value;
    }

    function revisionBody(thesis) {
        var snap = clone(thesis);
        delete snap.revisions;
        delete snap.journal;
        delete snap.updatedAt;
        if (typeof snap.ticker !== 'string') snap.ticker = '';
        if (!Array.isArray(snap.aliases)) snap.aliases = [];
        snap.aliases = snap.aliases.filter(function (a) { return typeof a === 'string' && a.trim(); });
        if (snap.holding == null) snap.holding = null;
        return snap;
    }

    function attachRevision(thesis, iso, summary) {
        var n = clone(thesis);
        if (!Array.isArray(n.revisions)) n.revisions = [];
        var body = revisionBody(n);
        var encoded = JSON.stringify(stableJson(body));
        var last = n.revisions[n.revisions.length - 1];
        if (last && JSON.stringify(stableJson(revisionBody(last.snapshot))) === encoded) return n;
        n.revisions = n.revisions.concat([{
            id: createId().replace(/^thesis-/, 'rev-'),
            savedAt: iso,
            summary: summary || (n.revisions.length ? 'Saved edit' : 'Baseline'),
            snapshot: body
        }]);
        return n;
    }

    function readRevision(thesis, id) {
        var rev = (thesis && thesis.revisions || []).filter(function (row) { return row.id === id; })[0];
        return rev ? clone(rev.snapshot) : null;
    }

    function compareThesis(current, prior) {
        var fields = ['title', 'ticker', 'status', 'development', 'geography', 'industryExposure', 'timing', 'catalysts', 'marketExpectations', 'supportConditions', 'invalidateConditions', 'nextReviewDate'];
        var changes = [];
        fields.forEach(function (key) {
            var a = current && current[key] != null ? String(current[key]) : '';
            var b = prior && prior[key] != null ? String(prior[key]) : '';
            if (a !== b) changes.push({ field: key, before: b, after: a });
        });
        var byId = {};
        (prior && prior.drivers || []).forEach(function (d) { if (d && d.id) byId[d.id] = d; });
        (current && current.drivers || []).forEach(function (d) {
            if (!d || !d.id) return;
            var old = byId[d.id] || {};
            ['evidence', 'observationDate', 'assumption', 'metric', 'direction', 'timing', 'invalidation', 'inputState'].forEach(function (key) {
                var a = d[key] != null ? String(d[key]) : '';
                var b = old[key] != null ? String(old[key]) : '';
                if (a !== b) changes.push({ field: 'driver ' + d.id + ' ' + key, before: b, after: a });
            });
        });
        return changes;
    }

    function mayStartDownload(event, kind) {
        if (!event || event.type !== 'click') return false;
        if (event.isTrusted === false) return false;
        var node = event.currentTarget;
        if (!node || typeof node.getAttribute !== 'function') return false;
        return node.getAttribute('data-explicit-download') === (kind || 'markdown');
    }

    function sampleProducerThesis(iso, id) {
        var t = blankThesis(iso, id);
        t.example = true;
        t.title = 'Sample preview: commodity price and a producer';
        t.ticker = 'SAMPLE';
        t.development = 'A higher commodity price reaches the producer, with an offsetting hedge or cost.';
        t.timing = 'Qualitative illustration, not a forecast.';
        t.invalidateConditions = 'The cash-flow link fails if realized prices do not move with the commodity, or if the hedge fully offsets the move.';
        t.marketExpectations = 'Not a statement that the move is priced in. Market expectations are unknown in this sample.';
        t.drivers = [
            { id: 'development-main', step: 'development', branch: 'main', evidence: 'Illustrative commodity move. Not a market fact.', observationDate: '2026-12-01', assumption: '', metric: 'commodity price', direction: 'up', timing: 'near term', invalidation: 'The quoted commodity does not move.', inputState: 'assumption' },
            { id: 'operating-main', step: 'operating', branch: 'main', evidence: '', observationDate: '', assumption: 'Realized price moves with the commodity.', metric: 'realized price', direction: 'up', timing: 'same quarter', invalidation: 'Contracts fix the realized price.', inputState: 'assumption' },
            { id: 'financial-main', step: 'financial', branch: 'main', evidence: '', observationDate: '', assumption: 'Cash flow rises if realized price rises and volumes hold.', metric: 'cash flow', direction: 'up', timing: 'same quarter', invalidation: 'Volumes or costs offset the price.', inputState: 'assumption' },
            { id: 'valuation-main', step: 'valuation', branch: 'main', evidence: '', observationDate: '', assumption: '', metric: 'valuation multiple', direction: 'unclear', timing: 'unknown', invalidation: 'No multiple is asserted.', inputState: 'missing' },
            { id: 'price-main', step: 'price', branch: 'main', evidence: '', observationDate: '', assumption: 'Direction is not a target and is not a claim the move is priced in.', metric: 'price implication', direction: 'unclear', timing: 'unknown', invalidation: 'No price effect is assigned without evidence.', inputState: 'missing' },
            { id: 'financial-offset', step: 'financial', branch: 'offset', evidence: '', observationDate: '', assumption: 'A hedge or higher cost can offset the commodity move.', metric: 'hedge or cost', direction: 'down', timing: 'same quarter', invalidation: 'The hedge does not cover the volume.', inputState: 'assumption' }
        ];
        return t;
    }

    function emptyJournalEntry(iso, id) {
        return {
            id: id,
            createdAt: iso,
            observationDate: String(iso || '').slice(0, 10),
            changed: '',
            source: '',
            implication: '',
            nextReviewDate: '',
            decision: '',
            outcomeId: '',
            linkId: '',
            caseId: ''
        };
    }

    function emptyHolding() {
        return { label: '', shares: '', tradeDate: '', costBasis: '' };
    }

    function sortJournal(entries) {
        return (entries || []).slice().sort(function (a, b) {
            var byDate = String(a.observationDate || '').localeCompare(String(b.observationDate || ''));
            if (byDate) return byDate;
            return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
        });
    }

    function latestJournalEntry(entries) {
        var sorted = sortJournal(entries);
        return sorted.length ? sorted[sorted.length - 1] : null;
    }

    function hypotheticalExample(iso, id) {
        var t = blankThesis(iso, id);
        t.example = true;
        t.title = '[Hypothetical example] Not real research';
        t.status = 'draft';
        t.development = 'Hypothetical policy sketch only. This is not a sourced claim and not a recommendation.';
        t.geography = 'Hypothetical region';
        t.industryExposure = 'Hypothetical industry';
        t.links = [
            { effect: 'Hypothetical first-order effect', mechanism: 'Placeholder mechanism — replace with your own reasoning.' },
            { effect: 'Hypothetical second-order effect', mechanism: 'Placeholder mechanism — replace with your own reasoning.' },
            { effect: 'Hypothetical third-order effect', mechanism: 'Placeholder mechanism — replace with your own reasoning.' }
        ];
        t.beneficiaries = 'Hypothetical beneficiaries (assumption)';
        t.adverselyAffected = 'Hypothetical adversely affected industries (assumption)';
        t.timing = 'One week to one year (placeholder)';
        t.catalysts = 'Placeholder catalyst';
        t.evidence = [emptyClaim('assumption')];
        t.evidence[0].text = 'Assumption: this row is not evidence. Enter a source before treating any claim as sourced.';
        t.evidence[0].note = 'Clearly labelled hypothetical example.';
        t.counterevidence = [emptyClaim('assumption')];
        t.counterevidence[0].text = 'Assumption: counterpoints belong here and must be sourced separately.';
        t.marketExpectations = 'What you think may already be reflected — your assumption, not a market fact.';
        t.supportConditions = 'Observable condition that would support this sketch.';
        t.invalidateConditions = 'Observable condition that would invalidate this sketch.';
        t.nextReviewDate = '';
        return t;
    }

    function isIsoDate(s) {
        return typeof s === 'string' && (/^\d{4}-\d{2}-\d{2}$/.test(s) || /^\d{4}-\d{2}-\d{2}T/.test(s));
    }

    function isSafeHttpUrl(raw) {
        if (raw == null || raw === '') return true;
        if (typeof raw !== 'string') return false;
        var text = raw.trim();
        if (!text) return true;
        var u;
        try { u = new URL(text); } catch (e) { return false; }
        return u.protocol === 'http:' || u.protocol === 'https:';
    }

    function usableHref(raw) {
        if (typeof raw !== 'string') return null;
        var text = raw.trim();
        if (!text || !isSafeHttpUrl(text)) return null;
        return text;
    }

    function fillText(el, value) {
        el.textContent = value == null ? '' : String(value);
    }

    function fillLink(el, url, label) {
        fillText(el, label == null ? '' : String(label));
        var href = usableHref(url);
        if (href) {
            el.setAttribute('href', href);
            el.setAttribute('rel', 'noopener noreferrer');
            el.setAttribute('target', '_blank');
        } else if (typeof el.removeAttribute === 'function') {
            el.removeAttribute('href');
        }
        return href;
    }

    function asString(v, errors, path) {
        if (typeof v !== 'string') {
            errors.push(path + ' must be a string');
            return '';
        }
        return v;
    }

    function validateClaim(c, path, errors) {
        if (!c || typeof c !== 'object' || Array.isArray(c)) {
            errors.push(path + ' must be an object');
            return;
        }
        if (CLAIM_KINDS.indexOf(c.kind) < 0) errors.push(path + '.kind must be sourced or assumption');
        asString(c.text, errors, path + '.text');
        asString(c.sourceUrl, errors, path + '.sourceUrl');
        asString(c.sourceDate, errors, path + '.sourceDate');
        asString(c.note, errors, path + '.note');
        if (c.kind === 'assumption' && c.sourceUrl) errors.push(path + ' is an assumption and cannot carry a source URL');
        if (c.kind === 'sourced' && c.sourceUrl && !isSafeHttpUrl(c.sourceUrl)) errors.push(path + '.sourceUrl is not an http(s) URL');
        if (c.sourceDate && !isIsoDate(c.sourceDate)) errors.push(path + '.sourceDate must be empty or YYYY-MM-DD');
    }

    function validateJournalEntry(entry, path, errors) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            errors.push(path + ' must be an object');
            return;
        }
        if (typeof entry.id !== 'string' || !entry.id.trim()) errors.push(path + '.id is required');
        if (!isIsoDate(entry.createdAt)) errors.push(path + '.createdAt must be an ISO timestamp');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.observationDate || '')) errors.push(path + '.observationDate must be YYYY-MM-DD');
        ['changed', 'source', 'implication', 'outcomeId', 'linkId', 'caseId'].forEach(function (k) {
            asString(entry[k] == null ? '' : entry[k], errors, path + '.' + k);
        });
        if (entry.nextReviewDate && !/^\d{4}-\d{2}-\d{2}$/.test(entry.nextReviewDate)) errors.push(path + '.nextReviewDate must be empty or YYYY-MM-DD');
        if (typeof entry.nextReviewDate !== 'string') errors.push(path + '.nextReviewDate must be a string');
        if (DECISIONS.indexOf(entry.decision) < 0) errors.push(path + '.decision must be empty, buy, pass, or watch');
        if (entry.quote != null) validateQuote(entry.quote, path + '.quote', errors);
    }

    function validateQuote(quote, path, errors) {
        if (!quote || typeof quote !== 'object' || Array.isArray(quote)) {
            errors.push(path + ' must be an object');
            return;
        }
        if (typeof quote.price !== 'number' || !isFinite(quote.price)) errors.push(path + '.price must be a number');
        ['currency', 'observedTime', 'exchange', 'instrument', 'listingTicker', 'providerSymbol', 'source', 'sourceUrl', 'timing', 'retrievedAt', 'adjustmentLabel', 'origin', 'timeZone'].forEach(function (key) {
            if (quote[key] != null) asString(quote[key], errors, path + '.' + key);
        });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(quote.observedDate || '')) errors.push(path + '.observedDate must be YYYY-MM-DD');
        if (quote.observedTime && !/^\d{2}:\d{2}:\d{2}$/.test(quote.observedTime)) errors.push(path + '.observedTime must be empty or HH:MM:SS');
        if (quote.sourceUrl && !isSafeHttpUrl(quote.sourceUrl)) errors.push(path + '.sourceUrl is not an http(s) URL');
        if (quote.retrievedAt && !isIsoDate(quote.retrievedAt)) errors.push(path + '.retrievedAt must be an ISO timestamp');
        if (quote.adjusted != null && typeof quote.adjusted !== 'boolean') errors.push(path + '.adjusted must be true, false, or empty');
    }

    function previousWeekday(ymd) {
        var parts = String(ymd || '').split('-').map(Number);
        if (parts.length !== 3 || parts.some(function (n) { return !isFinite(n); })) return '';
        var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
        do { dt.setUTCDate(dt.getUTCDate() - 1); } while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6);
        return dt.toISOString().slice(0, 10);
    }

    function quoteFreshness(observed, today) {
        if (!observed || !today) return 'unavailable';
        if (observed === today || observed === previousWeekday(today)) return 'available';
        if (observed < today) return 'stale';
        return 'available';
    }

    function quoteLine(quote) {
        var when = quote.observedDate + (quote.observedTime ? (' ' + quote.observedTime) : ' (trading date, no clock time)');
        var currency = quote.currency ? quote.currency : 'currency not in the provider response';
        var adjustment = quote.adjustmentLabel || (quote.adjusted === false ? 'unadjusted close' : 'adjustment not verified');
        return (quote.instrument || quote.listingTicker || 'Instrument') + ' · ' + (quote.exchange || 'exchange not recorded') + ' · ' + quote.price + ' ' + currency + ' · observed ' + when + ' · ' + (quote.timing || 'timing not recorded') + ' · ' + adjustment + ' · ' + (quote.source || 'source not recorded') + (quote.retrievedAt ? (' · retrieved ' + quote.retrievedAt) : '');
    }

    function validateHolding(holding, errors) {
        if (!holding || typeof holding !== 'object' || Array.isArray(holding)) {
            errors.push('holding must be an object or null');
            return;
        }
        ['label', 'shares', 'costBasis'].forEach(function (k) { asString(holding[k], errors, 'holding.' + k); });
        asString(holding.tradeDate, errors, 'holding.tradeDate');
        if (holding.tradeDate && !/^\d{4}-\d{2}-\d{2}$/.test(holding.tradeDate)) errors.push('holding.tradeDate must be empty or YYYY-MM-DD');
    }

    function normalizeThesis(t) {
        var n = clone(t);
        if (!Array.isArray(n.journal)) n.journal = [];
        n.journal = sortJournal(n.journal);
        if (n.holding == null) n.holding = null;
        if (typeof n.ticker !== 'string') n.ticker = '';
        if (!Array.isArray(n.aliases)) n.aliases = [];
        n.aliases = n.aliases.filter(function (a) { return typeof a === 'string' && a.trim(); });
        if (!Array.isArray(n.drivers) || !n.drivers.length) n.drivers = defaultDrivers();
        if (!Array.isArray(n.revisions)) n.revisions = [];
        return n;
    }

    function validateDriver(d, path, errors) {
        if (!d || typeof d !== 'object' || Array.isArray(d)) {
            errors.push(path + ' must be an object');
            return;
        }
        if (typeof d.id !== 'string' || !d.id.trim()) errors.push(path + '.id is required');
        if (['development', 'operating', 'financial', 'valuation', 'price'].indexOf(d.step) < 0) errors.push(path + '.step is not a pricing step');
        if (['main', 'offset'].indexOf(d.branch) < 0) errors.push(path + '.branch must be main or offset');
        ['evidence', 'assumption', 'metric', 'timing', 'invalidation'].forEach(function (k) {
            asString(d[k] == null ? '' : d[k], errors, path + '.' + k);
        });
        if (d.observationDate && !/^\d{4}-\d{2}-\d{2}$/.test(d.observationDate)) errors.push(path + '.observationDate must be empty or YYYY-MM-DD');
        if (typeof d.observationDate !== 'string') errors.push(path + '.observationDate must be a string');
        if (['', 'up', 'down', 'unclear'].indexOf(d.direction) < 0) errors.push(path + '.direction is invalid');
        if (['observation', 'assumption', 'missing'].indexOf(d.inputState) < 0) errors.push(path + '.inputState is invalid');
    }

    function validateRevision(rev, path, errors) {
        if (!rev || typeof rev !== 'object' || Array.isArray(rev)) {
            errors.push(path + ' must be an object');
            return;
        }
        if (typeof rev.id !== 'string' || !rev.id.trim()) errors.push(path + '.id is required');
        if (!isIsoDate(rev.savedAt)) errors.push(path + '.savedAt must be an ISO timestamp');
        asString(rev.summary == null ? '' : rev.summary, errors, path + '.summary');
        if (!rev.snapshot || typeof rev.snapshot !== 'object') errors.push(path + '.snapshot is required');
        else {
            var snap = clone(rev.snapshot);
            delete snap.revisions;
            if (!snap.updatedAt) snap.updatedAt = rev.savedAt;
            if (!Array.isArray(snap.journal)) snap.journal = [];
            var check = validateThesis(snap);
            check.errors.forEach(function (e) { errors.push(path + '.snapshot ' + e); });
        }
    }

    function validateThesis(t) {
        var errors = [];
        if (!t || typeof t !== 'object' || Array.isArray(t)) return { ok: false, errors: ['thesis must be an object'] };
        if (typeof t.id !== 'string' || !t.id.trim()) errors.push('id is required');
        if (!isIsoDate(t.createdAt)) errors.push('createdAt must be an ISO timestamp');
        if (!isIsoDate(t.updatedAt)) errors.push('updatedAt must be an ISO timestamp');
        asString(t.title, errors, 'title');
        if (STATUSES.indexOf(t.status) < 0) errors.push('status must be draft, monitoring, invalidated, or archived');
        ['development', 'geography', 'industryExposure', 'beneficiaries', 'adverselyAffected', 'timing', 'catalysts', 'marketExpectations', 'supportConditions', 'invalidateConditions'].forEach(function (k) {
            asString(t[k], errors, k);
        });
        if (t.nextReviewDate && !isIsoDate(t.nextReviewDate)) errors.push('nextReviewDate must be empty or YYYY-MM-DD');
        if (typeof t.nextReviewDate !== 'string') errors.push('nextReviewDate must be a string');
        if (!Array.isArray(t.links)) errors.push('links must be an array');
        else t.links.forEach(function (link, i) {
            if (!link || typeof link !== 'object') errors.push('links[' + i + '] must be an object');
            else {
                asString(link.effect, errors, 'links[' + i + '].effect');
                asString(link.mechanism, errors, 'links[' + i + '].mechanism');
            }
        });
        ['evidence', 'counterevidence'].forEach(function (key) {
            if (!Array.isArray(t[key])) errors.push(key + ' must be an array');
            else t[key].forEach(function (c, i) { validateClaim(c, key + '[' + i + ']', errors); });
        });
        if (typeof t.example !== 'boolean') errors.push('example must be boolean');
        if (t.journal != null) {
            if (!Array.isArray(t.journal)) errors.push('journal must be an array');
            else t.journal.forEach(function (entry, i) { validateJournalEntry(entry, 'journal[' + i + ']', errors); });
        }
        if (t.holding != null) validateHolding(t.holding, errors);
        if (t.ticker != null) asString(t.ticker, errors, 'ticker');
        if (t.aliases != null) {
            if (!Array.isArray(t.aliases)) errors.push('aliases must be an array');
            else t.aliases.forEach(function (a, i) { asString(a, errors, 'aliases[' + i + ']'); });
        }
        if (t.drivers != null) {
            if (!Array.isArray(t.drivers)) errors.push('drivers must be an array');
            else t.drivers.forEach(function (d, i) { validateDriver(d, 'drivers[' + i + ']', errors); });
        }
        if (t.revisions != null) {
            if (!Array.isArray(t.revisions)) errors.push('revisions must be an array');
            else t.revisions.forEach(function (rev, i) { validateRevision(rev, 'revisions[' + i + ']', errors); });
        }
        return { ok: errors.length === 0, errors: errors };
    }

    function validateDocument(doc) {
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, errors: ['document must be an object'] };
        if (doc.schema !== SCHEMA) return { ok: false, errors: ['unsupported schema (expected ' + SCHEMA + ')'] };
        if (doc.kind != null && doc.kind !== KIND) return { ok: false, errors: ['unexpected document kind'] };
        if (!Array.isArray(doc.theses)) return { ok: false, errors: ['theses must be an array'] };
        var errors = [];
        var seen = {};
        doc.theses.forEach(function (t, i) {
            var v = validateThesis(t);
            v.errors.forEach(function (e) { errors.push('theses[' + i + ']: ' + e); });
            if (t && typeof t.id === 'string') {
                if (seen[t.id]) errors.push('duplicate id in file: ' + t.id);
                seen[t.id] = true;
            }
        });
        return { ok: errors.length === 0, errors: errors, theses: errors.length ? null : doc.theses.map(normalizeThesis) };
    }

    function parseDocument(text) {
        var doc;
        try { doc = JSON.parse(text); } catch (e) { return { ok: false, errors: ['JSON parse error'] }; }
        return validateDocument(doc);
    }

    function exportDocument(theses, iso) {
        var check = validateDocument({ schema: SCHEMA, kind: KIND, theses: theses });
        if (!check.ok) return { ok: false, errors: check.errors };
        return {
            ok: true,
            filename: 'kutun-theses-v1.json',
            text: JSON.stringify({ schema: SCHEMA, kind: KIND, exportedAt: iso, theses: check.theses }, null, 2)
        };
    }

    function decisionLabel(value) {
        if (value === 'buy') return 'Buy';
        if (value === 'pass') return 'Pass';
        if (value === 'watch') return 'Watch';
        return 'Unset';
    }

    function thesisMarkdown(thesis, options) {
        var t = normalizeThesis(thesis);
        var includePrivate = !!(options && options.includePrivate);
        var lines = [];
        lines.push('# ' + (t.title || '(untitled)'));
        lines.push('');
        lines.push('Status: ' + t.status);
        lines.push('Ticker: ' + (t.ticker || 'Not recorded'));
        lines.push('Horizon: ' + (t.timing || 'Not recorded'));
        lines.push('Next review: ' + (t.nextReviewDate || 'Not recorded'));
        lines.push('');
        lines.push('## Situation');
        lines.push(t.development || 'Not recorded');
        lines.push('Geography: ' + (t.geography || 'Not recorded'));
        lines.push('Industry: ' + (t.industryExposure || 'Not recorded'));
        lines.push('');
        lines.push('## Causal chain');
        t.links.forEach(function (link, i) {
            lines.push((i + 1) + '. ' + (link.effect || 'Not recorded') + ' — ' + (link.mechanism || 'Not recorded'));
        });
        lines.push('');
        lines.push('## Evidence');
        t.evidence.forEach(function (c) {
            lines.push('- [' + c.kind + '] ' + c.text + (c.sourceUrl ? ' ' + c.sourceUrl : '') + (c.sourceDate ? ' (' + c.sourceDate + ')' : ''));
        });
        lines.push('Counterevidence:');
        t.counterevidence.forEach(function (c) {
            lines.push('- [' + c.kind + '] ' + c.text + (c.sourceUrl ? ' ' + c.sourceUrl : ''));
        });
        lines.push('');
        lines.push('Invalidation: ' + (t.invalidateConditions || 'Not recorded'));
        lines.push('Support: ' + (t.supportConditions || 'Not recorded'));
        lines.push('Market expectations note: ' + (t.marketExpectations || 'Not recorded'));
        lines.push('');
        lines.push('## Pricing drivers');
        (t.drivers || []).forEach(function (d) {
            lines.push('- ' + d.step + ' (' + d.branch + ', ' + d.inputState + '): ' + (d.metric || 'metric unset') + ', direction ' + (d.direction || 'unset') + '.');
            if (d.evidence) lines.push('  Evidence: ' + d.evidence + (d.observationDate ? ' (' + d.observationDate + ')' : ''));
            if (d.assumption) lines.push('  Assumption: ' + d.assumption);
            if (d.invalidation) lines.push('  Invalidation: ' + d.invalidation);
        });
        lines.push('Saved revisions: ' + (t.revisions || []).length + '. Revision text is omitted from this packet.');
        lines.push('');
        if (includePrivate) {
            lines.push('## Private notes included by the user');
            sortJournal(t.journal).forEach(function (entry) {
                lines.push('- ' + entry.observationDate + ' [' + decisionLabel(entry.decision) + '] ' + entry.changed + ' Source: ' + (entry.source || 'Not recorded') + ' Implication: ' + (entry.implication || 'Not recorded') + (entry.quote ? (' Quote: ' + entry.quote.price + ' ' + (entry.quote.currency || 'currency not recorded') + ' observed ' + entry.quote.observedDate + (entry.quote.observedTime ? ' ' + entry.quote.observedTime : '') + ' ' + (entry.quote.timing || '') + ' ' + (entry.quote.source || '')) : ''));
            });
            if (!t.journal.length) lines.push('No journal entries.');
            if (t.holding) lines.push('Holding: ' + (t.holding.label || 'Unnamed') + ', shares ' + (t.holding.shares || 'unset') + ', trade date ' + (t.holding.tradeDate || 'unset') + ', cost basis ' + (t.holding.costBasis || 'unset') + '.');
            else lines.push('Holding: not recorded.');
        } else {
            lines.push('Private notes, decisions, and holdings are omitted.');
        }
        lines.push('');
        return lines.join('\n');
    }

    function readCaseJournal(storage) {
        var raw;
        try { raw = storage.getItem(CASE_JOURNAL_KEY); } catch (e) { return { ok: false, error: 'case journal read failed', entries: [] }; }
        if (raw == null || raw === '') return { ok: true, entries: [] };
        var doc;
        try { doc = JSON.parse(raw); } catch (e2) { return { ok: false, error: 'case journal is unreadable', entries: [] }; }
        if (!doc || doc.kind !== 'kutun-case-journal' || !Array.isArray(doc.entries)) return { ok: false, error: 'case journal is invalid', entries: [] };
        var errors = [];
        doc.entries.forEach(function (entry, i) { validateJournalEntry(entry, 'entries[' + i + ']', errors); });
        if (errors.length) return { ok: false, error: errors[0], entries: [] };
        return { ok: true, entries: sortJournal(doc.entries.map(clone)) };
    }

    function saveCaseJournal(storage, entries) {
        var prior = readCaseJournal(storage);
        if (!prior.ok && prior.error !== 'case journal is unreadable' && prior.error !== 'case journal is invalid') {
            return { ok: false, error: prior.error + '; not overwritten', entries: prior.entries };
        }
        if (!prior.ok) return { ok: false, error: prior.error + '; not overwritten', entries: [] };
        var errors = [];
        (entries || []).forEach(function (entry, i) { validateJournalEntry(entry, 'entries[' + i + ']', errors); });
        if (errors.length) return { ok: false, error: errors.join('; '), entries: prior.entries };
        var payload = JSON.stringify({ schema: 1, kind: 'kutun-case-journal', entries: sortJournal(entries).map(clone) });
        try { storage.setItem(CASE_JOURNAL_KEY, payload); } catch (e) {
            return { ok: false, error: (e && e.message) || 'case journal write failed', entries: prior.entries };
        }
        return { ok: true, entries: sortJournal(entries) };
    }

    function appendCaseJournal(storage, entry) {
        var prior = readCaseJournal(storage);
        if (!prior.ok) return prior;
        return saveCaseJournal(storage, prior.entries.concat([entry]));
    }

    function readCaseJournalBrowser() {
        try { return readCaseJournal(root.localStorage); } catch (e) { return { ok: false, error: 'case journal unavailable', entries: [] }; }
    }

    function appendCaseJournalBrowser(entry) {
        try { return appendCaseJournal(root.localStorage, entry); } catch (e) { return { ok: false, error: 'case journal unavailable', entries: [] }; }
    }

    function previewImport(existing, text) {
        var parsed = parseDocument(text);
        if (!parsed.ok) return { ok: false, errors: parsed.errors, theses: null };
        var have = {};
        (existing || []).forEach(function (t) { have[t.id] = t.title; });
        var duplicates = [];
        var added = [];
        parsed.theses.forEach(function (t) {
            if (Object.prototype.hasOwnProperty.call(have, t.id)) duplicates.push({ id: t.id, existingTitle: have[t.id], incomingTitle: t.title });
            else added.push({ id: t.id, title: t.title });
        });
        return { ok: true, errors: [], theses: parsed.theses, added: added, duplicates: duplicates };
    }

    function applyImport(existing, text, mode) {
        var preview = previewImport(existing, text);
        if (!preview.ok) return { ok: false, error: preview.errors.join('; '), theses: clone(existing || []) };
        if (preview.duplicates.length && mode !== 'skip' && mode !== 'replace') {
            return { ok: false, error: 'duplicate ids require an explicit skip or replace choice', theses: clone(existing || []), preview: preview };
        }
        var next = (existing || []).map(clone);
        var replaced = 0;
        var skipped = 0;
        var added = 0;
        preview.theses.forEach(function (inc) {
            var idx = next.findIndex(function (t) { return t.id === inc.id; });
            if (idx >= 0) {
                if (mode === 'replace') { next[idx] = clone(inc); replaced++; }
                else skipped++;
            } else {
                next.push(clone(inc));
                added++;
            }
        });
        return { ok: true, theses: next, added: added, replaced: replaced, skipped: skipped };
    }

    function envelope(theses) {
        return JSON.stringify({ schema: SCHEMA, kind: KIND, theses: theses });
    }

    function readStored(storage) {
        var raw;
        try { raw = storage.getItem(STORAGE_KEY); } catch (e) { return { ok: false, error: 'storage read failed', raw: null }; }
        if (raw == null || raw === '') return { ok: true, empty: true, theses: [] };
        var doc;
        try { doc = JSON.parse(raw); } catch (e) { return { ok: false, error: 'stored collection is unreadable', raw: raw }; }
        var v = validateDocument(doc);
        if (!v.ok) return { ok: false, error: 'stored collection is invalid: ' + v.errors[0], raw: raw };
        return { ok: true, empty: false, theses: v.theses, raw: raw };
    }

    function saveCollection(storage, theses, opts) {
        var prior = readStored(storage);
        if (!prior.ok && !(opts && opts.replaceUnreadable)) {
            return { ok: false, error: prior.error + '; not overwritten', theses: theses };
        }
        var check = validateDocument({ schema: SCHEMA, kind: KIND, theses: theses });
        if (!check.ok) return { ok: false, error: check.errors.join('; '), theses: theses };
        var payload = envelope(check.theses);
        try { storage.setItem(STORAGE_KEY, payload); } catch (e) {
            return { ok: false, error: (e && e.message) || 'storage write failed', theses: theses };
        }
        var back;
        try { back = storage.getItem(STORAGE_KEY); } catch (e2) {
            return { ok: false, error: 'storage readback failed', theses: theses };
        }
        if (back !== payload) return { ok: false, error: 'storage readback mismatch', theses: theses };
        return { ok: true, theses: check.theses };
    }

    function upsert(list, thesis) {
        var next = list.map(clone);
        var idx = next.findIndex(function (t) { return t.id === thesis.id; });
        if (idx >= 0) next[idx] = clone(thesis);
        else next.push(clone(thesis));
        return next;
    }

    var privateSaveHook = null;

    function commitSave(saved, openThesis, storage, iso, summary) {
        var nextOpen = clone(openThesis);
        nextOpen.updatedAt = iso;
        nextOpen = attachRevision(nextOpen, iso, summary);
        var nextSaved = upsert(saved, nextOpen);
        var written = saveCollection(storage, nextSaved);
        if (!written.ok) return { ok: false, error: written.error, saved: saved, open: openThesis };
        if (privateSaveHook) privateSaveHook(written.theses, iso);
        return { ok: true, saved: written.theses, open: nextOpen };
    }

    var THESIS_FILE = 'data/private/thesis.json';
    var THESIS_FILE_SCHEMA = 'kutun_thesis_v1';

    function validatePrivateThesis(doc) {
        if (!doc || doc.schema !== THESIS_FILE_SCHEMA || !Array.isArray(doc.theses)) return { ok: false, errors: ['missing or unknown schema'] };
        var seen = {};
        var errors = [];
        doc.theses.forEach(function (row, i) {
            if (!row || typeof row.id !== 'string' || !row.id.trim()) errors.push('theses[' + i + '] id is required');
            else if (seen[row.id]) errors.push('duplicate thesis id ' + row.id);
            else seen[row.id] = true;
        });
        return { ok: !errors.length, errors: errors, theses: doc.theses };
    }

    function migrationPreview(fileDoc, browserTheses) {
        var fileOk = validatePrivateThesis(fileDoc || { schema: THESIS_FILE_SCHEMA, theses: [] });
        var existing = fileOk.ok ? fileOk.theses : [];
        if (existing.length) return { import: false, reason: 'The private file already has theses. Browser copies are not written over them.' };
        var personal = (browserTheses || []).filter(function (t) { return t && !t.example && !t.readOnly; });
        if (!personal.length) return { import: false, reason: 'No browser thesis is waiting to import.' };
        return { import: true, ids: personal.map(function (t) { return t.id; }), count: personal.length, reason: 'Import copies these browser theses into the private file once. It does not invent a 14 Dec journal entry.' };
    }

    function orderLabel(i) {
        return ORDER_LABELS[i] || ('Further effect ' + (i + 1));
    }

    function el(doc, tag, className, text) {
        var node = doc.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }

    function field(doc, labelText, node) {
        var wrap = el(doc, 'label', 'thesis-label', labelText);
        var box = doc.createElement('div');
        box.appendChild(wrap);
        box.appendChild(node);
        return box;
    }

    function input(doc, value) {
        var node = doc.createElement('input');
        node.type = 'text';
        node.className = 'thesis-field';
        node.value = value || '';
        return node;
    }

    function area(doc, value) {
        var node = doc.createElement('textarea');
        node.className = 'thesis-field';
        node.value = value || '';
        return node;
    }

    function reviewDateOf(record) {
        var latest = latestJournalEntry(record.journal || []);
        if (latest && latest.nextReviewDate) return latest.nextReviewDate;
        return record.nextReviewDate || '';
    }

    function latestDecision(entries) {
        var sorted = sortJournal(entries || []);
        for (var i = sorted.length - 1; i >= 0; i--) {
            if (sorted[i].decision) return sorted[i].decision;
        }
        return '';
    }

    function reviewBucket(date, today) {
        if (!date) return 'unscheduled';
        if (date < today) return 'overdue';
        if (date === today) return 'today';
        return 'upcoming';
    }

    function buildReviewDesk(input) {
        var today = input.today;
        var zone = input.timeZone || 'America/Toronto';
        var news = input.news || [];
        var rows = [];
        function add(record, kind) {
            var latest = latestJournalEntry(record.journal || []);
            var date = reviewDateOf(record);
            var keys = [];
            if (record.ticker) keys.push(record.ticker);
            (record.aliases || []).forEach(function (a) { if (a) keys.push(a); });
            (record.keys || []).forEach(function (a) { if (a) keys.push(a); });
            var related = root.KutunMaterial && root.KutunMaterial.relatedEvidence
                ? root.KutunMaterial.relatedEvidence(news, { keys: keys, baseline: latest ? latest.observationDate : '', timeZone: zone })
                : { newCount: null, baselineMissing: !(latest && latest.observationDate), matched: [] };
            rows.push({
                id: record.id,
                kind: kind,
                title: record.title || '(untitled)',
                reviewDate: date,
                bucket: reviewBucket(date, today),
                journalSummary: latest && latest.changed ? latest.changed : '',
                decision: latestDecision(record.journal),
                newCount: related.newCount,
                baselineMissing: !!related.baselineMissing,
                outcomeId: latest && latest.outcomeId ? latest.outcomeId : '',
                linkId: latest && latest.linkId ? latest.linkId : ''
            });
        }
        (input.theses || []).forEach(function (t) { add(t, 'thesis'); });
        (input.cases || []).forEach(function (c) { add(c, 'case'); });
        var order = { overdue: 0, today: 1, upcoming: 2, unscheduled: 3 };
        rows.sort(function (a, b) {
            if (order[a.bucket] !== order[b.bucket]) return order[a.bucket] - order[b.bucket];
            return String(a.reviewDate || '9999').localeCompare(String(b.reviewDate || '9999'));
        });
        return rows;
    }

    function mount(doc) {
        var listEl = doc.getElementById('thesis-list');
        var editorEl = doc.getElementById('thesis-editor');
        var noteEl = doc.getElementById('thesis-storage-note');
        var previewEl = doc.getElementById('thesis-import-preview');
        if (!listEl || !editorEl) return;
        var storage = root.localStorage;
        var session = root.sessionStorage;
        var state = { saved: [], open: null, dirty: false, editing: false, blocked: false, message: '', previewText: null, includePrivate: false, detail: 'overview', driverId: '', viewRevisionId: '', viewReviewId: '', lastReviewAt: '', query: '', newsRange: '7d', newsCategory: '', materialOnly: false, newsTickerOnly: true, quoteExchange: 'TSX', quoteEntry: null, currentQuote: null, filters: { status: '', sector: '', review: '', sort: 'review' } };

        if (noteEl) {
            noteEl.textContent = 'Personal theses are read from data/private/thesis.json when that file exists. The browser copy is only a migration source. GitHub does not carry the private file. OneDrive or a manual copy is what moves it. This workspace does not supply geopolitical facts, price targets, or investment advice.';
        }
        privateSaveHook = function (theses, iso) {
            if (!root.fetch) return;
            root.fetch('/save-private-thesis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schema: THESIS_FILE_SCHEMA, updated: iso, theses: theses }) }).catch(function () {});
        };

        function setMessage(text, kind) {
            state.message = text || '';
            var line = doc.getElementById('thesis-save-status');
            if (!line) return;
            line.className = kind === 'bad' ? 'thesis-bad' : (kind === 'ok' ? 'thesis-ok' : 'thesis-warn');
            line.textContent = state.message;
        }

        function guardDirty() {
            if (!state.dirty) return true;
            setMessage('Unsaved changes. Save or discard before leaving this thesis.', 'warn');
            return false;
        }

        function deskButton(row) {
            var b = el(doc, 'button', 'review-row');
            b.type = 'button';
            var evidence = row.baselineMissing ? 'No review baseline' : (row.newCount == null ? 'News count unavailable' : (row.newCount + ' new'));
            b.appendChild(el(doc, 'span', '', row.title));
            b.appendChild(el(doc, 'span', '', row.reviewDate || 'Unscheduled'));
            b.appendChild(el(doc, 'span', '', row.journalSummary || 'No journal summary'));
            b.appendChild(el(doc, 'span', '', row.decision ? decisionLabel(row.decision) : 'No decision'));
            b.appendChild(el(doc, 'span', '', evidence));
            b.addEventListener('click', function () {
                if (row.kind === 'case') {
                    if (!guardDirty()) return;
                    Promise.resolve(root.showMacroView && root.showMacroView('geo')).then(function () {
                        root.dispatchEvent(new CustomEvent('kutun-open-case', { detail: { caseId: row.id, outcomeId: row.outcomeId, linkId: row.linkId } }));
                    });
                    return;
                }
                if (state.open && state.open.id === row.id) return;
                if (!guardDirty()) return;
                var found = state.saved.find(function (s) { return s.id === row.id; });
                if (!found) return;
                state.open = clone(found);
                state.quoteExchange = (found.ticker || '').trim().toUpperCase() === 'IBM' ? 'US' : 'TSX';
                state.currentQuote = null;
                state.quoteEntry = null;
                state.dirty = false;
                state.editing = false;
                state.viewRevisionId = '';
                state.detail = 'overview';
                try { if (session) session.setItem(OPEN_KEY, found.id); } catch (e) { /* reopen hint only */ }
                renderList();
                renderEditor();
                loadQuoteCache(function () { renderEditor(); });
            });
            return b;
        }

        function renderDesk() {
            var host = doc.getElementById('review-desk');
            if (!host) return;
            while (host.firstChild) host.removeChild(host.firstChild);
            var zone = 'America/Toronto';
            var today = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
            var journal = readCaseJournalBrowser();
            var caseRow = null;
            if (state.caseMeta) {
                caseRow = {
                    id: state.caseMeta.id,
                    title: state.caseMeta.title,
                    keys: state.caseMeta.keys,
                    journal: (journal.ok ? journal.entries : []).filter(function (entry) { return entry.caseId === state.caseMeta.id; })
                };
            }
            var rows = buildReviewDesk({
                today: today,
                timeZone: zone,
                news: state.newsDoc && state.newsDoc.items || [],
                theses: state.saved,
                cases: caseRow ? [caseRow] : []
            });
            state.deskRows = rows;
            var counts = { overdue: 0, today: 0, upcoming: 0, unscheduled: 0 };
            rows.forEach(function (r) { if (counts[r.bucket] != null) counts[r.bucket] += 1; });
            var strip = el(doc, 'div', 'rs-strip');
            strip.appendChild(el(doc, 'span', 'rs-strip-label', 'Review'));
            [['overdue', 'Overdue'], ['today', 'Due today'], ['upcoming', 'Upcoming'], ['unscheduled', 'Unscheduled']].forEach(function (b) {
                strip.appendChild(el(doc, 'span', 'rs-chip' + (b[0] === 'overdue' && counts.overdue ? ' bad' : ''), b[1] + ' ' + counts[b[0]]));
            });
            var refresh = el(doc, 'button', 'thesis-btn', 'Refresh news');
            refresh.type = 'button';
            refresh.addEventListener('click', requestNewsRefresh);
            strip.appendChild(refresh);
            if (root.KutunWorkspace) {
                var recent = root.KutunWorkspace.recentChanges(state.saved, 3);
                if (recent.length) {
                    var rc = el(doc, 'span', 'rs-recent');
                    rc.appendChild(el(doc, 'span', 'rs-strip-label', 'Recent'));
                    recent.forEach(function (r) { rc.appendChild(el(doc, 'span', 'rs-recent-item', String(r.at || '').slice(0, 10) + ' ' + r.title + (r.summary ? ' — ' + r.summary : ''))); });
                    strip.appendChild(rc);
                }
            }
            host.appendChild(strip);
            var queued = rows.filter(function (r) { return r.bucket === 'overdue' || r.bucket === 'today' || r.bucket === 'upcoming'; });
            if (queued.length) {
                var fold = el(doc, 'details', 'rs-queue');
                fold.appendChild(el(doc, 'summary', '', 'Review queue (' + queued.length + ')'));
                fold.appendChild(el(doc, 'p', 'thesis-note', 'America/Toronto. The newest journal review date wins; otherwise the thesis date. Holdings are not shown. A journal note does not create a thesis revision. Unscheduled items are not listed as overdue.'));
                queued.forEach(function (row) { fold.appendChild(deskButton(row)); });
                host.appendChild(fold);
            }
            var diag = doc.getElementById('thesis-diagnostics') || host;
            while (diag !== host && diag.firstChild) diag.removeChild(diag.firstChild);
            var feed = state.newsDoc;
            if (!feed) diag.appendChild(el(doc, 'p', 'thesis-note', 'No news cache loaded. Refresh, or run py material_feed.py.'));
            else {
                diag.appendChild(el(doc, 'p', 'thesis-note', 'Feed ' + (feed.status || 'loaded') + ' · fetched ' + (feed.fetchedAt || 'unknown') + ' · retention ' + (feed.retentionDays || 'not recorded') + ' days. Coverage is only what has been retained.'));
                (feed.providers || []).forEach(function (p) {
                    diag.appendChild(el(doc, 'p', p.status === 'ok' ? 'thesis-note' : 'thesis-warn', p.name + ': ' + p.status + (p.lastSuccess ? ' · last success ' + p.lastSuccess : '') + (p.coverageStart ? ' · ' + p.coverageStart + ' to ' + p.coverageEnd : '') + (p.error ? ' · ' + p.error : '') + '. ' + p.coverage));
                });
            }
        }

        function loadNewsCache(done) {
            fetch('cache/material_feed.json', { cache: 'no-store' }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            }).then(function (docu) {
                state.newsDoc = docu;
                renderDesk();
                if (done) done(null, docu);
            }).catch(function (err) {
                state.newsDoc = state.newsDoc || null;
                renderDesk();
                if (done) done(err, state.newsDoc);
            });
        }

        function requestNewsRefresh() {
            setMessage('Refreshing news…', 'warn');
            fetch('/refresh-news', { method: 'POST' }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                loadNewsCache(function () { setMessage('News refreshed.', 'ok'); renderEditor(); });
            }).catch(function () {
                setMessage('This server cannot refresh news. From the inner folder run py material_feed.py --serve 8765 and open http://127.0.0.1:8765/ . The last cache stays readable.', 'bad');
                loadNewsCache(function () { renderEditor(); });
            });
        }

        function renderList() {
            renderDesk();
            while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
            if (!state.saved.length) {
                listEl.appendChild(el(doc, 'p', 'thesis-note', 'No saved theses yet. New thesis starts a blank record. Sample preview opens an unsaved illustration. Backup / restore imports a JSON file only after you confirm it.'));
            }
            var today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
            var q = String(state.query || '').trim().toLowerCase();
            var shown = state.saved.map(clone).filter(function (t) {
                if (!q) return true;
                return (t.title || '').toLowerCase().indexOf(q) >= 0 || (t.ticker || '').toLowerCase().indexOf(q) >= 0;
            });
            shown.sort(function (a, b) {
                var ad = a.nextReviewDate && a.nextReviewDate <= today ? 0 : 1;
                var bd = b.nextReviewDate && b.nextReviewDate <= today ? 0 : 1;
                if (ad !== bd) return ad - bd;
                return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
            });
            if (state.open && state.dirty && !shown.some(function (t) { return t.id === state.open.id; })) shown.unshift(clone(state.open));
            if (root.KutunWorkspace) { renderTable(); return; }
            shown.forEach(function (t) {
                var item = el(doc, 'button', 'thesis-item' + (state.open && state.open.id === t.id ? ' active' : ''));
                item.type = 'button';
                var title = t.title && t.title.trim() ? t.title : '(untitled)';
                item.appendChild(el(doc, 'div', '', title));
                var meta = el(doc, 'small');
                var unsaved = state.open && state.open.id === t.id && state.dirty;
                var due = t.nextReviewDate && t.nextReviewDate <= today;
                meta.textContent = (t.ticker ? t.ticker + ' · ' : '') + t.status + (due ? ' · due ' + t.nextReviewDate : '') + (t.example ? ' · sample' : '') + (unsaved ? ' · unsaved' : ' · saved') + ' · updated ' + (t.updatedAt || '').slice(0, 10) + (t.nextReviewDate ? ' · review ' + t.nextReviewDate : '');
                item.appendChild(meta);
                item.addEventListener('click', function () {
                    if (state.open && state.open.id === t.id) return;
                    if (!guardDirty()) return;
                    var found = state.saved.find(function (s) { return s.id === t.id; });
                    if (!found) return;
                    state.open = clone(found);
                    state.quoteExchange = (found.ticker || '').trim().toUpperCase() === 'IBM' ? 'US' : 'TSX';
                    state.currentQuote = null;
                    state.quoteEntry = null;
                    state.dirty = false;
                    state.editing = false;
                    state.viewRevisionId = '';
                    state.detail = 'overview';
                    try { if (session) session.setItem(OPEN_KEY, found.id); } catch (e) { /* reopen hint only */ }
                    renderList();
                    renderEditor();
                    loadQuoteCache(function () { renderEditor(); });
                });
                listEl.appendChild(item);
            });
        }

        function openThesis(found) {
            state.open = clone(found);
            state.quoteExchange = (found.ticker || '').trim().toUpperCase() === 'IBM' ? 'US' : 'TSX';
            state.currentQuote = null;
            state.quoteEntry = null;
            state.dirty = false;
            state.editing = false;
            state.viewRevisionId = '';
            state.detail = 'overview';
            try { if (session && !found.readOnly) session.setItem(OPEN_KEY, found.id); } catch (e) { /* reopen hint only */ }
            renderList();
            renderEditor();
            loadQuoteCache(function () { renderEditor(); });
        }

        function renderTable() {
            var W = root.KutunWorkspace;
            while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
            var today = torontoToday();
            var newCounts = {};
            (state.deskRows || []).forEach(function (r) { if (r.kind !== 'case' && !r.baselineMissing) newCounts[r.id] = r.newCount; });
            var lastReviewAt = state.lastReviewAt || (root.KutunReviewUI && root.KutunReviewUI.lastReviewAt && root.KutunReviewUI.lastReviewAt()) || '';
            var all = state.saved.map(function (t) {
                return W.rowFor(t, { today: today, newCounts: newCounts, lastReview: t.id === 'personal-tenaz-2026-12-16' ? lastReviewAt : '' });
            });
            if (state.open && state.dirty && !all.some(function (r) { return r.id === state.open.id; })) all.unshift(W.rowFor(state.open, { today: today }));
            var sectorSel = doc.getElementById('thesis-filter-sector');
            if (sectorSel) {
                var keep = sectorSel.value;
                while (sectorSel.options.length > 1) sectorSel.remove(1);
                W.sectors(all).forEach(function (s) { var o = el(doc, 'option', '', s); o.value = s; sectorSel.appendChild(o); });
                sectorSel.value = keep;
                if (sectorSel.value !== keep) state.filters.sector = '';
            }
            var rows = W.sortRows(W.filterRows(all, { query: state.query, status: state.filters.status, sector: state.filters.sector, review: state.filters.review, today: today }), state.filters.sort);
            if (!state.saved.length) {
                var empty = el(doc, 'div', 'rs-empty');
                empty.appendChild(el(doc, 'h2', '', 'No theses yet'));
                empty.appendChild(el(doc, 'p', '', 'A thesis records what changed, how it reaches a company, what would prove you wrong, and when to look again. Start blank, or open the Tenaz example to see a filled workspace. The example is read-only and creates no position.'));
                var a = el(doc, 'button', 'thesis-btn primary', 'New thesis');
                a.type = 'button';
                a.addEventListener('click', function () { doc.getElementById('thesis-new').click(); });
                var b = el(doc, 'button', 'thesis-btn', 'Open Tenaz example (read-only)');
                b.type = 'button';
                b.addEventListener('click', openTenazExample);
                empty.appendChild(a);
                empty.appendChild(b);
                empty.appendChild(el(doc, 'p', 'thesis-note', 'Theses stay in this browser. Backup and restore are under More.'));
                listEl.appendChild(empty);
                return;
            }
            listEl.appendChild(el(doc, 'p', 'thesis-note rs-count', rows.length + ' of ' + all.length + ' shown'));
            function addTable(title, subset) {
                if (!subset.length) return;
                listEl.appendChild(el(doc, 'h2', 'rs-list-title', title));
                var table = el(doc, 'table', 'rs-table');
                var thead = el(doc, 'thead');
                var hr = el(doc, 'tr');
                ['Company', 'Thesis', 'Status', 'Last review', 'Next catalyst or review', 'New evidence'].forEach(function (h) { hr.appendChild(el(doc, 'th', '', h)); });
                thead.appendChild(hr);
                table.appendChild(thead);
                var tbody = el(doc, 'tbody');
                subset.forEach(function (r) {
                    var tr = el(doc, 'tr', 'thesis-item' + (state.open && state.open.id === r.id ? ' active' : ''));
                    tr.tabIndex = 0;
                    tr.setAttribute('role', 'button');
                    tr.setAttribute('aria-label', 'Open saved thesis ' + (r.company || r.title || r.id));
                    var companyCell = el(doc, 'td', 'rs-name');
                    companyCell.appendChild(el(doc, 'span', '', (r.company || r.ticker || 'Company') + (r.ticker ? ' · ' + r.ticker : '')));
                    tr.appendChild(companyCell);
                    var nameCell = el(doc, 'td', '');
                    nameCell.appendChild(el(doc, 'span', '', r.title));
                    if (state.open && state.open.id === r.id && state.dirty) nameCell.appendChild(el(doc, 'span', 'rs-tag warn', 'unsaved'));
                    if (r.example) nameCell.appendChild(el(doc, 'span', 'rs-tag', 'sample'));
                    tr.appendChild(nameCell);
                    tr.appendChild(el(doc, 'td', '', r.status));
                    tr.appendChild(el(doc, 'td', 'num', r.lastReview || '—'));
                    tr.appendChild(el(doc, 'td', 'num' + (r.overdue ? ' thesis-bad' : r.dueToday ? ' thesis-warn' : ''), r.nextReview || r.nextCatalyst || 'Unscheduled'));
                    tr.appendChild(el(doc, 'td', '', r.newEvidence == null ? 'No baseline' : (r.newEvidence ? (r.newEvidence + ' new') : 'None new')));
                    function open() {
                        if (state.open && state.open.id === r.id) return;
                        if (!guardDirty()) return;
                        var found = state.saved.find(function (s) { return s.id === r.id; });
                        if (found) openThesis(found);
                    }
                    tr.addEventListener('click', open);
                    tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
                    tbody.appendChild(tr);
                });
                table.appendChild(tbody);
                listEl.appendChild(table);
            }
            addTable('Personal research', rows.filter(function (r) { return !r.example; }));
            addTable('Examples, not personal research', rows.filter(function (r) { return r.example; }));
            if (!rows.length) listEl.appendChild(el(doc, 'p', 'thesis-note', 'No thesis matches these filters.'));
        }

        function openTenazExample() {
            if (!guardDirty()) return;
            var t = root.KutunWorkspace.tenazExample(blankThesis(nowIso(), 'example-tenaz-readonly'));
            openThesis(t);
        }

        function bindText(node, apply) {
            node.addEventListener('input', function () {
                apply(node.value);
                state.dirty = true;
                setMessage('Unsaved changes', 'warn');
                renderList();
            });
        }

        function copyText(text, statusNode, fallbackNode) {
            function showFallback() {
                fallbackNode.hidden = false;
                fallbackNode.value = text;
                statusNode.textContent = 'Clipboard unavailable. The packet is in the box below so you can copy it.';
                statusNode.className = 'thesis-warn';
            }
            function showOk() {
                fallbackNode.hidden = true;
                statusNode.textContent = 'Copied for LLM.';
                statusNode.className = 'thesis-ok';
            }
            var clip = root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText;
            if (!clip) { showFallback(); return; }
            root.navigator.clipboard.writeText(text).then(showOk, showFallback);
        }

        function handoffActions(parent, thesis) {
            var row = el(doc, 'div', 'thesis-actions');
            var copyBtn = el(doc, 'button', 'thesis-btn primary', 'Copy for LLM');
            var downloadBtn = el(doc, 'button', 'thesis-btn', 'Download Markdown');
            copyBtn.type = 'button';
            downloadBtn.type = 'button';
            downloadBtn.setAttribute('data-explicit-download', 'markdown');
            var include = doc.createElement('input');
            include.type = 'checkbox';
            include.checked = state.includePrivate;
            include.id = 'thesis-include-private';
            include.addEventListener('change', function () { state.includePrivate = include.checked; });
            var label = el(doc, 'label', 'thesis-note', ' Include private notes, decisions, and holdings');
            label.insertBefore(include, label.firstChild);
            var status = el(doc, 'p', 'thesis-note', '');
            status.id = 'thesis-copy-status';
            var fallback = doc.createElement('textarea');
            fallback.className = 'thesis-field';
            fallback.hidden = true;
            fallback.id = 'thesis-copy-fallback';
            copyBtn.addEventListener('click', function () {
                copyText(thesisMarkdown(thesis, { includePrivate: state.includePrivate }), status, fallback);
            });
            downloadBtn.addEventListener('click', function (ev) {
                if (!mayStartDownload(ev, 'markdown')) return;
                var text = thesisMarkdown(thesis, { includePrivate: state.includePrivate });
                var a = doc.createElement('a');
                a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
                a.download = 'kutun-thesis.md';
                a.click();
                URL.revokeObjectURL(a.href);
            });
            row.appendChild(copyBtn);
            row.appendChild(downloadBtn);
            parent.appendChild(row);
            parent.appendChild(label);
            parent.appendChild(status);
            parent.appendChild(fallback);
        }

        function renderJournal(parent, thesis) {
            parent.appendChild(el(doc, 'h3', 'thesis-label', 'Journal'));
            var history = sortJournal(thesis.journal || []);
            if (!history.length) parent.appendChild(el(doc, 'p', 'thesis-note', 'No dated entries yet.'));
            history.forEach(function (entry) {
                var card = el(doc, 'div', 'thesis-card');
                card.appendChild(el(doc, 'p', '', entry.observationDate + ' · ' + decisionLabel(entry.decision)));
                card.appendChild(el(doc, 'p', '', entry.changed || 'No change recorded.'));
                card.appendChild(el(doc, 'p', 'thesis-note', 'Source: ' + (entry.source || 'Not recorded') + ' · Implication: ' + (entry.implication || 'Not recorded')));
                if (entry.nextReviewDate) card.appendChild(el(doc, 'p', 'thesis-note', 'Next review: ' + entry.nextReviewDate));
                if (entry.quote) card.appendChild(el(doc, 'p', 'thesis-note', quoteLine(entry.quote) + ' This attached observation stays with the note.'));
                parent.appendChild(card);
            });
            var draft = emptyJournalEntry(nowIso(), createId());
            var date = doc.createElement('input');
            date.type = 'date';
            date.className = 'thesis-field';
            date.value = draft.observationDate;
            var changed = area(doc, '');
            var source = input(doc, '');
            var implication = area(doc, '');
            var review = doc.createElement('input');
            review.type = 'date';
            review.className = 'thesis-field';
            var decision = doc.createElement('select');
            decision.className = 'thesis-field';
            [['', 'Unset'], ['buy', 'Buy'], ['pass', 'Pass'], ['watch', 'Watch']].forEach(function (pair) {
                var opt = doc.createElement('option');
                opt.value = pair[0];
                opt.textContent = pair[1];
                decision.appendChild(opt);
            });
            parent.appendChild(field(doc, 'Observation date', date));
            parent.appendChild(field(doc, 'What changed', changed));
            parent.appendChild(field(doc, 'Source or personal observation', source));
            parent.appendChild(field(doc, 'Thesis implication', implication));
            parent.appendChild(field(doc, 'Next review date', review));
            parent.appendChild(field(doc, 'Decision', decision));
            var attach = el(doc, 'button', 'thesis-btn', 'Attach current quote');
            attach.type = 'button';
            var attached = el(doc, 'p', 'thesis-note', '');
            attach.addEventListener('click', function () {
                if (!state.currentQuote || typeof state.currentQuote.price !== 'number') {
                    setMessage('There is no current quote to attach.', 'warn');
                    return;
                }
                draft.quote = clone(state.currentQuote);
                attached.textContent = 'Attached for this note: ' + quoteLine(draft.quote) + ' Save the note to keep it. A later refresh does not change it.';
            });
            parent.appendChild(attach);
            parent.appendChild(attached);
            var add = el(doc, 'button', 'thesis-btn primary', 'Add entry and save');
            add.type = 'button';
            add.addEventListener('click', function () {
                draft.observationDate = date.value;
                draft.changed = changed.value;
                draft.source = source.value;
                draft.implication = implication.value;
                draft.nextReviewDate = review.value;
                draft.decision = decision.value;
                var check = [];
                validateJournalEntry(draft, 'journal', check);
                if (check.length) { setMessage(check[0], 'bad'); return; }
                thesis.journal = (thesis.journal || []).concat([draft]);
                onSave();
            });
            parent.appendChild(add);
        }

        function sectionButton(label, id) {
            var b = el(doc, 'button', 'thesis-btn' + (state.detail === id ? ' primary' : ''), label);
            b.type = 'button';
            b.addEventListener('click', function () { state.detail = id; renderEditor(); });
            return b;
        }

        function renderDriverFlow(parent, thesis, editable) {
            var flow = el(doc, 'div', 'driver-flow');
            flow.setAttribute('role', 'list');
            flow.tabIndex = 0;
            flow.setAttribute('aria-label', 'Pricing drivers');
            var drivers = thesis.drivers || [];
            if (!state.driverId && drivers[0]) state.driverId = drivers[0].id;
            drivers.forEach(function (d) {
                var b = el(doc, 'button', 'driver-step state-' + (d.inputState || 'missing') + (d.branch === 'offset' ? ' offset' : '') + (state.driverId === d.id ? ' active' : ''));
                b.type = 'button';
                b.setAttribute('role', 'listitem');
                b.setAttribute('aria-pressed', state.driverId === d.id ? 'true' : 'false');
                b.appendChild(el(doc, 'span', 'driver-k', (d.branch === 'offset' ? 'Offset · ' : '') + d.step));
                b.appendChild(el(doc, 'span', '', (d.metric || 'Metric unset') + ' · ' + (d.direction || 'direction unset')));
                b.addEventListener('click', function () { state.driverId = d.id; renderEditor(); });
                flow.appendChild(b);
            });
            flow.addEventListener('keydown', function (ev) {
                var ids = drivers.map(function (d) { return d.id; });
                var i = ids.indexOf(state.driverId);
                if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
                ev.preventDefault();
                if (ev.key === 'ArrowDown') state.driverId = ids[Math.min(ids.length - 1, i + 1)] || ids[0];
                if (ev.key === 'ArrowUp') state.driverId = ids[Math.max(0, i - 1)] || ids[0];
                state.focusDriver = true;
                renderEditor();
            });
            parent.appendChild(flow);
            if (state.focusDriver) {
                state.focusDriver = false;
                var activeBtn = flow.querySelector('.driver-step.active');
                if (activeBtn) activeBtn.focus();
            }
            var selected = drivers.filter(function (d) { return d.id === state.driverId; })[0] || drivers[0];
            if (!selected) return;
            var card = el(doc, 'div', 'thesis-card');
            card.appendChild(el(doc, 'p', '', selected.step + ' · ' + selected.inputState));
            card.appendChild(el(doc, 'p', '', 'Evidence: ' + (selected.evidence || 'Not recorded') + (selected.observationDate ? ' (' + selected.observationDate + ')' : '')));
            card.appendChild(el(doc, 'p', '', 'Assumption: ' + (selected.assumption || 'Not recorded')));
            card.appendChild(el(doc, 'p', '', 'Metric: ' + (selected.metric || 'Not recorded') + '. Direction: ' + (selected.direction || 'unset') + '. Timing: ' + (selected.timing || 'Not recorded') + '.'));
            card.appendChild(el(doc, 'p', '', 'Invalidation: ' + (selected.invalidation || 'Not recorded')));
            parent.appendChild(card);
            var text = el(doc, 'details', 'driver-text');
            text.appendChild(el(doc, 'summary', '', 'Text view of the same drivers'));
            drivers.forEach(function (d) {
                text.appendChild(el(doc, 'p', '', d.step + ' (' + d.branch + ', ' + d.inputState + '): ' + (d.metric || 'unset') + '. ' + (d.assumption || d.evidence || 'No statement recorded.')));
            });
            parent.appendChild(text);
            if (!editable) return;
        }

        function renderNews(parent, thesis) {
            parent.appendChild(el(doc, 'p', 'thesis-note', 'Linking an item adds sourced evidence on this thesis and does not save a revision. Run py material_feed.py to refresh the file.'));
            var ranges = [['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['ytd', 'Year to date'], ['custom', 'Custom through today']];
            var row = el(doc, 'div', 'thesis-actions');
            ranges.forEach(function (pair) {
                var b = el(doc, 'button', 'thesis-btn' + (state.newsRange === pair[0] ? ' primary' : ''), pair[1]);
                b.type = 'button';
                b.addEventListener('click', function () { state.newsRange = pair[0]; renderEditor(); });
                row.appendChild(b);
            });
            parent.appendChild(row);
            var scope = el(doc, 'button', 'thesis-btn' + (state.newsTickerOnly ? ' primary' : ''), state.newsTickerOnly ? 'This ticker only' : 'All headlines');
            scope.type = 'button';
            scope.addEventListener('click', function () { state.newsTickerOnly = !state.newsTickerOnly; renderEditor(); });
            parent.appendChild(scope);
            var mat = el(doc, 'button', 'thesis-btn' + (state.materialOnly ? ' primary' : ''), state.materialOnly ? 'Material events only' : 'All items');
            mat.type = 'button';
            mat.addEventListener('click', function () { state.materialOnly = !state.materialOnly; renderEditor(); });
            parent.appendChild(mat);
            if (!root.KutunMaterial) {
                parent.appendChild(el(doc, 'p', 'thesis-bad', 'News filter is unavailable.'));
                return;
            }
            var zone = 'America/Toronto';
            var today = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
            parent.appendChild(el(doc, 'p', 'thesis-note', 'Dates use America/Toronto. A press release is not a SEDAR+ filing. An empty range can mean the retained cache does not cover it. Retention is labeled on the review desk.'));
            fetch('cache/material_feed.json', { cache: 'no-store' }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            }).then(function (docu) {
                if (!parent.isConnected) return;
                state.newsDoc = docu;
                (docu.providers || []).forEach(function (p) {
                    parent.appendChild(el(doc, 'p', p.status === 'ok' ? 'thesis-note' : 'thesis-bad', p.name + ': ' + p.status + (p.lastSuccess ? '. Last success ' + p.lastSuccess : '') + (p.coverageStart ? '. Observed ' + p.coverageStart + ' to ' + p.coverageEnd : '') + '. ' + p.coverage + (p.error ? ' ' + p.error : '') + ' Items: ' + p.itemCount + '.'));
                });
                var pool = docu.items || [];
                var keys = [thesis.ticker].concat(thesis.aliases || []).filter(Boolean);
                var latestNote = latestJournalEntry(thesis.journal || []);
                var baseline = latestNote && latestNote.observationDate ? latestNote.observationDate : '';
                if (state.newsTickerOnly) {
                    pool = root.KutunMaterial.relatedEvidence(pool, { keys: keys, baseline: baseline, timeZone: zone }).matched.map(function (row) { return row.item; });
                }
                var filtered = root.KutunMaterial.filterItems(pool, {
                    range: state.newsRange,
                    today: today,
                    timeZone: zone,
                    ticker: '',
                    materialOnly: state.materialOnly,
                    customStart: thesis.nextReviewDate || today
                });
                var reasonByUrl = {};
                var relAll = root.KutunMaterial.relatedEvidence(filtered.items, { keys: keys, baseline: baseline, timeZone: zone });
                relAll.matched.forEach(function (row) { reasonByUrl[(row.item.url || '') + '|' + (row.item.headline || '')] = row; });
                parent.appendChild(el(doc, 'p', 'thesis-note', filtered.start + ' through ' + filtered.end + ' · ' + filtered.items.length + ' item(s). Fetched ' + (docu.fetchedAt || 'unknown') + '. An empty range describes this cache, not every publication.'));
                if (!baseline) parent.appendChild(el(doc, 'p', 'thesis-note', 'No review baseline. Related items are not counted as new until a journal observation date exists.'));
                else parent.appendChild(el(doc, 'p', 'thesis-note', relAll.newCount + ' related item(s) are newer than the journal observation ' + baseline + '.'));
                if (!filtered.items.length) parent.appendChild(el(doc, 'p', '', 'No items in this range.'));
                filtered.items.slice(0, 30).forEach(function (item) {
                    var card = el(doc, 'div', 'thesis-card');
                    var why = reasonByUrl[(item.url || '') + '|' + (item.headline || '')];
                    card.appendChild(el(doc, 'p', '', item.headline || '(no headline)'));
                    card.appendChild(el(doc, 'p', 'thesis-note', (item.publisher || 'Unknown publisher') + ' · ' + (item.time || 'time missing') + ' · ' + (item.timeBasis || 'time basis not labeled')));
                    card.appendChild(el(doc, 'p', 'thesis-note', (why ? ('Matched: ' + why.reason + (why.isNew ? ' · newer than the last journal observation' : '')) : (keys.length ? 'Broad headline. Not matched to the ticker or aliases.' : 'No ticker or alias, so this stays a broad headline.')) + ((item.categories || []).length ? ' · ' + item.categories.join(', ') : '')));
                    if (item.url) {
                        var a = doc.createElement('a');
                        fillLink(a, item.url, item.url);
                        card.appendChild(a);
                    }
                    var link = el(doc, 'button', 'thesis-btn', 'Link as evidence');
                    link.type = 'button';
                    link.addEventListener('click', function () {
                        var url = (item.url || '').trim();
                        if (url && (thesis.evidence || []).some(function (c) { return (c.sourceUrl || '').trim() === url; })) {
                            setMessage('That source is already linked. No duplicate was added.', 'warn');
                            return;
                        }
                        thesis.evidence = (thesis.evidence || []).concat([{ kind: 'sourced', text: item.headline || '', sourceUrl: url, sourceDate: root.KutunMaterial.calendarDate(item.time, zone), note: 'Linked from material news. Not a SEDAR+ filing. Not saved until you click Save.' }]);
                        state.dirty = true;
                        renderList();
                        renderEditor();
                        setMessage('Unsaved evidence link. Save to keep it. This has not created a revision.', 'warn');
                    });
                    card.appendChild(link);
                    parent.appendChild(card);
                });
            }).catch(function (err) {
                if (!parent.isConnected) return;
                parent.appendChild(el(doc, 'p', 'thesis-bad', 'Material news is unavailable (' + (err && err.message ? err.message : 'fetch failed') + '). No stale file was substituted.'));
            });
            var quote = root.KutunMaterial.quoteFromSaved(root.KutunSavedEquities, thesis.ticker);
            var q = el(doc, 'p', '', quote.status === 'ok'
                ? ('Historical snapshot from equity_data.json, not the current quote. ' + quote.symbol + ' ' + quote.price + ' · currency ' + quote.currency + ' · ' + quote.timing + ' · ' + quote.timestamp + ' · ' + quote.source + '. ' + quote.note)
                : ('Historical snapshot from equity_data.json: unavailable. ' + (quote.reason || '') + ' This is not the current quote.'));
            parent.appendChild(q);
            parent.appendChild(el(doc, 'h3', 'thesis-label', 'Add a source link'));
            parent.appendChild(el(doc, 'p', 'thesis-note', 'For coverage the feeds do not have, including a Canadian issuer that is not on SEC EDGAR or GlobeNewswire. This is your link. It is not a SEDAR+ filing.'));
            var manualUrl = input(doc, '');
            var manualTitle = input(doc, '');
            var manualDate = doc.createElement('input');
            manualDate.type = 'date';
            manualDate.className = 'thesis-field';
            parent.appendChild(field(doc, 'Source URL', manualUrl));
            parent.appendChild(field(doc, 'Headline', manualTitle));
            parent.appendChild(field(doc, 'Observation date', manualDate));
            var addManual = el(doc, 'button', 'thesis-btn', 'Add source link');
            addManual.type = 'button';
            addManual.addEventListener('click', function () {
                var url = manualUrl.value.trim();
                if (!isSafeHttpUrl(url) || !url) { setMessage('Enter an http(s) source URL.', 'bad'); return; }
                if ((thesis.evidence || []).some(function (c) { return (c.sourceUrl || '').trim() === url; })) {
                    setMessage('That source is already linked. No duplicate was added.', 'warn');
                    return;
                }
                thesis.evidence = (thesis.evidence || []).concat([{ kind: 'sourced', text: manualTitle.value.trim() || url, sourceUrl: url, sourceDate: manualDate.value || '', note: 'Manual source link. Not a SEDAR+ filing. Not saved until you click Save.' }]);
                state.dirty = true;
                setMessage('Unsaved source link. Save before it becomes part of a revision.', 'warn');
                renderList();
                renderEditor();
            });
            parent.appendChild(addManual);
        }

        function renderImpactNodes(parent, thesis) {
            var drivers = thesis.drivers || [];
            var nodes = el(doc, 'div', 'rs-impact');
            if (!state.driverId && drivers[0]) state.driverId = drivers[0].id;
            drivers.forEach(function (d) {
                var btn = el(doc, 'button', 'rs-node' + (state.driverId === d.id ? ' active' : ''));
                btn.type = 'button';
                var nodeTitle = ({ reserves: '2P and 2C development', ownership: 'Management alignment', security: 'European energy security', lng: 'LNG / shipping disruption' })[d.id] || d.metric || d.id;
                btn.appendChild(el(doc, 'strong', '', nodeTitle));
                btn.appendChild(el(doc, 'span', '', (d.inputState === 'observation' ? 'Observation' : 'Hypothesis') + ' · ' + (d.timing || 'timing unset')));
                btn.addEventListener('click', function () { state.driverId = d.id; renderEditor(); });
                btn.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); state.driverId = d.id; renderEditor(); } });
                nodes.appendChild(btn);
            });
            parent.appendChild(nodes);
            var selected = drivers.filter(function (d) { return d.id === state.driverId; })[0] || drivers[0];
            if (selected) {
                var card = el(doc, 'div', 'thesis-card rs-node-detail');
                card.appendChild(el(doc, 'h3', '', ({ reserves: '2P and 2C development', ownership: 'Management alignment', security: 'European energy security', lng: 'LNG / shipping disruption' })[selected.id] || selected.metric || selected.id));
                card.appendChild(el(doc, 'p', '', 'Evidence: ' + (selected.evidence || 'Not recorded') + (selected.observationDate ? ' · publication or observation ' + selected.observationDate : '')));
                card.appendChild(el(doc, 'p', '', 'Assumption: ' + (selected.assumption || 'Not recorded')));
                card.appendChild(el(doc, 'p', '', 'Timing: ' + (selected.timing || 'Not recorded')));
                card.appendChild(el(doc, 'p', '', 'Invalidation: ' + (selected.invalidation || 'Not recorded')));
                parent.appendChild(card);
            }
            var expand = el(doc, 'details', 'rs-fold');
            expand.appendChild(el(doc, 'summary', '', 'Downstream effects'));
            [
                ['Demand', 'European gas demand can rise or fall independently of a security headline. Demand destruction and storage work the other way.'],
                ['Realized prices', 'TTF reaches Tenaz only on unhedged volumes. The hedge book is not shocked a second time.'],
                ['Operations', 'Development of 2P and 2C still has to be drilled, funded, and taxed. Volume is not value.'],
                ['Cash flow', 'Higher unhedged realized prices raise field cash flow, then cash tax and the financing bridge. Abandonment is a later outflow.'],
                ['Valuation', 'The model value is assumption-dependent. A higher discount rate can raise modeled value when late cash flows are negative.']
            ].forEach(function (row) {
                var item = el(doc, 'div', 'thesis-card');
                item.appendChild(el(doc, 'strong', '', row[0]));
                item.appendChild(el(doc, 'p', '', row[1]));
                expand.appendChild(item);
            });
            parent.appendChild(expand);
        }

        function renderSavedReviews(parent) {
            parent.appendChild(el(doc, 'h3', '', 'Saved reviews'));
            fetch('data/private/reviews.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (docu) {
                var reviews = (docu && docu.reviews) || [];
                if (!reviews.length) {
                    parent.appendChild(el(doc, 'p', 'thesis-note', 'No review snapshot is saved.'));
                    return;
                }
                var current = reviews[reviews.length - 1];
                reviews.slice().reverse().forEach(function (row) {
                    var card = el(doc, 'div', 'thesis-card');
                    card.appendChild(el(doc, 'p', '', String(row.savedAt || row.id).slice(0, 10) + ' · review · ' + (row.decision || 'No decision')));
                    if (root.KutunCoverage && root.KutunCoverage.isDemonstrationReview(row)) {
                        card.appendChild(el(doc, 'p', 'thesis-warn', 'Demonstration review from the previous verification pass. Flagged for user review. It is not treated as a genuine investment decision, and it was not deleted.'));
                    }
                    card.appendChild(el(doc, 'p', 'thesis-note', 'Observation ' + ((row.observation && row.observation.currency) || '') + ' ' + ((row.observation && row.observation.value) || '') + ' on ' + ((row.observation && row.observation.date) || '') + '. Reading this review does not replace the current thesis.'));
                    var open = el(doc, 'button', 'thesis-btn', 'Read review');
                    open.type = 'button';
                    open.addEventListener('click', function () {
                        state.viewReviewId = row.id;
                        renderEditor();
                    });
                    card.appendChild(open);
                    parent.appendChild(card);
                });
                if (state.viewReviewId) {
                    var prior = reviews.filter(function (row) { return row.id === state.viewReviewId; })[0];
                    parent.appendChild(el(doc, 'p', 'thesis-banner', 'Reading a saved review. The current thesis and later reviews were not replaced.'));
                    if (prior) {
                        parent.appendChild(el(doc, 'p', '', 'Decision: ' + (prior.decision || 'none')));
                        parent.appendChild(el(doc, 'p', '', 'Rationale: ' + (prior.rationale || prior.findings || 'Not recorded')));
                        parent.appendChild(el(doc, 'p', '', 'Next review: ' + (prior.nextReviewDate || 'Not recorded')));
                        if (root.KutunReview && current && prior.id !== current.id) {
                            parent.appendChild(el(doc, 'h3', '', 'Current versus this saved review'));
                            var diffs = root.KutunReview.compareReviews(current, prior);
                            if (!diffs.length) parent.appendChild(el(doc, 'p', 'thesis-note', 'No displayed review field differs from the latest saved review.'));
                            diffs.forEach(function (ch) {
                                parent.appendChild(el(doc, 'p', '', ch.field + ': “' + (ch.before || 'empty') + '” → “' + (ch.after || 'empty') + '”'));
                            });
                        }
                    }
                    var back = el(doc, 'button', 'thesis-btn', 'Back to current history');
                    back.type = 'button';
                    back.addEventListener('click', function () { state.viewReviewId = ''; renderEditor(); });
                    parent.appendChild(back);
                }
            }).catch(function () {
                parent.appendChild(el(doc, 'p', 'thesis-note', 'Saved reviews could not be read.'));
            });
        }

        function renderHistory(parent, thesis) {
            if (state.viewRevisionId) {
                var prior = readRevision(thesis, state.viewRevisionId);
                parent.appendChild(el(doc, 'p', 'thesis-banner', 'Reading a saved version. The current thesis was not replaced.'));
                if (!prior) parent.appendChild(el(doc, 'p', 'thesis-bad', 'That revision is not on this thesis.'));
                else {
                    var snap = el(doc, 'dl', 'rs-snapshot');
                    [['Title', prior.title], ['Ticker', prior.ticker], ['Status', prior.status], ['What changed', prior.development], ['Horizon', prior.timing], ['Catalysts', prior.catalysts], ['Support conditions', prior.supportConditions], ['Invalidation', prior.invalidateConditions], ['Next review', prior.nextReviewDate]].forEach(function (row) {
                        snap.appendChild(el(doc, 'dt', '', row[0]));
                        snap.appendChild(el(doc, 'dd', '', row[1] || 'Not recorded'));
                    });
                    parent.appendChild(snap);
                    parent.appendChild(el(doc, 'h3', '', 'Differences from the current thesis'));
                    var diffs = compareThesis(thesis, prior);
                    if (!diffs.length) parent.appendChild(el(doc, 'p', 'thesis-note', 'No displayed field differs from the current thesis.'));
                    diffs.forEach(function (ch) {
                        parent.appendChild(el(doc, 'p', '', ch.field + ': “' + (ch.before || 'empty') + '” → “' + (ch.after || 'empty') + '”'));
                    });
                }
                var back = el(doc, 'button', 'thesis-btn', 'Back to current');
                back.type = 'button';
                back.addEventListener('click', function () { state.viewRevisionId = ''; renderEditor(); });
                parent.appendChild(back);
            }
            if (root.KutunWorkspace && (thesis.revisions || []).length) {
                var W = root.KutunWorkspace;
                var tl = W.timeline(thesis);
                var cmp = el(doc, 'div', 'rs-compare');
                cmp.appendChild(el(doc, 'h3', '', 'Compare two versions'));
                function pick(id, initial) {
                    var s = el(doc, 'select', 'thesis-field');
                    s.id = id;
                    tl.forEach(function (v) { var o = el(doc, 'option', '', v.label + ' — ' + v.summary); o.value = v.id; s.appendChild(o); });
                    s.value = initial;
                    return s;
                }
                var older = pick('thesis-cmp-a', state.cmpA || tl[0].id);
                var newer = pick('thesis-cmp-b', state.cmpB || tl[tl.length - 1].id);
                cmp.appendChild(field(doc, 'Older', older));
                cmp.appendChild(field(doc, 'Newer', newer));
                var out = el(doc, 'div', 'rs-compare-out');
                function run() {
                    state.cmpA = older.value;
                    state.cmpB = newer.value;
                    while (out.firstChild) out.removeChild(out.firstChild);
                    var res = W.compareVersions(thesis, older.value, newer.value, { readRevision: readRevision, compareThesis: compareThesis });
                    if (!res.ok) { out.appendChild(el(doc, 'p', 'thesis-bad', res.error)); return; }
                    if (!res.changes.length) { out.appendChild(el(doc, 'p', 'thesis-note', 'No displayed field differs between these versions.')); return; }
                    var tbl = el(doc, 'table', 'rs-table rs-diff');
                    var h = el(doc, 'tr');
                    ['Field', 'Older', 'Newer'].forEach(function (x) { h.appendChild(el(doc, 'th', '', x)); });
                    tbl.appendChild(h);
                    res.changes.forEach(function (ch) {
                        var r = el(doc, 'tr');
                        r.appendChild(el(doc, 'td', '', ch.field));
                        r.appendChild(el(doc, 'td', 'rs-before', ch.before || 'empty'));
                        r.appendChild(el(doc, 'td', 'rs-after', ch.after || 'empty'));
                        tbl.appendChild(r);
                    });
                    out.appendChild(tbl);
                }
                older.addEventListener('change', run);
                newer.addEventListener('change', run);
                cmp.appendChild(out);
                parent.appendChild(cmp);
                run();
                parent.appendChild(el(doc, 'h3', '', 'Timeline'));
            }
            var events = (thesis.revisions || []).map(function (rev) {
                return { at: rev.savedAt, kind: 'revision', rev: rev };
            }).concat(sortJournal(thesis.journal).map(function (entry) {
                return { at: entry.createdAt || entry.observationDate, kind: 'journal', entry: entry };
            }));
            events.sort(function (a, b) { return String(a.at || '').localeCompare(String(b.at || '')); });
            if (!events.length) parent.appendChild(el(doc, 'p', 'thesis-note', 'No revisions or journal entries yet. The first save records a baseline. It does not invent earlier versions.'));
            events.forEach(function (ev) {
                var card = el(doc, 'div', 'thesis-card');
                if (ev.kind === 'revision') {
                    card.appendChild(el(doc, 'p', '', ev.rev.savedAt + ' · revision · ' + (ev.rev.summary || 'Saved')));
                    var open = el(doc, 'button', 'thesis-btn', 'Read and compare');
                    open.type = 'button';
                    open.addEventListener('click', function () { state.viewRevisionId = ev.rev.id; state.editing = false; renderEditor(); });
                    card.appendChild(open);
                } else {
                    card.appendChild(el(doc, 'p', '', ev.entry.observationDate + ' · journal · ' + decisionLabel(ev.entry.decision)));
                    card.appendChild(el(doc, 'p', '', ev.entry.changed || 'No change recorded.'));
                }
                parent.appendChild(card);
            });
        }

        function torontoToday() {
            return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        }

        function quoteKey() {
            var ticker = state.open && state.open.ticker ? state.open.ticker.trim().toUpperCase() : '';
            return ticker + '|' + state.quoteExchange;
        }

        function applyQuoteEntry(entry) {
            var manual = state.currentQuote && state.currentQuote.origin === 'manual' ? state.currentQuote : null;
            if (entry && entry.observation && entry.status === 'available') {
                var fresh = quoteFreshness(entry.observation.observedDate, torontoToday());
                if (fresh === 'stale') entry = Object.assign({}, entry, { status: 'stale', error: 'The latest close is older than the previous weekday. Holidays are not on this calendar.' });
            }
            state.quoteEntry = entry || null;
            if (entry && entry.observation) state.currentQuote = clone(entry.observation);
            else if (!manual) state.currentQuote = null;
        }

        function loadQuoteCache(done) {
            fetch('cache/quotes.json', { cache: 'no-store' }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            }).then(function (docu) {
                applyQuoteEntry(docu.quotes && docu.quotes[quoteKey()]);
                if (done) done();
            }).catch(function () {
                if (!state.quoteEntry) applyQuoteEntry(null);
                if (done) done();
            });
        }

        function requestQuoteRefresh() {
            if (!state.open) return;
            setMessage('Refreshing quote…', 'warn');
            var body = JSON.stringify({ ticker: state.open.ticker || '', exchange: state.quoteExchange });
            fetch('/refresh-quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body }).then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                loadQuoteCache(function () { renderEditor(); setMessage('Quote refresh finished.', 'ok'); });
            }).catch(function () {
                loadQuoteCache(function () {
                    renderEditor();
                    setMessage('This server cannot refresh quotes. From the inner folder run py material_feed.py --serve 8765 and open http://127.0.0.1:8765/ .', 'bad');
                });
            });
        }

        function renderMarketContext(parent, thesis) {
            var card = el(doc, 'div', 'market-card');
            card.appendChild(el(doc, 'h3', 'thesis-label', 'Market context'));
            var exchange = doc.createElement('select');
            exchange.className = 'thesis-field';
            [['TSX', 'Toronto Stock Exchange'], ['US', 'United States']].forEach(function (pair) {
                var opt = doc.createElement('option');
                opt.value = pair[0];
                opt.textContent = pair[1];
                if (pair[0] === state.quoteExchange) opt.selected = true;
                exchange.appendChild(opt);
            });
            exchange.addEventListener('change', function () {
                state.quoteExchange = exchange.value;
                loadQuoteCache(function () { renderEditor(); });
            });
            card.appendChild(field(doc, 'Exchange', exchange));
            var refresh = el(doc, 'button', 'thesis-btn', 'Refresh quote');
            refresh.type = 'button';
            refresh.addEventListener('click', requestQuoteRefresh);
            card.appendChild(refresh);
            var entry = state.quoteEntry;
            var status = entry && entry.status ? entry.status : 'unavailable';
            card.appendChild(el(doc, 'p', status === 'available' ? 'thesis-ok' : 'thesis-warn', 'Quote status: ' + status + (entry && entry.error ? '. ' + entry.error : (entry ? '' : '. No quote has been retrieved for this listing.'))));
            if (entry && entry.observation) card.appendChild(el(doc, 'p', '', quoteLine(entry.observation)));
            else if (state.currentQuote) card.appendChild(el(doc, 'p', '', quoteLine(state.currentQuote)));
            else if (state.eligibleQuote && state.eligibleQuote.ok) card.appendChild(el(doc, 'p', '', 'Eligible raw close ' + state.eligibleQuote.currency + ' ' + state.eligibleQuote.value + ' on ' + state.eligibleQuote.date + '. ' + state.eligibleQuote.status + '. Timezone ' + (state.eligibleQuote.timezone || '') + '. Retrieved ' + (state.eligibleQuote.retrievedAt || '') + '. ' + (state.eligibleQuote.source || '') + (state.eligibleQuote.rejectedIncomplete ? ' Rejected incomplete bar ' + state.eligibleQuote.rejectedIncomplete.date + '.' : '')));
            else card.appendChild(el(doc, 'p', 'thesis-note', 'No provider observation is stored. equity_data.json is not used as a current quote.'));
            card.appendChild(el(doc, 'p', 'thesis-note', 'Configured listings: TNZ on the Toronto Stock Exchange (provider symbol TNZ.TRT) and IBM in the United States. An OTC symbol is not requested. The daily series is an unadjusted close and a trading date. Set ALPHAVANTAGE_API_KEY and restart the server for an automated refresh.'));
            var manual = el(doc, 'details');
            manual.appendChild(el(doc, 'summary', '', 'Record a sourced observation'));
            manual.appendChild(el(doc, 'p', 'thesis-note', 'Use this when the provider is unavailable. It is your source. It is not labeled as an Alpha Vantage quote.'));
            var price = input(doc, '');
            var currency = input(doc, '');
            var observed = doc.createElement('input');
            observed.type = 'date';
            observed.className = 'thesis-field';
            var sourceName = input(doc, '');
            var sourceUrl = input(doc, '');
            manual.appendChild(field(doc, 'Price', price));
            manual.appendChild(field(doc, 'Currency', currency));
            manual.appendChild(field(doc, 'Trading date', observed));
            manual.appendChild(field(doc, 'Source name', sourceName));
            manual.appendChild(field(doc, 'Source link', sourceUrl));
            var useManual = el(doc, 'button', 'thesis-btn', 'Use this observation');
            useManual.type = 'button';
            useManual.addEventListener('click', function () {
                var amount = Number(price.value);
                if (!isFinite(amount) || price.value.trim() === '') { setMessage('Enter a numeric price.', 'bad'); return; }
                if (!/^\d{4}-\d{2}-\d{2}$/.test(observed.value)) { setMessage('Enter the trading date.', 'bad'); return; }
                if (!isSafeHttpUrl(sourceUrl.value.trim())) { setMessage('Enter an http(s) source link.', 'bad'); return; }
                state.currentQuote = {
                    providerSymbol: '',
                    instrument: thesis.ticker || 'Manual observation',
                    listingTicker: thesis.ticker || '',
                    exchange: state.quoteExchange === 'TSX' ? 'Toronto Stock Exchange' : 'United States',
                    price: amount,
                    currency: currency.value.trim(),
                    observedDate: observed.value,
                    observedTime: '',
                    timeZone: '',
                    adjusted: null,
                    adjustmentLabel: 'adjustment not verified',
                    timing: 'manual sourced observation',
                    source: sourceName.value.trim() || 'Manual source',
                    sourceUrl: sourceUrl.value.trim(),
                    origin: 'manual',
                    retrievedAt: nowIso()
                };
                state.quoteEntry = { status: 'available', error: '', observation: state.currentQuote, lastSuccess: state.currentQuote.retrievedAt };
                setMessage('Manual observation is on the card. Attach it to a journal note to keep that exact price.', 'warn');
                renderEditor();
            });
            manual.appendChild(useManual);
            card.appendChild(manual);
            parent.appendChild(card);
        }

        function renderSummary() {
            var t = state.open;
            var latest = latestJournalEntry(t.journal);
            editorEl.appendChild(el(doc, 'h2', '', t.title && t.title.trim() ? t.title : '(untitled)'));
            if (t.example && !t.readOnly) editorEl.appendChild(el(doc, 'p', 'thesis-banner', 'SAMPLE PREVIEW — not saved until you choose Save. Not real research.'));
            var statusLine = el(doc, 'p', state.dirty ? 'thesis-warn' : 'thesis-ok', t.readOnly ? 'Not saved (read-only example)' : state.dirty ? 'Unsaved changes' : 'Saved');
            statusLine.id = 'thesis-save-status';
            editorEl.appendChild(statusLine);
            if (t.readOnly) editorEl.appendChild(el(doc, 'p', 'thesis-banner', 'READ-ONLY EXAMPLE — built from Tenaz filings to show a filled workspace. It is not saved, holds no position and cannot be edited.'));
            var sections = root.KutunWorkspace ? root.KutunWorkspace.SECTIONS : [['overview', 'Overview'], ['evidence', 'Evidence'], ['impact', 'Impact map'], ['review', 'Review'], ['history', 'History']];
            if (state.detail === 'drivers') state.detail = 'impact';
            if (state.detail === 'news' || state.detail === 'risk') state.detail = 'evidence';
            if (state.detail === 'journal' || state.detail === 'catalysts' || state.detail === 'financials' || state.detail === 'valuation') state.detail = 'overview';
            var nav = el(doc, 'div', 'thesis-actions rs-sections');
            nav.setAttribute('role', 'tablist');
            sections.forEach(function (s) { nav.appendChild(sectionButton(s[0] === 'journal' && t.readOnly ? s[1] + ' (none)' : s[1], s[0])); });
            editorEl.appendChild(nav);
            var market = el(doc, 'details', 'rs-market');
            market.open = !!state.marketOpen;
            market.addEventListener('toggle', function () { state.marketOpen = market.open; });
            var quoteNote = state.currentQuote ? ('latest observation ' + (state.currentQuote.observedDate || state.currentQuote.date || 'dated')) : (state.eligibleQuote && state.eligibleQuote.ok ? ('eligible raw close ' + state.eligibleQuote.currency + ' ' + state.eligibleQuote.value + ' on ' + state.eligibleQuote.date) : 'no current quote stored');
            market.appendChild(el(doc, 'summary', '', 'Market context and quotes (' + quoteNote + ')'));
            renderMarketContext(market, t);
            editorEl.appendChild(market);
            var body = el(doc, 'div', 'rs-section-body');
            editorEl.appendChild(body);
            function paraInto(parent, label, value) {
                var p = el(doc, 'p', 'thesis-summary');
                p.appendChild(el(doc, 'strong', '', label + ': '));
                p.appendChild(doc.createTextNode(value || 'Not recorded'));
                parent.appendChild(p);
            }
            function para(label, value) { paraInto(body, label, value); }
            function claims(title, list) {
                body.appendChild(el(doc, 'h3', '', title));
                var any = false;
                (list || []).forEach(function (c) {
                    if (!c || !c.text) return;
                    any = true;
                    var card = el(doc, 'div', 'thesis-card rs-source');
                    var stance = title.indexOf('Contradict') === 0 ? 'Contradicting' : (title.indexOf('Unresolved') === 0 ? 'Unresolved' : 'Supporting');
                    card.appendChild(el(doc, 'span', 'rs-tag' + (c.kind === 'sourced' ? ' ok' : ' warn'), stance));
                    card.appendChild(el(doc, 'p', '', c.text));
                    card.appendChild(el(doc, 'p', 'thesis-note', 'Publication ' + (c.sourceDate || 'undated') + ' · Retrieval ' + String(c.retrievedAt || t.updatedAt || 'on file').slice(0, 10)));
                    if (c.sourceUrl) {
                        var link = el(doc, 'a');
                        fillLink(link, c.sourceUrl, 'Source');
                        card.appendChild(link);
                    }
                    if (c.note) card.appendChild(el(doc, 'p', 'thesis-note', c.note));
                    body.appendChild(card);
                });
                if (!any) body.appendChild(el(doc, 'p', 'thesis-note', 'None recorded.'));
            }
            var model = root.KutunWorkspace ? root.KutunWorkspace.valuationFor(t.ticker) : '';
            function openValuation(sub) {
                var b = el(doc, 'button', 'thesis-btn primary', 'Open in Valuation');
                b.type = 'button';
                b.addEventListener('click', function () {
                    Promise.resolve(root.switchTab && root.switchTab('valuation')).then(function () {
                        root.dispatchEvent(new CustomEvent('kutun-open-valuation', { detail: { ticker: t.ticker, section: sub } }));
                    });
                });
                body.appendChild(b);
            }
            var d = state.detail;
            if (d === 'impact') {
                body.appendChild(el(doc, 'p', 'rs-lead', 'Principal nodes first. Expand a node for evidence, assumptions, timing, and invalidation.'));
                renderImpactNodes(body, t);
            } else if (d === 'evidence') {
                claims('Supporting or sourced', (t.evidence || []).filter(function (c) { return c && c.kind === 'sourced' && String(c.text || '').indexOf('User belief') !== 0; }));
                claims('Unresolved beliefs', (t.evidence || []).filter(function (c) { return c && (c.kind !== 'sourced' || String(c.text || '').indexOf('User belief') === 0); }));
                claims('Contradicting or offsetting', t.counterevidence);
                var newsFold = el(doc, 'details', 'rs-fold');
                newsFold.appendChild(el(doc, 'summary', '', 'Related news'));
                renderNews(newsFold, t);
                body.appendChild(newsFold);
            } else if (d === 'review') {
                var reviewHost = el(doc, 'div', 'rs-review-host');
                reviewHost.id = 'thesis-review-host';
                body.appendChild(reviewHost);
                if (root.KutunReviewUI && root.KutunReviewUI.mountInto) root.KutunReviewUI.mountInto(reviewHost);
            } else if (d === 'history') {
                renderHistory(body, t);
                renderSavedReviews(body);
            } else {
                body.appendChild(el(doc, 'p', 'rs-lead', t.development || 'No thesis statement is recorded.'));
                body.appendChild(el(doc, 'h3', '', 'Principal drivers'));
                (t.drivers || []).slice(0, 3).forEach(function (driver) {
                    var card = el(doc, 'div', 'thesis-card');
                    card.appendChild(el(doc, 'strong', '', driver.metric || driver.id));
                    card.appendChild(el(doc, 'p', '', driver.evidence || 'Not recorded'));
                    body.appendChild(card);
                });
                if ((t.drivers || []).length > 3) {
                    var extra = el(doc, 'details', 'rs-fold');
                    extra.appendChild(el(doc, 'summary', '', 'Further recorded hypothesis'));
                    (t.drivers || []).slice(3).forEach(function (driver) {
                        extra.appendChild(el(doc, 'p', '', (driver.metric || driver.id) + ': ' + (driver.evidence || 'Not recorded')));
                    });
                    body.appendChild(extra);
                }
                para('Strongest counterargument', (t.counterevidence && t.counterevidence[0] && t.counterevidence[0].text) || t.invalidateConditions);
                para('Next catalyst', t.catalysts);
                para('Next review', t.nextReviewDate);
                var links = el(doc, 'div', 'thesis-actions');
                var hold = el(doc, 'button', 'thesis-btn', 'Open holding');
                hold.type = 'button';
                hold.addEventListener('click', function () { if (typeof root.switchTab === 'function') root.switchTab('portfolio'); });
                links.appendChild(hold);
                body.appendChild(links);
                if (model) openValuation('summary');
                var more = el(doc, 'details', 'rs-fold');
                more.appendChild(el(doc, 'summary', '', 'Beliefs, invalidation, and market context'));
                paraInto(more, 'Status', t.status);
                paraInto(more, 'Invalidation', t.invalidateConditions);
                paraInto(more, 'Latest decision', latest ? (latest.observationDate + ' — ' + decisionLabel(latest.decision)) : 'None');
                body.appendChild(more);
            }
            if (t.holding && (t.holding.label || t.holding.shares)) editorEl.appendChild(el(doc, 'p', 'thesis-note', 'A private holding is recorded on this thesis.'));
            if (t.readOnly) return;
            var edit = el(doc, 'button', 'thesis-btn primary', 'Edit');
            edit.type = 'button';
            edit.addEventListener('click', function () { state.viewRevisionId = ''; state.editing = true; renderEditor(); });
            editorEl.appendChild(edit);
            if (state.dirty) {
                var keep = el(doc, 'button', 'thesis-btn primary', 'Save');
                keep.type = 'button';
                keep.addEventListener('click', onSave);
                editorEl.appendChild(keep);
            }
            handoffActions(editorEl, t);
        }

        function renderEditor() {
            while (editorEl.firstChild) editorEl.removeChild(editorEl.firstChild);
            var tab = doc.getElementById('research');
            if (tab && tab.classList) tab.classList.toggle('ws-open', !!state.open);
            if (!state.open) {
                editorEl.appendChild(el(doc, 'p', 'thesis-note', 'Select a thesis or create one. Nothing here is loaded as real research.'));
                return;
            }
            var backBar = el(doc, 'div', 'rs-backbar');
            var backBtn = el(doc, 'button', 'thesis-btn', '← All theses');
            backBtn.type = 'button';
            backBtn.id = 'thesis-back';
            backBtn.addEventListener('click', function () {
                if (!guardDirty()) return;
                state.open = null;
                state.editing = false;
                state.viewRevisionId = '';
                try { if (session) session.removeItem(OPEN_KEY); } catch (e) { /* reopen hint only */ }
                renderList();
                renderEditor();
            });
            backBar.appendChild(backBtn);
            editorEl.appendChild(backBar);
            if (!state.editing) { renderSummary(); return; }
            var t = state.open;
            if (t.example) editorEl.appendChild(el(doc, 'p', 'thesis-banner', 'HYPOTHETICAL EXAMPLE — not real research. Claims stay assumptions until you replace them with sources you enter.'));
            var statusLine = el(doc, 'p', state.dirty ? 'thesis-warn' : 'thesis-ok', state.dirty ? 'Unsaved changes' : 'Saved');
            statusLine.id = 'thesis-save-status';
            editorEl.appendChild(statusLine);
            if (state.blocked) editorEl.appendChild(el(doc, 'p', 'thesis-bad', state.message));

            var title = input(doc, t.title);
            bindText(title, function (v) { t.title = v; });
            editorEl.appendChild(field(doc, 'Title', title));
            var ticker = input(doc, t.ticker);
            bindText(ticker, function (v) { t.ticker = v; });
            editorEl.appendChild(field(doc, 'Ticker, if you know it', ticker));
            var aliasBox = input(doc, (t.aliases || []).join(', '));
            bindText(aliasBox, function (v) {
                t.aliases = v.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
            });
            editorEl.appendChild(field(doc, 'Issuer or aliases, comma-separated', aliasBox));
            if (!Array.isArray(t.drivers) || !t.drivers.length) t.drivers = defaultDrivers();
            editorEl.appendChild(el(doc, 'h3', 'thesis-label', 'Pricing drivers'));
            renderDriverFlow(editorEl, t, true);
            var selectedDriver = t.drivers.filter(function (d) { return d.id === state.driverId; })[0] || t.drivers[0];
            if (selectedDriver) {
                function driverField(labelText, key, multiline) {
                    var node = multiline ? area(doc, selectedDriver[key]) : input(doc, selectedDriver[key]);
                    bindText(node, function (v) { selectedDriver[key] = v; });
                    editorEl.appendChild(field(doc, labelText, node));
                }
                driverField('Evidence', 'evidence', true);
                var obs = doc.createElement('input');
                obs.type = 'date';
                obs.className = 'thesis-field';
                obs.value = /^\d{4}-\d{2}-\d{2}$/.test(selectedDriver.observationDate) ? selectedDriver.observationDate : '';
                bindText(obs, function (v) { selectedDriver.observationDate = v; });
                editorEl.appendChild(field(doc, 'Observation date', obs));
                driverField('Assumption', 'assumption', true);
                driverField('Metric', 'metric', false);
                driverField('Timing', 'timing', false);
                driverField('Invalidation', 'invalidation', true);
                var dir = doc.createElement('select');
                dir.className = 'thesis-field';
                [['', 'Unset'], ['up', 'Up'], ['down', 'Down'], ['unclear', 'Unclear']].forEach(function (pair) {
                    var opt = doc.createElement('option');
                    opt.value = pair[0];
                    opt.textContent = pair[1];
                    if (pair[0] === selectedDriver.direction) opt.selected = true;
                    dir.appendChild(opt);
                });
                dir.addEventListener('change', function () { selectedDriver.direction = dir.value; state.dirty = true; });
                editorEl.appendChild(field(doc, 'Expected direction', dir));
                var kind = doc.createElement('select');
                kind.className = 'thesis-field';
                [['observation', 'Observation'], ['assumption', 'Assumption'], ['missing', 'Missing input']].forEach(function (pair) {
                    var opt = doc.createElement('option');
                    opt.value = pair[0];
                    opt.textContent = pair[1];
                    if (pair[0] === selectedDriver.inputState) opt.selected = true;
                    kind.appendChild(opt);
                });
                kind.addEventListener('change', function () { selectedDriver.inputState = kind.value; state.dirty = true; renderEditor(); });
                editorEl.appendChild(field(doc, 'What this step is', kind));
            }

            var status = doc.createElement('select');
            status.className = 'thesis-field';
            STATUSES.forEach(function (s) {
                var opt = doc.createElement('option');
                opt.value = s;
                opt.textContent = s;
                if (s === t.status) opt.selected = true;
                status.appendChild(opt);
            });
            status.addEventListener('change', function () { t.status = status.value; state.dirty = true; setMessage('Unsaved changes', 'warn'); renderList(); });
            editorEl.appendChild(field(doc, 'Status', status));

            function textField(labelText, key) {
                var node = key === 'nextReviewDate' ? doc.createElement('input') : area(doc, t[key]);
                if (key === 'nextReviewDate') { node.type = 'date'; node.className = 'thesis-field'; node.value = t[key] || ''; }
                bindText(node, function (v) { t[key] = v; });
                editorEl.appendChild(field(doc, labelText, node));
            }
            editorEl.appendChild(el(doc, 'h3', 'thesis-label', 'Situation'));
            textField('Initial development or anticipated policy', 'development');
            textField('Geographic exposure', 'geography');
            textField('Industry exposure', 'industryExposure');

            editorEl.appendChild(el(doc, 'h3', 'thesis-label', 'Causal chain'));
            editorEl.appendChild(el(doc, 'p', 'thesis-label', 'Ordered causal links (effect, then the economic mechanism)'));
            t.links.forEach(function (link, i) {
                var card = el(doc, 'div', 'thesis-card');
                card.appendChild(el(doc, 'div', 'thesis-label', orderLabel(i)));
                var effect = area(doc, link.effect);
                var mechanism = area(doc, link.mechanism);
                bindText(effect, function (v) { t.links[i].effect = v; });
                bindText(mechanism, function (v) { t.links[i].mechanism = v; });
                card.appendChild(field(doc, 'Effect', effect));
                card.appendChild(field(doc, 'Economic mechanism', mechanism));
                var row = el(doc, 'div', 'thesis-actions');
                if (i > 0) row.appendChild(moveBtn('Up', -1));
                if (i < t.links.length - 1) row.appendChild(moveBtn('Down', 1));
                var rm = el(doc, 'button', 'thesis-btn', 'Remove link');
                rm.type = 'button';
                rm.addEventListener('click', function () { t.links.splice(i, 1); state.dirty = true; renderEditor(); renderList(); });
                row.appendChild(rm);
                card.appendChild(row);
                editorEl.appendChild(card);
                function moveBtn(label, dir) {
                    var b = el(doc, 'button', 'thesis-btn', label);
                    b.type = 'button';
                    b.addEventListener('click', function () {
                        var j = i + dir;
                        var tmp = t.links[i];
                        t.links[i] = t.links[j];
                        t.links[j] = tmp;
                        state.dirty = true;
                        renderEditor();
                        renderList();
                    });
                    return b;
                }
            });
            var addLink = el(doc, 'button', 'thesis-btn', 'Add causal link');
            addLink.type = 'button';
            addLink.addEventListener('click', function () { t.links.push(emptyLink()); state.dirty = true; renderEditor(); renderList(); });
            editorEl.appendChild(addLink);

            textField('Potential beneficiaries', 'beneficiaries');
            textField('Adversely affected industries', 'adverselyAffected');
            textField('Expected timing', 'timing');
            textField('Catalysts', 'catalysts');

            editorEl.appendChild(el(doc, 'h3', 'thesis-label', 'Evidence and challenge'));
            renderClaims('Supporting evidence', 'evidence');
            renderClaims('Counterevidence', 'counterevidence');
            textField('What may already be reflected in market expectations (your note, not a market fact)', 'marketExpectations');
            textField('Observable conditions that support the thesis', 'supportConditions');
            textField('Observable conditions that invalidate the thesis', 'invalidateConditions');
            textField('Next review date', 'nextReviewDate');
            editorEl.appendChild(el(doc, 'h3', 'thesis-label', 'Private holding'));
            editorEl.appendChild(el(doc, 'p', 'thesis-note', 'Optional. Stays in this browser. Leave the trade date and cost basis blank until you enter them.'));
            var holding = t.holding || emptyHolding();
            function holdingField(labelText, key, kind) {
                var node = kind === 'date' ? doc.createElement('input') : input(doc, holding[key]);
                if (kind === 'date') { node.type = 'date'; node.className = 'thesis-field'; node.value = holding[key] || ''; }
                bindText(node, function (v) {
                    if (!t.holding) t.holding = emptyHolding();
                    t.holding[key] = v;
                    if (!t.holding.label && !t.holding.shares && !t.holding.tradeDate && !t.holding.costBasis) t.holding = null;
                });
                editorEl.appendChild(field(doc, labelText, node));
            }
            holdingField('Name you use for this position', 'label');
            holdingField('Shares', 'shares');
            holdingField('Trade date', 'tradeDate', 'date');
            holdingField('Cost basis', 'costBasis');
            renderJournal(editorEl, t);
            handoffActions(editorEl, t);

            var actions = el(doc, 'div', 'thesis-actions');
            var changeSummary = input(doc, '');
            changeSummary.id = 'thesis-change-summary';
            editorEl.appendChild(field(doc, 'Change summary for this save (optional)', changeSummary));
            var saveBtn = el(doc, 'button', 'thesis-btn primary', 'Save');
            saveBtn.type = 'button';
            saveBtn.id = 'thesis-save';
            saveBtn.addEventListener('click', onSave);
            var discard = el(doc, 'button', 'thesis-btn', 'Discard unsaved changes');
            discard.type = 'button';
            discard.addEventListener('click', function () {
                var found = state.saved.find(function (s) { return s.id === t.id; });
                state.open = found ? clone(found) : null;
                state.dirty = false;
                renderList();
                renderEditor();
            });
            actions.appendChild(saveBtn);
            actions.appendChild(discard);
            editorEl.appendChild(actions);

            function renderClaims(labelText, key) {
                editorEl.appendChild(el(doc, 'p', 'thesis-label', labelText + ' — mark each row sourced or assumption'));
                t[key].forEach(function (claim, i) {
                    var card = el(doc, 'div', 'thesis-card');
                    var kind = doc.createElement('select');
                    kind.className = 'thesis-field';
                    CLAIM_KINDS.forEach(function (k) {
                        var opt = doc.createElement('option');
                        opt.value = k;
                        opt.textContent = k;
                        if (k === claim.kind) opt.selected = true;
                        kind.appendChild(opt);
                    });
                    kind.addEventListener('change', function () {
                        claim.kind = kind.value;
                        if (claim.kind === 'assumption') claim.sourceUrl = '';
                        state.dirty = true;
                        renderEditor();
                        renderList();
                    });
                    card.appendChild(field(doc, 'Claim type', kind));
                    var text = area(doc, claim.text);
                    bindText(text, function (v) { claim.text = v; });
                    card.appendChild(field(doc, 'Claim', text));
                    if (claim.kind === 'sourced') {
                        var url = input(doc, claim.sourceUrl);
                        bindText(url, function (v) { claim.sourceUrl = v; });
                        card.appendChild(field(doc, 'Source URL (http or https, entered by you)', url));
                        if (claim.sourceUrl && !isSafeHttpUrl(claim.sourceUrl)) card.appendChild(el(doc, 'p', 'thesis-bad', 'This URL scheme is blocked and will not be saved as a link.'));
                        else if (usableHref(claim.sourceUrl)) {
                            var a = doc.createElement('a');
                            fillLink(a, claim.sourceUrl, claim.sourceUrl.trim());
                            card.appendChild(a);
                        }
                        var date = doc.createElement('input');
                        date.type = 'date';
                        date.className = 'thesis-field';
                        date.value = /^\d{4}-\d{2}-\d{2}$/.test(claim.sourceDate) ? claim.sourceDate : '';
                        bindText(date, function (v) { claim.sourceDate = v; });
                        card.appendChild(field(doc, 'Source date', date));
                    } else {
                        card.appendChild(el(doc, 'p', 'thesis-note', 'Assumption — not a sourced claim.'));
                    }
                    var note = input(doc, claim.note);
                    bindText(note, function (v) { claim.note = v; });
                    card.appendChild(field(doc, 'Short note', note));
                    var rm = el(doc, 'button', 'thesis-btn', 'Remove');
                    rm.type = 'button';
                    rm.addEventListener('click', function () { t[key].splice(i, 1); state.dirty = true; renderEditor(); renderList(); });
                    card.appendChild(rm);
                    editorEl.appendChild(card);
                });
                var addS = el(doc, 'button', 'thesis-btn', 'Add sourced claim');
                var addA = el(doc, 'button', 'thesis-btn', 'Add assumption');
                addS.type = 'button';
                addA.type = 'button';
                addS.addEventListener('click', function () { t[key].push(emptyClaim('sourced')); state.dirty = true; renderEditor(); renderList(); });
                addA.addEventListener('click', function () { t[key].push(emptyClaim('assumption')); state.dirty = true; renderEditor(); renderList(); });
                var row = el(doc, 'div', 'thesis-actions');
                row.appendChild(addS);
                row.appendChild(addA);
                editorEl.appendChild(row);
            }
        }

        function onSave() {
            if (!state.open) return;
            if (state.open.evidence.concat(state.open.counterevidence).some(function (c) { return c.kind === 'sourced' && c.sourceUrl && !isSafeHttpUrl(c.sourceUrl); })) {
                setMessage('Save blocked: a source URL is not http(s). Clear it or replace it. Stored theses were not changed.', 'bad');
                return;
            }
            var summaryInput = doc.getElementById('thesis-change-summary');
            var result = commitSave(state.saved, state.open, storage, nowIso(), summaryInput ? summaryInput.value : '');
            if (!result.ok) {
                state.blocked = true;
                setMessage('Save failed (' + result.error + '). The existing saved collection was not replaced.', 'bad');
                return;
            }
            state.saved = result.saved;
            state.open = result.open;
            state.dirty = false;
            state.blocked = false;
            state.editing = false;
            state.viewRevisionId = '';
            try { if (session) session.setItem(OPEN_KEY, state.open.id); } catch (e) { /* ignore */ }
            renderList();
            renderEditor();
            setMessage('Saved', 'ok');
        }

        function openNew(thesis) {
            if (!guardDirty()) return;
            state.open = thesis;
            state.dirty = true;
            state.editing = true;
            renderList();
            renderEditor();
            setMessage('Unsaved changes', 'warn');
        }

        var tenazBtn = doc.getElementById('thesis-tenaz-example');
        if (tenazBtn && root.KutunWorkspace) tenazBtn.addEventListener('click', openTenazExample);
        [['thesis-filter-status', 'status'], ['thesis-filter-sector', 'sector'], ['thesis-filter-review', 'review'], ['thesis-sort', 'sort']].forEach(function (pair) {
            var node = doc.getElementById(pair[0]);
            if (!node) return;
            node.addEventListener('change', function () { state.filters[pair[1]] = node.value; renderList(); });
        });
        doc.getElementById('thesis-new').addEventListener('click', function () {
            openNew(blankThesis(nowIso(), createId()));
        });
        doc.getElementById('thesis-example').addEventListener('click', function () {
            openNew(sampleProducerThesis(nowIso(), createId()));
        });
        var searchBox = doc.getElementById('thesis-search');
        if (searchBox) searchBox.addEventListener('input', function () { state.query = searchBox.value; renderList(); });
        var backupBtn = doc.getElementById('thesis-backup');
        var backupPanel = doc.getElementById('thesis-backup-panel');
        if (backupBtn && backupPanel) backupBtn.addEventListener('click', function () { backupPanel.hidden = !backupPanel.hidden; });
        var caseBtn = doc.getElementById('thesis-open-case');
        if (caseBtn) caseBtn.addEventListener('click', function () {
            if (typeof root.showMacroView === 'function') root.showMacroView('geo');
        });
        doc.getElementById('thesis-export').setAttribute('data-explicit-download', 'backup');
        doc.getElementById('thesis-export').addEventListener('click', function (ev) {
            if (!mayStartDownload(ev, 'backup')) return;
            var exp = exportDocument(state.saved, nowIso());
            if (!exp.ok) {
                if (previewEl) previewEl.textContent = 'Export blocked: ' + exp.errors.join('; ');
                return;
            }
            var a = doc.createElement('a');
            a.href = URL.createObjectURL(new Blob([exp.text], { type: 'application/json' }));
            a.download = exp.filename;
            a.click();
            URL.revokeObjectURL(a.href);
        });

        function showPreview(text) {
            state.previewText = text;
            while (previewEl.firstChild) previewEl.removeChild(previewEl.firstChild);
            var preview = previewImport(state.saved, text);
            if (!preview.ok) {
                previewEl.appendChild(el(doc, 'p', 'thesis-bad', 'Import rejected. Saved theses were not changed. ' + preview.errors.join('; ')));
                state.previewText = null;
                return;
            }
            previewEl.appendChild(el(doc, 'p', 'thesis-note', 'Preview: ' + preview.theses.length + ' theses. New: ' + preview.added.length + '. Duplicates: ' + preview.duplicates.length + '. Nothing is written until you choose.'));
            preview.duplicates.forEach(function (d) {
                previewEl.appendChild(el(doc, 'p', 'thesis-warn', 'Duplicate ' + d.id + ' — saved "' + d.existingTitle + '" / incoming "' + d.incomingTitle + '"'));
            });
            var skip = el(doc, 'button', 'thesis-btn', 'Import new, skip duplicates');
            var replace = el(doc, 'button', 'thesis-btn', 'Replace duplicates');
            var cancel = el(doc, 'button', 'thesis-btn', 'Cancel import');
            skip.type = 'button';
            replace.type = 'button';
            cancel.type = 'button';
            skip.addEventListener('click', function () { runImport('skip'); });
            replace.addEventListener('click', function () { runImport('replace'); });
            cancel.addEventListener('click', function () { state.previewText = null; while (previewEl.firstChild) previewEl.removeChild(previewEl.firstChild); });
            var row = el(doc, 'div', 'thesis-actions');
            row.appendChild(skip);
            if (preview.duplicates.length) row.appendChild(replace);
            row.appendChild(cancel);
            previewEl.appendChild(row);
        }

        function runImport(mode) {
            if (!state.previewText) return;
            if (!guardDirty()) return;
            var applied = applyImport(state.saved, state.previewText, mode);
            if (!applied.ok) {
                previewEl.appendChild(el(doc, 'p', 'thesis-bad', applied.error + ' Saved theses were not changed.'));
                return;
            }
            var written = saveCollection(storage, applied.theses);
            if (!written.ok) {
                previewEl.appendChild(el(doc, 'p', 'thesis-bad', 'Import was not stored (' + written.error + '). Saved theses were not changed.'));
                return;
            }
            state.saved = written.theses;
            state.previewText = null;
            while (previewEl.firstChild) previewEl.removeChild(previewEl.firstChild);
            previewEl.appendChild(el(doc, 'p', 'thesis-ok', 'Import stored. Added ' + applied.added + ', replaced ' + applied.replaced + ', skipped ' + applied.skipped + '.'));
            renderList();
        }

        doc.getElementById('thesis-import-file').addEventListener('change', function (ev) {
            var file = ev.target.files && ev.target.files[0];
            ev.target.value = '';
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () { showPreview(String(reader.result || '')); };
            reader.onerror = function () {
                while (previewEl.firstChild) previewEl.removeChild(previewEl.firstChild);
                previewEl.appendChild(el(doc, 'p', 'thesis-bad', 'Could not read that file. Saved theses were not changed.'));
            };
            reader.readAsText(file);
        });

        var loaded = readStored(storage);
        if (!loaded.ok) {
            state.blocked = true;
            state.message = loaded.error + '. Save will not overwrite it until the stored value can be read.';
            listEl.appendChild(el(doc, 'p', 'thesis-bad', state.message));
        } else {
            state.saved = loaded.theses;
            var openId = null;
            try { openId = session ? session.getItem(OPEN_KEY) : null; } catch (e) { openId = null; }
            var reopen = state.saved.find(function (t) { return t.id === openId; });
            if (reopen) {
                state.open = clone(reopen);
                state.quoteExchange = (reopen.ticker || '').trim().toUpperCase() === 'IBM' ? 'US' : 'TSX';
                state.dirty = false;
                state.editing = false;
            }
            renderList();
            renderEditor();
        }
        if (root.fetch) {
            root.fetch('data/private/reviews.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (docu) {
                var rows = (docu && docu.reviews) || [];
                var last = rows.length ? rows[rows.length - 1] : null;
                state.lastReviewAt = last ? String(last.savedAt || '').slice(0, 10) : '';
                renderList();
            }).catch(function () { /* list stays without a last-review date */ });
        }
        if (root.fetch && root.KutunQuote) {
            Promise.all([
                root.fetch('model/tnz-market.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; }),
                root.fetch('model/tenaz-data.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; })
            ]).then(function (pair) {
                var filed = pair[1] && pair[1].market && pair[1].market.price;
                state.eligibleQuote = root.KutunQuote.select(pair[0], filed, null, new Date().toISOString());
                if (state.open) renderEditor();
            });
        }
        var fileReady = Promise.resolve();
        if (root.fetch && !state.blocked) {
            fileReady = root.fetch(THESIS_FILE, { cache: 'no-store' }).then(function (res) {
                if (res.status === 404) return { missing: true };
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            }).then(function (fileDoc) {
                if (!fileDoc) return;
                if (fileDoc.missing) {
                    var preview = migrationPreview({ schema: THESIS_FILE_SCHEMA, theses: [] }, state.saved);
                    if (preview.import && noteEl) {
                        var b = el(doc, 'button', 'thesis-btn', 'Import browser theses into the private file');
                        b.type = 'button';
                        b.addEventListener('click', function () {
                            var body = { schema: THESIS_FILE_SCHEMA, theses: state.saved.filter(function (t) { return !t.example && !t.readOnly; }) };
                            root.fetch('/import-private-thesis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); }).then(function (out) {
                                if (noteEl) noteEl.textContent = out.ok ? ('Imported ' + out.count + ' thesis record(s) into data/private/thesis.json. That file is now the source.') : ('Import refused. ' + ((out.errors || []).join('; ') || out.error || ''));
                            }).catch(function () { if (noteEl) noteEl.textContent = 'Import did not reach the server. Restart py material_feed.py --serve 8765 and try again. Nothing was overwritten.'; });
                        });
                        noteEl.appendChild(el(doc, 'span', '', ' ' + preview.reason + ' '));
                        noteEl.appendChild(b);
                    }
                    return;
                }
                var check = validatePrivateThesis(fileDoc);
                if (!check.ok) { if (noteEl) noteEl.textContent = 'The private thesis file was rejected: ' + check.errors.join('; ') + '. Browser theses were left as they are.'; return; }
                state.saved = check.theses;
                saveCollection(storage, check.theses);
                renderList();
                renderEditor();
                if (noteEl) noteEl.textContent = 'Loaded ' + check.theses.length + ' thesis record(s) from data/private/thesis.json.';
            }).catch(function () { /* the browser copy remains usable */ });
        }
        fetch('world/ai-infra-case.json', { cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(function (data) {
            state.caseMeta = {
                id: data.id,
                title: data.title,
                keys: (data.instruments || []).map(function (ins) { return ins.ticker; }).filter(Boolean)
            };
            renderDesk();
        }).catch(function () { /* the desk still lists theses */ });
        loadNewsCache();
        loadQuoteCache(function () { if (state.open) renderEditor(); });
        root.KutunThesis.noteLastReview = function (day) {
            state.lastReviewAt = day || state.lastReviewAt;
            renderList();
        };
        // Opens the notes for a holding once the private file has been read. The ticker is used when the position has no note id.
        root.KutunThesis.openFor = function (id, ticker) {
            return fileReady.then(function () {
                var own = state.saved.filter(function (t) { return !t.example && (id ? t.id === id : (t.ticker || '').trim().toUpperCase() === ticker); })[0];
                return own ? root.KutunThesis.openSaved(own.id) : false;
            });
        };
        root.KutunThesis.openSaved = function (id, section) {
            var found = state.saved.filter(function (t) { return t.id === id; })[0];
            if (!found) {
                var loaded = readStored(storage);
                if (loaded.ok) {
                    state.saved = loaded.theses;
                    found = state.saved.filter(function (t) { return t.id === id; })[0];
                }
            }
            if (!found) return false;
            state.open = clone(found);
            state.dirty = false;
            state.editing = false;
            if (section) state.detail = section;
            try { if (session) session.setItem(OPEN_KEY, id); } catch (e) { /* hint only */ }
            renderList();
            renderEditor();
            return true;
        };
    }

    var PERSONAL_TENAZ_ID = 'personal-tenaz-2026-12-16';

    function personalTenazThesis(iso) {
        var t = blankThesis(iso, PERSONAL_TENAZ_ID);
        t.example = false;
        t.readOnly = false;
        t.title = 'Tenaz Energy: personal thesis for the 14 Dec 2026 purchase';
        t.ticker = 'TNZ';
        t.aliases = ['tsx:TNZ', 'Tenaz Energy'];
        t.status = 'monitoring';
        t.geography = 'Netherlands gas (TTF) and Canada';
        t.industryExposure = 'Energy: European natural gas';
        t.development = 'Recorded on 16 Dec 2026 as the rationale recalled for a purchase on 14 Dec 2026. These are user beliefs pending verification. They are not a journal written on the purchase date. 2P means proved plus probable reserves. 2C means best-estimate contingent resources. Neither a resource volume nor executive share ownership establishes investment value.';
        t.timing = 'Through the 2026 reserve report and the 2027 production year. Not a price target.';
        t.catalysts = 'Year-end 2026 reserves; 2027 wells; hedge roll-off; a sourced change in European gas supply.';
        t.beneficiaries = 'Unhedged Netherlands gas volumes, if TTF rises and the volumes are produced.';
        t.adverselyAffected = 'European gas buyers, and Tenaz equity if hedges, tax, or funding absorb the price move.';
        t.links = [
            { effect: 'A supply shock reaches TTF', mechanism: 'User belief: European security tension or a Middle East shipping disruption reduces alternative gas supply. This pass did not verify a December 2026 NATO operational fact. Serica\'s 6 Aug 2026 half-year report described Strait of Hormuz constraints as a first-half 2026 price influence. That is not a December 2026 fact.' },
            { effect: 'TTF reaches realized prices only on unhedged volumes', mechanism: 'Q4 2026 is about 72% hedged and 2027 about 48% hedged at strikes well below recent spot. The same shock is not applied again to hedged volumes.' },
            { effect: 'Cash flow, tax, and the equity bridge', mechanism: 'Higher unhedged realized prices raise field cash flow, then cash tax (Netherlands CIT and state profit share, Canada if the loss pool is used up) and the financing bridge. Demand destruction, other LNG supply, storage, policy intervention, a higher discount rate, and abandonment are offsets, not a second copy of the price shock.' }
        ];
        t.evidence = [
            { kind: 'sourced', text: '2P reserves 91.7 MMboe and separate contingent resources at 31 Dec 2025. 2C is not proved reserves.', sourceUrl: 'https://www.tenazenergy.com/reports-and-filings', sourceDate: '2026-03-11', note: 'AIF 2025. Volume is not value.' },
            { kind: 'sourced', text: 'At 8 Dec 2025, directors and officers owned 5.2 million common shares (16.3% basic). They no longer held warrants or stock options. Another 3.0 million shares were issuable under DSUs, RSUs, PSUs, and other warrants. Awards are not the same as shares bought with personal capital.', sourceUrl: 'https://www.newsfilecorp.com/release/277365/TENAZ-ENERGY-CORP.-ANNOUNCES-EXERCISE-OF-WARRANTS-AND-OPTIONS-INCREASING-DIRECTOR-AND-OFFICER-SHARE-OWNERSHIP', sourceDate: '2025-12-08', note: 'Company release. Not a later SEDI extract.' },
            { kind: 'assumption', text: 'User belief, recalled 16 Dec 2026: European energy security and Russia/NATO tension may support demand for non-Russian gas. Not verified as a December 2026 operational fact in this pass.', sourceUrl: '', sourceDate: '2026-12-16', note: 'Belief, not a sourced event.' },
            { kind: 'sourced', text: 'User belief, recalled 16 Dec 2026: Middle East shipping disruption may tighten LNG and support TTF. The sourced shipping reference on file is Serica\'s H1 2026 comment, not a December observation.', sourceUrl: 'https://www.serica-energy.com/media/vx1buftj/serica-2026-hy-results-final.pdf', sourceDate: '2026-08-06', note: 'H1 2026 company commentary. The December belief itself is not this source.' }
        ];
        t.counterevidence = [
            { kind: 'sourced', text: 'Hedges, demand destruction, other LNG, storage, and policy can offset a TTF spike. The model already contains the hedge book; do not add the same price shock twice.', sourceUrl: '', sourceDate: '2026-11-04', note: 'Q3 2026 hedge table.' },
            { kind: 'sourced', text: 'Cash tax and the abandonment tail can absorb cash flow even if the gas price is higher.', sourceUrl: '', sourceDate: '2026-12-16', note: 'Model tax schedule, assumption-dependent.' }
        ];
        t.marketExpectations = 'The observed market price and the model value are different numbers. See Valuation for the market-implied TTF shift. This thesis does not set a target.';
        t.supportConditions = 'A dated primary update that 2P or 2C moved for an economic reason the model can represent, or a sourced TTF move that survives the hedge book.';
        t.invalidateConditions = '2027 volumes miss guidance; TTF falls through the hedge strikes; a primary filing shows director and officer common-share ownership materially reduced; or the tax and funding bridge consumes the unhedged cash flow.';
        t.nextReviewDate = '2027-03-31';
        t.holding = {
            label: 'Tenaz Energy TSX:TNZ user-reported',
            shares: '10',
            tradeDate: '2026-12-14',
            costBasis: 'CAD 42.17 execution; consideration CAD 421.70; fees unknown, not assumed zero'
        };
        t.drivers = [
            { id: 'reserves', step: 'development', branch: 'main', evidence: 'User hypothesis: 2P and 2C may support later development. Sourced opening point is the AIF at 31 Dec 2025, not a 2026 update.', observationDate: '2026-12-16', assumption: 'Development still has to be drilled, funded, and taxed. Volume is not value.', metric: '2P and 2C', direction: 'unclear', timing: 'Year-end 2026 reserve report', invalidation: 'Revisions down, or development capital that does not add flowing barrels.', inputState: 'assumption' },
            { id: 'ownership', step: 'valuation', branch: 'main', evidence: 'User hypothesis: executive ownership may align management. Primary disclosure: 5.2 million common shares at 8 Dec 2025. Options and warrants held by directors and officers were exercised or gone. DSUs, RSUs, and PSUs are not common shares.', observationDate: '2025-12-08', assumption: 'Alignment is not a cash-flow input and is not a valuation by itself.', metric: 'common shares owned', direction: 'unclear', timing: 'Next information circular', invalidation: 'A later primary filing shows the common-share stake sold down.', inputState: 'observation' },
            { id: 'security', step: 'operating', branch: 'main', evidence: 'User hypothesis: European security and Russia/NATO tension may support alternative gas demand. Not verified here as a December 2026 fact.', observationDate: '2026-12-16', assumption: 'Path: event, then gas demand, then TTF, then unhedged realized price. Demand destruction and storage work the other way.', metric: 'TTF', direction: 'up', timing: 'Unspecified; not a forecast', invalidation: 'TTF does not rise, or hedges cover the volume.', inputState: 'assumption' },
            { id: 'lng', step: 'operating', branch: 'offset', evidence: 'User hypothesis: Middle East shipping disruption may tighten LNG. Sourced related comment is Serica H1 2026, not December 2026.', observationDate: '2026-08-06', assumption: 'Other LNG supply, policy intervention, and higher financing costs are offsets. Do not apply this shock on top of the security driver if both are the same TTF move.', metric: 'TTF', direction: 'up', timing: 'Unspecified', invalidation: 'Shipping normalizes or other supply replaces the barrels.', inputState: 'assumption' }
        ];
        return t;
    }

    function savePersonalTenaz(storage, iso) {
        var loaded = readStored(storage);
        if (!loaded.ok) return { ok: false, error: loaded.error, saved: false };
        if (loaded.theses.some(function (t) { return t.id === PERSONAL_TENAZ_ID; })) return { ok: true, already: true, saved: true };
        var thesis = personalTenazThesis(iso);
        var written = commitSave(loaded.theses, thesis, storage, iso, 'Personal Tenaz thesis from the purchase rationale, recorded as recalled. Not a 14 Dec journal entry.');
        if (!written.ok) return { ok: false, error: written.error, saved: false };
        return { ok: true, already: false, saved: true, id: PERSONAL_TENAZ_ID };
    }

    root.KutunThesis = {
        SCHEMA: SCHEMA,
        STORAGE_KEY: STORAGE_KEY,
        STATUSES: STATUSES,
        blankThesis: blankThesis,
        hypotheticalExample: hypotheticalExample,
        createId: createId,
        nowIso: nowIso,
        isSafeHttpUrl: isSafeHttpUrl,
        usableHref: usableHref,
        fillText: fillText,
        fillLink: fillLink,
        validateThesis: validateThesis,
        validateDocument: validateDocument,
        parseDocument: parseDocument,
        exportDocument: exportDocument,
        previewImport: previewImport,
        applyImport: applyImport,
        readStored: readStored,
        saveCollection: saveCollection,
        commitSave: commitSave,
        emptyJournalEntry: emptyJournalEntry,
        emptyHolding: emptyHolding,
        sortJournal: sortJournal,
        latestJournalEntry: latestJournalEntry,
        thesisMarkdown: thesisMarkdown,
        readCaseJournal: readCaseJournal,
        saveCaseJournal: saveCaseJournal,
        appendCaseJournal: appendCaseJournal,
        readCaseJournalBrowser: readCaseJournalBrowser,
        appendCaseJournalBrowser: appendCaseJournalBrowser,
        decisionLabel: decisionLabel,
        buildReviewDesk: buildReviewDesk,
        reviewDateOf: reviewDateOf,
        quoteFreshness: quoteFreshness,
        previousWeekday: previousWeekday,
        sampleProducerThesis: sampleProducerThesis,
        PERSONAL_TENAZ_ID: PERSONAL_TENAZ_ID,
        personalTenazThesis: personalTenazThesis,
        savePersonalTenaz: savePersonalTenaz,
        validatePrivateThesis: validatePrivateThesis,
        migrationPreview: migrationPreview,
        THESIS_FILE_SCHEMA: THESIS_FILE_SCHEMA,
        attachRevision: attachRevision,
        readRevision: readRevision,
        compareThesis: compareThesis,
        mayStartDownload: mayStartDownload,
        mount: mount
    };

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () { mount(document); });
    }
    if (typeof module === 'object' && module.exports) module.exports = root.KutunThesis;
})(typeof window !== 'undefined' ? window : globalThis);
