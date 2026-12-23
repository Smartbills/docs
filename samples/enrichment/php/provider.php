<?php

// [start setup]
use Smartbills\ReceiptProvider\Environment;
use Smartbills\ReceiptProvider\ReceiptProviderClient;

$smartbills = new ReceiptProviderClient(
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
        'location' => ['city' => 'Montreal', 'region' => 'QC', 'postalCode' => 'H2X', 'countryCode' => 'CA'],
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
$import = $smartbills->merchantImports->run(file_get_contents('merchants.ndjson'), 'UPSERT');
echo $import['status'], PHP_EOL;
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
$smartbills->receipts->update('MLX0Z8K4QH', 'rcpt_8f41c2', buildReceipt($sale));
// [end updateReceipt]

// [start withdrawReceipt]
$smartbills->receipts->withdraw('MLX0Z8K4QH', 'rcpt_8f41c2');
// [end withdrawReceipt]

// [start guideOptOut]
$smartbills->merchants->upsert('MLX0Z8K4QH', [
    'status' => 'OPTED_OUT',
    'countryCode' => 'CA',
    'acceptors' => [[
        'id' => '000441234567',
        'terminalIds' => ['T0012'],
        'descriptors' => ['SQ *EXAMPLE BISTRO MTL'],
        'categoryCode' => '5812',
    ]],
]);
// [end guideOptOut]

// [start guideTestTransaction]
$result = $smartbills->endpoint->testTransaction('MLX0Z8K4QH', [
    'type' => 'CARD',
    'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
    'transactedAt' => '2026-11-14T19:42:00-05:00',
    'authorizations' => [['type' => 'INITIAL', 'code' => 'A1B2C3', 'amount' => ['amount' => '23.00', 'currency' => 'CAD']]],
    'merchant' => ['acceptor' => ['descriptor' => 'SQ *EXAMPLE BISTRO MTL', 'categoryCode' => '5812']],
    'card' => ['brand' => 'VISA', 'last4' => '4242'],
]);
print_r($result);
// [end guideTestTransaction]

// [start guideWithdrawTest]
$smartbills->receipts->withdraw('sbtest-conformance', 'rcpt_test_001');
// [end guideWithdrawTest]

// [start getJwks]
$jwks = $smartbills->signingKeys->get();
print_r($jwks['keys']);
// [end getJwks]
