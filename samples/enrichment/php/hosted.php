<?php

function findMatches(array $transaction): array
{
    return [];
}
function saveWatch(array $sale, string $until): void {}
function getSale(string $merchantId, string $receiptId): ?array
{
    return null;
}
function buildReceipt(array $sale): array
{
    return $sale;
}
$sharedReplayCache = null;

// [start hostedReceiptSearch]
use Smartbills\ReceiptSource\Environment;
use Smartbills\ReceiptSource\RemoteKeySource;
use Smartbills\ReceiptSource\SearchAnswers;
use Smartbills\ReceiptSource\SmartbillsTokenVerifier;

$verifier = new SmartbillsTokenVerifier(
    'https://pos.example.com/smartbills', // the baseUrl you registered, exactly
    Environment::sandbox(),
    keys: new RemoteKeySource(Environment::sandbox()->jwksUrl, '/var/cache/smartbills-jwks.json'),
    replay: $sharedReplayCache, // Redis or your database: PHP keeps no memory between requests
);

function respond(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: ' . ($status < 400 ? 'application/json' : 'application/problem+json'));
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

// POST /receipts/search
$raw = file_get_contents('php://input'); // the raw body, before any JSON parsing
$call = $verifier->verify($_SERVER['HTTP_AUTHORIZATION'] ?? null, 'POST', '/receipts/search', $raw);
if (!$call['ok']) {
    respond(401, SearchAnswers::unauthorized());
}

$request = json_decode($raw, true);
$matches = findMatches($request['transaction']); // your sales, by the matching rules

if (count($matches) === 0) {
    respond(200, SearchAnswers::notFound($request, SearchAnswers::NO_MATCHING_SALE));
}
if (count($matches) > 1) {
    respond(200, SearchAnswers::multipleFound($request, count($matches))); // never pick one
}

['sale' => $sale, 'rule' => $rule, 'paymentIndex' => $paymentIndex] = $matches[0];
saveWatch($sale, $request['watch']['until']); // report its changes until then
respond(200, SearchAnswers::found($request, buildReceipt($sale), $rule, $paymentIndex, $sale['version']));
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
// GET /receipts/{receiptId}?merchantId=...
$path = $_SERVER['REQUEST_URI']; // relative to your baseUrl, query string included
$call = $verifier->verify($_SERVER['HTTP_AUTHORIZATION'] ?? null, 'GET', $path, '');
if (!$call['ok']) {
    respond(401, SearchAnswers::unauthorized());
}

$receiptId = rawurldecode(basename(parse_url($path, PHP_URL_PATH)));
$sale = getSale($_GET['merchantId'], $receiptId);
if ($sale === null) {
    respond(404, SearchAnswers::problem(404, 'NOT_FOUND', 'Not found'));
}
if ($sale['withdrawn']) {
    respond(410, SearchAnswers::problem(410, 'RECEIPT_GONE', 'Receipt gone'));
}

respond(200, ['receiptVersion' => $sale['version'], 'receipt' => buildReceipt($sale)]);
// [end hostedGetReceipt]

// [start hostedHealth]
// GET /health
respond(200, SearchAnswers::health('UP')); // or DEGRADED; answer 503 with DOWN
// [end hostedHealth]
