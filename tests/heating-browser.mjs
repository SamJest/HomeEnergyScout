import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const evidence = process.env.HES_EVIDENCE_DIR || 'test-results';
fs.mkdirSync(evidence, { recursive: true });
const server = spawn(process.execPath, ['scripts/dev-server.mjs','8103'], { stdio: 'pipe' });
const base = 'http://127.0.0.1:8103';
const url = base + '/running-costs/electric-heater-running-cost/';
const report = [];
let browser;

async function check(width) {
  const page = await browser.newPage({viewport:{width,height:900}, reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  const requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => requests.push(r.url()));
  await page.addInitScript(() => {
    window.print = () => { window.printRequested = true; };
    window.shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.shifts.push(entry.value);
    }).observe({type:'layout-shift', buffered:true});
  });
  await page.goto(url);
  const result = page.locator('#heater-results');
  const output = page.locator('#scenario-results');
  const current = () => result.innerText();
  const answer = () => output.innerText();
  const core = page.locator('[data-calculator="heater"]');
  const input = name => page.locator(`[name="${name}"]`);
  const set = async fields => {
    for (const [key, value] of Object.entries(fields)) await input(key).fill(String(value));
  };
  const submit = () => core.locator('[type=submit]').click();
  const compare = () => page.locator('#scenario-form [type=submit]').click();
  const choose = value => input('scenario').selectOption(value);
  const overflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px overflow`);
  const focused = async selector => assert.equal(await page.evaluate(sel => document.activeElement.matches(sel),selector),true,selector);
  const events = () => page.evaluate(() => window.dataLayer);

  await result.locator('table').waitFor();
  await page.waitForTimeout(250);
  const cls = await page.evaluate(() => window.shifts.reduce((a,b)=>a+b,0));
  assert.ok(cls < 0.1, `Initial layout shift ${cls} at ${width}px`);
  assert.deepEqual(errors, []);
  assert.equal(await page.locator('[id]').evaluateAll(nodes => nodes.length === new Set(nodes.map(n=>n.id)).size), true);
  assert.equal(await page.locator('script[src]').count(), 2);
  assert.equal(requests.filter(s=>/\/energy\.[a-f0-9]+\.js/.test(s)).length, 1);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior),'auto');
  await overflow();
  await page.context().setOffline(true);

  await set({tariffPence:26, days:30, dutyCycle:50});
  await input('dutyCycle').press('Enter');
  await focused('#heater-results');
  assert.match(await current(), /£31\.20/);
  assert.match(await current(), /£62\.40/);
  assert.match(await current(), /120 kWh/);
  assert.match(await current(), /£0\.26/);
  assert.doesNotMatch(await current(), /year/);
  await set({hoursPerDay:24,days:1,tariffPence:26.32,dutyCycle:100});
  await submit();
  assert.match(await current(), /£12\.63/);
  assert.match(await current(), /48 kWh/);
  assert.match(await current(), /unattended/);

  for (const [key, bad] of [['tariffPence',-1],['days',''],['hoursPerDay',25],['dutyCycle',100.1]]) {
    const previous = await input(key).inputValue();
    await set({[key]:bad});
    await submit();
    await focused('.form-errors');
    assert.equal(await input(key).getAttribute('aria-invalid'),'true');
    if (key === 'tariffPence') assert.match(await core.innerText(), /Negative electricity rates/);
    await set({[key]:previous});
  }
  await set({watts:0,days:0,dutyCycle:0,hoursPerDay:0,daysPerWeek:0,tariffPence:0});
  await submit();
  assert.equal(await result.getAttribute('data-state'),'ready');
  assert.match(await current(), /£0\.00/);

  await set({days:30,tariffPence:26,hoursPerDay:25});
  await input('basis').selectOption('measured');
  assert.equal(await input('hoursPerDay').isDisabled(),true);
  await set({measuredKwh:12,measuredDays:0});
  await submit();
  await focused('.form-errors');
  assert.equal(await input('measuredDays').getAttribute('aria-invalid'),'true');
  await set({measuredDays:3});
  await submit();
  assert.match(await current(), /£31\.20/);
  assert.doesNotMatch(await current(), /Hour at|full power/i);
  await overflow();
  await result.screenshot({path:`${evidence}/measured-${width}.png`});
  await page.locator('.result-controls a').press('Enter');
  assert.equal(await page.locator('#heating-optimiser').evaluate(el => el.open), true);
  await focused('#heating-optimiser summary');
  await page.keyboard.press('Tab');
  await focused('#scenario');
  assert.equal(await input('scenario').locator('[value="cycling"]').isDisabled(),true);
  await compare();
  assert.match(await answer(), /No extra purchase/);
  await choose('measured');
  await set({altKwh:15,altDays:3});
  await compare();
  assert.match(await answer(), /Not directly comparable/);
  assert.doesNotMatch(await answer(), /save|cheaper|payback/i);
  await input('comparable').check();
  await compare();
  assert.match(await answer(), /-£7\.80/);
  await set({altKwh:6});
  assert.equal(await input('comparable').isChecked(),false);
  assert.equal(await output.getAttribute('data-state'),'idle');
  await input('comparable').check();
  await input('purchase').check();
  await set({upfront:100, annualDays:100});
  await compare();
  assert.match(await answer(), /£15\.60/);
  assert.match(await answer(), /1\.9 years/);
  await focused('#scenario-results');
  await overflow();
  await page.locator('#heating-optimiser').screenshot({path:`${evidence}/optimiser-${width}.png`});
  await page.locator('#heating-optimiser [data-print]').click();
  assert.equal(await page.evaluate(()=>window.printRequested),true);
  await page.emulateMedia({media:'print'});
  assert.equal(await core.isVisible(),false);
  assert.equal(await result.isVisible(),true);
  assert.equal(await output.isVisible(),true);
  assert.equal(await page.locator('h1').isVisible(),true);
  assert.equal(await page.locator('.heater-next p a').first().isVisible(),true);
  assert.equal(await page.locator('#cost-table').isVisible(),false);
  await page.screenshot({path:`${evidence}/print-${width}.png`,fullPage:true});
  await page.emulateMedia({media:'screen'});

  await choose('personal');
  await set({altWatts:100,altHours:4,altWeek:7,altDuty:100});
  await compare();
  assert.match(await answer(), /£3\.12/);
  assert.match(await answer(), /Not directly comparable/);
  assert.doesNotMatch(await answer(), /save|cheaper|payback|difference|£31\.20/i);
  assert.equal(await input('comparable').isVisible(),false);
  await overflow();
  assert.deepEqual(await events(),[]);
  assert.equal(await page.evaluate(()=>localStorage.length + sessionStorage.length),0);
  assert.deepEqual(await page.context().cookies(),[]);

  await core.locator('[type=reset]').click();
  await page.waitForFunction(()=>document.querySelector('#heater-results h2')?.textContent==='Full power');
  await set({tariffPence:26});
  await submit();
  assert.match(await current(),/£62\.40/);
  assert.equal(await input('scenario').inputValue(),'keep');
  await choose('shorter');
  await set({altHours:4});
  await compare();
  await focused('#scenario-form .form-errors');
  await set({altHours:3});
  await input('comparable').check();
  await compare();
  assert.match(await answer(),/save £15\.60/);
  await choose('cycling');
  await set({altDuty:50});
  await compare();
  assert.match(await answer(),/£31\.20/);
  assert.match(await answer(),/Not directly comparable/);

  await page.evaluate(()=>{window.homeEnergyScout.analyticsConsent=true;});
  await choose('rated');
  await set({altWatts:2345,altHours:5,altWeek:7,altDuty:100});
  await input('comparable').check();
  await input('purchase').check();
  await set({upfront:350,annualDays:90});
  await compare();
  await compare();
  assert.match(await answer(),/No positive energy saving/);
  const logged = await events();
  for(const name of ['optimiser_start','optimiser_complete','scenario_compare']) {
    assert.equal(logged.filter(event=>event.event===name).length,1,name);
  }
  assert.ok(logged.every(e=>Object.keys(e).every(k=>['event','timestamp','page','tool','context'].includes(k))));
  assert.ok(logged.every(e=>!JSON.stringify({...e,timestamp:null}).includes('2345')));
  await page.evaluate(()=>{window.homeEnergyScout.analyticsConsent=false;});
  await choose('keep');
  await compare();
  await submit();
  assert.deepEqual(await events(), logged);
  assert.ok(requests.every(s=>s.startsWith(base + '/') && !s.includes('?')));
  assert.deepEqual(errors, []);
  await page.close();
  report.push({width,initialCLS:cls,checks:'passed'});
}

async function checkFallbacks() {
  const page = await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:900}});
  await page.goto(url);
  assert.match(await page.locator('main').innerText(), /JavaScript is off/);
  assert.equal(await page.locator('#heating-tool').isVisible(),false);
  assert.match(await page.locator('#cost-table').innerText(),/2kW/);
  assert.match(await page.locator('#exact-answers').innerText(),/48 kWh/);
  assert.match(await page.locator('.heater-answer').innerText(),/Per hour/);
  await page.screenshot({path:`${evidence}/no-js-320.png`});
  await page.close();

  const cached = await browser.newPage({timezoneId:'America/Los_Angeles',reducedMotion:'reduce'});
  const { currentPeriod, upcoming } = JSON.parse(fs.readFileSync('data/energy-rates.json'));
  // Replay the same cached page either side of midnight in London.
  for (const record of [currentPeriod, ...upcoming]) {
    const time = record === currentPeriod ? record.checkedOn : record.validFrom;
    await cached.clock.setFixedTime(new Date(time+'T00:00:00Z'));
    await cached.goto(url);
    if (record === currentPeriod && await cached.evaluate(()=>window.pageConfig.energyRates.currentPeriod.id) !== record.id) continue;
    assert.equal(await cached.locator('#tariffPence').inputValue(),String(record.electricityUnitRatePence));
  }
  const deadline = new Date((upcoming.at(-1) || currentPeriod).reviewDue+'T00:00:00Z');
  deadline.setUTCDate(deadline.getUTCDate()+1);
  await cached.clock.setFixedTime(deadline);
  await cached.reload();
  assert.equal(await cached.locator('#tariffPence').inputValue(),'');
  assert.match(await cached.locator('#heater-tariff').innerText(), /no verified default/);
  await cached.locator('#tariffPence').fill('26');
  await cached.locator('#tariffPence').press('Enter');
  assert.match(await cached.locator('#heater-results').innerText(),/£62\.40/);
  await cached.close();
}

try {
  await new Promise((resolve,reject) => {
    server.stdout.once('data',resolve);
    server.once('error',reject);
    server.once('exit',code=>reject(new Error(`Local server exited ${code}`)));
  });
  browser = await chromium.launch({headless:true,...(process.env.BROWSER_PATH ? {executablePath:process.env.BROWSER_PATH} : {})});
  for (const width of [320,390,768,1280]) await check(width);
  await checkFallbacks();
  console.log(JSON.stringify({browser:browser.version(),report,fallbacks:'passed'},null,2));
  fs.writeFileSync(`${evidence}/heating-report.json`,JSON.stringify(report,null,2));
} finally {
  await browser?.close();
  server.kill();
}
