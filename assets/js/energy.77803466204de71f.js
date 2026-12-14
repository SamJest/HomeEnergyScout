// Unit rates in pence, monetary results in pounds. Round only when displaying.
function number(value, name, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
  return value;
}
function finiteResult(value) {
  if (!Number.isFinite(value)) throw new RangeError('Result outside supported range');
  return value;
}
export function energyCost(kwh, ratePence) {
  return finiteResult(number(kwh, 'kWh') * number(ratePence, 'unit rate (p/kWh)') / 100);
}

// Keep full-power, duty-adjusted and daily figures independent of the selected period.
export function ratedEstimate({ watts, hoursPerDay, days, dutyFraction = 1, ratePence }) {
  number(watts, 'watts');
  number(hoursPerDay, 'hours/day', 0, 24);
  number(days, 'days');
  number(dutyFraction, 'duty fraction', 0, 1);
  number(ratePence, 'unit rate');
  const fullPowerHourlyKwh = watts / 1000;
  const fullPowerDailyKwh = fullPowerHourlyKwh * hoursPerDay;
  const fullPowerKwh = fullPowerDailyKwh * days;
  const hourlyKwh = fullPowerHourlyKwh * dutyFraction;
  const dailyKwh = fullPowerDailyKwh * dutyFraction;
  const kwh = fullPowerKwh * dutyFraction;
  return {
    basis: 'rated', days, ratePence,
    kwh, costGBP: energyCost(kwh, ratePence),
    hourlyKwh, hourlyGBP: energyCost(hourlyKwh, ratePence),
    dailyKwh, dailyCostGBP: energyCost(dailyKwh, ratePence),
    fullPowerKwh, fullPowerCostGBP: energyCost(fullPowerKwh, ratePence),
    fullPowerHourlyKwh, fullPowerHourlyGBP: energyCost(fullPowerHourlyKwh, ratePence),
    fullPowerDailyKwh, fullPowerDailyGBP: energyCost(fullPowerDailyKwh, ratePence)
  };
}

export function measuredEstimate({ measuredKwh, measuredDays, days, ratePence }) {
  number(measuredKwh, 'measured kWh');
  number(measuredDays, 'measured days', Number.EPSILON);
  number(days, 'days');
  number(ratePence, 'unit rate');
  const dailyKwh = finiteResult(measuredKwh / measuredDays);
  const kwh = finiteResult(dailyKwh * days);
  return {
    basis: 'measured', days, ratePence,
    kwh, costGBP: energyCost(kwh, ratePence),
    dailyKwh, dailyCostGBP: energyCost(dailyKwh, ratePence)
  };
}

export function standingCharge(days, pencePerDay) {
  return finiteResult(number(days, 'days') * number(pencePerDay, 'standing charge (p/day)') / 100);
}

// Matching service labels alone are insufficient. The household must confirm comfort.
export function compareScenarios(baseline, alternative, {
  baselineService, alternativeService, comparableConfirmed = false
} = {}) {
  const allowed = ['room_heat', 'personal_warmth', 'appliance_service'];
  if (!allowed.includes(baselineService) || !allowed.includes(alternativeService)) throw new RangeError('Unknown service');
  number(baseline.days, 'baseline days');
  number(alternative.days, 'alternative days');
  if (baseline.days !== alternative.days) throw new RangeError('Periods must match');
  number(baseline.ratePence, 'baseline tariff');
  number(alternative.ratePence, 'alternative tariff');
  if (baseline.ratePence !== alternative.ratePence) throw new RangeError('Tariffs must match in this comparison');
  const difference = number(baseline.costGBP, 'baseline cost') - number(alternative.costGBP, 'alternative cost');
  const tolerance = 4 * Number.EPSILON * Math.max(baseline.costGBP, alternative.costGBP);
  const differenceGBP = Math.abs(difference) <= tolerance ? 0 : difference;
  const comparable = comparableConfirmed === true && baselineService === alternativeService;
  const cheaper = differenceGBP > 0 ? 'alternative' : differenceGBP < 0 ? 'baseline' : 'equal';
  return {
    comparable, costDifferenceGBP: differenceGBP,
    comparableSavingGBP: comparable ? differenceGBP : null,
    preferredByEnergyCost: comparable ? cheaper : null
  };
}

