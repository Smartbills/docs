import type { Receipt, MatchRule, Transaction } from '@smartbills/receipt-source';

interface Sale { id: string; version: number; withdrawn: boolean }
declare function findMatches(transaction: Transaction): Promise<{ sale: Sale; rule: MatchRule; paymentIndex: number }[]>;
declare function saveWatch(sale: Sale, until: string): Promise<void>;
declare function getSale(merchantId: string, receiptId: string): Promise<Sale | null>;
declare function buildReceipt(sale: Sale): Receipt;

// [start hostedReceiptSearch]
import express from 'express';
import { SearchAnswers, SmartbillsTokenVerifier, unauthorizedProblem, type SearchRequest } from '@smartbills/receipt-source';

const app = express();
const verifier = new SmartbillsTokenVerifier({
  baseUrl: 'https://pos.example.com/smartbills', // the baseUrl you registered, exactly
  environment: 'sandbox',
});

app.post('/receipts/search', express.raw({ type: '*/*' }), async (req, res) => {
  const call = await verifier.verify({ authorization: req.header('authorization'), method: 'POST', pathAndQuery: '/receipts/search', body: req.body });
  if (!call.ok) return res.status(401).type('application/problem+json').json(unauthorizedProblem());

  const request: SearchRequest = JSON.parse(req.body.toString());
  const matches = await findMatches(request.transaction); // your sales, by the matching rules

  if (matches.length === 0) return res.json(SearchAnswers.notFound(request, 'NO_MATCHING_SALE'));
  if (matches.length > 1) return res.json(SearchAnswers.multipleFound(request, matches.length)); // never pick one

  const { sale, rule, paymentIndex } = matches[0];
  await saveWatch(sale, request.watch.until); // report its changes until then
  return res.json(SearchAnswers.found(request, buildReceipt(sale), { rule, paymentIndex }, sale.version));
});
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
import { problem } from '@smartbills/receipt-source';

app.get('/receipts/:receiptId', async (req, res) => {
  const pathAndQuery = req.url; // relative to your baseUrl, query string included
  const call = await verifier.verify({ authorization: req.header('authorization'), method: 'GET', pathAndQuery, body: null });
  if (!call.ok) return res.status(401).type('application/problem+json').json(unauthorizedProblem());

  const sale = await getSale(String(req.query.merchantId), req.params.receiptId);
  if (!sale) return res.status(404).type('application/problem+json').json(problem(404, 'NOT_FOUND', 'Not found'));
  if (sale.withdrawn) return res.status(410).type('application/problem+json').json(problem(410, 'RECEIPT_GONE', 'Receipt gone'));

  return res.json({ receiptVersion: sale.version, receipt: buildReceipt(sale) });
});
// [end hostedGetReceipt]

// [start hostedHealth]
import { health } from '@smartbills/receipt-source';

app.get('/health', (_req, res) => {
  res.json(health('UP')); // or DEGRADED; answer 503 with DOWN
});
// [end hostedHealth]
