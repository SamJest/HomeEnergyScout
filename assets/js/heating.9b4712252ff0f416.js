import {
  benchmarkForDate, compareScenarios, heatingEstimate, simplePayback
} from '/assets/js/energy.77803466204de71f.js';

const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const units = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 4 });
const money = value => pounds.format(value);
const energy = value => value > 0 && value < 0.0001 ? '<0.0001 kWh' : `${units.format(value)} kWh`;
const duration = days => `${days} ${days === 1 ? 'day' : 'days'}`;
const field = (form, name) => form.querySelector(`[name="${name}"]`);
function read(form, name) {
  const raw = field(form, name)?.value;
  return raw?.trim() ? Number(raw) : NaN;
}

// Keep the legacy wattage/rate ceilings. Zero consumption and zero price are valid.
const bounds = {
  watts: [0, 100000, 'power in watts'],
  hoursPerDay: [0, 24, 'hours per day'],
  daysPerWeek: [0, 7, 'days used per week'],
  dutyCycle: [0, 100, 'average output in percent'],
  tariffPence: [0, 1000, 'electricity rate in p/kWh'],
  days: [0, 36500, 'period in days'],
  measuredKwh: [0, 1000000, 'energy in kWh'],
  measuredDays: [0.0001, 36500, 'days measured'],
  upfront: [0, 1000000, 'extra purchase cost in pounds'],
  annualDays: [1, 365, 'comparable days per year']
};
const alternatives = {
  altWatts: 'watts', altHours: 'hoursPerDay', altWeek: 'daysPerWeek',
  altDuty: 'dutyCycle', altKwh: 'measuredKwh', altDays: 'measuredDays'
};

function checkFields(form, names) {
  const errors = [];
  for (const name of names) {
    const [min, max, label] = bounds[alternatives[name] || name];
    const value = read(form, name);
    if (!Number.isFinite(value) || value < min || value > max) {
      const message = name === 'tariffPence' && value < 0
        ? 'Negative electricity rates are not supported. Use a rate of zero or above.'
        : `Enter ${label} between ${min} and ${max}.`;
      errors.push({ field: name, message });
    }
  }
  return errors;
}

function basisFor(form) {
  return field(form, 'basis')?.value ?? 'rated';
}
export function validateHeater(form) {
  const names = basisFor(form) === 'measured'
    ? ['measuredKwh', 'measuredDays']
    : ['watts', 'hoursPerDay', 'daysPerWeek', 'dutyCycle'];
  if (field(form, 'days')) names.push('days');
  return checkFields(form, [...names, 'tariffPence']);
}

function heaterInput(form) {
  const common = {
    basis: basisFor(form), ratePence: read(form, 'tariffPence'),
    // Older callers only supplied a weekly schedule.
    days: field(form, 'days') ? read(form, 'days') : 30
  };
  if (common.basis === 'measured') {
    return { ...common, measuredKwh: read(form, 'measuredKwh'), measuredDays: read(form, 'measuredDays') };
  }
  return {
    ...common, watts: read(form, 'watts'), hoursPerDay: read(form, 'hoursPerDay'),
    daysPerWeek: read(form, 'daysPerWeek'), dutyFraction: read(form, 'dutyCycle') / 100
  };
}

function describe(input) {
  if (input.basis === 'measured') {
    return `${input.measuredKwh} kWh measured over ${duration(input.measuredDays)}, including days off and cycling.`;
  }
  return `${input.watts} W for ${input.hoursPerDay} h per day of use, ${input.daysPerWeek} days a week at ${units.format(100 * input.dutyFraction)}% output.`;
}

export function heaterCalculator(form) {
  const input = heaterInput(form);
  const result = heatingEstimate(input);
  const stats = [];
  const row = (label, kwh, cost) => stats.push([label, money(cost), energy(kwh)]);
  if (result.basis === 'rated') {
    row('Hour at full power', result.fullPowerHourlyKwh, result.fullPowerHourlyGBP);
    if (input.dutyFraction !== 1) {
      row('Hour at average output', result.hourlyKwh, result.hourlyGBP);
      row('Day of use at full power', result.fullPowerDailyKwh, result.fullPowerDailyGBP);
      row(`${duration(input.days)} at full power`, result.fullPowerKwh, result.fullPowerCostGBP);
    }
  }
  row(result.basis === 'rated' ? 'Day of use' : 'Average day', result.dailyKwh, result.dailyCostGBP);
  const weeklyDays = result.basis === 'rated' ? input.daysPerWeek : 7;
  row('Week', result.dailyKwh * weeklyDays, result.dailyCostGBP * weeklyDays);
  row(`${input.days}-day estimate`, result.kwh, result.costGBP);
  return { result, input, stats };
}

