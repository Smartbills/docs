<?php

function findSales(string $merchantId, string $retrievalReferenceNumber): array
{
    return [];
}

// [start guideFindSale]
function findMatches(array $transaction): array
{
    $reference = $transaction['references']['retrievalReferenceNumber'] ?? null;
    if ($reference === null) {
        return [];
    }

    $sales = findSales($transaction['merchant']['id'], $reference);
    return array_map(fn ($sale) => ['sale' => $sale, 'rule' => 'RETRIEVAL_REFERENCE_NUMBER', 'paymentId' => $sale['paymentId']], $sales);
}
// [end guideFindSale]
function markShared(array $sale): void {}
function getSale(string $merchantId, string $receiptId): ?array
{
    return null;
}
function forPurpose(array $receipt, string $purpose): array
{
    return $receipt;
}

function buildReceipt(array $sale): array
{
    return $sale;
}
$sharedReplayCache = null;

// [start hostedReceiptSearch]
use Smartbills\ReceiptProvider\Environment;
use Smartbills\ReceiptProvider\RemoteKeySource;
use Smartbills\ReceiptProvider\SearchAnswers;
use Smartbills\ReceiptProvider\SmartbillsTokenVerifier;

$verifier = new SmartbillsTokenVerifier(
    'https://pos.example.com/smartbills',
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
$matches = findMatches($request['transaction']);

if (count($matches) === 0) {
    respond(200, SearchAnswers::notFound($request, SearchAnswers::NO_MATCHING_SALE));
}
if (count($matches) > 1) {
    respond(200, SearchAnswers::multipleFound($request, count($matches)));
}

['sale' => $sale, 'rule' => $rule, 'paymentId' => $paymentId] = $matches[0];
markShared($sale);
$receipt = forPurpose(buildReceipt($sale), $request['purpose']); // a ride's exact addresses go to EXPENSE only
respond(200, SearchAnswers::found($request, $receipt, $rule, $paymentId));
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
// GET /receipts/{receiptId}?merchantId=...
$path = $_SERVER['REQUEST_URI'];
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

respond(200, ['receipt' => buildReceipt($sale)]);
// [end hostedGetReceipt]

// [start hostedHealth]
// GET /health
respond(200, SearchAnswers::health('UP'));
// [end hostedHealth]
