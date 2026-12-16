'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const W = require('../model/wacc.js');
const C = require('../model/case-screen.js');

const ke = W.costOfEquity(0.0356, 1, 0.0423, 0);
assert.ok(Math.abs(ke - 0.0779) < 1e-9);
const weights = W.capitalWeights(1393.3, 366.1);
assert.ok(weights.ok && weights.equity > 0.7 && weights.equity < 0.85);
const rate = W.wacc(ke, 0.12, 0, weights.equity);
assert.ok(rate > ke && rate < 0.12);

const missingBeta = W.estimate({ equityValue: 1393.3, debtValue: 366.1 });
assert.strictEqual(missingBeta.accurate, false);
assert.strictEqual(missingBeta.status, 'provisional');
assert.ok(missingBeta.waccRange[0] < missingBeta.waccRange[1]);
assert.ok(/not an accurate WACC/.test(missingBeta.label));
const withBeta = W.estimate({ equityValue: 100, debtValue: 0, beta: 1, costOfDebt: 0.12, costOfDebtIsYield: false });
assert.strictEqual(withBeta.accurate, false);
const forced = W.estimate({ equityValue: 100, debtValue: 50, beta: 1, costOfDebt: 0.08, costOfDebtIsYield: true, taxShield: 0.2, extraPremium: 0, riskFree: 0.03, erp: 0.04 });
assert.strictEqual(forced.gaps.length === 0, false);

const quote = C.eligibleQuote({ price: { value: 42.11, date: '2026-12-15', currency: 'CAD', source: 'TMX' } });
assert.strictEqual(quote.value, 42.11);
assert.strictEqual(quote.date, '2026-12-15');
assert.ok(/not a live quote/.test(quote.status));

const vermilion = C.peerCoverage({ name: 'Vermilion', confirmed: true, currency: 'CAD', marketCap: 2896.3, netDebt: 1165.4, ffo: 941.2, fcf: 358.8, ebitda: null, productionPeriod: 'nine-month 2026 average, not LTM' });
assert.ok(Math.abs(vermilion.enterpriseValue - (2896.3 + 1165.4)) < 1e-6);
assert.ok(vermilion.eligible.some(function (s) { return s.indexOf('EV/FFO') === 0; }));
assert.ok(vermilion.exclusions.some(function (s) { return s.indexOf('EBITDA') === 0; }));
assert.ok(vermilion.exclusions.some(function (s) { return /not labelled LTM/.test(s); }));

const harbour = C.peerCoverage({ name: 'Harbour', confirmed: false, currency: 'USD', ebitdax: 6800, productionPeriod: 'Q1-Q3 2026, not LTM' });
assert.strictEqual(harbour.enterpriseValue, null);
assert.ok(harbour.exclusions.some(function (s) { return /EBITDAX/.test(s); }));
assert.ok(harbour.exclusions.some(function (s) { return /not labelled LTM/.test(s); }));

const hit = C.oneVariable(function (x) { return 10 + x; }, 42, -40, 80);
assert.ok(hit.ok && Math.abs(hit.value - 32) < 0.05);
const miss = C.oneVariable(function (x) { return x; }, 100, -40, 80);
assert.strictEqual(miss.ok, false);

const packet = C.researchPacket({ question: 'Q', quote: quote, investigation: [['What I believe', 'A belief']], includePrivate: false, privateText: 'CAD 421.70 secret' });
assert.ok(packet.indexOf('CAD 421.70') < 0);
assert.ok(/omitted/.test(packet));
const priv = C.researchPacket({ includePrivate: true, privateText: 'CAD 421.70 secret', quote: quote });
assert.ok(priv.indexOf('CAD 421.70 secret') >= 0);

const draft = C.previewReview('Findings\nA finding\nEvidence references\nA source\n');
assert.strictEqual(draft.appliesToModel, false);
assert.ok(/A finding/.test(draft.sections.Findings));
const thesis = { id: 't', evidence: [{ kind: 'sourced', text: 'keep' }], reviews: [] };
const next = C.acceptReviewDraft(thesis, draft, '2026-12-16T00:00:00Z');
assert.strictEqual(next.evidence[0].text, 'keep');
assert.strictEqual(next.reviews.length, 1);
assert.strictEqual(thesis.reviews.length, 0);

const code = fs.readFileSync(path.join(__dirname, '..', 'thesis.js'), 'utf8');
const sandbox = { console: console, URL: URL, crypto: crypto };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'thesis.js' });
const T = sandbox.KutunThesis;
const preview = T.migrationPreview({ schema: 'kutun_thesis_v1', theses: [{ id: 'already' }] }, [{ id: 'browser', example: false }]);
assert.strictEqual(preview.import, false);
const empty = T.migrationPreview({ schema: 'kutun_thesis_v1', theses: [] }, [{ id: 'browser', example: false, readOnly: false }]);
assert.strictEqual(empty.import, true);
const dup = T.validatePrivateThesis({ schema: 'kutun_thesis_v1', theses: [{ id: 'a' }, { id: 'a' }] });
assert.strictEqual(dup.ok, false);

const quiet = T.thesisMarkdown(T.personalTenazThesis('2026-12-16'), { includePrivate: false });
assert.ok(quiet.indexOf('421.70') < 0);

console.log('decision workspace tests passed');
