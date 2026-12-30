'use strict';

const S = require('../model/dcf-schedule.js');
const SU = require('../model/suncor-model.js');
const SD = require('../model/suncor-data.json');
const CNQ = require('../model/cnq-model.js');
const CD = require('../model/cnq-data.json');
const T = require('../model/tenaz-model.js');
const TD = require('../model/tenaz-data.json');
const Opp = require('../model/opportunity.js');
const GS = require('../model/tenaz-growth-data.json');

let passed = 0;
let failed = 0;
function assert(desc, cond) {
    if (cond) { console.log('  ✓  ' + desc); passed++; }
    else { console.error('  ✗  ' + desc); failed++; }
}

const tenaz = T.evaluate(TD, T.buildDefaultInputs(TD));
const tenazBear = T.evaluate(TD, (function () {
    var inputs = T.buildDefaultInputs(TD);
    T.KEYS.forEach(function (k) { inputs.series.ttf[k] *= 0.75; });
    inputs.series.capitalEfficiency = {};
    T.KEYS.forEach(function (k) { inputs.series.capitalEfficiency[k] = 24; });
    inputs.scalars.nlBaseDecline = 0.22;
    return inputs;
})());
const tenazSched = S.tenaz(tenaz);
const tenazBearSched = S.tenaz(tenazBear);
assert('Tenaz schedule UFCF matches the engine identity', tenazSched.reconcile.ufcfOk);
assert('Tenaz discounted cash flows equal enterprise value', tenazSched.reconcile.pvOk);
assert('Tenaz bridge equals the displayed per-share value', tenazSched.reconcile.bridgeOk && Math.abs(tenazSched.bridge.perShare - tenaz.commonPerShare) < 1e-9);
assert('Tenaz Bear selection changes the schedule value', Math.abs(tenazBearSched.bridge.perShare - tenazSched.bridge.perShare) > 0.01);
assert('Tenaz has no invented terminal annuity', tenazSched.bridge.terminal == null && tenazSched.bridge.pvTerminal == null);

['bear', 'base', 'bull'].forEach(function (id) {
    var su = S.suncor(SU.runAll(SD, 99.65).scenarios[id]);
    var cnq = S.cnq(CNQ.runAll(CD, 67.25).scenarios[id]);
    assert(id + ' Suncor UFCF reconciles', su.reconcile.ufcfOk);
    assert(id + ' Suncor PV reconciles to enterprise value', su.reconcile.pvOk);
    assert(id + ' Suncor bridge reconciles to per share', su.reconcile.bridgeOk);
    assert(id + ' CNQ UFCF reconciles', cnq.reconcile.ufcfOk);
    assert(id + ' CNQ PV reconciles to enterprise value', cnq.reconcile.pvOk);
    assert(id + ' CNQ bridge reconciles to per share', cnq.reconcile.bridgeOk);
});

const suAll = SU.runAll(SD, 99.65);
const cnqAll = CNQ.runAll(CD, 67.25);
assert('Suncor Base schedule matches Overview present value', Math.abs(S.suncor(suAll.scenarios.base).bridge.perShare - suAll.methods.dcf.base) < 1e-9);
assert('CNQ Base schedule matches Overview present value', Math.abs(S.cnq(cnqAll.scenarios.base).bridge.perShare - cnqAll.methods.dcf.base) < 1e-9);
assert('Suncor scenario selection changes present value', Math.abs(suAll.scenarios.bear.perShare - suAll.scenarios.bull.perShare) > 1);
assert('CNQ scenario selection changes present value', Math.abs(cnqAll.scenarios.bear.perShare - cnqAll.scenarios.bull.perShare) > 1);
assert('Suncor buybacks are not added to retained-holder dividends', suAll.scenarios.base.horizons[5].returns.dividendsPerShare > 0 && suAll.quality.checks.filter(function (c) { return c.id === 'no-double-distribution'; })[0].ok);
assert('CNQ buybacks are not added to retained-holder dividends', cnqAll.scenarios.base.horizons[5].returns.dividendsPerShare > 0 && cnqAll.quality.checks.filter(function (c) { return c.id === 'no-double-distribution'; })[0].ok);
assert('missing price leaves Suncor returns uncalculated', SU.runAll(SD, null).scenarios.base.presentReturn.ok === false);
assert('missing price leaves CNQ returns uncalculated', CNQ.runAll(CD, null).scenarios.base.presentReturn.ok === false);

const opp = Opp.build({
    tenazData: TD, tenazGrowth: GS, tenazPrice: 46.72, tenazDate: '2026-12-29',
    suncorData: SD, suncorPrice: 99.65, suncorDate: '2026-12-29',
    cnqData: CD, cnqPrice: 67.25, cnqDate: '2026-12-29'
});
assert('comparison present values stay separate from future returns', opp.SU.present.base < 100 && opp.SU.returns[5].base.perShare > opp.SU.present.base);
assert('Tenaz comparison does not treat a price return as a dividend-inclusive total return', opp.TNZ.returnsComplete === false && opp.TNZ.returns[3].base.annualized == null);
assert('Suncor and CNQ annualized returns use the same horizon definition', [3, 5].every(function (n) {
    return ['SU', 'CNQ'].every(function (id) {
        var block = opp[id].returns[n].base;
        return Math.abs(Math.pow(1 + block.total, 1 / n) - 1 - block.annualized) < 1e-9;
    });
}));
assert('comparison records methodology differences', opp.TNZ.methodology.indexOf('12%') >= 0 && opp.SU.methodology.indexOf('14-year') >= 0 && opp.CNQ.methodology.indexOf('21-year') >= 0);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
