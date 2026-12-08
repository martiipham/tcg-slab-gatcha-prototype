// "Verify a draw" panel plus floor/buyback and FMV readouts.
// Pure helpers are exported for tests; the DOM is touched only in start().
import { commit, deriveIndex, manifestHash, randomServerSeed, verify } from '../../src/fairness.mjs';

const money = (cents) => new Intl.NumberFormat('en-AU', {
  style: 'currency', currency: 'AUD', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(cents / 100);
const percent = (fraction, digits = 1) => `${(fraction * 100).toFixed(digits)}%`;
const signedPercent = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}%`;
const finite = (value) => typeof value === 'number' && Number.isFinite(value);

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

/** Ordered pool manifest: entry i is the item a draw index i refers to. */
export function manifestFromInventory(inventory) {
  if (!Array.isArray(inventory) || inventory.length === 0) throw new Error('Inventory unavailable.');
  return inventory.map((item) => {
    if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || !Number.isSafeInteger(item.market_value_cents)) {
      throw new Error('Invalid inventory entry.');
    }
    return { id: item.id, name: item.name, market_value_cents: item.market_value_cents };
  });
}

export function validateFloorResults(results) {
  const floor = results?.floor_buyback;
  const fields = [
    'customer_keep_value_cents', 'customer_buyback_credits_cents', 'customer_external_sale_cash_cents',
    'customer_keep_value_to_price', 'floor_hit_probability', 'operator_contribution_keep_all_cents',
    'operator_contribution_configured_cents', 'operator_contribution_buyback_all_cents', 'neutral_buyback_rate',
  ];
  const inputs = floor?.inputs;
  if (
    results?.data_status !== 'synthetic' || !floor || !inputs ||
    !fields.every((name) => finite(floor[name])) ||
    floor.floor_hit_probability < 0 || floor.floor_hit_probability > 1 ||
    !['price_cents', 'floor_cents', 'buyback_bps', 'buyback_take_up_bps', 'credit_breakage_bps', 'external_resale_cost_bps']
      .every((name) => Number.isSafeInteger(inputs[name]) && inputs[name] >= 0) ||
    inputs.price_cents <= 0 ||
    !Array.isArray(floor.breakage_sensitivity) ||
    !floor.breakage_sensitivity.every((row) => row && Number.isSafeInteger(row.credit_breakage_bps) &&
      finite(row.operator_contribution_configured_cents))
  ) {
    throw new Error('Invalid floor and buyback results.');
  }
  return floor;
}

export function validateFmvResults(fmv) {
  const statuses = new Set(['ok', 'thin', 'insufficient']);
  const positions = new Set(['below band', 'within band', 'above band', 'no estimate']);
  const nullable = (value) => value === null || finite(value);
  if (
    fmv?.data_status !== 'synthetic' || fmv.currency !== 'AUD' ||
    !Array.isArray(fmv.items) || fmv.items.length === 0 || !Array.isArray(fmv.listings) ||
    !fmv.items.every((item) => item && typeof item.name === 'string' && typeof item.id === 'string' &&
      statuses.has(item.status) && Number.isSafeInteger(item.sales_used) && Number.isSafeInteger(item.sales_supplied) &&
      ['fmv_cents', 'band_low_cents', 'band_high_cents'].every((name) => nullable(item[name])) &&
      (item.status === 'insufficient') === (item.fmv_cents === null)) ||
    !fmv.listings.every((row) => row && typeof row.id === 'string' && typeof row.card_id === 'string' &&
      typeof row.grade === 'string' && Number.isSafeInteger(row.ask_cents) && positions.has(row.position) &&
      statuses.has(row.estimate_status) && nullable(row.percent_vs_fmv) && nullable(row.fmv_cents))
  ) {
    throw new Error('Invalid FMV results.');
  }
  return fmv;
}

export function renderFloorReadout(floor) {
  const i = floor.inputs;
  const rows = [
    ['Pack price · guaranteed floor', `${money(i.price_cents)} · ${money(i.floor_cents)}`],
    ['Pulls at or below the floor', percent(floor.floor_hit_probability)],
    ['Customer keeps the item (FMV plus floor credit)', `${money(floor.customer_keep_value_cents)} · ${floor.customer_keep_value_to_price.toFixed(2)} × price`],
    [`Instant buyback at ${percent(i.buyback_bps / 10000, 0)} of FMV`, `${money(floor.customer_buyback_credits_cents)} in credits`],
    [`Sell elsewhere after ${percent(i.external_resale_cost_bps / 10000, 0)} costs`, `${money(floor.customer_external_sale_cash_cents)} cash`],
    ['Operator contribution / pack: all keep', money(floor.operator_contribution_keep_all_cents)],
    [`Operator contribution / pack: ${percent(i.buyback_take_up_bps / 10000, 0)} sell back`, money(floor.operator_contribution_configured_cents)],
    ['Operator contribution / pack: all sell back', money(floor.operator_contribution_buyback_all_cents)],
    ['Neutral buyback rate', percent(floor.neutral_buyback_rate)],
  ];
  const sensitivity = floor.breakage_sensitivity.map((row) =>
    `<tr><th scope="row">${percent(row.credit_breakage_bps / 10000, 0)} breakage</th><td>${money(row.operator_contribution_configured_cents)}</td></tr>`).join('');
  return `<table class="data-table">
        <caption class="sr-only">Synthetic floor and instant buyback results, per pack</caption>
        <tbody>${rows.map(([label, value]) => `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('')}</tbody>
        </table>
        <details class="raw-data">
        <summary>Contribution at other credit breakage rates</summary>
        <table class="data-table"><caption class="sr-only">Contribution per pack by credit breakage, at the configured take-up</caption><tbody>${sensitivity}</tbody></table>
        </details>
        <p class="scenario-detail">Credits cost the operator face value when redeemed (${percent(i.credit_breakage_bps / 10000, 0)} assumed never redeemed). Above the neutral rate, each buyback lowers contribution. Every input is invented.</p>`;
}

export function renderFmvReadout(fmv) {
  const names = new Map(fmv.items.map((item) => [item.id, item.name]));
  const items = fmv.items.map((item) => `<tr>
        <th scope="row">${escapeHtml(item.name)}</th>
        <td>${item.fmv_cents === null ? '—' : money(item.fmv_cents)}</td>
        <td>${item.band_low_cents === null ? '—' : `${money(item.band_low_cents)}–${money(item.band_high_cents)}`}</td>
        <td>${item.sales_used} of ${item.sales_supplied}</td>
        <td><span class="status-tag" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td>
        </tr>`).join('');
  const listings = fmv.listings.map((row) => `<tr>
        <th scope="row">${escapeHtml(names.get(row.card_id) ?? row.card_id)} · grade ${escapeHtml(row.grade)}</th>
        <td>${money(row.ask_cents)}</td>
        <td>${row.percent_vs_fmv === null ? '—' : signedPercent(row.percent_vs_fmv)}</td>
        <td>${escapeHtml(row.position)}${row.estimate_status === 'ok' ? '' : ` <span class="status-tag" data-status="${escapeHtml(row.estimate_status)}">${escapeHtml(row.estimate_status)}</span>`}</td>
        </tr>`).join('');
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="FMV estimates, scrollable"><table class="data-table fmv-table">
        <caption class="sr-only">Synthetic FMV estimates at grade ${escapeHtml(fmv.target_grade)}</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">FMV</th><th scope="col">90% band</th><th scope="col">Sales used</th><th scope="col">Status</th></tr></thead>
        <tbody>${items}</tbody>
        </table></div>
        <div class="table-scroll" tabindex="0" role="region" aria-label="Listings compared with FMV, scrollable"><table class="data-table fmv-table">
        <caption class="sr-only">Synthetic listings compared with grade-adjusted FMV</caption>
        <thead><tr><th scope="col">Listing</th><th scope="col">Ask</th><th scope="col">Versus FMV</th><th scope="col">Position</th></tr></thead>
        <tbody>${listings}</tbody>
        </table></div>
        <p class="scenario-detail">As of ${escapeHtml(fmv.as_of)}. Thin estimates come from too few recent sales; their bands look narrower than the evidence supports. Insufficient means no figure is given.</p>`;
}

/** Run a verification from raw form strings and describe the outcome. */
export async function runVerification(fields, manifest) {
  const nonce = /^\d+$/.test(fields.nonce.trim()) ? Number(fields.nonce.trim()) : Number.NaN;
  const expectedIndex = Number(fields.expectedIndex);
  const result = await verify({
    revealedSeed: fields.revealedSeed.trim(),
    commitment: fields.commitment.trim(),
    clientSeed: fields.clientSeed.trim(),
    nonce,
    itemCount: manifest.length,
    expectedIndex,
  });
  if (result.error) {
    return { ...result, html: `<strong>Not verified.</strong> ${escapeHtml(result.error)}.` };
  }
  const item = manifest[result.index];
  const line = (ok, text) => `<li class="${ok ? 'check-pass' : 'check-fail'}"><span>${ok ? 'Pass' : 'Fail'}</span> ${text}</li>`;
  return {
    ...result,
    html: `<strong>${result.valid ? 'Verified.' : 'Not verified.'}</strong>
        <ul class="check-list">
        ${line(result.commitmentMatches, 'SHA-256 of the revealed seed matches the commitment.')}
        ${line(result.indexMatches, `Recomputed index ${result.index} (${escapeHtml(item.name)}) ${result.indexMatches ? 'matches' : 'differs from'} the claimed result.`)}
        </ul>`,
  };
}

function start() {
  const $ = (selector) => document.querySelector(selector);
  let manifest = [];
  let state = null;

  const setText = (selector, text) => { $(selector).textContent = text; };

  async function newCommitment() {
    const seed = randomServerSeed();
    state = { seed, commitment: await commit(seed), revealed: false };
    setText('#commitment-value', state.commitment);
    setText('#seed-value', 'Hidden until the draw');
    $('#draw-nonce').value = '0';
    $('#draw-button').disabled = manifest.length === 0;
    $('#rotate-button').disabled = true;
    setText('#draw-result', 'A new commitment is published. Choose a client seed, then draw.');
  }

  async function draw(event) {
    event.preventDefault();
    if (!state || state.revealed || manifest.length === 0) return;
    const clientSeed = $('#client-seed').value.trim();
    const nonceText = $('#draw-nonce').value.trim();
    try {
      if (!/^\d+$/.test(nonceText)) throw new Error('Nonce must be a whole number of 0 or more');
      const nonce = Number(nonceText);
      const { index } = await deriveIndex({ serverSeedHex: state.seed, clientSeed, nonce, itemCount: manifest.length });
      state.revealed = true;
      setText('#seed-value', state.seed);
      $('#draw-button').disabled = true;
      $('#rotate-button').disabled = false;
      $('#draw-result').innerHTML = `Index <strong>${index}</strong>: ${escapeHtml(manifest[index].name)}. The server seed is now revealed and copied into the verifier. Start a new commitment before drawing again.`;
      $('#verify-seed').value = state.seed;
      $('#verify-commitment').value = state.commitment;
      $('#verify-client').value = clientSeed;
      $('#verify-nonce').value = String(nonce);
      $('#verify-index').value = String(index);
    } catch (error) {
      setText('#draw-result', `The draw could not run: ${error.message}.`);
    }
  }

  async function check(event) {
    event.preventDefault();
    if (manifest.length === 0) return;
    const outcome = await runVerification({
      revealedSeed: $('#verify-seed').value,
      commitment: $('#verify-commitment').value,
      clientSeed: $('#verify-client').value,
      nonce: $('#verify-nonce').value,
      expectedIndex: $('#verify-index').value,
    }, manifest);
    const output = $('#verify-result');
    output.dataset.state = outcome.valid ? 'pass' : 'fail';
    output.innerHTML = outcome.html;
  }

  async function load(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Unavailable: ${path}`);
    return response.json();
  }

  $('#draw-form').addEventListener('submit', draw);
  $('#verify-form').addEventListener('submit', check);
  $('#rotate-button').addEventListener('click', () => { newCommitment(); });

  (async () => {
    try {
      if (!globalThis.crypto?.subtle) throw new Error('This browser does not provide WebCrypto.');
      const source = await load('../../examples/scenarios.json');
      manifest = manifestFromInventory(source.inventory);
      const hashable = manifest.map(({ id, market_value_cents }) => ({ id, market_value_cents }));
      setText('#manifest-value', await manifestHash(hashable));
      $('#verify-index').innerHTML = manifest.map((item, index) =>
        `<option value="${index}">${index} · ${escapeHtml(item.name)}</option>`).join('');
      const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
      $('#client-seed').value = `collector-${suffix}`;
      $('#verify-button').disabled = false;
      await newCommitment();
    } catch (error) {
      manifest = [];
      $('#draw-button').disabled = true;
      setText('#draw-result', 'The draw verifier could not start. Use an up-to-date browser and reload this page.');
    }
  })();

  (async () => {
    try {
      $('#floor-readout').innerHTML = renderFloorReadout(validateFloorResults(await load('../../examples/economics-results.json')));
      $('#floor-status').textContent = 'Generated by the floor and buyback model.';
    } catch {
      $('#floor-readout').innerHTML = '';
      $('#floor-status').textContent = 'The floor and buyback results could not be loaded. Check your connection and reload this page.';
    }
  })();

  (async () => {
    try {
      $('#fmv-readout').innerHTML = renderFmvReadout(validateFmvResults(await load('../../examples/fmv-results.json')));
      $('#fmv-status').textContent = 'Generated from synthetic comparable sales.';
    } catch {
      $('#fmv-readout').innerHTML = '';
      $('#fmv-status').textContent = 'The fair-value results could not be loaded. Check your connection and reload this page.';
    }
  })();
}

if (typeof document !== 'undefined' && typeof document.querySelector === 'function') start();
