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
$endpoint = $smartbills->getEndpoint();
echo $endpoint['baseUrl'], ' ', $endpoint['status'], PHP_EOL;
// [end getEndpoint]

// [start putEndpoint]
$smartbills->putEndpoint([
    'baseUrl' => 'https://pos.example.com/smartbills',
    'version' => Environment::API_VERSION,
    'maxRequestsPerSecond' => 50,
]);
// [end putEndpoint]

// [start runTestSearch]
$result = $smartbills->runTestSearch('FOUND', 'sbtest-conformance');
print_r($result);
// [end runTestSearch]

// [start getCertification]
$certification = $smartbills->getCertification();
var_dump($certification['certified']);
// [end getCertification]

// [start listMerchants]
foreach ($smartbills->eachMerchant(['status' => 'ACTIVE']) as $merchant) {
    echo $merchant['id'], PHP_EOL;
}
// [end listMerchants]

// [start getMerchant]
$merchant = $smartbills->getMerchant('MLX0Z8K4QH');
print_r($merchant['acceptors']);
// [end getMerchant]

// [start putMerchant]
$smartbills->putMerchant('MLX0Z8K4QH', [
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
$smartbills->deleteMerchant('MLX0Z8K4QH');
// [end deleteMerchant]

// [start batchMerchants]
$batch = $smartbills->batchMerchants([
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
$page = $smartbills->listImports(['limit' => 50]);
foreach ($page['data'] as $import) {
    echo $import['id'], ' ', $import['status'], PHP_EOL;
}
// [end listMerchantImports]

// [start createMerchantImport]
// Creates the import, uploads the file and waits until it ends:
$import = $smartbills->importMerchants(file_get_contents('merchants.ndjson'), 'UPSERT');
echo $import['status'], PHP_EOL;

// Or only create it, and upload the file yourself:
$created = $smartbills->createImport('UPSERT');
// [end createMerchantImport]

// [start getMerchantImport]
$import = $smartbills->getImport('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
echo $import['status'], PHP_EOL;
// [end getMerchantImport]

// [start uploadMerchantImportFile]
$created = $smartbills->createImport('UPSERT');
$smartbills->uploadImportFile($created, file_get_contents('merchants.ndjson'));
// [end uploadMerchantImportFile]

// [start confirmMerchantImport]
// The number must equal the import's pendingDeletions.
$smartbills->confirmImport('imp_01JF40A2B3C4D5E6F7G8H9J0K1', 1240);
// [end confirmMerchantImport]

// [start cancelMerchantImport]
$smartbills->cancelImport('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
// [end cancelMerchantImport]

// [start listSearches]
$page = $smartbills->listSearches(['status' => 'REJECTED', 'limit' => 50]);
foreach ($page['data'] as $search) {
    print_r($search['errors'] ?? []);
}
// [end listSearches]

// [start updateReceipt]
// The whole receipt as it now stands, with a higher version than the last one you sent.
$smartbills->updateReceipt('MLX0Z8K4QH', 'rcpt_8f41c2', ['receiptVersion' => 2, 'receipt' => buildReceipt($sale)]);
// [end updateReceipt]

// [start withdrawReceipt]
$smartbills->withdrawReceipt('MLX0Z8K4QH', 'rcpt_8f41c2');
// [end withdrawReceipt]

// [start getJwks]
// SmartbillsTokenVerifier fetches and caches these keys for you.
$jwks = $smartbills->getJwks();
print_r($jwks['keys']);
// [end getJwks]
