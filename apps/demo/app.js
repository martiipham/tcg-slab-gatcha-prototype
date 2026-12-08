'use strict';

// Original vector studies. Names and values come from the same synthetic fixture as the model.
const VISUALS = Object.freeze([
  {
    series: 'Orbit',
    colour: '#b5c38a',
    ink: '#38483b',
    motif: 0,
    description: 'Concentric arcs and a single offset point. A study of movement expressed without animation.',
  },
  {
    series: 'Signal',
    colour: '#a4bbc5',
    ink: '#304b5b',
    motif: 2,
    description: 'Parallel lines cross a circular field. Small changes in spacing create a sense of rhythm.',
  },
  {
    series: 'Signal',
    colour: '#d3a99c',
    ink: '#754a44',
    motif: 5,
    description: 'Repeating forms shift across the field, leaving a deliberate pause at the centre.',
  },
  {
    series: 'Terrain',
    colour: '#d5b68b',
    ink: '#685140',
    motif: 1,
    description: 'A sequence of stepped contours, balanced against a low horizon.',
  },
  {
    series: 'Orbit',
    colour: '#d5b6a0',
    ink: '#765947',
    motif: 3,
    description: 'Two circular planes intersect inside a quiet rectangular frame.',
  },
  {
    series: 'Terrain',
    colour: '#abc0aa',
    ink: '#3b5748',
    motif: 4,
    description: 'Angular planes form an imagined landscape, built entirely from flat geometry.',
  },
  {
    series: 'Orbit',
    colour: '#a9c9c8',
    ink: '#396362',
    motif: 0,
    description: 'Nested circles meet an oblique line. A cool variation on the orbital study.',
  },
  {
    series: 'Signal',
    colour: '#c6b5c5',
    ink: '#624d64',
    motif: 5,
    description: 'A narrow passage interrupts a set of enclosing forms.',
  },
  {
    series: 'Terrain',
    colour: '#aaaec9',
    ink: '#494d70',
    motif: 7,
    description: 'Nested contours and a pale point suggest distance without depicting a real place.',
  },
  {
    series: 'Terrain',
    colour: '#8ba6a1',
    ink: '#294b49',
    motif: 4,
    description: 'Overlapping planes meet at an invented horizon.',
  },
  {
    series: 'Orbit',
    colour: '#d5c5aa',
    ink: '#685d50',
    motif: 3,
    description: 'Light and dark circular planes hold a quiet geometric balance.',
  },
  {
    series: 'Orbit',
    colour: '#d9c573',
    ink: '#655d34',
    motif: 6,
    description: 'A radial composition balances a dense centre with open edges.',
  },
]);
let STUDIES = [];

const $ = (selector) => document.querySelector(selector);
const aud = (value) => new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
}).format(value);
let activeFilter = 'all';
let dialogTrigger = null;
let inventoryState = 'loading';