const scenarios = {
  keep: {
    fields: [], help: 'Keep your equipment and schedule with no purchase. You can use this as a starting point.'
  },
  shorter: {
    fields: ['altHours'], help: 'Try a shorter session only if the room stays safely warm. All other settings stay the same.'
  },
  cycling: {
    fields: ['altDuty'], help: 'Enter the percentage of the session you observed the heater drawing full power. The thermostat setting alone cannot tell you this.'
  },
  rated: {
    fields: ['altWatts','altHours','altWeek','altDuty'], help: 'Enter the other heater’s rating and schedule. Lower wattage can mean less heat or a longer warm-up.'
  },
  measured: {
    fields: ['altKwh','altDays'], help: 'Use a reading for the other heater alone, including days off. Choose a period with similar weather and occupancy.'
  },
  personal: {
    fields: ['altWatts','altHours','altWeek','altDuty'], help: 'Use the rating on your heated throw. It warms a person and cannot replace safe room heating. Follow its instructions.'
  }
};

function alternativeInput(form, input, choice) {
  const common = { days: input.days, ratePence: input.ratePence };
  switch (choice) {
    case 'keep': return input;
    case 'shorter': return { ...input, hoursPerDay: read(form, 'altHours') };
    case 'cycling': return { ...input, dutyFraction: read(form, 'altDuty') / 100 };
    case 'measured':
      return { ...common, basis: 'measured', measuredKwh: read(form, 'altKwh'), measuredDays: read(form, 'altDays') };
    case 'rated':
    case 'personal':
      return {
        ...common, basis: 'rated', watts: read(form, 'altWatts'), hoursPerDay: read(form, 'altHours'),
        daysPerWeek: read(form, 'altWeek'), dutyFraction: read(form, 'altDuty') / 100
      };
    default: throw new RangeError('Unknown scenario');
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const safety = 'A 24-hour figure is arithmetic only. Never leave a portable heater unattended or running while asleep.';

function renderEstimate(panel, {input, result, stats}, tariff, heaterType) {
  const rated = result.basis === 'rated';
  const title = rated ? (input.dutyFraction === 1 ? 'Full power' : 'Adjusted output') : 'Measured use';
  panel.dataset.state = 'ready';
  const amount = element('p', money(result.costGBP), 'heater-total');
  amount.append(element('span', `${energy(result.kwh)} over ${duration(input.days)}`));
  const table = element('table');
  const caption = element('caption', 'Electricity use and cost', 'sr-only');
  table.append(caption);
  const head = table.createTHead().insertRow();
  for (const label of ['Period', 'Energy', 'Cost']) head.append(element('th', label));
  const body = table.createTBody();
  for (const [label, cost, kwh] of stats) {
    const row = body.insertRow();
    const header = element('th', label);
    header.scope = 'row';
    row.append(header, element('td', kwh), element('td', cost));
  }
  panel.replaceChildren(element('h2', title), amount, table,
    element('p', (rated ? heaterType + '. ' : '') + describe(input)),
    element('p', tariff),
    element('p', rated
      ? 'The period follows your weekly average. Room heat loss and thermostat cycling can change actual use.'
      : 'This assumes similar weather and usage. A daily reading cannot tell you the hourly power.'));
  if (input.hoursPerDay === 24) panel.append(element('p', safety, 'result-note'));
  const links = element('div', undefined, 'heater-links');
  for (const [path, label] of [
    ['/sizing/heater-room-size-calculator/', 'Check heater size'],
    ['/compare/heating-option-comparison/', 'Compare heater types'],
    ['/compare/oil-radiator-vs-fan-heater/', 'Oil radiator vs fan heater']
  ]) {
    const link = element('a', label);
    link.href = path;
    link.dataset.trackLink = '';
    link.dataset.trackContext = 'calculator-result-route';
    links.append(link);
  }
  panel.append(links);
}

function signedMoney(value) {
  if (value !== 0 && Math.abs(value) < 0.005) return value < 0 ? 'under a penny more' : 'under a penny less';
  return money(value);
}

function renderComparison(panel, current, alternative, choice, confirmed, purchase) {
  const option = heatingEstimate(alternative);
  const personal = choice === 'personal';
  const comparison = compareScenarios(current, option, {
    baselineService: 'room_heat', alternativeService: personal ? 'personal_warmth' : 'room_heat',
    comparableConfirmed: confirmed
  });
  const delta = comparison.costDifferenceGBP;
  const line = (tag, text, className) => panel.append(element(tag, text, className));
  panel.dataset.state = 'ready';
  panel.replaceChildren();
  const period = duration(current.days);
  line('h3', choice === 'keep' ? 'Keep your current setup' : personal ? 'Personal warmth only' : 'Room heating');
  line('p', `${money(option.costGBP)} · ${energy(option.kwh)}`, 'option-total');
  line('p', `${period} at ${current.ratePence}p/kWh, energy only. ${describe(alternative)}`);
  if (alternative.hoursPerDay === 24) line('p', safety, 'result-note');
  if (choice === 'keep') {
    line('p', 'No extra purchase cost. If the room is comfortable, check actual use before changing equipment.');
    return;
  }
  if (personal) {
    line('p', 'Not directly comparable with room heating. Budget for this separately and keep your home safely warm.', 'result-note');
    return;
  }
  line('p', `Keeping your setup costs ${money(current.costGBP)} for ${energy(current.kwh)} over the same period.`);
  if (!comparison.comparable) {
    line('p', 'Not directly comparable. Check that both options give similar warmth before judging savings.', 'result-note');
    line('p', `Cost difference (current minus alternative) is ${signedMoney(delta)}. A negative amount means the alternative costs more.`);
    return;
  }
  if (Math.abs(delta) < 0.005) {
    line('p', delta === 0 ? 'Both cost the same in this example.' : 'The difference is less than a penny.');
  } else if (delta > 0) {
    line('p', `If comfort stays the same, you could save ${money(delta)} in electricity over ${period}.`, 'option-verdict');
  } else {
    line('p', `Keeping your setup costs less. The alternative adds ${money(-delta)} over ${period}, so the saving is ${money(delta)}.`);
  }
  if (!purchase) return;
  line('p', `Extra upfront cost of ${money(purchase.upfront)}.`);
  if (delta <= 0 || current.days === 0) {
    line('p', 'No positive energy saving to repay a purchase in this scenario.');
    return;
  }
  const annualSaving = delta / current.days * purchase.annualDays;
  if (annualSaving < 0.005) {
    line('p', 'The annual saving is less than a penny. A payback estimate would be misleading.');
    return;
  }
  const years = simplePayback(purchase.upfront, annualSaving);
  if (years === 0) {
    line('p', 'There is no extra cost to recover.');
  } else {
    const time = years < 0.1 ? 'under 0.1 years' : `about ${years.toFixed(1)} years`;
    line('p', `Simple payback is ${time} if ${purchase.annualDays} comparable days save ${money(annualSaving)} each year. This assumes a constant rate and schedule, with no maintenance or finance costs.`);
  }
}

function setupMeasurement(form, optimiser) {
  const scout = window.homeEnergyScout;
  const seen = new Set();
  function track(event, payload = {}, key) {
    if (scout.analyticsConsent !== true || (key && seen.has(key))) return;
    if (key) seen.add(key);
    scout.track(event, { tool: 'heater', ...payload }, 'heater');
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const event = entry.target === form ? 'calculator_view' : 'optimiser_view';
        track(event, {}, event);
      }
    });
    observer.observe(form);
    observer.observe(optimiser);
  }
  return track;
}

