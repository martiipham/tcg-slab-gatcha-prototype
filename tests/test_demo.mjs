import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fixture = (name) => JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8'));
const inventoryFixture = fixture('scenarios.json');
const resultsFixture = fixture('economics-results.json');
const source = readFileSync(new URL('../apps/demo/app.js', import.meta.url), 'utf8');
assert.match(source, /loadModels\(\);\s*$/);
// Capture the existing startup promise without replacing any application logic.
const script = source.replace(/loadModels\(\);\s*$/, 'globalThis.demoLoad = loadModels();');

class Element {
  constructor() {
    this.listeners = new Map();
    this.dataset = {};
    this.value = '';
    this.disabled = false;
    this.hidden = true;
    this.children = [];
    this.html = '';
    this.text = '';
    this.classList = { toggle() {} };
  }
  set innerHTML(value) { this.html = String(value); this.text = ''; this.children = []; }
  get innerHTML() { return this.html; }
  set textContent(value) { this.text = String(value); this.html = ''; this.children = []; }
  get textContent() { return this.text; }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  dispatch(type) {
    for (const callback of this.listeners.get(type) ?? []) callback({ target: this });
  }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  showModal() {}
  close() {}
  focus() {}
}

function loadDemo({ changeInventory, changeResults, sourceFailure = false, resultFailure = false, sourceGate } = {}) {
  const inventory = structuredClone(inventoryFixture);
  const results = structuredClone(resultsFixture);
  changeInventory?.(inventory);
  changeResults?.(results);
  const elements = new Map();
  const element = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  const filters = ['all', 'Orbit', 'Terrain', 'Signal'].map((series) => {
    const button = new Element();
    button.dataset.filter = series;
    return button;
  });
  const context = vm.createContext({
    document: {
      querySelector: element,
      querySelectorAll: (selector) => selector === '.filter' ? filters : [],
      createElement: () => new Element(),
    },
    // Both responses come from local fixtures. This test performs no HTTP or UI work.
    fetch: async (path) => {
      if (path === '../../examples/scenarios.json') {
        if (sourceGate) await sourceGate;
        if (sourceFailure) throw new Error('Synthetic connection failure');
        return { ok: true, json: async () => inventory };
      }
      assert.equal(path, '../../examples/economics-results.json');
      return { ok: !resultFailure, json: async () => results };
    },
  });
  vm.runInContext(script, context);
  return { element, filters, loaded: context.demoLoad, inventory, results };
}

function assertModelUnavailable(demo) {
  assert.equal(demo.element('#model-status').dataset.state, 'unavailable');
  assert.equal(demo.element('#model-status').textContent,
    'The sample model could not be loaded. Check your connection and reload this page.');
  assert.equal(demo.element('#scenario-cards').innerHTML, '');
  assert.equal(demo.element('#model-details').innerHTML, '');
}

test('valid fixtures render their economics and enable catalogue interactions', async () => {
  const demo = loadDemo();
  await demo.loaded;
  assert.equal(demo.element('#results-count').textContent, '12 studies');
  assert.equal((demo.element('#inventory').innerHTML.match(/class="study-card"/g) ?? []).length, 12);
  assert.equal((demo.element('#scenario-cards').innerHTML.match(/class="scenario-card"/g) ?? []).length, 3);
  assert.match(demo.element('#scenario-cards').innerHTML, /\$24\.93/);
  assert.match(demo.element('#scenario-cards').innerHTML, /-\$23\.07/);
  assert.match(demo.element('#model-details').innerHTML, /50\.0% of inventory/);
  assert.equal(demo.element('#model-status').dataset.state, 'ready');
  assert.equal(demo.element('#search').disabled, false);
  assert.equal(demo.element('#sample-button').disabled, false);
  assert.equal(demo.filters.every((button) => !button.disabled), true);
  demo.filters.find((button) => button.dataset.filter === 'Signal').dispatch('click');
  assert.equal(demo.element('#results-count').textContent, '3 studies · Signal');
});

test('pending inventory keeps loading state and controls disabled until ready', async () => {
  let release;
  const sourceGate = new Promise((resolve) => { release = resolve; });
  const demo = loadDemo({ sourceGate });
  assert.equal(demo.element('#results-count').textContent, 'Loading studies…');
  assert.equal(demo.element('#search').disabled, true);
  assert.equal(demo.element('#sample-button').disabled, true);
  assert.equal(demo.filters.every((button) => button.disabled), true);
  // Programmatic events also preserve state, even though user controls are disabled.
  demo.element('#search').dispatch('input');
  demo.filters[1].dispatch('click');
  assert.equal(demo.element('#results-count').textContent, 'Loading studies…');
  assert.equal(demo.element('#no-results').hidden, true);
  release();
  await demo.loaded;
  assert.equal(demo.element('#results-count').textContent, '12 studies');
  assert.equal(demo.element('#search').disabled, false);
});