function setInventoryState(state) {
  inventoryState = state;
  const unavailable = state !== 'ready';
  $('#search').disabled = unavailable;
  $('#sample-button').disabled = unavailable;
  document.querySelectorAll('.filter').forEach((button) => { button.disabled = unavailable; });
  renderInventory();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function motif(study) {
  const common = `stroke="${study.ink}" stroke-width="1.6" fill="none"`;
  switch (study.motif) {
    case 0:
      return `<g ${common}>${[27, 40, 53, 66].map((r) => `<circle cx="100" cy="155" r="${r}"/>`).join('')}<path d="M30 212 165 88"/>
        </g>
        <circle cx="133" cy="126" r="15" fill="${study.ink}"/>
        <circle cx="100" cy="155" r="5" fill="#f5f2dd"/>`;
    case 1:
      return `<g fill="${study.ink}">
        <path d="M30 209 76 135 113 179 142 116 170 209z" opacity=".28"/>
        <path d="M30 221 92 145 144 221z" opacity=".7"/>
        </g>
        <g ${common}>
        <path d="M30 204h140M30 215h140M30 226h140M30 237h140"/>
        <circle cx="138" cy="107" r="14"/>
        </g>`;
    case 2:
      return `<circle cx="100" cy="163" r="59" fill="${study.ink}" opacity=".17"/>
        <g ${common}>${Array.from({length:11},(_,i)=>`<path d="M40 ${113+i*10}h120"/>`).join('')}</g>
        <rect x="91" y="94" width="18" height="140" fill="${study.colour}"/>
        <circle cx="100" cy="164" r="33" ${common}/>`;
    case 3:
      return `<circle cx="83" cy="153" r="48" fill="${study.ink}"/>
        <circle cx="118" cy="174" r="47" fill="#f4edda"/>
        <circle cx="83" cy="153" r="48" ${common}/>
        <path d="M35 233h130M35 242h130" ${common}/>`;
    case 4:
      return `<path d="M27 221 70 119 103 179 132 105 173 221z" fill="${study.ink}" opacity=".22"/>
        <path d="M27 221 89 153 103 179 132 105 113 221z" fill="${study.ink}" opacity=".66"/>
        <path d="m27 221 62-68 24 68M70 119l33 60 29-74" ${common}/>
        <circle cx="57" cy="105" r="10" fill="#edf1d7"/>`;
    case 5:
      return `<g ${common}>${[0,1,2,3,4].map(i=>`<rect x="${42+i*10}" y="${105+i*13}" width="${115-i*20}" height="${130-i*26}" rx="${24-i*4}"/>`).join('')}</g>
        <rect x="31" y="162" width="138" height="16" fill="${study.colour}"/>
        <circle cx="100" cy="170" r="8" fill="${study.ink}"/>`;
    case 6:
      return `<g ${common}>${Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return `<path d="M${100+35*Math.cos(a)} ${164+35*Math.sin(a)}L${100+65*Math.cos(a)} ${164+65*Math.sin(a)}"/>`;}).join('')}</g>
        <circle cx="100" cy="164" r="27" fill="${study.ink}"/>
        <circle cx="100" cy="164" r="14" fill="${study.colour}"/>`;
    default:
      return `<g ${common}>${Array.from({length:7},(_,i)=>`<path d="M32 ${222-i*10}Q74 ${99-i*2} 168 ${194-i*12}"/>`).join('')}</g>
        <circle cx="131" cy="112" r="14" fill="#e7e9d2"/>
        <path d="M32 236h136" ${common}/>`;
  }
}

function slabSvg(study, labelled = false) {
  const title = `${study.name}, an original synthetic ${study.series.toLowerCase()} study`;
  return `<svg class="slab-svg" viewBox="0 0 200 300" ${labelled ? `role="img" aria-label="${escapeHtml(title)}"` : 'aria-hidden="true"'} xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="2" width="196" height="296" rx="12" fill="#e8ece3" stroke="#b3bead" stroke-width="2"/>
        <rect x="8" y="8" width="184" height="284" rx="8" fill="#fafaf5" stroke="#c8d0c2"/>
        <rect x="17" y="18" width="166" height="41" rx="2" fill="#eef0e7" stroke="#cbd3c3"/>
        <path d="M150 18v41" stroke="#cbd3c3"/>
        <text x="24" y="30" font-family="Arial,sans-serif" font-size="5.6" letter-spacing=".8" fill="#52624c">GEOMETRIC STUDIES</text>
        <text x="24" y="41" font-family="Arial,sans-serif" font-size="7" font-weight="bold" fill="#202720">${escapeHtml(study.name.toUpperCase())}</text>
        <text x="24" y="51" font-family="Arial,sans-serif" font-size="5" fill="#64715d">SYNTHETIC · ${study.id}</text>
        <text x="167" y="36" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" fill="#202720">${study.id.slice(-2)}</text>
        <text x="167" y="47" text-anchor="middle" font-family="Arial,sans-serif" font-size="4.3" fill="#64715d">STUDY</text>
        <rect x="17" y="67" width="166" height="213" rx="2" fill="${study.colour}"/>
        <rect x="23" y="73" width="154" height="201" rx="1" fill="none" stroke="${study.ink}" stroke-width=".6" opacity=".45"/>${motif(study)}<text x="32" y="258" font-family="Arial,sans-serif" font-size="5.5" letter-spacing="2" fill="${study.ink}">${study.series.toUpperCase()} / ${study.id.slice(-3)}</text>
        </svg>`;
}

function renderInventory() {
  if (inventoryState !== 'ready') {
    $('#inventory').innerHTML = '';
    $('#no-results').hidden = true;
    $('#results-count').textContent = inventoryState === 'error'
      ? 'The collection could not be loaded. Check your connection and reload this page.'
      : 'Loading studies…';
    return;
  }
  const query = $('#search').value.trim().toLowerCase();
  const list = STUDIES.filter((study) =>
    (activeFilter === 'all' || study.series === activeFilter) &&
    `${study.name} ${study.series} ${study.id}`.toLowerCase().includes(query)
  );
  $('#inventory').innerHTML = list.map((study) => `<article class="study-card">
        <button type="button" class="study-open" data-study="${study.id}" aria-label="Inspect ${escapeHtml(study.name)}">
        <div class="study-visual">
        <span class="study-id">${study.id}</span>${slabSvg(study)}<span class="study-action" aria-hidden="true">↗</span>
        </div>
        <div class="study-meta">
        <div>
        <h3 class="study-title">${escapeHtml(study.name)}</h3>
        <p class="study-series">${study.series} series</p>
        </div>
        <p class="study-value">${aud(study.value)}<span>FICTIONAL VALUE</span>
        </p>
        </div>
        </button>
        </article>`).join('');
  $('#results-count').textContent = `${list.length} ${list.length === 1 ? 'study' : 'studies'}${activeFilter === 'all' ? '' : ` · ${activeFilter}`}${query ? ' · search applied' : ''}`;
  $('#no-results').hidden = list.length > 0;
}

function showStudy(id, trigger) {
  const study = STUDIES.find((item) => item.id === id);
  if (!study) return;
  dialogTrigger = trigger;
  $('#dialog-art').innerHTML = slabSvg(study, true);
  $('#dialog-series').textContent = `${study.series.toUpperCase()} / ORIGINAL STUDY`;
  $('#dialog-title').textContent = study.name;
  $('#dialog-description').textContent = study.description;
  $('#dialog-facts').innerHTML = `<div>
        <dt>Sample identifier</dt>
        <dd>${escapeHtml(study.id)}</dd>
        </div>
        <div>
        <dt>Illustrative value</dt>
        <dd>${aud(study.value)} AUD</dd>
        </div>
        <div>
        <dt>Sampling probability</dt>
        <dd>1 in ${STUDIES.length}</dd>
        </div>
        <div>
        <dt>Data source</dt>
        <dd>Original synthetic fixture</dd>
        </div>`;
  $('#study-dialog').showModal();
}

function closeStudy() {
  $('#study-dialog').close();
}

// Rejection sampling maps bytes uniformly to the demo inventory. Nothing is persisted.
// This is a browser illustration, not a protocol for paid or externally verifiable draws.
function selectSample() {
  if (!STUDIES.length) return;
  if (!globalThis.crypto?.getRandomValues) {
    $('#sample-result').textContent = 'Sampling is unavailable in this browser. Try opening the demo in an up-to-date browser.';
    return;
  }
  const limit = Math.floor(256 / STUDIES.length) * STUDIES.length;
  let random;
  do {
    random = crypto.getRandomValues(new Uint8Array(1))[0];
  } while (random >= limit);
  const study = STUDIES[random % STUDIES.length];
  $('#sample-result').innerHTML = `${slabSvg(study)}<p>
        <span>Selected sample</span>
        <strong>${escapeHtml(study.name)}</strong>${study.series} · ${escapeHtml(study.id)}<br>${aud(study.value)} AUD fictional value<br>
        <span class="sample-again">The next selection still uses all ${STUDIES.length} studies.</span>
        </p>`;
}

function renderJsonDetails(scenarios, results) {
  const details = document.createElement('details');
  details.className = 'raw-data';
  const summary = document.createElement('summary');
  summary.textContent = 'Inspect the exact model inputs and outputs';
  const pre = document.createElement('pre');
  pre.textContent = JSON.stringify({ scenarios, results }, null, 2);
  details.append(summary, pre);
  $('#model-details').append(details);
}

function validateModelResults(results) {
  if (
    !results ||
    !Array.isArray(results.scenarios) ||
    results.scenarios.length === 0 ||
    results.data_status !== 'synthetic' ||
    results.currency !== 'AUD'
  ) {
    throw new Error('Unexpected output schema.');
  }
  const cardNumbers = [
    'expected_profit_cents', 'expected_contribution_cents',
    'expected_orders', 'expected_cash_movement_cents',
  ];
  if (!results.scenarios.every((row) =>
    row &&
    typeof row.label === 'string' &&
    row.label.trim().length > 0 &&
    cardNumbers.every((field) => Number.isFinite(row[field])) &&
    row.expected_orders >= 0 && row.expected_orders <= STUDIES.length
  )) {
    throw new Error('Invalid scenario results.');
  }
  const first = results.scenarios[0];
  const nonnegativeAmounts = [
    'mean_market_value_cents', 'mean_acquisition_cost_cents', 'initial_inventory_cash_cents',
  ];
  const simulation = first.simulation;
  if (
    !Number.isSafeInteger(first.price_cents) || first.price_cents <= 0 ||
    !nonnegativeAmounts.every((field) => Number.isFinite(first[field]) && first[field] >= 0) ||
    !Number.isFinite(first.probability_below_price) ||
    first.probability_below_price < 0 || first.probability_below_price > 1 ||
    !simulation ||
    !Number.isFinite(simulation.profit_p05_cents) ||
    !Number.isFinite(simulation.profit_p95_cents) ||
    simulation.profit_p05_cents > simulation.profit_p95_cents ||
    !Number.isSafeInteger(simulation.trials) || simulation.trials < 1 ||
    !Number.isSafeInteger(simulation.seed) || simulation.seed < 0
  ) {
    throw new Error('Invalid reference scenario results.');
  }
}

async function loadModels() {
  STUDIES = [];
  $('#hero-slab').innerHTML = '';
  setInventoryState('loading');
  $('#scenario-cards').innerHTML = '';
  $('#model-details').innerHTML = '';
  $('#model-status').textContent = 'Loading the reproducible sample model…';
  $('#model-status').dataset.state = 'loading';
  try {
    const source = await fetch('../../examples/scenarios.json');
    if (!source.ok) throw new Error('Synthetic inventory unavailable.');
    const scenarios = await source.json();
    if (
      !scenarios ||
      scenarios.data_status !== 'synthetic' ||
      scenarios.currency !== 'AUD' ||
      !Array.isArray(scenarios.inventory) ||
      scenarios.inventory.length !== 12
    ) {
      throw new Error('Unexpected inventory schema.');
    }
    if (!scenarios.inventory.every((item) =>
      item &&
      typeof item.id === 'string' &&
      /^[a-z0-9-]+$/.test(item.id) &&
      typeof item.name === 'string' &&
      item.name.trim().length > 0 &&
      item.name.length <= 40 &&
      Number.isSafeInteger(item.market_value_cents) &&
      item.market_value_cents >= 0
    ) || new Set(scenarios.inventory.map((item) => item.id)).size !== scenarios.inventory.length) {
      throw new Error('Invalid synthetic inventory.');
    }
    STUDIES = scenarios.inventory.map((item, index) => ({
      ...VISUALS[index],
      id: item.id,
      name: item.name,
      value: item.market_value_cents / 100,
    }));
    $('#hero-slab').innerHTML = slabSvg(STUDIES[0], true);
    setInventoryState('ready');
    const output = await fetch('../../examples/economics-results.json');
    if (!output.ok) throw new Error('Model output files have not been generated.');
    const results = await output.json();
    validateModelResults(results);
    const money = (cents) => aud(cents / 100);
    $('#scenario-cards').innerHTML = results.scenarios.map((row) => `<article class="scenario-card">
        <h4>${escapeHtml(row.label)}</h4>
        <strong class="${row.expected_profit_cents < 0 ? 'negative' : ''}">${money(row.expected_profit_cents)}</strong>
        <small>AUD expected batch profit</small>
        <p class="scenario-detail">${money(row.expected_contribution_cents)} AUD contribution / order<br>${row.expected_orders} expected orders<br>${money(row.expected_cash_movement_cents)} AUD cash movement</p>
        </article>`).join('');
    const first = results.scenarios[0];
    $('#model-details').innerHTML = `<table class="data-table">
        <caption class="sr-only">Shared sample assumptions and reference result</caption>
        <thead>
        <tr>
        <th scope="col">Reference example</th>
        <th scope="col">Illustrative input or result</th>
        </tr>
        </thead>
        <tbody>
        <tr>
        <th scope="row">Assumed selling price / order</th>
        <td>${money(first.price_cents)} AUD</td>
        </tr>
        <tr>
        <th scope="row">Mean inventory value</th>
        <td>${money(first.mean_market_value_cents)} AUD</td>
        </tr>
        <tr>
        <th scope="row">Mean stock cost / item</th>
        <td>${money(first.mean_acquisition_cost_cents)} AUD</td>
        </tr>
        <tr>
        <th scope="row">Value below assumed price</th>
        <td>${(first.probability_below_price * 100).toFixed(1)}% of inventory</td>
        </tr>
        <tr>
        <th scope="row">Upfront inventory purchase</th>
        <td>${money(first.initial_inventory_cash_cents)} AUD</td>
        </tr>
        <tr>
        <th scope="row">Reference batch profit, simulated 5th–95th percentile</th>
        <td>${money(first.simulation.profit_p05_cents)} to ${money(first.simulation.profit_p95_cents)} AUD</td>
        </tr>
        </tbody>
        </table>
        <p class="scenario-detail">${first.simulation.trials.toLocaleString('en-AU')} seeded trials · seed ${first.simulation.seed}. The simulation samples a finite inventory without replacement. Expected profit excludes unsold stock costs; cash movement includes buying all starting stock. Tax, refunds and salaries are excluded.</p>`;
    renderJsonDetails(scenarios, results);
    $('#model-status').textContent = 'Same inventory. Three assumptions about marketing spend and demand.';
    $('#model-status').dataset.state = 'ready';
  } catch (error) {
    $('#scenario-cards').innerHTML = '';
    $('#model-details').innerHTML = '';
    $('#model-status').textContent = 'The sample model could not be loaded. Check your connection and reload this page.';
    $('#model-status').dataset.state = 'unavailable';
    if (inventoryState !== 'ready') {
      STUDIES = [];
      $('#hero-slab').innerHTML = '';
      setInventoryState('error');
    }
  }
}

document.querySelectorAll('.filter').forEach((button) => {
  button.addEventListener('click', () => {
    if (inventoryState !== 'ready') return;
    activeFilter = button.dataset.filter;
    document.querySelectorAll('.filter').forEach((item) => {
      const active = item === button;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    renderInventory();
  });
});

$('#search').addEventListener('input', renderInventory);
$('#inventory').addEventListener('click', (event) => {
  const button = event.target.closest('[data-study]');
  if (button) showStudy(button.dataset.study, button);
});
$('#sample-button').addEventListener('click', selectSample);
$('#close-dialog').addEventListener('click', closeStudy);
$('#dialog-done').addEventListener('click', closeStudy);
$('#study-dialog').addEventListener('close', () => dialogTrigger?.focus());
$('#study-dialog').addEventListener('click', (event) => {
  if (event.target === $('#study-dialog')) {
    const rect = event.target.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      closeStudy();
    }
  }
});

loadModels();
