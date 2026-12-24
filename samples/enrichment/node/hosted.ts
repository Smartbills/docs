import type { Receipt, MatchRule, Transaction } from '@smartbills/receipt-provider-sdk';

interface Sale { id: string; paymentId: string; withdrawn: boolean }
declare const pos: { findSales(query: { merchantId?: string; retrievalReferenceNumber: string }): Promise<Sale[]> };
declare function markShared(sale: Sale): Promise<void>;
declare function getSale(merchantId: string, receiptId: string): Promise<Sale | null>;
declare function buildReceipt(sale: Sale): Receipt;
declare function forPurpose(receipt: Receipt, purpose: string): Receipt;

// [start guideFindSale]
async function findMatches(transaction: Transaction) {
  const reference = transaction.references?.retrievalReferenceNumber;
  if (!reference) return [];

  const sales = await pos.findSales({ merchantId: transaction.merchant.id, retrievalReferenceNumber: reference });
  return sales.map((sale) => ({ sale, rule: 'RETRIEVAL_REFERENCE_NUMBER' as MatchRule, paymentId: sale.paymentId }));
}
// [end guideFindSale]

// [start hostedReceiptSearch]
import express from 'express';
import { SearchAnswers, SmartbillsTokenVerifier, unauthorizedProblem, type SearchRequest } from '@smartbills/receipt-provider-sdk';

const app = express();
const verifier = new SmartbillsTokenVerifier({
  baseUrl: 'https://pos.example.com/smartbills',
  environment: 'sandbox',
});

app.post('/receipts/search', express.raw({ type: '*/*' }), async (req, res) => {
  const call = await verifier.verify({ authorization: req.header('authorization'), method: 'POST', pathAndQuery: '/receipts/search', body: req.body });
  if (!call.ok) return res.status(401).type('application/problem+json').json(unauthorizedProblem());

  const request: SearchRequest = JSON.parse(req.body.toString());
  const matches = await findMatches(request.transaction);

  if (matches.length === 0) return res.json(SearchAnswers.notFound(request, 'NO_MATCHING_SALE'));
  if (matches.length > 1) return res.json(SearchAnswers.multipleFound(request, matches.length));

  const { sale, rule, paymentId } = matches[0];
  await markShared(sale);
  const receipt = forPurpose(buildReceipt(sale), request.purpose); // a ride's exact addresses go to EXPENSE only
  return res.json(SearchAnswers.found(request, receipt, { rule, paymentId }));
});
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
import { problem } from '@smartbills/receipt-provider-sdk';

app.get('/receipts/:receiptId', async (req, res) => {
  const pathAndQuery = req.url;
  const call = await verifier.verify({ authorization: req.header('authorization'), method: 'GET', pathAndQuery, body: null });
  if (!call.ok) return res.status(401).type('application/problem+json').json(unauthorizedProblem());

  const sale = await getSale(String(req.query.merchantId), req.params.receiptId);
  if (!sale) return res.status(404).type('application/problem+json').json(problem(404, 'NOT_FOUND', 'Not found'));
  if (sale.withdrawn) return res.status(410).type('application/problem+json').json(problem(410, 'RECEIPT_GONE', 'Receipt gone'));

  return res.json({ receipt: buildReceipt(sale) });
});
// [end hostedGetReceipt]

// [start hostedHealth]
import { health } from '@smartbills/receipt-provider-sdk';

app.get('/health', (_req, res) => {
  res.json(health('UP'));
});
// [end hostedHealth]