test('inventory connection failure stays visible after search and filter events', async () => {
  const demo = loadDemo({ sourceFailure: true });
  await demo.loaded;
  const message = 'The collection could not be loaded. Check your connection and reload this page.';
  assert.equal(demo.element('#results-count').textContent, message);
  demo.element('#search').value = 'Amber';
  demo.element('#search').dispatch('input');
  demo.filters[1].dispatch('click');
  assert.equal(demo.element('#results-count').textContent, message);
  assert.equal(demo.element('#no-results').hidden, true);
  assert.equal(demo.element('#inventory').innerHTML, '');
  assert.equal(demo.element('#hero-slab').innerHTML, '');
  assert.equal(demo.element('#search').disabled, true);
  assert.equal(demo.element('#sample-button').disabled, true);
  assert.equal(demo.filters.every((button) => button.disabled), true);
  assertModelUnavailable(demo);
});

test('missing, non-string and duplicate inventory IDs fail before catalogue activation', async () => {
  const mutations = [
    (data) => { delete data.inventory[0].id; },
    (data) => { data.inventory[0].id = 123; },
    (data) => { data.inventory[0].id = null; },
    (data) => { data.inventory[1].id = data.inventory[0].id; },
    (data) => { data.inventory[0] = null; },
  ];
  for (const changeInventory of mutations) {
    const demo = loadDemo({ changeInventory });
    await demo.loaded;
    assert.match(demo.element('#results-count').textContent, /collection could not be loaded/);
    assert.equal(demo.element('#inventory').innerHTML, '');
    assert.equal(demo.element('#hero-slab').innerHTML, '');
    assert.equal(demo.element('#sample-button').disabled, true);
    assertModelUnavailable(demo);
  }
});

test('all rendered numeric fields reject absent, coercible and non-finite values', async () => {
  const fields = [
    'expected_profit_cents', 'expected_contribution_cents', 'expected_orders',
    'expected_cash_movement_cents', 'price_cents', 'mean_market_value_cents',
    'mean_acquisition_cost_cents', 'probability_below_price', 'initial_inventory_cash_cents',
    'simulation.profit_p05_cents', 'simulation.profit_p95_cents', 'simulation.trials', 'simulation.seed',
  ];
  for (const field of fields) {
    for (const invalid of [null, undefined, NaN, Infinity, -Infinity, '100', true]) {
      const demo = loadDemo({ changeResults(data) {
        const [key, nested] = field.split('.');
        if (nested) data.scenarios[0][key][nested] = invalid;
        else data.scenarios[0][key] = invalid;
      } });
      await demo.loaded;
      assertModelUnavailable(demo);
      assert.equal(demo.element('#results-count').textContent, '12 studies');
    }
  }
});

test('invalid later rows and missing simulation data cannot leave partial model results', async () => {
  const mutations = [
    (data) => { data.scenarios[2].expected_profit_cents = null; },
    (data) => { data.scenarios[1].label = null; },
    (data) => { data.scenarios[0].simulation = null; },
    (data) => { data.scenarios = []; },
    (data) => { data.scenarios = [null]; },
  ];
  for (const changeResults of mutations) {
    const demo = loadDemo({ changeResults });
    await demo.loaded;
    assertModelUnavailable(demo);
  }
});

test('reference boundaries reject impossible probability, trial and percentile data', async () => {
  const mutations = [
    (row) => { row.price_cents = 0; },
    (row) => { row.expected_orders = -1; },
    (row) => { row.expected_orders = 13; },
    (row) => { row.mean_acquisition_cost_cents = -1; },
    (row) => { row.probability_below_price = 1.1; },
    (row) => { row.simulation.trials = 0; },
    (row) => { row.simulation.seed = -1; },
    (row) => { row.simulation.profit_p05_cents = row.simulation.profit_p95_cents + 1; },
  ];
  for (const mutate of mutations) {
    const demo = loadDemo({ changeResults: (data) => mutate(data.scenarios[0]) });
    await demo.loaded;
    assertModelUnavailable(demo);
  }
});

test('model fetch failure keeps a valid catalogue usable and hides model output', async () => {
  const demo = loadDemo({ resultFailure: true });
  await demo.loaded;
  assertModelUnavailable(demo);
  assert.equal(demo.element('#sample-button').disabled, false);
  assert.equal(demo.element('#search').disabled, false);
  demo.element('#search').value = 'Amber';
  demo.element('#search').dispatch('input');
  assert.equal(demo.element('#results-count').textContent, '1 study · search applied');
  assert.match(demo.element('#inventory').innerHTML, /Amber Orbit/);
  assert.equal(demo.element('#no-results').hidden, true);
});
