import { writeFileSync } from 'node:fs';
import type { Receipt } from '@smartbills/transaction-enrichment';

declare function store(transactionId: string, receipt: Receipt | null | undefined): Promise<void>;

// [start setup]
import { readFileSync } from 'node:fs';
import { TransactionEnrichmentClient } from '@smartbills/transaction-enrichment';

const smartbills = new TransactionEnrichmentClient({
  environment: 'sandbox',
  credentials: {
    clientId: process.env.SMARTBILLS_CLIENT_ID!,
    keyId: process.env.SMARTBILLS_KEY_ID!,
    privateKey: readFileSync('keys/smartbills-private-key.pem', 'utf8'),
  },
});
// [end setup]

{
  // [start findReceipt]
  const transaction = await smartbills.findReceipt(
    {
      clientReference: 'card-8f2a41c0',
      purpose: 'EXPENSE',
      transaction: {
        type: 'CARD',
        amounts: { total: { amount: '27.61', currency: 'CAD' } },
        transactedAt: '2026-11-14T19:42:00-05:00',
        merchant: { acceptor: { id: '000441234567', descriptor: 'SQ *EXAMPLE BISTRO MTL' } },
        card: { brand: 'VISA', first6: '424242', last4: '4242' },
      },
    },
    { idempotencyKey: 'card-8f2a41c0' },
  );

  if (transaction.status === 'FOUND') await store(transaction.id, transaction.receipt?.content);
  // PENDING: the result arrives in a receipt.completed webhook.
  // [end findReceipt]
}
{
  // [start findReceipts]
  const batch = await smartbills.findReceipts([
    {
      clientReference: 'card-8f2a41c0',
      purpose: 'EXPENSE',
      transaction: {
        type: 'CARD',
        amounts: { total: { amount: '27.61', currency: 'CAD' } },
        transactedAt: '2026-11-14T19:42:00-05:00',
        merchant: { acceptor: { descriptor: 'SQ *EXAMPLE BISTRO MTL' } },
        card: { brand: 'VISA', last4: '4242' },
      },
    },
    // up to 100 transactions
  ]);
  console.log(batch);
  // [end findReceipts]
}
{
  // [start listTransactions]
  for await (const transaction of smartbills.iterateTransactions({ status: 'FOUND' })) {
    console.log(transaction.id, transaction.clientReference);
  }
  // [end listTransactions]
}
{
  // [start getTransaction]
  const transaction = await smartbills.getTransaction('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
  console.log(transaction.status, transaction.receipt?.content);
  // [end getTransaction]
}
{
  // [start updateTransaction]
  // The transaction settled, tip included: send it whole, as you know it now.
  const transaction = await smartbills.transactions.update('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F', {
    type: 'CARD',
    amounts: { total: { amount: '27.61', currency: 'CAD' } },
    transactedAt: '2026-11-14T19:42:00-05:00',
    settledDate: '2026-11-16',
    merchant: { acceptor: { id: '000441234567', descriptor: 'SQ *EXAMPLE BISTRO MTL' } },
    card: { brand: 'VISA', first6: '424242', last4: '4242' },
    references: { acquirerReferenceNumber: '74537606319123456789012' },
  });
  console.log(transaction.status); // PENDING: the result arrives in a receipt.completed webhook
  // [end updateTransaction]
}
{
  // [start getReceipt]
  const receipt = await smartbills.getReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
  console.log(receipt.content);

  // The same receipt as a PDF:
  writeFileSync('receipt.pdf', await smartbills.getReceiptPdf('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F'));
  // [end getReceipt]
}
{
  // [start deleteReceipt]
  // Pass the version you stored: a newer one is never deleted unseen.
  await smartbills.deleteReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F', 1);
  // [end deleteReceipt]
}
{
  // [start listEvents]
  for await (const event of smartbills.iterateEvents({ deliveryStatus: 'FAILED' })) {
    console.log(event.id, event.type);
  }
  // [end listEvents]
}
{
  // [start redeliverEvent]
  await smartbills.redeliverEvent('evt_01JF3ZKA0B1C2D3E4F5G6H7J8K');
  // [end redeliverEvent]
}