export function simplePayback(extraUpfrontGBP, annualSavingGBP) {
  number(extraUpfrontGBP, 'extra upfront cost', -Number.MAX_SAFE_INTEGER);
  number(annualSavingGBP, 'annual saving', -Number.MAX_SAFE_INTEGER);
  if (annualSavingGBP <= 0) return null;
  return finiteResult(Math.max(0, extraUpfrontGBP) / annualSavingGBP);
}

export function lifetimeCost({ upfrontGBP, annualRecurringGBP, years, additionalGBP = 0, residualGBP = 0 }) {
  return finiteResult(
    number(upfrontGBP, 'upfront cost') + number(annualRecurringGBP, 'annual recurring') * number(years, 'years')
    + number(additionalGBP, 'additional cost') - number(residualGBP, 'residual value')
  );
}

export function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Expected ISO calendar date');
  const dt = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(dt.getTime()) || dt.toISOString().slice(0,10) !== value) throw new RangeError('Invalid calendar date');
  return value;
}

export function selectTariff(records, { date, region, paymentMethod, meterType, fuel = 'electricity' }) {
  isoDate(date);
  const matches = records.filter(r => {
    if (r.region !== region || r.paymentMethod !== paymentMethod || r.meterType !== meterType || r.fuel !== fuel) return false;
    if (isoDate(r.validFrom) > isoDate(r.validThrough)) throw new RangeError('Invalid tariff interval');
    return r.validFrom <= date && date <= r.validThrough;
  });
  if (matches.length > 1) throw new RangeError('Overlapping tariff records');
  if (!matches.length) return null;
  const [r] = matches;
  number(r.unitRatePence, 'unit rate');
  if (r.standingChargePence !== null) number(r.standingChargePence, 'standing charge');
  if (typeof r.sourceUrl !== 'string' || !r.sourceUrl.startsWith('https://')) throw new RangeError('Missing source URL');
  if (isoDate(r.verifiedOn) > date) throw new RangeError('Tariff verified after requested date');
  return { ...r };
}

export function ukDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
}

// A GB single-rate benchmark is an example, never a lookup for a household.
const scope = {
  fuel: 'electricity', region: 'England, Scotland and Wales average',
  paymentMethod: 'Direct Debit', meterType: 'Default single-rate tariff'
};

export function benchmarkForDate(periods, date = ukDate()) {
  const candidates = periods.map(p => ({
    id: p.id, region: p.region, paymentMethod: p.paymentMethod, meterType: p.tariffType,
    fuel: 'electricity', unitRatePence: p.electricityUnitRatePence,
    standingChargePence: p.electricityStandingChargePencePerDay,
    sourceUrl: p.sourceUrl, validFrom: p.validFrom, validThrough: p.validTo,
    verifiedOn: p.checkedOn
  }));
  const selected = selectTariff(candidates, { ...scope, date });
  const period = selected && periods.find(p => p.id === selected.id);
  return period && date <= isoDate(period.reviewDue) ? period : null;
}

// Keep costs on a day of use distinct from the calendar average. A meter
// reading already includes any days off and cycling over the observed window.
export function heatingEstimate(input) {
  if (input.basis === 'measured') return measuredEstimate(input);
  if (input.basis !== 'rated') throw new RangeError('Unknown energy basis');
  const share = number(input.daysPerWeek, 'days per week', 0, 7) / 7;
  const result = ratedEstimate(input);
  return {
    ...result, kwh: result.kwh * share, costGBP: result.costGBP * share,
    fullPowerKwh: result.fullPowerKwh * share, fullPowerCostGBP: result.fullPowerCostGBP * share
  };
}
