<?php

// [start setup]
use Smartbills\ReceiptSource\Environment;
use Smartbills\ReceiptSource\ReceiptSourceClient;

$smartbills = new ReceiptSourceClient(
    getenv('SMARTBILLS_CLIENT_ID'),
    getenv('SMARTBILLS_KEY_ID'),
    file_get_contents('keys/smartbills-private-key.pem'),
    Environment::sandbox(),
);
// [end setup]

$sale = [];

function buildReceipt(array $sale): array
{
    return $sale;
}

// [start getEndpoint]
$endpoint = $smartbills->endpoint->get();
echo $endpoint['baseUrl'], ' ', $endpoint['status'], PHP_EOL;
// [end getEndpoint]

// [start putEndpoint]
// Replaces the whole endpoint: a field you leave out goes back to its default.
$smartbills->endpoint->update([
    'baseUrl' => 'https://pos.example.com/smartbills',
    'version' => Environment::API_VERSION,
    'maxRequestsPerSecond' => 50,
]);
// [end putEndpoint]

// [start runTestSearch]
$result = $smartbills->endpoint->test('FOUND', 'sbtest-conformance');
print_r($result);
// [end runTestSearch]

// [start getCertification]
$certification = $smartbills->endpoint->getCertification();
var_dump($certification['certified']);
// [end getCertification]

// [start listMerchants]
$page = $smartbills->merchants->list(['status' => 'ACTIVE', 'limit' => 50]);
foreach ($page['data'] as $merchant) {
    echo $merchant['id'], PHP_EOL;
}
// Next page: add 'cursor' => $page['nextCursor']. For every page, use merchants->each.
// [end listMerchants]

// [start getMerchant]
$merchant = $smartbills->merchants->getById('MLX0Z8K4QH');
print_r($merchant['acceptors']);
// [end getMerchant]

// [start putMerchant]
$smartbills->merchants->upsert('MLX0Z8K4QH', [
    'status' => 'ACTIVE',
    'countryCode' => 'CA',
    'acceptors' => [[
        'id' => '000441234567',
        'terminalIds' => ['T0012'],
        'descriptors' => ['SQ *EXAMPLE BISTRO MTL'],
        'categoryCode' => '5812',
    ]],
]);
// [end putMerchant]

// [start deleteMerchant]
$smartbills->merchants->delete('MLX0Z8K4QH');
// [end deleteMerchant]

// [start batchMerchants]
$batch = $smartbills->merchants->batchUpdate([
    [
        'operation' => 'UPSERT',
        'id' => 'MLX0Z8K4QH',
        'merchant' => ['status' => 'ACTIVE', 'countryCode' => 'CA', 'acceptors' => [['id' => '000441234567']]],
    ],
    ['operation' => 'DELETE', 'id' => 'MLX0OLD001'],
]);
print_r($batch);
// [end batchMerchants]

// [start listMerchantImports]
$page = $smartbills->merchantImports->list(['limit' => 50]);
foreach ($page['data'] as $import) {
    echo $import['id'], ' ', $import['status'], PHP_EOL;
}
// [end listMerchantImports]

// [start createMerchantImport]
// Creates the import, uploads the file and waits until it ends:
$import = $smartbills->merchantImports->run(file_get_contents('merchants.ndjson'), 'UPSERT');
echo $import['status'], PHP_EOL;

// Or only create it, and upload the file yourself:
$created = $smartbills->merchantImports->create('UPSERT');
// [end createMerchantImport]

// [start getMerchantImport]
$import = $smartbills->merchantImports->getById('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
echo $import['status'], PHP_EOL;
// [end getMerchantImport]

// [start uploadMerchantImportFile]
$created = $smartbills->merchantImports->create('UPSERT');
$smartbills->merchantImports->uploadFile($created, file_get_contents('merchants.ndjson'));
// [end uploadMerchantImportFile]

// [start confirmMerchantImport]
// The number must equal the import's pendingDeletions.
$smartbills->merchantImports->confirm('imp_01JF40A2B3C4D5E6F7G8H9J0K1', 1240);
// [end confirmMerchantImport]

// [start cancelMerchantImport]
$smartbills->merchantImports->cancel('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
// [end cancelMerchantImport]

// [start listSearches]
$page = $smartbills->searches->list(['status' => 'REJECTED', 'limit' => 50]);
foreach ($page['data'] as $search) {
    print_r($search['errors'] ?? []);
}
// [end listSearches]

// [start updateReceipt]
// The whole receipt as it now stands, with a higher version than the last one you sent.
$smartbills->receipts->update('MLX0Z8K4QH', 'rcpt_8f41c2', ['receiptVersion' => 2, 'receipt' => buildReceipt($sale)]);
// [end updateReceipt]

// [start withdrawReceipt]
$smartbills->receipts->withdraw('MLX0Z8K4QH', 'rcpt_8f41c2');
// [end withdrawReceipt]

// [start getJwks]
// SmartbillsTokenVerifier fetches and caches these keys for you.
$jwks = $smartbills->signingKeys->get();
print_r($jwks['keys']);
// [end getJwks]
