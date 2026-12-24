#!/usr/bin/env node
// Copies the Enrichment API OpenAPI spec into the docs, then regenerates everything built from it:
// - developers/enrichment/openapi.yaml (the copy Mintlify reads), with the SDK samples of samples/enrichment
// - one API reference page per operation and webhook, in English and French
// - the operation groups of the API reference tabs in developers/docs.json
// - the snippets in developers/snippets/enrichment/{en,fr}: environments, scopes, codes, enums, sandbox scenarios
// and checks the result. It exits with code 1 when a check fails.
//
//   node scripts/sync-enrichment-spec.mjs <path/to/receipt-network.yaml>   copy, regenerate, check
//   node scripts/sync-enrichment-spec.mjs --check                          regenerate from the copy, check
//
// The spec path can also come from ENRICHMENT_SPEC. `yaml` ships with the site's dependencies
// (run `yarn install` first).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

// The developer docs are their own Mintlify project, served at developers.smartbills.io/docs.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'developers');
const SPEC_COPY = path.join(ROOT, 'enrichment', 'openapi.yaml');
const SPEC_URL_PATH = '/enrichment/openapi.yaml';
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const source = args.find(a => !a.startsWith('--')) || process.env.ENRICHMENT_SPEC;

const failures = [];
const warnings = [];
const fail = m => failures.push(m);
const warn = m => warnings.push(m);

// ---------- 1. copy the spec ----------
if (!checkOnly) {
  if (!source) {
    console.error('Usage: node scripts/sync-enrichment-spec.mjs <path/to/receipt-network.yaml> (or --check)');
    process.exit(2);
  }
  const text = fs.readFileSync(source, 'utf8');
  const parsed = YAML.parse(text);
  if (!String(parsed?.openapi || '').startsWith('3.1')) {
    console.error(`${source} is not an OpenAPI 3.1 document.`);
    process.exit(2);
  }
  fs.mkdirSync(path.dirname(SPEC_COPY), { recursive: true });
  fs.writeFileSync(SPEC_COPY, text);
  console.log(`Copied ${source} to ${path.relative(ROOT, SPEC_COPY)}.`);
}
// The samples the guides show, each as the snippet sdk-{name}.
const GUIDE_SAMPLES = ['putEndpoint', 'putMerchant', 'runTestSearch', 'updateReceipt', 'withdrawReceipt', 'updateTransaction', 'hostedReceiptSearch', 'guideFindSale', 'guideOptOut', 'guideTestFound', 'guideTestTransaction', 'guideWithdrawTest'];
const guideCode = {};
// Standard OAuth: a library reads it, and the SDKs have no need for it.
const NO_SDK = ['getAuthorizationServerMetadata'];
const sdkSetup = { card: [], provider: [] };
hostedAsPaths();
addSamples();
addTitles();
const spec = YAML.parse(fs.readFileSync(SPEC_COPY, 'utf8'));

