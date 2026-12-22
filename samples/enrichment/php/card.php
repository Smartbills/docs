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

// [start findReceipt]
$transaction = $smartbills->findReceipt([
    'clientReference' => 'card-8f2a41c0',
    'purpose' => 'EXPENSE',
    'transaction' => [
        'type' => 'CARD',
        'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
        'transactedAt' => '2026-11-14T19:42:00-05:00',
        'merchant' => ['acceptor' => ['id' => '000441234567', 'descriptor' => 'SQ *EXAMPLE BISTRO MTL']],
        'card' => ['brand' => 'VISA', 'first6' => '424242', 'last4' => '4242'],
    ],
], 'card-8f2a41c0'); // the idempotency key

if ($transaction['status'] === 'FOUND') {
    store($transaction['id'], $transaction['receipt']['content']);
}
// PENDING: the result arrives in a receipt.completed webhook.
// [end findReceipt]

// [start findReceipts]
$batch = $smartbills->findReceipts([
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
    // up to 100 transactions
]);
print_r($batch);
// [end findReceipts]

// [start listTransactions]
foreach ($smartbills->eachTransaction(['status' => 'FOUND']) as $transaction) {
    echo $transaction['id'], ' ', $transaction['clientReference'], PHP_EOL;
}
// [end listTransactions]

// [start getTransaction]
$transaction = $smartbills->getTransaction('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
print_r([$transaction['status'], $transaction['receipt'] ?? null]);
// [end getTransaction]

// [start updateTransaction]
// The transaction settled, tip included: send it whole, as you know it now.
$transaction = $smartbills->transactions->update('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F', [
    'type' => 'CARD',
    'amounts' => ['total' => ['amount' => '27.61', 'currency' => 'CAD']],
    'transactedAt' => '2026-11-14T19:42:00-05:00',
    'settledDate' => '2026-11-16',
    'merchant' => ['acceptor' => ['id' => '000441234567', 'descriptor' => 'SQ *EXAMPLE BISTRO MTL']],
    'card' => ['brand' => 'VISA', 'first6' => '424242', 'last4' => '4242'],
    'references' => ['acquirerReferenceNumber' => '74537606319123456789012'],
]);
print_r($transaction['status']); // PENDING: the result arrives in a receipt.completed webhook
// [end updateTransaction]

// [start getReceipt]
$receipt = $smartbills->getReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
print_r($receipt['content']);

// The same receipt as a PDF:
file_put_contents('receipt.pdf', $smartbills->getReceiptPdf('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F'));
// [end getReceipt]

// [start deleteReceipt]
// Pass the version you stored: a newer one is never deleted unseen.
$smartbills->deleteReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F', 1);
// [end deleteReceipt]

// [start listEvents]
$page = $smartbills->listEvents(['deliveryStatus' => 'FAILED', 'limit' => 50]);
foreach ($page['data'] as $event) {
    echo $event['id'], ' ', $event['type'], PHP_EOL;
}
// [end listEvents]

// [start redeliverEvent]
$smartbills->redeliverEvent('evt_01JF3ZKA0B1C2D3E4F5G6H7J8K');
// [end redeliverEvent]