function bindHeating() {
  const byId = id => document.getElementById(id);
  const form = document.querySelector('form[data-calculator="heater"]');
  const panel = byId('heater-results');
  const compare = byId('scenario-form');
  const output = byId('scenario-results');
  const optimiser = byId('heating-optimiser');
  const mode = field(compare, 'scenario');
  const comparable = field(compare, 'comparable');
  const purchase = field(compare, 'purchase');
  const price = field(form, 'tariffPence');
  const printComparison = optimiser.querySelector('[data-print]');
  const printResult = byId('heating-tool').querySelector('[data-print]');
  const { applyFieldErrors, clearFieldErrors, clearInvalidState } = window.homeEnergyScout.formUI;
  const track = setupMeasurement(form, optimiser);
  const rates = window.pageConfig.energyRates;
  const periods = [rates.currentPeriod, ...rates.upcoming];
  let benchmark, last, timer, customRate = false;

  for (const input of byId('calculator').querySelectorAll('input[type="number"]')) {
    const [min, max] = bounds[alternatives[input.name] || input.name];
    input.min = min;
    input.max = max;
  }

  function updateTariff() {
    // Cached pages remain usable across quarter boundaries. Fail closed if
    // dates are invalid, overlap or fall outside the source review window.
    let next = null;
    try { next = benchmarkForDate(periods); } catch { /* request a bill rate */ }
    if (next === benchmark) return;
    benchmark = next;
    if (!customRate) price.value = benchmark?.electricityUnitRatePence ?? '';
    price.defaultValue = benchmark?.electricityUnitRatePence ?? '';
    const note = byId('heater-tariff');
    if (benchmark) {
      const source = element('a', benchmark.label);
      source.href = benchmark.announcementUrl;
      note.replaceChildren(source, `. GB Direct Debit average of ${benchmark.electricityUnitRatePence}p/kWh. Your bill may differ.`);
    } else {
      note.textContent = 'Enter your electricity rate. There is no verified default for today.';
    }
    const historical = benchmark !== rates.currentPeriod;
    byId('historical-example').hidden = !historical;
    if (historical) note.append(' The tables show a historical example.');
  }

  function clearErrors(target) {
    clearInvalidState(target);
    clearFieldErrors(target);
  }
  function show(group, visible) {
    group.hidden = !visible;
    if ('disabled' in group) group.disabled = !visible;
  }
  function clearOption() {
    clearErrors(compare);
    output.dataset.state = 'idle';
    printComparison.hidden = true;
    output.replaceChildren(element('h3', 'Your starting point'), element('p', last
      ? `${money(last.result.costGBP)} over ${duration(last.input.days)} at ${last.input.ratePence}p/kWh. Check an option to see how its cost compares.`
      : 'Check the inputs in your main estimate first.'));
  }
  function togglePurchase() {
    const eligible = comparable.checked && ['rated','measured'].includes(mode.value);
    show(byId('purchase-row'), eligible);
    if (!eligible) purchase.checked = false;
    show(byId('purchase-fields'), eligible && purchase.checked);
  }
  function setOption() {
    const choice = mode.value;
    const { fields, help } = scenarios[choice];
    byId('scenario-help').textContent = help;
    byId('alternative-title').textContent = choice === 'personal' ? 'Heated throw' : 'Alternative';
    show(byId('alternative'), fields.length > 0);
    for (const name of Object.keys(alternatives)) {
      const input = field(compare, name);
      input.disabled = !fields.includes(name);
      input.closest('.field').hidden = input.disabled;
    }
    show(byId('confirm-row'), !['keep', 'personal'].includes(choice));
    comparable.checked = false;
    togglePurchase();
    clearOption();
  }
  function setBasis() {
    const rated = basisFor(form) === 'rated';
    show(byId('rated-fields'), rated);
    show(byId('measured-fields'), !rated);
    for (const option of mode.options) {
      if (['shorter','cycling'].includes(option.value)) option.disabled = option.hidden = !rated;
    }
    if (!rated && ['shorter','cycling'].includes(mode.value)) mode.value = 'keep';
    setOption();
  }

  function calculate(origin) {
    clearTimeout(timer);
    updateTariff();
    clearErrors(form);
    const errors = validateHeater(form);
    printResult.disabled = !!errors.length;
    if (errors.length) {
      last = null;
      panel.dataset.state = 'invalid';
      panel.replaceChildren(element('h2', 'Check your inputs'), element('p', 'Correct the highlighted fields to see the cost.'));
      const explicit = origin === 'submit';
      const summary = applyFieldErrors(form, errors, explicit);
      if (explicit) {
        summary.focus();
        track('calculator_validation_error', { origin, errorCount: errors.length }, 'invalid-heater');
      }
      clearOption();
      return;
    }
    const previous = last;
    last = heaterCalculator(form);
    const rateName = customRate ? 'Your rate' : `${benchmark.label} · GB Direct Debit average`;
    const tariff = `${rateName} at ${last.input.ratePence}p/kWh. Energy only, excluding standing charges.`;
    renderEstimate(panel, last, tariff, field(form, 'heaterType').value);
    if (!previous || JSON.stringify(previous.input) !== JSON.stringify(last.input)) clearOption();
    if (origin === 'submit') {
      panel.focus();
      byId('heater-announcement').textContent = `${money(last.result.costGBP)} for ${energy(last.result.kwh)} over ${duration(last.input.days)}.`;
      track('calculator_result_view', { tool: 'electric_heater_running_cost', origin });
    }
  }

  function changed() {
    clearTimeout(timer);
    last = null;
    printResult.disabled = true;
    comparable.checked = false;
    togglePurchase();
    clearOption();
    timer = setTimeout(() => calculate('live'), 350);
  }

  form.addEventListener('input', event => {
    if (event.target === price) customRate = true;
    if (event.target.name === 'basis') setBasis();
    changed();
  });
  form.addEventListener('change', event => {
    if (event.target === price) track('unit_rate_override');
    track('calculator_input_change');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    track('calculator_submit');
    calculate('submit');
  });
  form.addEventListener('reset', () => {
    clearTimeout(timer);
    customRate = false;
    compare.reset();
    setTimeout(() => {
      setBasis();
      calculate('reset');
      clearOption();
    }, 0);
  });
  for (const button of form.querySelectorAll('[data-preset-field]')) {
    button.addEventListener('click', () => {
      const input = field(form, button.dataset.presetField);
      if (!button.dataset.presetValue) return input.focus();
      input.value = button.dataset.presetValue;
      changed();
      calculate('preset');
    });
  }

  compare.addEventListener('input', event => {
    clearOption();
    if (event.target === mode) {
      // Do not carry a throw's rating into a room-heating calculation.
      for (const name of Object.keys(alternatives)) {
        const input = field(compare, name);
        input.value = input.defaultValue;
      }
      setOption();
    } else {
      if (event.target.name in alternatives) comparable.checked = false;
      togglePurchase();
    }
    if (last && event.target.validity.valid) track('optimiser_start', {}, 'start');
  });

  compare.addEventListener('submit', event => {
    event.preventDefault();
    calculate('compare');
    if (!last) {
      form.querySelector('.form-errors')?.focus();
      return;
    }
    const choice = mode.value;
    const confirm = comparable.checked && !['keep','personal'].includes(choice);
    const includePurchase = confirm && purchase.checked && !byId('purchase-fields').disabled;
    const names = [...scenarios[choice].fields];
    if (includePurchase) names.push('upfront', 'annualDays');
    const errors = checkFields(compare, names);
    if (!errors.length && choice === 'shorter' && read(compare, 'altHours') >= last.input.hoursPerDay) {
      errors.push({field: 'altHours', message: 'Enter fewer hours than your current schedule or choose another schedule.'});
    }
    clearOption();
    if (errors.length) {
      applyFieldErrors(compare, errors).focus();
      track('validation_error', { context: 'scenario-input' }, 'invalid-option');
      return;
    }
    const alternative = alternativeInput(compare, last.input, choice);
    const extra = includePurchase ? { upfront: read(compare,'upfront'), annualDays: read(compare,'annualDays') } : null;
    renderComparison(output, last.result, alternative, choice, confirm, extra);
    output.focus();
    byId('heater-announcement').textContent = output.innerText;
    printComparison.hidden = false;
    // This key is local to this page instance and never enters an event payload.
    if (window.homeEnergyScout.analyticsConsent === true) {
      const key = JSON.stringify([last.input, choice, alternative, confirm, extra]);
      track('optimiser_start', {}, 'start');
      track('optimiser_complete', {context: choice}, 'complete' + key);
      if (!['keep','personal'].includes(choice)) track('scenario_compare', {context: choice}, 'compare' + key);
    }
  });

  for (const link of document.querySelectorAll('a[href="#heating-optimiser"]')) {
    link.hidden = false;
    link.addEventListener('click', event => {
      event.preventDefault();
      optimiser.open = true;
      optimiser.querySelector('summary').focus({preventScroll: true});
      optimiser.scrollIntoView();
    });
  }
  for (const button of [printResult, printComparison]) {
    button.addEventListener('click', () => {
      track('result_print');
      window.print();
    });
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) calculate('restore');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) calculate('restore');
  });
  setBasis();
  calculate('initial');
  byId('heating-tool').inert = false;
  optimiser.hidden = false;
  if (location.hash === '#heating-optimiser') {
    optimiser.open = true;
    optimiser.scrollIntoView();
  }
}

if (typeof document !== 'undefined') bindHeating();
