import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { benchmarkForDate, compareScenarios, heatingEstimate, ukDate } from '../assets/js/energy.js';
import { readContentData } from '../scripts/lib/content-data.mjs';
import { assetManifest } from '../scripts/lib/versioned-assets.mjs';

const rated = {
  basis: 'rated', watts: 2000, hoursPerDay: 4, daysPerWeek: 7,
  dutyFraction: 1, days: 30, ratePence: 26
};
const tariffs = JSON.parse(fs.readFileSync('data/energy-rates.json', 'utf8'));
const records = [tariffs.currentPeriod, ...tariffs.upcoming];

test('partial weeks preserve hourly and daily figures and scale both period totals', () => {
  const r = heatingEstimate({...rated, days:14, daysPerWeek:3, dutyFraction:0.5});
  assert.equal(r.hourlyKwh, 1);
  assert.equal(r.hourlyGBP, 0.26);
  assert.equal(r.dailyKwh, 4);
  assert.equal(r.kwh, 24);
  assert.equal(r.fullPowerKwh, 48);
  assert.equal(r.costGBP.toFixed(2), '6.24');
  assert.equal(r.fullPowerCostGBP.toFixed(2), '12.48');
  assert.equal(heatingEstimate({...rated,daysPerWeek:0}).kwh, 0);
});

test('meter readings ignore inactive rated fields and a partial week is not applied twice', () => {
  const r = heatingEstimate({
    ...rated, basis:'measured', measuredKwh:12, measuredDays:3, daysPerWeek:2,
    hoursPerDay:NaN, dutyFraction:0.2
  });
  assert.equal(r.kwh, 120);
  assert.equal(r.costGBP, 31.2);
  assert.ok(!('fullPowerCostGBP' in r));
  assert.throws(()=>heatingEstimate({...rated,basis:'unknown'}),RangeError);
});

test('schedule and duty inputs outside the contract are rejected', () => {
  for (const daysPerWeek of [undefined,null,NaN,-1,8,'']) {
    assert.throws(()=>heatingEstimate({...rated,daysPerWeek}), RangeError);
  }
  assert.throws(()=>heatingEstimate({...rated,dutyFraction:50}),RangeError);
});

test('equal heat comparison with floating point noise is a tie', () => {
  const common = {days:7, ratePence:27};
  const result = compareScenarios({...common,costGBP:0.1+0.2},{...common,costGBP:0.3},{
    baselineService:'room_heat', alternativeService:'room_heat', comparableConfirmed:true
  });
  assert.equal(result.preferredByEnergyCost, 'equal');
  assert.equal(result.comparableSavingGBP, 0);
});

test('UK civil date follows British Summer Time at midnight', () => {
  assert.equal(ukDate(new Date('2026-06-30T22:59:59Z')), '2026-06-30');
  assert.equal(ukDate(new Date('2026-06-30T23:00:00Z')), '2026-07-01');
  assert.equal(ukDate(new Date('2026-12-31T23:59:59Z')), '2026-12-31');
});

test('real Q4 and Q1 data select costs, copy and source only from the effective quarter', () => {
  for (const [day, electricity, gas, standing, hourly] of [
    ['2026-12-31',26.32,7.97,54.83,'£0.53'], ['2027-01-01',32.69,10.96,54.77,'£0.65']
  ]) {
    const { energyRates, pages, calculatorDefaults } = readContentData(day);
    const period = benchmarkForDate(records, day);
    assert.equal(period.electricityUnitRatePence, electricity);
    assert.equal(period.electricityStandingChargePencePerDay, standing);
    assert.equal(period.gasUnitRatePence, gas);
    assert.equal(period.electricityVat.percent, 0);
    assert.equal(period.gasVat.percent, 5);
    assert.equal(energyRates.currentPeriod.id, period.id);
    assert.equal(calculatorDefaults.calculators.heater.tariffPence, electricity);
    assert.ok(pages[0].description.includes(hourly));
    for (const p of pages.filter(p=>p.template)) assert.ok(p.dataSources.includes(period.id));
  }
});

test('no dated benchmark beyond review, before verification or for the wrong scope', () => {
  const first = records[0];
  assert.throws(()=>benchmarkForDate(records,'2026-12-13'), /verified after/);
  assert.equal(benchmarkForDate(records,'2027-02-24'), null);
  assert.throws(()=>readContentData('2027-02-24'),/No verified/);
  assert.equal(benchmarkForDate(records,'2027-04-01'), null);
  for (const name of ['paymentMethod','region','tariffType']) {
    assert.equal(benchmarkForDate([{...first, [name]:'another'}],'2026-12-14'),null);
  }
});

test('heater has one versioned controller importing the same engine as the preload', () => {
  const manifest = assetManifest();
  const engine = manifest['/assets/js/energy.js'];
  const script = manifest['/assets/js/heating.js'];
  const code = fs.readFileSync(script.slice(1),'utf8');
  const html = fs.readFileSync('running-costs/electric-heater-running-cost/index.html','utf8');
  assert.ok(code.includes(`from '${engine}'`));
  assert.equal(html.split(script).length-1,1);
  assert.equal(html.split(engine).length-1,1);
  assert.ok(html.includes('aria-live="polite"'));
});
