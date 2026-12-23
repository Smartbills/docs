<?php

// [start setup]
use Smartbills\TransactionEnrichment\Environment;
use Smartbills\TransactionEnrichment\TransactionEnrichmentClient;

$smartbills = new TransactionEnrichmentClient(
    getenv('SMARTBILLS_CLIENT_ID'),
    getenv('SMARTBILLS_KEY_ID'),
    file_get_contents('keys/smartbills-private-key.pem'),
    Environment::sandbox(),
);
// [end setup]

function store(string $transactionId, ?array $receipt): void {}

// [start createAccessToken]
$token = $smartbills->oauth->getToken();
// [end createAccessToken]

// [start findReceipt]
$transaction = $smartbills->transactions->findReceipt([
    'clientReference' => 'card-8f2a41c0',
    'purpose' => 'EXPENSE',
    'transaction' => [
        'type' => 'CARD',
        'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
        'transactedAt' => '2026-11-14T19:42:00-05:00',
        'merchant' => ['acceptor' => ['id' => '000441234567', 'descriptor' => 'SQ *EXAMPLE BISTRO MTL']],
        'card' => ['brand' => 'VISA', 'first6' => '424242', 'last4' => '4242'],
    ],
], 'card-8f2a41c0');

if ($transaction['status'] === 'FOUND') {
    store($transaction['id'], $transaction['receipt']);
}
// [end findReceipt]

// [start guideTestFound]
$transaction = $smartbills->transactions->findReceipt([
    'clientReference' => 'test-found-0001',
    'purpose' => 'EXPENSE',
    'transaction' => [
        'type' => 'CARD',
        'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
        'transactedAt' => '2026-11-14T19:42:00-05:00',
        'merchant' => ['acceptor' => ['descriptor' => 'SBTEST *FOUND']],
        'card' => ['last4' => '4242'],
    ],
]);
echo $transaction['status'], PHP_EOL;
// [end guideTestFound]

// [start findReceipts]
$batch = $smartbills->transactions->findReceipts([
    [
        'clientReference' => 'card-8f2a41c0',
        'purpose' => 'EXPENSE',
        'transaction' => [
            'type' => 'CARD',
            'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
            'transactedAt' => '2026-11-14T19:42:00-05:00',
            'merchant' => ['acceptor' => ['descriptor' => 'SQ *EXAMPLE BISTRO MTL']],
            'card' => ['brand' => 'VISA', 'last4' => '4242'],
        ],
    ],
]);
print_r($batch);
// [end findReceipts]

// [start listTransactions]
$page = $smartbills->transactions->list(['status' => 'FOUND', 'limit' => 50]);
foreach ($page['data'] as $transaction) {
    echo $transaction['id'], ' ', $transaction['clientReference'], PHP_EOL;
}
// [end listTransactions]

// [start getTransaction]
$transaction = $smartbills->transactions->getById('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
print_r([$transaction['status'], $transaction['cost'] ?? null, $transaction['receipt'] ?? null]);
// [end getTransaction]

// [start updateTransaction]
$transaction = $smartbills->transactions->update('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F', [
    'type' => 'CARD',
    'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
    'transactedAt' => '2026-11-14T19:42:00-05:00',
    'settledDate' => '2026-11-16',
    'merchant' => ['acceptor' => ['id' => '000441234567', 'descriptor' => 'SQ *EXAMPLE BISTRO MTL']],
    'card' => ['brand' => 'VISA', 'first6' => '424242', 'last4' => '4242'],
    'references' => ['acquirerReferenceNumber' => '74537606319123456789012'],
]);
print_r($transaction['status']);
// [end updateTransaction]

// [start getReceipt]
$receipt = $smartbills->transactions->getReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
print_r([$receipt['lineItems'], $receipt['attachment']['url'] ?? null]);
// [end getReceipt]

// [start cancelTransaction]
$smartbills->transactions->cancel('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
// [end cancelTransaction]

// [start listEvents]
$page = $smartbills->events->list(['deliveryStatus' => 'FAILED', 'limit' => 50]);
foreach ($page['data'] as $event) {
    echo $event['id'], ' ', $event['type'], PHP_EOL;
}
// [end listEvents]

// [start redeliverEvent]
$smartbills->events->redeliver('evt_01JF3ZKA0B1C2D3E4F5G6H7J8K');
// [end redeliverEvent]
