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
  // [start createAccessToken]
  // The SDK gets tokens for you and reuses them.
  // To get one yourself:
  const token = await smartbills.oauth.getToken();
  // [end createAccessToken]
  console.log(token.length);
}
{
  // [start findReceipt]
  const transaction = await smartbills.transactions.findReceipt(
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

  if (transaction.status === 'FOUND') await store(transaction.id, transaction.receipt);
  // PENDING: the result arrives by webhook, receipt.found or receipt.not_found.
  // [end findReceipt]
}
{
  // [start guideTestFound]
  const transaction = await smartbills.transactions.findReceipt({
    clientReference: 'test-found-0001',
    purpose: 'EXPENSE',
    transaction: {
      type: 'CARD',
      amounts: { total: { amount: '27.61', currency: 'CAD' } },
      transactedAt: '2026-11-14T19:42:00-05:00',
      merchant: { acceptor: { descriptor: 'SBTEST *FOUND' } },
      card: { last4: '4242' },
    },
  });
  console.log(transaction.status, transaction.receipt);
  // [end guideTestFound]
}
{
  // [start findReceipts]
  const batch = await smartbills.transactions.findReceipts([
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
  const page = await smartbills.transactions.list({ status: 'FOUND', limit: 50 });
  for (const transaction of page.data) console.log(transaction.id, transaction.clientReference);
  // Next page: pass cursor: page.nextCursor. For every page, use transactions.iterate.
  // [end listTransactions]
}
{
  // [start getTransaction]
  const transaction = await smartbills.transactions.getById('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
  console.log(transaction.status, transaction.cost, transaction.receipt);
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
  console.log(transaction.status); // PENDING: the result arrives by webhook, receipt.found or receipt.not_found
  // [end updateTransaction]
}
{
  // [start getReceipt]
  const receipt = await smartbills.transactions.getReceipt('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
  console.log(receipt.lineItems, receipt.attachment?.url);
  // [end getReceipt]
}
{
  // [start cancelTransaction]
  // Stops the search, for example when the authorization was reversed.
  await smartbills.transactions.cancel('txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F');
  // [end cancelTransaction]
}
{
  // [start listEvents]
  const page = await smartbills.events.list({ deliveryStatus: 'FAILED', limit: 50 });
  for (const event of page.data) console.log(event.id, event.type);
  // Next page: pass cursor: page.nextCursor. For every page, use events.iterate.
  // [end listEvents]
}
{
  // [start redeliverEvent]
  await smartbills.events.redeliver('evt_01JF3ZKA0B1C2D3E4F5G6H7J8K');
  // [end redeliverEvent]
}