// ---------- 1b. endpoints a receipt provider hosts ----------
// The spec has them under `webhooks`, as the calls Smartbills makes. Mintlify labels those HOOK, like the events
// sent to a webhook URL; they are plain GET and POST calls, so the copy has them under `paths`, on the provider's
// own base URL. Does nothing on a copy already changed.
function hostedAsPaths() {
  const raw = fs.readFileSync(SPEC_COPY, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const all = raw.replace(/\r\n/g, '\n');
  const start = all.search(/^webhooks:\n/m);
  const length = all.slice(start).search(/\n(?=components:)/) + 1;
  const moved = [];
  const kept = all.slice(start + 'webhooks:\n'.length, start + length).split(/^(?=  \w+:\n)/m).filter(block => {
    if (!block.includes('tags: [Endpoints you host]')) return true;
    const m = /^      summary: "You host: (GET|POST) \{baseUrl\}([^?"]+)[^"]*"\n/m.exec(block);
    if (!m) { fail(`Cannot read the method and path in the summary of ${block.split(':')[0].trim()}`); return true; }
    moved.push(block.trimEnd()
      .replace(/^  \w+:\n/, `  ${m[2]}:\n`)
      .replace(m[0], `      summary: "${m[1]} {baseUrl}${m[2]}"\n      servers:\n        - url: https://pos.example.com/smartbills\n          description: Your registered baseUrl\n      security: [{ smartbillsToken: [] }]\n`)
      .replace(/^        - \{ name: Authorization, .*\n/m, ''));
    return false;
  });
  if (!moved.length) return;
  const scheme = '    smartbillsToken:\n      type: http\n      scheme: bearer\n      bearerFormat: JWT\n      description: |\n'
    + '        An ES256 JWT signed by Smartbills, on every call it makes to you. Check it before you do anything else, and answer\n'
    + '        `401` when a check fails.\n';
  const out = `${all.slice(0, start).trimEnd()}\n\n${moved.join('\n\n')}\n\nwebhooks:\n${kept.join('')}${all.slice(start + length)}`
    .replace(/^  securitySchemes:\n/m, line => line + scheme);
  fs.writeFileSync(SPEC_COPY, out.replace(/\n/g, eol));
}

// ---------- 1c. SDK samples ----------
// samples/enrichment holds one program per SDK, which compiles against it. Each operation's code is between
// "[start operationId]" and "[end operationId]", and goes into the copy of the spec as x-codeSamples. A guide shows the
// same code with the snippet sdk-{operationId}; code only a guide shows is named guide{Something}.
function addSamples() {
  const LANGUAGES = [
    { dir: 'node', ext: 'ts', lang: 'typescript', label: 'Node.js', comment: '//' },
    { dir: 'python', ext: 'py', lang: 'python', label: 'Python', comment: '#' },
    { dir: 'dotnet', ext: 'cs', lang: 'csharp', label: '.NET', comment: '//' },
    { dir: 'java', ext: 'java', lang: 'java', label: 'Java', comment: '//' },
    { dir: 'go', ext: 'go', lang: 'go', label: 'Go', comment: '//' },
    { dir: 'php', ext: 'php', lang: 'php', label: 'PHP', comment: '//' },
  ];
  const samples = {};
  for (const l of LANGUAGES) {
    for (const file of ['card', 'provider', 'hosted']) {
      const name = ['dotnet', 'java'].includes(l.dir) ? file[0].toUpperCase() + file.slice(1) : file;
      const p = path.join(ROOT, '..', 'samples', 'enrichment', l.dir, `${name}.${l.ext}`);
      const text = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
      const regions = {};
      for (const m of text.matchAll(/^([ \t]*)\S+ \[start (\w+)\]\n([\s\S]*?)\n[ \t]*\S+ \[end \2\]$/gm)) {
        regions[m[2]] = m[3].split('\n').map(line => (line.startsWith(m[1]) ? line.slice(m[1].length) : line).replace(/\t/g, '    ').trimEnd()).join('\n');
      }
      if (sdkSetup[file] && !regions.setup) fail(`samples/enrichment/${l.dir}/${name}.${l.ext} has no setup`);
      sdkSetup[file]?.push('```' + `${l.lang} ${l.label}\n${regions.setup}\n` + '```');
      for (const [id, body] of Object.entries(regions)) {
        if (id === 'setup') continue;
        // The client's setup is in the authentication guide (the sdk-setup snippets).
        // A hosted endpoint is your own code: the first sample sets up the verifier the others use.
        const intro = file !== 'hosted' ? ''
          : id === 'hostedReceiptSearch' ? '' : '';
        (samples[id] ||= []).push({ ...l, source: intro + body, body });
      }
    }
  }
  const raw = fs.readFileSync(SPEC_COPY, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const end = raw.replace(/\r\n/g, '\n').search(/^webhooks:/m);
  let paths = raw.replace(/\r\n/g, '\n').slice(0, end).replace(/^      x-codeSamples:\n(?: {8,}.*\n|\n(?=\n* {8}))*/gm, '');
  const rest = raw.replace(/\r\n/g, '\n').slice(end);
  const used = new Set();
  paths = paths.replace(/^      operationId: (\w+)\n/gm, (line, id) => {
    used.add(id);
    const list = samples[id] || [];
    if (NO_SDK.includes(id)) return line;
    for (const l of LANGUAGES) if (!list.some(s => s.dir === l.dir)) fail(`${id} has no ${l.label} sample`);
    return `${line}      x-codeSamples:\n` + list.map(s => `        - lang: ${s.lang}\n          label: ${s.label}\n          source: |\n`
      + s.source.split('\n').map(x => (x ? `            ${x}` : '')).join('\n') + '\n').join('');
  });
  for (const id of Object.keys(samples)) if (id.startsWith('guide')) for (const l of LANGUAGES) if (!samples[id].some(s => s.dir === l.dir)) fail(`${id} has no ${l.label} sample`);
  for (const id of GUIDE_SAMPLES) {
    if (!samples[id]) { fail(`A guide shows ${id}, which has no sample`); continue; }
    guideCode[id] = `<CodeGroup>\n${samples[id].map(s => '```' + `${s.lang} ${s.label}\n${s.body}\n` + '```').join('\n\n')}\n</CodeGroup>`;
  }
  for (const id of Object.keys(samples)) if (!used.has(id) && !GUIDE_SAMPLES.includes(id)) fail(`samples/enrichment has a sample for ${id}, which is no operation`);
  const out = (paths + rest).replace(/\n/g, eol);
  if (out !== raw) fs.writeFileSync(SPEC_COPY, out);
}

// ---------- 1d. entity names ----------
// Mintlify shows a schema's title next to its type; without one, every entity reads "object". A named schema gets its
// own name, and an object written in place gets the name the SDKs give it.
function addTitles() {
  const RENAMED = { Location: 'NetworkLocation', TransactionCreate: 'TransactionRequest', EndpointFields: null, MerchantFields: null };
  const IN_PLACE = {
    'Transaction.amounts': 'TransactionAmounts', 'Transaction.authorizations.[]': 'TransactionAuthorization', 'Transaction.merchant': 'TransactionMerchant',
    'Transaction.merchant.acceptor': 'TransactionAcceptor', 'Transaction.card': 'TransactionCard', 'Transaction.card.wallet': 'Wallet', 'Transaction.references': 'TransactionReferences',
    'TransactionResult.match': 'TransactionMatch', 'Endpoint.health': 'EndpointHealth', 'Certification.scenarios.[]': 'CertificationScenario',
    'Acceptor.contact': 'AcceptorContact', 'Acceptor.routing': 'AcceptorRouting', 'MerchantBatchResult.results.[]': 'MerchantBatchItem',
    'MerchantImport.upload': 'ImportUpload', 'MerchantImport.upload.headers': null, 'MerchantImport.errors.[]': 'ImportLineError',
    'SearchRequest.requester': 'Requester', 'SearchResponse.match': 'SearchMatch', 'SearchLogEntry.requester': 'Requester', 'SearchLogEntry.match': 'SearchLogMatch',
    'Receipt.merchant': 'ReceiptMerchant', 'Receipt.merchant.support': 'MerchantSupport', 'Receipt.merchant.policies': 'MerchantPolicies', 'Receipt.location': 'ReceiptLocation',
    'Receipt.taxes.[]': 'Tax', 'Receipt.payments.[]': 'ReceiptPayment', 'Receipt.payments.[].currencyConversion': 'CurrencyConversion',
    'Receipt.payments.[].card': 'PaymentCard', 'Receipt.payments.[].card.paymentMethod': 'PaymentMethod', 'Receipt.payments.[].card.emv': 'Emv',
    'TravelPoint.location': 'PlaceLocation', 'Stay.guests.[]': 'PersonName', 'Flight.passengers.[]': 'Passenger', 'Flight.segments.[]': 'FlightSegment',
    'Rental.vehicle': 'Vehicle', 'Rental.distance': 'Distance', 'Rental.drivers.[]': 'PersonName', 'Ride.distance': 'Distance',
    'LineItem.related': 'RelatedEntry', 'LineItem.period': 'DateRange', 'LineItem.fuel': 'Fuel', 'LineItem.fuel.odometer': 'Distance', 'Fulfillment.items.[]': 'FulfillmentItem',
    'Subscription.interval': 'SubscriptionInterval', 'Subscription.trial': 'DateRange', 'Problem.checks.[]': 'ProblemCheck',
    // operationId, then the status of the answer or "request"
    'listTransactions.200': 'TransactionPage', 'findReceipts.200': 'TransactionBatchResult', 'findReceipts.200.results.[]': 'TransactionBatchItem', 'findReceipts.200.counts': 'TransactionBatchCounts',
    'findReceipts.request': 'TransactionBatchRequest', 'listEvents.200': 'EventPage', 'runTestSearch.request': 'TestSearchRequest', 'listMerchants.200': 'MerchantPage',
    'batchMerchants.request': 'MerchantBatchRequest', 'createMerchantImport.request': 'MerchantImportRequest', 'listMerchantImports.200': 'MerchantImportPage',
    'listSearches.200': 'SearchLogPage', 'getJwks.200': 'JsonWebKeySet', 'getJwks.200.keys.[]': 'JsonWebKey',
  };
  const raw = fs.readFileSync(SPEC_COPY, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const text = raw.replace(/\r\n/g, '\n');
  const doc = YAML.parseDocument(text);
  const inserts = [];
  const seen = new Set();
  const name = (node, title) => {
    if (!title || node.has('title')) return;
    const first = node.items[0].key.range[0];
    if (node.flow) inserts.push([first, `title: ${title}, `]);
    else inserts.push([first, `title: ${title}\n${' '.repeat(first - text.lastIndexOf('\n', first - 1) - 1)}`]);
  };
  const walk = (node, trail) => {
    if (!YAML.isMap(node) || node.has('$ref')) return;
    const type = node.get('type');
    const isObject = type === 'object' || (YAML.isSeq(type) && type.toJSON().includes('object'));
    if (trail.length === 1) {
      const own = trail[0] in RENAMED ? RENAMED[trail[0]] : trail[0];
      if (!node.has('enum')) name(node, own);
    } else if (isObject) {
      const at = trail.join('.');
      if (!(at in IN_PLACE)) fail(`${at} is an object without a name: add it to IN_PLACE`);
      seen.add(at);
      name(node, IN_PLACE[at]);
    }
    for (const p of node.get('properties')?.items || []) walk(p.value, [...trail, String(p.key)]);
    if (node.has('items')) walk(node.get('items'), [...trail, '[]']);
    for (const k of ['allOf', 'anyOf', 'oneOf']) for (const x of node.get(k)?.items || []) {
      if (k === 'allOf') for (const p of (YAML.isMap(x) && x.get('properties')?.items) || []) walk(p.value, [...trail, String(p.key)]);
      else walk(x, trail);
    }
  };
  for (const s of doc.getIn(['components', 'schemas']).items) walk(s.value, [String(s.key)]);
  for (const p of doc.get('paths').items) for (const o of p.value.items) {
    if (!YAML.isMap(o.value) || !o.value.has('operationId')) continue;
    const bodies = [['request', o.value.get('requestBody')], ...(o.value.get('responses')?.items || []).map(x => [String(x.key), x.value])];
    for (const [part, body] of bodies) for (const m of (YAML.isMap(body) && body.get('content')?.items) || []) {
      const schema = m.value.get('schema');
      if (YAML.isMap(schema)) walk(schema, [o.value.get('operationId'), part]);
    }
  }
  for (const at of Object.keys(IN_PLACE)) if (!seen.has(at)) fail(`IN_PLACE names ${at}, which the spec does not have`);
  let out = text;
  for (const [at, x] of inserts.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + x + out.slice(at);
  if (out !== text) fs.writeFileSync(SPEC_COPY, out.replace(/\n/g, eol));
}

// ---------- helpers ----------
const slug = s => String(s)
  .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// Plain text that goes into MDX: no JSX braces or tags, no table breaks.
const escaped = s => String(s ?? '').replace(/\s+/g, ' ')
  .replace(/\|/g, '\\|').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = s => escaped(s).trim();
// Spec prose keeps its `code spans`; only the text between them is escaped.
const prose = s => String(s ?? '').replace(/\s+/g, ' ').trim().split(/(`[^`]*`)/).map((p, i) => (i % 2 ? p.replace(/\|/g, '\\|') : escaped(p))).join('');
const code = v => '`' + String(v).replace(/`/g, '') + '`';
const codes = vs => vs.map(code).join(' ');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map(r => `| ${r.join(' | ')} |`)].join('\n');

function refTarget(ref) {
  const parts = ref.replace(/^#\//, '').split('/');
  let node = spec;
  for (const p of parts) node = node?.[p];
  if (node === undefined) fail(`Unresolved $ref ${ref}`);
  return node || {};
}

// ---------- operations ----------
const METHODS = ['get', 'put', 'post', 'delete', 'patch'];
const ops = [];
for (const [p, item] of Object.entries(spec.paths || {})) {
  for (const m of METHODS) if (item[m]) ops.push({ kind: 'path', key: p, path: p, method: m, op: item[m], server: (item[m].servers || item.servers)?.[0]?.url });
}
for (const [name, item] of Object.entries(spec.webhooks || {})) {
  for (const m of METHODS) if (item[m]) ops.push({ kind: 'webhook', key: name, method: m, op: item[m] });
}
const HOSTED_TITLES = {
  en: { hostedReceiptSearch: 'Search for a receipt', hostedGetReceipt: 'Get a receipt again', hostedHealth: 'Report health' },
  fr: { hostedReceiptSearch: 'Chercher un reçu', hostedGetReceipt: 'Obtenir de nouveau un reçu', hostedHealth: 'Indiquer son état' },
};
const FR_TITLES = {
  createAccessToken: 'Obtenir un jeton d’accès',
  getAuthorizationServerMetadata: 'Obtenir les métadonnées du serveur OAuth',
  findReceipt: 'Trouver le reçu d’une transaction',
  findReceipts: 'Trouver les reçus de jusqu’à 100 transactions',
  listTransactions: 'Lister les transactions',
  getTransaction: 'Obtenir une transaction',
  updateTransaction: 'Mettre une transaction à jour',
  getReceipt: 'Obtenir le reçu d’une transaction',
  cancelTransaction: 'Annuler une transaction',
  listEvents: 'Lister les événements webhook et leur livraison',
  redeliverEvent: 'Renvoyer un événement',
  getEndpoint: 'Obtenir votre point de terminaison',
  putEndpoint: 'Inscrire ou remplacer votre point de terminaison',
  runTestSearch: 'Lancer un scénario de conformité (bac à sable)',
  getCertification: 'État de votre certification (bac à sable)',
  listMerchants: 'Lister vos marchands',
  getMerchant: 'Obtenir un marchand',
  putMerchant: 'Créer ou remplacer un marchand',
  deleteMerchant: 'Retirer un marchand',
  batchMerchants: 'Ajouter, modifier ou retirer jusqu’à 1 000 marchands',
  createMerchantImport: 'Commencer une importation de marchands',
  listMerchantImports: 'Lister les importations de marchands',
  getMerchantImport: 'Obtenir une importation de marchands',
  uploadMerchantImportFile: 'Téléverser le fichier d’importation',
  cancelMerchantImport: 'Annuler une importation en cours',
  listSearches: 'Lister les recherches qui vous ont été envoyées',
  updateReceipt: 'Mettre un reçu à jour',
  withdrawReceipt: 'Retirer un reçu',
  getJwks: 'Clés publiques de signature de Smartbills',
};
// Who calls an operation: card platforms (Get receipts), receipt providers (Provide your receipts), Smartbills
// calling a receipt provider's endpoints, or Smartbills sending a webhook to a card platform.
// The tag of the endpoints a receipt provider hosts (see hostedAsPaths).
const HOSTED_TAG = 'Endpoints you host';
const SOURCE_TAGS = ['Endpoint', 'Merchants', 'Merchant imports', 'Searches', 'Receipts', 'Keys'];
// The operation groups of the API reference tab. Each one is a group of docs.json, found by name in the
// tab, whose pages this script writes; the groups around them and their order are set in docs.json.
const LEAVES = [
  { key: 'auth', en: 'OAuth API', fr: 'API OAuth', has: o => o.tag === 'Authentication' },
  { key: 'transactions', en: 'Transactions', fr: 'Transactions', has: o => o.tag === 'Transactions' },
  { key: 'card-events', en: 'Event deliveries', fr: 'Livraison des événements', has: o => o.tag === 'Events' && o.kind === 'path' },
  { key: 'endpoint', en: 'Endpoint and certification', fr: 'Point de terminaison et certification', has: o => o.tag === 'Endpoint' },
  { key: 'merchants', en: 'Merchants', fr: 'Marchands', has: o => o.tag === 'Merchants' },
  { key: 'imports', en: 'Merchant imports', fr: 'Importations de marchands', has: o => o.tag === 'Merchant imports' },
  { key: 'receipts', en: 'Receipt updates', fr: 'Mises à jour de reçus', has: o => o.tag === 'Receipts' },
  { key: 'searches', en: 'Searches', fr: 'Recherches', has: o => o.tag === 'Searches' },
  { key: 'keys', en: 'Signing keys', fr: 'Clés de signature', has: o => o.tag === 'Keys' },
  { key: 'hosted', en: 'Endpoints you host', fr: 'Points de terminaison que vous hébergez', has: o => o.tag === HOSTED_TAG },
  { key: 'events', en: 'Webhook events', fr: 'Événements webhook', has: o => o.tag === 'Events' && o.kind === 'webhook' },
];
for (const o of ops) {
  o.id = o.op.operationId;
  if (!o.id) fail(`${o.method.toUpperCase()} ${o.key} has no operationId`);
  o.slug = slug(o.id);
  o.tag = o.op.tags?.[0];
  if (o.tag === 'Authentication') o.group = 'auth';
  else if (o.tag === 'Transactions' || (o.tag === 'Events' && o.kind === 'path')) o.group = 'card';
  else if (SOURCE_TAGS.includes(o.tag)) o.group = 'pos';
  else if (o.tag === HOSTED_TAG) o.group = 'hosted';
  else if (o.tag === 'Events' && o.kind === 'webhook') o.group = 'events';
  else fail(`${o.id}: tag "${o.tag}" belongs to no reference group`);
  const leaves = LEAVES.filter(l => l.has(o));
  if (leaves.length !== 1) fail(`${o.id}: tag "${o.tag}" matches ${leaves.length} operation groups of the API reference`);
  o.leaf = leaves[0] || LEAVES[0];
  if (o.tag === HOSTED_TAG) o.display = `${o.method.toUpperCase()} {baseUrl}${o.path}`;
  else if (o.kind === 'webhook') o.display = o.op.summary;
  // An operation on another server than the API's (the token endpoint) shows its full URL.
  else o.display = `${o.method.toUpperCase()} ${o.server || ''}${o.path}`;
  o.openapi = o.kind === 'webhook' ? `${SPEC_URL_PATH} webhook ${o.key}` : `${SPEC_URL_PATH} ${o.method.toUpperCase()} ${o.path}`;
  o.title = {
    en: HOSTED_TITLES.en[o.id] || o.op.summary,
    fr: HOSTED_TITLES.fr[o.id] || FR_TITLES[o.id] || (o.group === 'events' ? o.op.summary : null),
  };
  if (!o.title.fr) { warn(`No French title for ${o.id}; using the English summary.`); o.title.fr = o.op.summary; }
}
const LANGS = {
  en: { prefix: '', tab: 'API reference' },
  fr: { prefix: 'fr/', tab: 'Référence de l’API' },
};
const refPage = (lang, o) => `${LANGS[lang].prefix}enrichment/reference/${o.slug}`;

// ---------- 2. reference pages ----------
const yq = s => `'${String(s).replace(/'/g, "''")}'`;
for (const lang of Object.keys(LANGS)) {
  const dir = path.join(ROOT, LANGS[lang].prefix, 'enrichment', 'reference');
  fs.mkdirSync(dir, { recursive: true });
  const keep = new Set(ops.map(o => `${o.slug}.mdx`));
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.mdx') && !keep.has(f)) fs.rmSync(path.join(dir, f));
  for (const o of ops) {
    // No "Try it" on the endpoints a provider hosts: there is no server of ours to call.
    const playground = o.tag === HOSTED_TAG ? "playground: 'simple'\n" : '';
    const body = `---\ntitle: ${yq(o.title[lang])}\nopenapi: ${yq(o.openapi)}\n${playground}---\n`;
    fs.writeFileSync(path.join(dir, `${o.slug}.mdx`), body);
  }
}

// ---------- 3. docs.json operation groups ----------
const docsPath = path.join(ROOT, 'docs.json');
const docs = JSON.parse(fs.readFileSync(docsPath, 'utf8'));
// Every group of a tab, nested ones included.
const groupsIn = node => (node.groups || node.pages || []).flatMap(g => (typeof g === 'object' && g.group ? [g, ...groupsIn(g)] : []));
// Every page of a tab, nested groups included.
const pagesIn = node => (node.groups || node.pages || []).flatMap(g => (typeof g === 'string' ? [g] : pagesIn(g)));
for (const lang of Object.keys(LANGS)) {
  const block = docs.navigation.languages.find(l => l.language === lang);
  const tab = block?.tabs.find(t => t.tab === LANGS[lang].tab);
  if (!tab) { fail(`docs.json has no "${LANGS[lang].tab}" tab for ${lang}`); continue; }
  for (const leaf of LEAVES) {
    const found = groupsIn(tab).filter(g => g.group === leaf[lang]);
    if (found.length !== 1) { fail(`The ${lang} "${LANGS[lang].tab}" tab has ${found.length} "${leaf[lang]}" groups, not 1`); continue; }
    found[0].pages = ops.filter(o => o.leaf === leaf).map(o => refPage(lang, o));
  }
}
const docsText = JSON.stringify(docs, null, 2) + '\n';
if (docsText !== fs.readFileSync(docsPath, 'utf8')) fs.writeFileSync(docsPath, docsText);

// ---------- 4. snippets ----------
const servers = spec.servers || [];
const prodServer = servers.find(s => /production/i.test(s.description || '')) || servers[0];
const sandboxServer = servers.find(s => /sandbox/i.test(s.description || ''));
const tokenText = spec.paths?.['/receipts/search']?.post?.description || '';
const issMatch = /`iss`:\s*`([^`]+)`\s*\(sandbox:\s*`([^`]+)`\)/.exec(tokenText);
const jwksMatch = /JWKS\s*\(`([^`]+)`;\s*sandbox:\s*`([^`]+)`\)/.exec(tokenText);
if (!prodServer || !sandboxServer) fail('The spec needs a production and a sandbox server.');
if (!issMatch) fail('Cannot read the token issuers from the receipt search description (`iss`: `...` (sandbox: `...`)).');
if (!jwksMatch) fail('Cannot read the JWKS URLs from the receipt search description (JWKS (`...`; sandbox: `...`)).');
const tokenUrl = spec.components?.securitySchemes?.oauth2?.flows?.clientCredentials?.tokenUrl;
// The authorization server's issuer: the `aud` of a client assertion (not the token URL).
const authIssuer = spec.components?.securitySchemes?.oauth2?.['x-smartbills-issuer'];
if (!tokenUrl) fail('The oauth2 security scheme has no tokenUrl.');
if (!authIssuer) fail('The oauth2 security scheme has no x-smartbills-issuer.');
const ENV = {
  production: { base: prodServer?.url, iss: issMatch?.[1], jwks: jwksMatch?.[1] },
  sandbox: { base: sandboxServer?.url, iss: issMatch?.[2], jwks: jwksMatch?.[2] },
};

const ERROR_LIST = spec['x-smartbills-error-codes'] || [];
const ERROR_ENUM = spec.components.schemas.ErrorCode?.enum || [];
const FIELD_LIST = spec['x-smartbills-field-error-codes'] || [];
const FIELD_ENUM = spec.components.schemas.FieldErrorCode?.enum || [];
const SANDBOX = spec['x-smartbills-sandbox-scenarios'] || { scenarios: [] };
const enumOf = name => spec.components.schemas[name]?.enum || [];

// Words for each language. English "when" texts come from the spec; French ones are translated here.
const T = {
  en: {
    env: ['Environment', 'Base URL', 'Token issuer (`iss`)', 'Signing keys (JWKS)'],
    envNames: { production: 'Production', sandbox: 'Sandbox' },
    tokenLine: (url, issuer) => `Access tokens come from ${url}, in both environments. The \`aud\` of your client assertion is the issuer, ${issuer}, not the token URL.`,
    scopes: ['Scope', 'Allows'],
    who: { card: 'Card platform', pos: 'Receipt provider' },
    http: ['Status', 'Name', 'Meaning', 'Retry'],
    errors: ['Code', 'HTTP', 'When', 'What to do'],
    fields: ['Code', 'When', 'How to fix it'],
    transactionStatus: ['Status', 'Final', 'Meaning'],
    transactionReason: ['Reason', 'With status', 'Meaning', 'What to do'],
    search: ['`status`', '`reason`', 'Meaning', 'What Smartbills does', 'What the card platform sees'],
    simple: ['Status', 'Meaning'],
    checks: ['Check', 'Passes when'],
    namedEnums: ['Enum', 'Values'],
    nestedEnums: ['Field', 'Values'],
    sandbox: ['Descriptor', 'Outcome'],
    tests: ['Scenario', 'What Smartbills sends', 'Your endpoint passes when it answers'],
    events: ['Event', 'When'],
    ops: ['Operation', 'Endpoint', 'Group'],
    headers: ['Header', 'Required', 'Meaning'],
    yes: 'Yes', no: 'No',
  },
  fr: {
    env: ['Environnement', 'URL de base', 'Émetteur du jeton (`iss`)', 'Clés de signature (JWKS)'],
    envNames: { production: 'Production', sandbox: 'Bac à sable' },
    tokenLine: (url, issuer) => `Les jetons d’accès s’obtiennent à ${url}, dans les deux environnements. L’\`aud\` de votre assertion client est l’émetteur, ${issuer}, et non l’URL du jeton.`,
    scopes: ['Portée', 'Permet'],
    who: { card: 'Plateforme de cartes', pos: 'Fournisseur de reçus' },
    http: ['Statut', 'Nom', 'Signification', 'Réessayer'],
    errors: ['Code', 'HTTP', 'Quand', 'Que faire'],
    fields: ['Code', 'Quand', 'Comment corriger'],
    transactionStatus: ['Statut', 'Final', 'Signification'],
    transactionReason: ['Raison', 'Avec le statut', 'Signification', 'Que faire'],
    search: ['`status`', '`reason`', 'Signification', 'Ce que fait Smartbills', 'Ce que voit la plateforme de cartes'],
    simple: ['Statut', 'Signification'],
    checks: ['Vérification', 'Réussie quand'],
    namedEnums: ['Énumération', 'Valeurs'],
    nestedEnums: ['Champ', 'Valeurs'],
    sandbox: ['Descripteur', 'Résultat'],
    tests: ['Scénario', 'Ce que Smartbills envoie', 'Votre point de terminaison réussit s’il répond'],
    events: ['Événement', 'Quand'],
    ops: ['Opération', 'Point de terminaison', 'Groupe'],
    headers: ['En-tête', 'Obligatoire', 'Signification'],
    yes: 'Oui', no: 'Non',
  },
};

const HTTP = {
  '200': { en: ['OK', 'The request worked. The body holds the result.', 'No need'], fr: ['OK', 'La requête a réussi. Le corps contient le résultat.', 'Inutile'] },
  '201': { en: ['Created', 'A new resource was created.', 'No need'], fr: ['Créé', 'Une nouvelle ressource a été créée.', 'Inutile'] },
  '202': { en: ['Accepted', 'Accepted for processing. The result comes later, by webhook or by reading the resource.', 'No need'], fr: ['Accepté', 'Accepté pour traitement. Le résultat arrive plus tard, par webhook ou en relisant la ressource.', 'Inutile'] },
  '204': { en: ['No content', 'The request worked and there is no body.', 'No need'], fr: ['Aucun contenu', 'La requête a réussi et la réponse n’a pas de corps.', 'Inutile'] },
  '2XX': { en: ['Any success', 'Webhooks only: answer any 2xx to confirm you received the event.', 'No need'], fr: ['Tout succès', 'Webhooks seulement : répondez par n’importe quel 2xx pour confirmer la réception.', 'Inutile'] },
  '400': { en: ['Bad request', 'The request cannot be read: invalid JSON, a malformed header, an unknown version or a missing idempotency key.', 'No, fix it first'], fr: ['Requête invalide', 'La requête est illisible : JSON invalide, en-tête mal formé, version inconnue ou clé d’idempotence manquante.', 'Non, corrigez d’abord'] },
  '401': { en: ['Unauthorized', 'The access token is missing, expired or invalid. On the endpoints you host: Smartbills’ token was refused.', 'Once, with a new token'], fr: ['Non autorisé', 'Le jeton d’accès est absent, expiré ou invalide. Sur les points de terminaison que vous hébergez : le jeton de Smartbills a été refusé.', 'Une fois, avec un nouveau jeton'] },
  '403': { en: ['Forbidden', 'The token lacks the scope, the client has the wrong role, production access is not approved, or the operation is sandbox only.', 'No'], fr: ['Interdit', 'Le jeton n’a pas la portée, le client n’a pas le bon rôle, l’accès en production n’est pas approuvé ou l’opération n’existe qu’en bac à sable.', 'Non'] },
  '404': { en: ['Not found', 'No such resource for this client, or no such path.', 'No'], fr: ['Introuvable', 'Cette ressource n’existe pas pour ce client, ou ce chemin n’existe pas.', 'Non'] },
  '402': { en: ['Payment required', 'Your developer team is on hold.', 'After settling it in Billing'], fr: ['Paiement requis', 'Votre équipe de développement est suspendue.', 'Après avoir réglé la situation dans Facturation'] },
  '409': { en: ['Conflict', 'The resource is not in a state that allows this, or the idempotency key clashes.', 'After reading the resource again'], fr: ['Conflit', 'La ressource n’est pas dans un état qui le permet, ou la clé d’idempotence entre en conflit.', 'Après avoir relu la ressource'] },
  '410': { en: ['Gone', 'The provider withdrew the receipt, or it can no longer be asked for. On the endpoints you host: you no longer have the receipt.', 'No'], fr: ['Disparu', 'Le fournisseur a retiré le reçu, ou on ne peut plus le demander. Sur les points de terminaison que vous hébergez : vous n’avez plus le reçu.', 'Non'] },
  '412': { en: ['Precondition failed', 'If-Match does not match the current ETag.', 'After reading the resource again'], fr: ['Précondition non remplie', 'If-Match ne correspond pas à l’ETag actuel.', 'Après avoir relu la ressource'] },
  '413': { en: ['Payload too large', 'Over a size or item-count limit.', 'No, split it'], fr: ['Contenu trop volumineux', 'Une limite de taille ou de nombre d’éléments est dépassée.', 'Non, divisez-le'] },
  '415': { en: ['Unsupported media type', 'Wrong Content-Type.', 'No'], fr: ['Type de média non pris en charge', 'Mauvais Content-Type.', 'Non'] },
  '422': { en: ['Unprocessable content', 'The request is readable but a field is invalid, or the endpoint failed verification.', 'No, fix it first'], fr: ['Contenu non traitable', 'La requête est lisible, mais un champ est invalide ou le point de terminaison a échoué à la vérification.', 'Non, corrigez d’abord'] },
  '429': { en: ['Too many requests', 'Over the rate limit or the agreed capacity.', 'Yes, after Retry-After'], fr: ['Trop de requêtes', 'La limite de débit ou la capacité convenue est dépassée.', 'Oui, après Retry-After'] },
  '500': { en: ['Internal server error', 'An unexpected error.', 'Yes, with backoff and the same idempotency key'], fr: ['Erreur interne', 'Une erreur inattendue.', 'Oui, avec délai croissant et la même clé d’idempotence'] },
  '503': { en: ['Service unavailable', 'Temporarily unavailable.', 'Yes, after Retry-After or with backoff'], fr: ['Service indisponible', 'Temporairement indisponible.', 'Oui, après Retry-After ou avec délai croissant'] },
};

const ERRORS_FR_WHEN = {
  BAD_REQUEST: 'Le corps n’est pas du JSON valide, ou un en-tête est mal formé.',
  UNSUPPORTED_VERSION: 'Le Smartbills-Version est inconnu, ou le fournisseur ne le sert pas.',
  IDEMPOTENCY_KEY_REQUIRED: 'Un POST sans Idempotency-Key.',
  UNAUTHORIZED: 'Le jeton est absent, expiré ou invalide; ou le fournisseur a refusé le jeton de Smartbills.',
  FORBIDDEN: 'Le jeton n’a pas la portée requise, ou le client n’a pas le bon rôle.',
  ACCESS_NOT_APPROVED: 'L’accès en production n’est pas approuvé pour ce client.',
  SANDBOX_ONLY: 'L’opération n’existe qu’en bac à sable.',
  NOT_FOUND: 'Le chemin n’existe pas.',
  TRANSACTION_NOT_FOUND: 'Aucune transaction de cet identifiant pour ce client.',
  MERCHANT_NOT_FOUND: 'Aucun marchand de ce nom pour ce fournisseur.',
  IMPORT_NOT_FOUND: 'Aucune importation de ce nom pour ce fournisseur.',
  ENDPOINT_NOT_REGISTERED: 'Le fournisseur n’a pas encore de point de terminaison.',
  IDEMPOTENCY_KEY_REUSED: 'La clé a déjà servi avec un autre corps.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS: 'La première requête avec cette clé est encore en cours.',
  BILLING_SUSPENDED: 'L’équipe de développement de la plateforme de cartes est suspendue : solde impayé, aucun mode de paiement ou suspension par Smartbills.',
  CLIENT_REFERENCE_REUSED: 'Ce clientReference appartient à une autre transaction que vous avez envoyée.',
  TRANSACTION_CANCELLED: 'Mise à jour d’une transaction dont vous avez arrêté la recherche.',
  WEBHOOK_NOT_REGISTERED: 'Une transaction est envoyée avant qu’un webhook soit inscrit pour ce client.',
  RECEIPT_NOT_AVAILABLE: 'La transaction n’a aucun reçu : elle est encore en attente, ou s’est terminée sans reçu.',
  TRANSACTION_ENDED: 'Annulation d’une transaction dont la recherche est déjà terminée.',
  IMPORT_STATE_CONFLICT: 'Téléversement, confirmation ou annulation dans le mauvais état d’importation.',
  RECEIPT_GONE: 'Le fournisseur a retiré le reçu, ou on ne peut plus le lui demander.',
  PRECONDITION_FAILED: 'If-Match ne correspond pas à l’ETag.',
  PAYLOAD_TOO_LARGE: 'Une limite de taille ou de nombre d’éléments est dépassée.',
  UNSUPPORTED_MEDIA_TYPE: 'Mauvais Content-Type pour ce point de terminaison.',
  VALIDATION_FAILED: 'Un ou plusieurs champs sont invalides; voir errors.',
  INSUFFICIENT_TRANSACTION_DATA: 'Aucune règle d’appariement ne peut s’appliquer avec les champs envoyés.',
  ENDPOINT_VERIFICATION_FAILED: 'Une vérification du point de terminaison du fournisseur a échoué; voir checks.',
  RATE_LIMITED: 'Trop de requêtes; réessayez après Retry-After.',
  INTERNAL_SERVER_ERROR: 'Une erreur inattendue; on peut réessayer avec la même clé d’idempotence.',
  SERVICE_UNAVAILABLE: 'Temporairement indisponible; réessayez après Retry-After.',
};
const ERROR_ADVICE = {
  BAD_REQUEST: { en: 'Check that the body is valid JSON and the headers are well formed. Do not retry the same request.', fr: 'Vérifiez que le corps est du JSON valide et que les en-têtes sont bien formés. Ne renvoyez pas la même requête.' },
  UNSUPPORTED_VERSION: { en: 'Send a version listed in the release history, or leave the header out to use your pinned version.', fr: 'Envoyez une version de l’historique des versions, ou omettez l’en-tête pour utiliser votre version fixée.' },
  IDEMPOTENCY_KEY_REQUIRED: { en: 'Add an Idempotency-Key header, 8 to 255 characters and unique per operation, to every POST.', fr: 'Ajoutez un en-tête Idempotency-Key, de 8 à 255 caractères et unique par opération, à chaque POST.' },
  UNAUTHORIZED: { en: 'Get a new access token and retry once. If it still fails, check the client ID, the signing key and the token URL.', fr: 'Obtenez un nouveau jeton d’accès et réessayez une fois. Si l’erreur persiste, vérifiez l’identifiant client, la clé de signature et l’URL du jeton.' },
  FORBIDDEN: { en: 'Ask for a token with the scope the operation lists, and check that the client has the right role (card platform or receipt provider).', fr: 'Demandez un jeton avec la portée indiquée par l’opération et vérifiez que le client a le bon rôle (plateforme de cartes ou fournisseur de reçus).' },
  ACCESS_NOT_APPROVED: { en: 'Production access opens once Smartbills approves it, and for a receipt provider once it is certified. Keep testing in the sandbox.', fr: 'L’accès en production s’ouvre une fois approuvé par Smartbills et, pour un fournisseur de reçus, une fois celui-ci certifié. Continuez vos tests en bac à sable.' },
  SANDBOX_ONLY: { en: 'Call it on the sandbox base URL.', fr: 'Appelez-la sur l’URL de base du bac à sable.' },
  NOT_FOUND: { en: 'Check the path and the method.', fr: 'Vérifiez le chemin et la méthode.' },
  TRANSACTION_NOT_FOUND: { en: 'Check the transaction ID. A transaction is visible only to the client that sent it.', fr: 'Vérifiez l’identifiant de la transaction. Une transaction n’est visible que pour le client qui l’a envoyée.' },
  MERCHANT_NOT_FOUND: { en: 'Check the merchant ID: it is case-sensitive and URL-encoded.', fr: 'Vérifiez l’identifiant du marchand : il est sensible à la casse et encodé pour l’URL.' },
  IMPORT_NOT_FOUND: { en: 'Check the import ID returned when you created the import.', fr: 'Vérifiez l’identifiant renvoyé à la création de l’importation.' },
  ENDPOINT_NOT_REGISTERED: { en: 'Register your endpoint with PUT /v1/endpoint first.', fr: 'Inscrivez d’abord votre point de terminaison avec PUT /v1/endpoint.' },
  IDEMPOTENCY_KEY_REUSED: { en: 'Use a new key for a different request. Reuse a key only to retry the exact same request.', fr: 'Utilisez une nouvelle clé pour une autre requête. Ne réutilisez une clé que pour renvoyer exactement la même requête.' },
  IDEMPOTENCY_REQUEST_IN_PROGRESS: { en: 'Wait a moment and retry with the same key.', fr: 'Attendez un instant et réessayez avec la même clé.' },
  BILLING_SUSPENDED: { en: 'Open Billing in the developer console and settle what it shows. Calls work again once the hold is lifted.', fr: 'Ouvrez Facturation dans la console développeur et réglez ce qui y est indiqué. Les appels fonctionnent de nouveau une fois la suspension levée.' },
  CLIENT_REFERENCE_REUSED: { en: 'Send each transaction with its own clientReference. To send new details of the first one, update it.', fr: 'Envoyez chaque transaction avec son propre clientReference. Pour envoyer de nouveaux détails de la première, mettez-la à jour.' },
  TRANSACTION_CANCELLED: { en: 'Nothing to do if you meant to stop. To look for the receipt after all, send the transaction with a new clientReference.', fr: 'Rien à faire si vous vouliez arrêter. Pour chercher le reçu malgré tout, envoyez la transaction avec un nouveau clientReference.' },
  WEBHOOK_NOT_REGISTERED: { en: 'Register a webhook in the developer console, then send the transaction again with a new idempotency key.', fr: 'Inscrivez un webhook dans la console développeur, puis renvoyez la transaction avec une nouvelle clé d’idempotence.' },
  RECEIPT_NOT_AVAILABLE: { en: 'Read the transaction. Only a FOUND transaction has a receipt.', fr: 'Relisez la transaction. Seule une transaction FOUND a un reçu.' },
  TRANSACTION_ENDED: { en: 'Nothing to stop. Read the transaction to see how its search ended.', fr: 'Il n’y a rien à arrêter. Relisez la transaction pour voir comment sa recherche s’est terminée.' },
  IMPORT_STATE_CONFLICT: { en: 'Read the import and act on its current status.', fr: 'Relisez l’importation et agissez selon son statut actuel.' },
  RECEIPT_GONE: { en: 'Read the transaction. When it is REVOKED, stop using the receipt you have.', fr: 'Relisez la transaction. Si elle est REVOKED, n’utilisez plus le reçu que vous avez.' },
  PRECONDITION_FAILED: { en: 'Read the resource, take its current ETag and retry with that If-Match.', fr: 'Relisez la ressource, prenez son ETag actuel et réessayez avec ce If-Match.' },
  PAYLOAD_TOO_LARGE: { en: 'Split the request: 100 transactions or 1,000 merchant operations per batch, 2 GB per import file.', fr: 'Divisez la requête : 100 transactions ou 1 000 opérations de marchands par lot, 2 Go par fichier d’importation.' },
  UNSUPPORTED_MEDIA_TYPE: { en: 'Send application/json, or the Content-Type in upload.headers for an import file.', fr: 'Envoyez application/json, ou le Content-Type indiqué dans upload.headers pour un fichier d’importation.' },
  VALIDATION_FAILED: { en: 'Fix each entry of errors: field is a JSON Pointer and code a field error code.', fr: 'Corrigez chaque entrée de errors : field est un pointeur JSON et code, un code d’erreur de champ.' },
  INSUFFICIENT_TRANSACTION_DATA: { en: 'Send more of the transaction: an identifier, an authorization code with the last four, or the first six and last four.', fr: 'Envoyez plus de données : un identifiant, un code d’autorisation avec les quatre derniers chiffres, ou les six premiers et quatre derniers chiffres.' },
  ENDPOINT_VERIFICATION_FAILED: { en: 'Read checks, fix the failing check and register again. Your previous endpoint stays live meanwhile.', fr: 'Lisez checks, corrigez la vérification en échec et réinscrivez-vous. Votre point de terminaison précédent reste actif entre-temps.' },
  RATE_LIMITED: { en: 'Wait Retry-After seconds, then retry with the same idempotency key.', fr: 'Attendez le nombre de secondes de Retry-After, puis réessayez avec la même clé d’idempotence.' },
  INTERNAL_SERVER_ERROR: { en: 'Retry with backoff and the same idempotency key. Quote the request ID to support if it repeats.', fr: 'Réessayez avec un délai croissant et la même clé d’idempotence. Donnez l’identifiant de requête au soutien si l’erreur se répète.' },
  SERVICE_UNAVAILABLE: { en: 'Retry after Retry-After, or with backoff.', fr: 'Réessayez après Retry-After, ou avec un délai croissant.' },
};
const FIELDS_FR_WHEN = {
  REQUIRED_FIELD: 'Un champ obligatoire est absent ou vide.',
  INVALID_FORMAT: 'La valeur ne respecte pas le format attendu.',
  INVALID_ENUM: 'La valeur ne fait pas partie des valeurs permises.',
  INVALID_DATE: 'Date ou horodatage avec décalage invalide.',
  INVALID_URL: 'URL HTTPS invalide.',
  INVALID_AMOUNT: 'Pas une chaîne décimale, ou trop de décimales pour la devise.',
  INVALID_CURRENCY_CODE: 'Pas un code ISO 4217.',
  FIELD_TOO_LONG: 'Plus long que la longueur maximale.',
  TOO_MANY_ITEMS: 'Plus d’éléments que le maximum.',
  OUT_OF_RANGE: 'Un nombre ou une date hors de la plage permise.',
  UNKNOWN_FIELD: 'Un champ que le schéma ne définit pas, dans une écriture.',
  FORBIDDEN_FIELD: 'Un champ que cet appelant ne peut pas envoyer (par exemple merchant.id venant d’une plateforme de cartes).',
  PAN_DETECTED: 'Une valeur ressemble à un numéro de carte complet.',
  FORBIDDEN_CONTENT: 'Le reçu contient des données qu’il ne doit jamais porter (coordonnées du client, adresses, cryptogrammes).',
  CURRENCY_MISMATCH: 'Un montant n’est pas dans la devise du total.',
  TOTALS_MISMATCH: 'Les totaux du reçu s’écartent de plus de 2 fois la plus petite unité de la devise (0,02 CAD, 2 JPY).',
  PAYMENT_MISMATCH: 'Le paiement que nomme match.paymentId, ou son remboursement pour un CREDIT, ne concorde pas avec la transaction.',
  CONFLICTING_FIELDS: 'Deux champs se contredisent.',
  DUPLICATE: 'La même valeur apparaît deux fois là où elle doit être unique.',
  RESERVED_VALUE: 'Une valeur réservée (les identifiants de marchand batch et imports).',
};
const FIELD_FIX = {
  REQUIRED_FIELD: { en: 'Send the field with a value.', fr: 'Envoyez le champ avec une valeur.' },
  INVALID_FORMAT: { en: 'Match the pattern in the reference, for example 4 digits for last4.', fr: 'Respectez le motif de la référence, par exemple 4 chiffres pour last4.' },
  INVALID_ENUM: { en: 'Use one of the listed values. Enums are UPPER_SNAKE_CASE.', fr: 'Utilisez une des valeurs listées. Les énumérations sont en UPPER_SNAKE_CASE.' },
  INVALID_DATE: { en: 'Use RFC 3339 with an offset for fields ending in At, and YYYY-MM-DD for fields ending in Date.', fr: 'Utilisez RFC 3339 avec décalage pour les champs en At, et AAAA-MM-JJ pour les champs en Date.' },
  INVALID_URL: { en: 'Use an absolute https:// URL.', fr: 'Utilisez une URL absolue en https://.' },
  INVALID_AMOUNT: { en: 'Send a decimal string with the currency’s minor digits, such as "27.61".', fr: 'Envoyez une chaîne décimale avec les décimales de la devise, comme "27.61".' },
  INVALID_CURRENCY_CODE: { en: 'Use an uppercase ISO 4217 code such as CAD.', fr: 'Utilisez un code ISO 4217 en majuscules, comme CAD.' },
  FIELD_TOO_LONG: { en: 'Shorten the value to the maximum length in the reference.', fr: 'Raccourcissez la valeur à la longueur maximale de la référence.' },
  TOO_MANY_ITEMS: { en: 'Send fewer items, for example at most 50 acceptors per merchant or 1,000 line items per receipt.', fr: 'Envoyez moins d’éléments, par exemple au plus 50 accepteurs par marchand ou 1 000 lignes par reçu.' },
  OUT_OF_RANGE: { en: 'Keep the value in the documented range, for example a deadlineAt at most 7 days ahead.', fr: 'Restez dans la plage documentée, par exemple un deadlineAt d’au plus 7 jours.' },
  UNKNOWN_FIELD: { en: 'Remove fields the schema does not define.', fr: 'Retirez les champs que le schéma ne définit pas.' },
  FORBIDDEN_FIELD: { en: 'Remove it. Card platforms never send merchant.id.', fr: 'Retirez-le. Les plateformes de cartes n’envoient jamais merchant.id.' },
  PAN_DETECTED: { en: 'Never send a full card number. Send first6 and last4.', fr: 'N’envoyez jamais un numéro de carte complet. Envoyez first6 et last4.' },
  FORBIDDEN_CONTENT: { en: 'Remove customer contact details, addresses, loyalty numbers, card fingerprints and cryptograms.', fr: 'Retirez les coordonnées du client, les adresses, les numéros de fidélité, les empreintes de carte et les cryptogrammes.' },
  CURRENCY_MISMATCH: { en: 'Express every amount in the currency of total.', fr: 'Exprimez chaque montant dans la devise du total.' },
  TOTALS_MISMATCH: { en: 'Make subTotal, discounts, taxes, tip and fees add up to total, within 2 of the currency\'s smallest units.', fr: 'Faites concorder subTotal, rabais, taxes, pourboire et frais avec total, avec un écart d’au plus 2 fois la plus petite unité de la devise.' },
  PAYMENT_MISMATCH: { en: 'Give in match.paymentId the ID of the payment that agrees with the transaction.', fr: 'Donnez dans match.paymentId l’identifiant du paiement qui concorde avec la transaction.' },
  CONFLICTING_FIELDS: { en: 'Make the two fields agree. The message names both.', fr: 'Faites concorder les deux champs. Le message les nomme.' },
  DUPLICATE: { en: 'Remove the repeated value.', fr: 'Retirez la valeur répétée.' },
  RESERVED_VALUE: { en: 'Pick another merchant ID.', fr: 'Choisissez un autre identifiant de marchand.' },
};
const TRANSACTION_STATUS = {
  PENDING: { final: false, en: 'Smartbills is still looking. reason may say NOT_READY while it waits for the sale to close.', fr: 'Smartbills cherche encore. reason peut indiquer NOT_READY en attendant que la vente soit finalisée.' },
  FOUND: { final: true, en: 'A sale matched. The receipt is in receipt, and what it cost you in cost.', fr: 'Une vente correspond. Le reçu est dans receipt, et ce qu’il vous a coûté dans cost.' },
  NOT_FOUND: { final: true, en: 'No receipt. reason says why.', fr: 'Aucun reçu. reason indique pourquoi.' },
  MULTIPLE_FOUND: { final: true, en: 'Several sales fit and nobody guesses. candidateCount says how many. No receipt.', fr: 'Plusieurs ventes correspondent et personne ne devine. candidateCount indique combien. Aucun reçu.' },
  CANCELLED: { final: true, en: 'You stopped the search while it was PENDING.', fr: 'Vous avez arrêté la recherche pendant qu’elle était PENDING.' },
  REVOKED: { final: true, en: 'The receipt was found, then its provider withdrew it. Stop using it.', fr: 'Le reçu a été trouvé, puis son fournisseur l’a retiré. Ne l’utilisez plus.' },
  FAILED: { final: true, en: 'Smartbills could not finish: the receipt provider stayed down, or its receipt failed validation.', fr: 'Smartbills n’a pas pu terminer : le fournisseur de reçus est resté indisponible ou son reçu a échoué à la validation.' },
};
const TRANSACTION_REASON = {
  NOT_READY: { with: 'PENDING, NOT_FOUND', en: ['The sale exists but is not final yet. Smartbills keeps trying until deadlineAt.', 'Wait for the webhook.'], fr: ['La vente existe, mais n’est pas encore finale. Smartbills réessaie jusqu’à deadlineAt.', 'Attendez le webhook.'] },
  PROVIDER_UNAVAILABLE: { with: 'FAILED', en: ['The receipt provider stayed unavailable until the deadline.', 'Update the transaction later, even with the same details, to search again.'], fr: ['Le fournisseur de reçus est resté indisponible jusqu’à l’échéance.', 'Mettez la transaction à jour plus tard, même avec les mêmes détails, pour chercher de nouveau.'] },
  NOT_ROUTABLE: { with: 'NOT_FOUND', en: ['No receipt provider covers this merchant, or the merchant opted out. You are never told which.', 'Do not retry for the same transaction.'], fr: ['Aucun fournisseur de reçus ne couvre ce marchand, ou le marchand s’est retiré. On ne vous dit jamais lequel.', 'Ne réessayez pas pour la même transaction.'] },
  NO_MATCHING_SALE: { with: 'NOT_FOUND', en: ['The receipt provider has no sale that fits the transaction.', 'Check what you sent against the field recommendations. Update the transaction when it clears or you learn an identifier.'], fr: ['Le fournisseur de reçus n’a aucune vente qui correspond à la transaction.', 'Comparez ce que vous avez envoyé aux recommandations de champs. Mettez la transaction à jour quand elle est réglée ou que vous apprenez un identifiant.'] },
  TOO_OLD: { with: 'NOT_FOUND', en: ['The sale is older than the 13 months a provider keeps searchable.', 'None.'], fr: ['La vente date de plus de 13 mois, la période que le fournisseur garde consultable.', 'Rien.'] },
  VOIDED: { with: 'NOT_FOUND', en: ['The sale was voided, so there is no receipt.', 'None.'], fr: ['La vente a été annulée; il n’y a donc pas de reçu.', 'Rien.'] },
  RECEIPT_INVALID: { with: 'FAILED', en: ['The provider returned a receipt that failed Smartbills’ validation.', 'None. Smartbills follows up with the provider.'], fr: ['Le fournisseur a renvoyé un reçu qui a échoué à la validation de Smartbills.', 'Rien. Smartbills fait le suivi avec le fournisseur.'] },
  SPEND_LIMIT_REACHED: { with: 'FAILED', en: ['A receipt was found, but it would take your team over its monthly spending limit. You are not billed for it.', 'Raise the limit in the developer console, then update the transaction to search again.'], fr: ['Un reçu a été trouvé, mais il ferait dépasser le plafond de dépenses mensuel de votre équipe. Il ne vous est pas facturé.', 'Augmentez le plafond dans la console développeur, puis mettez la transaction à jour pour chercher de nouveau.'] },
  INTERNAL_ERROR: { with: 'FAILED', en: ['Smartbills failed.', 'Update the transaction to search again. Report its ID if it repeats.'], fr: ['Smartbills a échoué.', 'Mettez la transaction à jour pour chercher de nouveau. Signalez son identifiant si cela se répète.'] },
};
const SEARCH_ROWS = [
  ['FOUND', '', { en: ['A rule left exactly one sale (identifiers all agreeing).', 'Validates and delivers the receipt.', 'FOUND, with match.confidence'], fr: ['Une règle a laissé une seule vente (tous les identifiants concordent).', 'Valide et livre le reçu.', 'FOUND, avec match.confidence'] }],
  ['NOT_FOUND', 'NO_MATCHING_SALE', { en: ['No sale satisfies any rule.', 'Ends the search.', 'NOT_FOUND'], fr: ['Aucune vente ne satisfait une règle.', 'Termine la recherche.', 'NOT_FOUND'] }],
  ['NOT_FOUND', 'NOT_READY', { en: ['The sale is likely there but not final. Optional retryAfterSeconds, 60 to 86,400.', 'Searches again until the transaction’s deadline.', 'PENDING, then NOT_FOUND if never ready'], fr: ['La vente existe sans doute, mais n’est pas finale. retryAfterSeconds facultatif, de 60 à 86 400.', 'Cherche de nouveau jusqu’à l’échéance.', 'PENDING, puis NOT_FOUND si jamais prête'] }],
  ['NOT_FOUND', 'VOIDED', { en: ['The sale was voided.', 'Ends the search.', 'NOT_FOUND'], fr: ['La vente a été annulée.', 'Termine la recherche.', 'NOT_FOUND'] }],
  ['NOT_FOUND', 'TOO_OLD', { en: ['Older than the 13 months of history.', 'Ends the search.', 'NOT_FOUND'], fr: ['Plus vieille que les 13 mois d’historique.', 'Termine la recherche.', 'NOT_FOUND'] }],
  ['NOT_FOUND', 'MERCHANT_OPTED_OUT', { en: ['The merchant opted out on the provider side.', 'Stops searching this merchant for an hour. Your list does not change.', 'NOT_FOUND with NOT_ROUTABLE'], fr: ['Le marchand s’est retiré du côté du fournisseur.', 'Cesse de chercher chez ce marchand pendant une heure. Votre liste ne change pas.', 'NOT_FOUND avec NOT_ROUTABLE'] }],
  ['NOT_FOUND', 'MERCHANT_UNKNOWN', { en: ['The provider no longer serves merchant.id.', 'Stops searching this merchant for an hour. Your list does not change.', 'NOT_FOUND with NOT_ROUTABLE'], fr: ['Le fournisseur ne sert plus merchant.id.', 'Cesse de chercher chez ce marchand pendant une heure. Votre liste ne change pas.', 'NOT_FOUND avec NOT_ROUTABLE'] }],
  ['MULTIPLE_FOUND', '', { en: ['Several sales fit, or identifiers point to different sales. No receipt.', 'Ends the search.', 'MULTIPLE_FOUND'], fr: ['Plusieurs ventes correspondent, ou les identifiants pointent vers des ventes différentes. Aucun reçu.', 'Termine la recherche.', 'MULTIPLE_FOUND'] }],
];
const SEARCH_LOG = {
  FOUND: { en: 'You answered FOUND and the receipt passed validation.', fr: 'Vous avez répondu FOUND et le reçu a passé la validation.' },
  NOT_FOUND: { en: 'You answered NOT_FOUND; reason holds your reason.', fr: 'Vous avez répondu NOT_FOUND; reason contient votre raison.' },
  MULTIPLE_FOUND: { en: 'You answered MULTIPLE_FOUND.', fr: 'Vous avez répondu MULTIPLE_FOUND.' },
  REJECTED: { en: 'You answered, but Smartbills refused the receipt. errors lists why.', fr: 'Vous avez répondu, mais Smartbills a refusé le reçu. errors indique pourquoi.' },
  ERROR: { en: 'No usable answer: a timeout, an HTTP error or a body that is not JSON.', fr: 'Aucune réponse utilisable : délai dépassé, erreur HTTP ou corps qui n’est pas du JSON.' },
};
const CHECKS = {
  HEALTH: { en: 'GET {baseUrl}/health answered UP within 1 second.', fr: 'GET {baseUrl}/health a répondu UP en moins d’une seconde.' },
  PROBE_SEARCH: { en: 'A search for a reserved merchant answered NOT_FOUND with MERCHANT_UNKNOWN.', fr: 'Une recherche pour un marchand réservé a répondu NOT_FOUND avec MERCHANT_UNKNOWN.' },
  INVALID_TOKEN_PROBE: { en: 'A search with an invalid token was refused with 401.', fr: 'Une recherche avec un jeton invalide a été refusée avec 401.' },
};
const TEST_SCENARIOS = {
  FOUND: { en: ['A search for the conformance sale TST001, 42.50 CAD.', '200 with FOUND and a receipt that passes validation.'], fr: ['Une recherche pour la vente de conformité TST001, 42,50 CAD.', '200 avec FOUND et un reçu qui passe la validation.'] },
  NO_MATCHING_SALE: { en: ['A transaction that no sale fits: TST999, 99.99 CAD.', 'NOT_FOUND with reason NO_MATCHING_SALE.'], fr: ['Une transaction à laquelle aucune vente ne correspond : TST999, 99,99 CAD.', 'NOT_FOUND avec la raison NO_MATCHING_SALE.'] },
  NOT_READY: { en: ['The open tab TST002, 18.00 CAD, with the tip pending.', 'NOT_FOUND with reason NOT_READY.'], fr: ['L’addition ouverte TST002, 18,00 CAD, dont le pourboire est en attente.', 'NOT_FOUND avec la raison NOT_READY.'] },
  MULTIPLE_FOUND: { en: ['TST003, 10.00 CAD, which two of your sales fit equally well.', 'MULTIPLE_FOUND with candidateCount of 2 or more, and no receipt.'], fr: ['TST003, 10,00 CAD, auquel deux de vos ventes correspondent aussi bien l’une que l’autre.', 'MULTIPLE_FOUND avec candidateCount d’au moins 2, sans reçu.'] },
  MERCHANT_UNKNOWN: { en: ['The TST001 search, for a merchant ID you do not serve.', 'NOT_FOUND with reason MERCHANT_UNKNOWN.'], fr: ['La recherche TST001, pour un identifiant de marchand que vous ne servez pas.', 'NOT_FOUND avec la raison MERCHANT_UNKNOWN.'] },
  INVALID_TOKEN: { en: ['The TST001 search nine times, each with one thing wrong in the token: not a token, another signing key, expired, another `iss`, `aud`, `htm`, `htu` or `body_sha256`, and a `jti` used before.', '401 each time, and no search runs.'], fr: ['La recherche TST001 neuf fois, chaque fois avec une seule erreur dans le jeton : pas un jeton, une autre clé de signature, expiré, un autre `iss`, `aud`, `htm`, `htu` ou `body_sha256`, et un `jti` déjà utilisé.', '401 chaque fois, et aucune recherche n’est faite.'] },
  SAME_SEARCH_ID_RETRY: { en: ['The TST001 search twice, with the same searchId.', 'The same answer both times.'], fr: ['La recherche TST001 deux fois, avec le même searchId.', 'La même réponse les deux fois.'] },
  UNKNOWN_FIELDS: { en: ['The TST001 search with fields your code does not know.', 'The fields are ignored and the answer is normal.'], fr: ['La recherche TST001 avec des champs que votre code ne connaît pas.', 'Les champs sont ignorés et la réponse est normale.'] },
};
const SANDBOX_FR = {
  'SBTEST *FOUND': 'FOUND en moins d’une seconde.',
  'SBTEST *FOUND SLOW': 'PENDING pendant 20 secondes, puis FOUND.',
  'SBTEST *NOT READY': 'PENDING avec la raison NOT_READY pendant 60 secondes, puis FOUND.',
  'SBTEST *NOT READY FOREVER': 'NOT_FOUND avec la raison NOT_READY à l’échéance.',
  'SBTEST *NO SALE': 'NOT_FOUND avec la raison NO_MATCHING_SALE.',
  'SBTEST *NOT ROUTABLE': 'NOT_FOUND avec la raison NOT_ROUTABLE.',
  'SBTEST *TOO OLD': 'NOT_FOUND avec la raison TOO_OLD.',
  'SBTEST *VOIDED': 'NOT_FOUND avec la raison VOIDED.',
  'SBTEST *MULTIPLE': 'MULTIPLE_FOUND avec candidateCount 2.',
  'SBTEST *PROVIDER DOWN': 'FAILED avec la raison PROVIDER_UNAVAILABLE.',
  'SBTEST *INVALID': 'FAILED avec la raison RECEIPT_INVALID.',
  'SBTEST *HOTEL': 'FOUND avec un bloc de séjour et des frais accessoires.',
  'SBTEST *RIDE': 'FOUND avec un bloc de course.',
  'SBTEST *UPDATED': 'FOUND; 30 secondes plus tard, receipt.updated avec un remboursement.',
  'SBTEST *REVOKED': 'FOUND; 30 secondes plus tard, receipt.revoked.',
};
const SCOPES_FR = {
  'receipt-enrichment.transactions.write': 'Envoyer, mettre à jour et annuler des transactions.',
  'receipt-enrichment.transactions.read': 'Lire les transactions et les reçus.',
  'receipt-provider.endpoint.read': 'Lire votre point de terminaison et sa certification.',
  'receipt-provider.endpoint.write': 'Inscrire votre point de terminaison et lancer des recherches de test.',
  'receipt-provider.merchants.write': 'Inscrire et retirer des marchands, faire des importations.',
  'receipt-provider.merchants.read': 'Lire vos marchands et vos importations.',
  'receipt-provider.searches.read': 'Lire le journal des recherches.',
  'receipt-provider.receipts.write': 'Mettre des reçus à jour et en retirer.',
};
const HEADERS_FR = {
  'X-Smartbills-Timestamp': 'Secondes Unix au moment de la signature. Refusez les livraisons de plus de 5 minutes.',
  'X-Smartbills-Signature-V2': 'HMAC-SHA256 en base64 de `{timestamp}.{corps brut}` avec votre secret de signature.',
  'X-Smartbills-Signature-V2-Previous': 'La même signature avec le secret précédent, pendant les 24 heures qui suivent un renouvellement. Acceptez la livraison si l’une des deux correspond au secret que vous avez.',
  'X-Smartbills-Event-Id': 'Dédoublonnez sur cette valeur; les livraisons arrivent au moins une fois.',
  'X-Smartbills-Event-Type': 'Le type d’événement, comme `receipt.found`.',
};
const EVENTS_FR = {
  'receipt.found': 'Le reçu d’une transaction `PENDING` a été trouvé. La transaction porte le reçu complet et ce qu’il a coûté : aucun autre appel n’est nécessaire. N’est pas envoyé quand la réponse à votre requête le contenait déjà.',
  'receipt.not_found': 'La recherche d’une transaction `PENDING` s’est terminée sans reçu. `status` dit comment : `NOT_FOUND`, `MULTIPLE_FOUND` quand plusieurs ventes correspondent, ou `FAILED`; `reason` dit pourquoi. Rien n’est facturé. N’est pas envoyé quand la réponse à votre requête l’a déjà indiqué.',
  'receipt.updated': 'Un reçu que vous avez a changé : un remboursement, un échange ou une correction. La transaction porte le reçu complet tel qu’il est maintenant; remplacez le vôtre.',
  'receipt.revoked': 'Le fournisseur a retiré un reçu que vous avez : mauvaise correspondance, ou reprise par le marchand. La transaction est `REVOKED` et n’a plus de reçu. N’utilisez plus le vôtre.',
};

function need(dict, values, label) {
  for (const v of values) if (!(v in dict)) fail(`${label}: no text for ${v}`);
}
function walkEnums(node, trail, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach((x, i) => walkEnums(x, [...trail, String(i)], out)); return; }
  if (Array.isArray(node.enum)) out.push({ trail, values: node.enum });
  for (const [k, v] of Object.entries(node)) if (!['enum', 'examples', 'example'].includes(k)) walkEnums(v, [...trail, k], out);
}
const allEnums = [];
walkEnums(spec, [], allEnums);
function enumWhere(trail) {
  const skip = ['properties', 'items', 'anyOf', 'oneOf', 'allOf', 'schema', 'requestBody', 'content', 'application/json', 'parameters'];
  if (trail[0] === 'components' && trail[1] === 'schemas') return [trail[2], ...trail.slice(3).filter(x => !skip.includes(x) && !/^\d+$/.test(x))].join('.');
  if (trail[0] === 'paths' || trail[0] === 'webhooks') {
    const op = spec[trail[0]][trail[1]]?.[trail[2]];
    return `${op?.operationId || trail[1]}: ${trail.slice(3).filter(x => !skip.includes(x) && !/^\d+$/.test(x)).join('.') || 'value'}`;
  }
  return trail.join('.');
}

need(ERROR_ADVICE, ERROR_ENUM, 'Error advice');
need(FIELD_FIX, FIELD_ENUM, 'Field fixes');
need(TRANSACTION_STATUS, enumOf('TransactionStatus'), 'Transaction statuses');
need(TRANSACTION_REASON, enumOf('TransactionReason'), 'Transaction reasons');
need(SEARCH_LOG, enumOf('SearchLogStatus'), 'Search log statuses');
need(TEST_SCENARIOS, enumOf('TestScenario'), 'Test scenarios');
for (const v of enumOf('SearchStatus')) if (!SEARCH_ROWS.some(r => r[0] === v)) fail(`Search status ${v} has no row`);
for (const v of enumOf('SearchReason')) if (!SEARCH_ROWS.some(r => r[1] === v)) fail(`Search reason ${v} has no row`);
for (const s of SANDBOX.scenarios) if (!SANDBOX_FR[s.descriptor]) warn(`No French outcome for ${s.descriptor}; using English.`);

function statusesInSpec() {
  const set = new Set();
  for (const o of ops) for (const s of Object.keys(o.op.responses || {})) set.add(s);
  return [...set].sort();
}

function snippets(lang) {
  const t = T[lang];
  const pick = (entry, fallback) => (entry && entry[lang]) || fallback;
  const out = {};
  out.environments = table(t.env, ['production', 'sandbox'].map(k => [t.envNames[k], code(ENV[k].base), code(ENV[k].iss), code(ENV[k].jwks)]))
    + `\n\n${t.tokenLine(code(tokenUrl), code(authIssuer))}`;
  const flowScopes = spec.components.securitySchemes.oauth2.flows.clientCredentials.scopes;
  const scopesOf = (prefix) => table(t.scopes, Object.entries(flowScopes).filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [code(k), text(lang === 'fr' ? (SCOPES_FR[k] || v) : v)]));
  const roles = lang === 'fr' ? ['Plateformes de cartes', 'Fournisseurs de reçus'] : ['Card platforms', 'Receipt providers'];
  const unknownScopes = Object.keys(flowScopes).filter((k) => !/^receipt-(enrichment|provider)\./.test(k));
  if (unknownScopes.length) throw new Error(`Scopes of neither role: ${unknownScopes.join(', ')}`);
  out.scopes = `**${roles[0]}**\n\n${scopesOf('receipt-enrichment.')}\n\n**${roles[1]}**\n\n${scopesOf('receipt-provider.')}`;
  const used = statusesInSpec();
  for (const s of used) if (!HTTP[s]) fail(`HTTP status ${s} has no text`);
  out['http-statuses'] = table(t.http, Object.keys(HTTP).filter(s => used.includes(s)).map(s => [`**${s}**`, ...HTTP[s][lang].map(text)]));
  const errorCodes = [...new Set([...ERROR_LIST.map(e => e.code), ...ERROR_ENUM])];
  const byCode = Object.fromEntries(ERROR_LIST.map(e => [e.code, e]));
  out['error-codes'] = table(t.errors, errorCodes.map(c => {
    if (lang === 'fr' && !ERRORS_FR_WHEN[c]) warn(`No French "when" for ${c}; using English.`);
    return [code(c), String(byCode[c]?.status ?? ''), text(lang === 'fr' ? (ERRORS_FR_WHEN[c] || byCode[c]?.when) : byCode[c]?.when), text(pick(ERROR_ADVICE[c], ''))];
  }));
  const fByCode = Object.fromEntries(FIELD_LIST.map(e => [e.code, e]));
  out['field-error-codes'] = table(t.fields, [...new Set([...FIELD_LIST.map(e => e.code), ...FIELD_ENUM])].map(c => {
    if (lang === 'fr' && !FIELDS_FR_WHEN[c]) warn(`No French "when" for field code ${c}; using English.`);
    return [code(c), text(lang === 'fr' ? (FIELDS_FR_WHEN[c] || fByCode[c]?.when) : fByCode[c]?.when), text(pick(FIELD_FIX[c], ''))];
  }));
  out['transaction-statuses'] = table(t.transactionStatus, enumOf('TransactionStatus').map(v => [code(v), TRANSACTION_STATUS[v]?.final ? t.yes : t.no, text(pick(TRANSACTION_STATUS[v], ''))]));
  out['transaction-reasons'] = table(t.transactionReason, enumOf('TransactionReason').map(v => [code(v), codes(TRANSACTION_REASON[v]?.with.split(', ') || []), ...(TRANSACTION_REASON[v]?.[lang] || ['', '']).map(text)]));
  out['search-statuses'] = table(t.search, SEARCH_ROWS.map(r => [code(r[0]), r[1] ? code(r[1]) : '', ...r[2][lang].map(text)]));
  out['search-log-statuses'] = table(t.simple, enumOf('SearchLogStatus').map(v => [code(v), text(pick(SEARCH_LOG[v], ''))]));
  const checkNames = spec.components.schemas.Problem?.properties?.checks?.items?.properties?.name?.enum || [];
  need(CHECKS, checkNames, 'Verification checks');
  out['verification-checks'] = table(t.checks, checkNames.map(v => [code(v), text(pick(CHECKS[v], ''))]));
  const named = []; const nested = []; const seen = new Set();
  for (const e of allEnums) {
    if (e.trail[0] === 'components' && e.trail[1] === 'schemas' && e.trail.length === 3) named.push([code(e.trail[2]), codes(e.values)]);
    else {
      const where = enumWhere(e.trail);
      const key = `${where}|${e.values.join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      nested.push([code(where), codes(e.values)]);
    }
  }
  out['named-enums'] = table(t.namedEnums, named);
  out['nested-enums'] = table(t.nestedEnums, nested);
  out['sandbox-scenarios'] = table(t.sandbox, SANDBOX.scenarios.map(s => [code(s.descriptor), text(lang === 'fr' ? (SANDBOX_FR[s.descriptor] || s.outcome) : s.outcome)]));
  out['test-scenarios'] = table(t.tests, enumOf('TestScenario').map(v => [code(v), ...(TEST_SCENARIOS[v]?.[lang] || ['', '']).map(text)]));
  for (const [id, code] of Object.entries(guideCode)) out[`sdk-${id.replace(/[A-Z]/g, x => `-${x.toLowerCase()}`)}`] = code;
  for (const [side, blocks] of Object.entries(sdkSetup)) out[`sdk-setup-${side}`] = `<CodeGroup>\n${blocks.join('\n\n')}\n</CodeGroup>`;
  const prefix = `/${LANGS[lang].prefix}`;
  out['event-types'] = table(t.events, ops.filter(o => o.group === 'events').map(o => [`[${code(o.op.summary)}](${prefix}enrichment/reference/${o.slug})`, lang === 'fr' ? text(EVENTS_FR[o.op.summary] || o.op.description) : prose(o.op.description)]));
  const headerNames = ['WebhookTimestamp', 'WebhookSignature', 'WebhookPreviousSignature', 'WebhookEventId', 'WebhookEventType'].map(n => spec.components.parameters[n]).filter(Boolean);
  out['webhook-headers'] = table(t.headers, headerNames.map(p => [code(p.name), p.required ? t.yes : t.no, lang === 'fr' ? prose(HEADERS_FR[p.name] || p.description || '') : prose(p.description || '')]));
  out.operations = table(t.ops, ops.map(o => [`[${text(o.title[lang])}](${prefix}enrichment/reference/${o.slug})`, code(o.display), text(o.leaf[lang])]));
  return out;
}

const generated = {};
for (const lang of Object.keys(LANGS)) {
  const dir = path.join(ROOT, 'snippets', 'enrichment', lang);
  fs.mkdirSync(dir, { recursive: true });
  const s = snippets(lang);
  generated[lang] = s;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.mdx') && !(f.replace(/\.mdx$/, '') in s)) fs.rmSync(path.join(dir, f));
  for (const [name, body] of Object.entries(s)) {
    const header = `{/* Generated by scripts/sync-enrichment-spec.mjs from enrichment/openapi.yaml. Do not edit. */}\n\n`;
    fs.writeFileSync(path.join(dir, `${name}.mdx`), header + body + '\n');
  }
}

// ---------- 5. checks ----------
const BANNED_NAMES = [['eth', 'oca']].map(p => p.join(''));   // third-party program names the docs never mention
// Hosts of another Smartbills product that these docs must never use.
const OLD_HOSTS = ['receipts.smartbills.io', 'sandbox.receipts.smartbills.io'];
const files = [];
const walk = dir => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(mdx|md|ya?ml|json|mjs)$/.test(e.name)) files.push(p);
  }
};
walk(path.join(ROOT, 'enrichment'));
walk(path.join(ROOT, 'fr', 'enrichment'));
walk(path.join(ROOT, 'snippets', 'enrichment'));
files.push(docsPath, fileURLToPath(import.meta.url));
for (const f of files) {
  const body = fs.readFileSync(f, 'utf8');
  for (const name of BANNED_NAMES) if (new RegExp(name, 'i').test(body)) fail(`${path.relative(ROOT, f)} names a third-party program the docs must not mention`);
  if (f !== fileURLToPath(import.meta.url) && f !== docsPath) {
    for (const h of OLD_HOSTS) {
      if (new RegExp(`(?<![A-Za-z0-9.@-])${h.replace(/\./g, '\\.')}`, 'i').test(body)) fail(`${path.relative(ROOT, f)} uses ${h}, a host of another Smartbills product`);
    }
  }
  if (f !== SPEC_COPY && /\.mdx$/.test(f) && body.includes('—')) fail(`${path.relative(ROOT, f)} contains an em dash`);
}
// Every code, enum value, sandbox descriptor and operation appears in the generated snippets of each language.
for (const lang of Object.keys(LANGS)) {
  const all = Object.values(generated[lang]).join('\n');
  const has = v => all.includes('`' + v + '`');
  for (const c of [...ERROR_ENUM, ...ERROR_LIST.map(e => e.code)]) if (!has(c)) fail(`${lang}: error code ${c} is missing`);
  for (const c of [...FIELD_ENUM, ...FIELD_LIST.map(e => e.code)]) if (!has(c)) fail(`${lang}: field error code ${c} is missing`);
  for (const e of allEnums) for (const v of e.values) if (!has(v)) fail(`${lang}: enum value ${v} (${e.trail.join('.')}) is missing`);
  for (const s of SANDBOX.scenarios) if (!has(s.descriptor)) fail(`${lang}: sandbox scenario ${s.descriptor} is missing`);
  for (const o of ops) if (!all.includes(`enrichment/reference/${o.slug})`)) fail(`${lang}: operation ${o.id} is missing from the operations list`);
}
// Hand-written pages: no hard-coded copy of a URL that comes from the spec, every internal link resolves.
const specUrls = [ENV.production.base, ENV.sandbox.base, ENV.production.iss, ENV.sandbox.iss, ENV.production.jwks, ENV.sandbox.jwks, tokenUrl, authIssuer]
  .filter(Boolean).map(u => u.replace(/^https?:\/\//, ''));
for (const f of files.filter(x => /\.mdx$/.test(x) && !x.includes(`${path.sep}reference${path.sep}`) && !x.includes(`${path.sep}snippets${path.sep}`))) {
  const body = fs.readFileSync(f, 'utf8');
  for (const u of specUrls) if (body.includes(u)) fail(`${path.relative(ROOT, f)} hard-codes ${u}; use the environments snippet or $SMARTBILLS_BASE_URL`);
  for (const m of body.matchAll(/\]\((\/[^)#\s]+)(#[^)\s]*)?\)|href="(\/[^"#]+)(#[^"]*)?"/g)) {
    const target = (m[1] || m[3]).replace(/\/$/, '');
    if (!/^\/(fr\/)?enrichment\//.test(target) && !/^\/snippets\//.test(target)) continue;
    if (!fs.existsSync(path.join(ROOT, `${target}.mdx`))) fail(`${path.relative(ROOT, f)} links to ${target}, which does not exist`);
  }
  for (const m of body.matchAll(/from '(\/snippets\/[^']+)'/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) fail(`${path.relative(ROOT, f)} imports ${m[1]}, which does not exist`);
}
// Every page in the tabs exists, and every receipt network page is in a tab.
const navPages = new Set();
for (const lang of Object.keys(LANGS)) {
  for (const tab of docs.navigation.languages.find(l => l.language === lang)?.tabs || []) for (const p of pagesIn(tab)) {
    if (navPages.has(p)) fail(`docs.json lists ${p} more than once`);
    navPages.add(p);
    if (!fs.existsSync(path.join(ROOT, `${p}.mdx`))) fail(`docs.json lists ${p}, which does not exist`);
  }
}
for (const f of files.filter(x => /\.mdx$/.test(x) && !x.includes(`${path.sep}snippets${path.sep}`))) {
  const page = path.relative(ROOT, f).replace(/\\/g, '/').replace(/\.mdx$/, '');
  if (!navPages.has(page)) fail(`${page} is in no tab`);
}

for (const w of warnings) console.log(`warning: ${w}`);
if (failures.length) {
  console.error(`Enrichment API docs: ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`Enrichment API docs: ${ops.length} reference pages per language, ${ERROR_ENUM.length} error codes, ${FIELD_ENUM.length} field error codes, ${allEnums.length} enums and ${SANDBOX.scenarios.length} sandbox scenarios checked in English and French.`);
