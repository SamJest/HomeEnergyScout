import { escapeHtml, formatMoney, costFor } from './content-data.mjs';

function numberField(name, label, value = '', hint = '') {
  return `<div class="field">
    <label for="${name}">${label}</label>
    <input type="number" inputmode="decimal" id="${name}" name="${name}" step="any" min="0" required
      value="${value}"${hint ? ` aria-describedby="${name}-hint"` : ''}>
    ${hint ? `<p class="help-text" id="${name}-hint">${hint}</p>` : ''}
  </div>`;
}

function presets(field, label, values, suffix) {
  return `<div class="preset-row" role="group" aria-label="${label}">
    ${values.map(n => `<button type="button" class="button-secondary" data-preset-field="${field}" data-preset-value="${n}">${n}${suffix}</button>`).join('')}
    ${field === 'watts' ? '<button type="button" class="button-secondary" data-preset-field="watts">Custom wattage</button>' : ''}
  </div>`;
}

export function heaterForm(defaults, period) {
  const {watts, hoursPerDay, daysPerWeek, dutyCycle, days, tariffPence} = defaults;
  const example = formatMoney(costFor({watts, hours: hoursPerDay, days, dutyCycle, ratePence: tariffPence}));
  return `<section class="page-section" id="calculator">
    <noscript><div class="container callout">JavaScript is off. Use the <a href="#cost-table">cost table</a> or <a href="#sources">formula</a> to estimate your costs. Enable JavaScript to enter your own readings and compare options.</div></noscript>
    <div class="container calculator-stack" id="heating-tool" inert>
      <article class="form-panel">
        <h2>Your heater</h2>
        <p class="form-intro">Start with the example or use figures from your heater and bill.</p>
        <form data-calculator="heater" data-results-target="heater-results" novalidate autocomplete="off">
          <div class="field">
            <label for="basis">How do you know your usage?</label>
            <select id="basis" name="basis">
              <option value="rated">Wattage and hours</option>
              <option value="measured">Measured use (kWh)</option>
            </select>
          </div>
          <fieldset class="form-section" id="rated-fields">
            <legend>Power and schedule</legend>
            <div class="form-grid">
              <div class="field"><label for="heaterType">Heater type</label><select id="heaterType" name="heaterType"><option>Fan heater</option><option>Oil-filled radiator</option><option>Panel heater</option><option>Infrared heater</option><option>Other electric heater</option></select></div>
              ${numberField('watts','Power rating (watts)',watts)}
            </div>
            ${presets('watts','Wattage presets',[400,500,1000,1500,2000],'W')}
            <div class="form-grid">
              ${numberField('hoursPerDay','Hours per day of use',hoursPerDay)}
              ${numberField('daysPerWeek','Days used per week',daysPerWeek)}
            </div>
            ${presets('hoursPerDay','Daily runtime presets',[1,2,4,8],'h/day')}
            ${numberField('dutyCycle','Average output while in use (%)',dutyCycle,'Keep 100% for full power. If the thermostat cycles the heater on and off, use the share of time it draws full power.')}
          </fieldset>
          <fieldset class="form-section" id="measured-fields" hidden disabled>
            <legend>Heater reading</legend>
            <div class="form-grid">
              ${numberField('measuredKwh','Total energy (kWh)')}
              ${numberField('measuredDays','Days measured')}
            </div>
            <p>Use the heater’s consumption alone over the whole period, including days off. This already includes thermostat cycling. Only measure if the appliance and meter instructions allow it.</p>
          </fieldset>
          <div class="form-grid">
            ${numberField('days','Period (days)',days,'Enter 364 for 52 weeks only if the schedule applies all year.')}
            ${numberField('tariffPence','Electricity (p/kWh)',tariffPence,'Use the unit rate on your bill.')}
          </div>
          <p class="help-text" id="heater-tariff">${escapeHtml(period.label)}. GB Direct Debit average.</p>
          <div class="button-row"><button class="button" type="submit">Calculate running cost</button><button class="button-secondary" type="reset">Reset</button></div>
        </form>
      </article>
      <div class="heater-output">
        <section id="heater-results" class="result-panel" data-state="idle" tabindex="-1" aria-label="Heater running cost">
          <h2>Full power</h2>
          <p class="heater-total">${example}<span>${watts / 1000 * hoursPerDay * days} kWh over ${days} days</span></p>
          <p>Example for ${hoursPerDay} hours every day at ${tariffPence}p/kWh.</p>
        </section>
        <div class="button-row result-controls">
          <a class="button" href="#heating-optimiser">Compare options</a>
          <button class="button-secondary" type="button" data-print>Print result</button>
        </div>
      </div>
    </div>
    <div class="container">
      <details id="heating-optimiser" class="form-panel" hidden>
        <summary>Heating Optimiser <span>Compare a change with keeping your setup</span></summary>
        <div class="calculator-stack">
          <form id="scenario-form" novalidate autocomplete="off">
            <div class="field">
              <label for="scenario">What would you like to try?</label>
              <select id="scenario" name="scenario">
                <option value="keep">Keep my current setup</option>
                <option value="shorter">Fewer hours</option>
                <option value="cycling">Thermostat cycling</option>
                <option value="rated">Other heater or hours</option>
                <option value="measured">Other heater reading</option>
                <option value="personal">Personal warmth only</option>
              </select>
              <p id="scenario-help" class="help-text"></p>
            </div>
            <fieldset id="alternative" class="form-section" hidden disabled>
              <legend id="alternative-title">Alternative</legend>
              <div class="form-grid">
                ${numberField('altWatts','Power rating (watts)')}
                ${numberField('altHours','Hours per day of use')}
                ${numberField('altWeek','Days used per week',daysPerWeek)}
                ${numberField('altDuty','Average output (%)',100)}
                ${numberField('altKwh','Total energy (kWh)')}
                ${numberField('altDays','Days measured')}
              </div>
            </fieldset>
            <label class="heater-check" id="confirm-row" hidden><input type="checkbox" name="comparable">Both options keep the same room safely warm to a similar level of comfort.</label>
            <label class="heater-check" id="purchase-row" hidden><input type="checkbox" name="purchase">Include an extra purchase cost and check payback</label>
            <fieldset class="form-section" id="purchase-fields" hidden disabled>
              <legend>Purchase assumptions</legend>
              <div class="form-grid">
                ${numberField('upfront','Extra upfront cost (£)')}
                ${numberField('annualDays','Comparable days per year')}
              </div>
              <p>Count calendar days with similar weather and the same weekly pattern. Leave out warmer months if usage changes.</p>
            </fieldset>
            <div class="button-row"><button class="button" type="submit">Check this option</button></div>
          </form>
          <section class="result-panel" id="scenario-results" tabindex="-1" aria-label="Option result"></section>
        </div>
        <button class="button-secondary" type="button" data-print hidden>Print comparison</button>
      </details>
      <div class="sr-only" id="heater-announcement" role="status" aria-live="polite"></div>
      <aside class="next-step-box heater-next">
        <h2>Before changing your heating</h2>
        <p>Keep your current heater if it meets your needs. <a data-track-link href="/sizing/heater-room-size-calculator/">Check the room size</a> and <a data-track-link href="/compare/heating-option-comparison/">compare heater types</a> before buying. Ask a qualified adviser about insulation and ventilation if the room loses heat quickly.</p>
        <p>Keep rooms safely warm. Follow the heater instructions, avoid extension leads and keep portable heaters away from bedding and curtains. Never leave one running unattended or while asleep.</p>
        <a href="https://www.gov.uk/government/publications/keeping-warm-and-well-staying-safe-in-cold-weather/top-tips-for-keeping-warm-and-well-this-winter" data-track-link>Cold weather guidance for England</a>
        <a href="https://www.electricalsafetyfirst.org.uk/safety-advice/products-and-appliances/heating-cooling/portable-heaters/" data-track-link>Portable heater safety</a>
      </aside>
    </div>
  </section>`;
}
