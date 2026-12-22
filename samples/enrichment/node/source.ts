import type { Receipt } from '@smartbills/receipt-source';

declare const sale: unknown;
declare function buildReceipt(sale: unknown): Receipt;

// [start setup]
import { readFileSync } from 'node:fs';
import { API_VERSION, ReceiptSourceClient } from '@smartbills/receipt-source';

const smartbills = new ReceiptSourceClient({
  environment: 'sandbox',
  credentials: {
    clientId: process.env.SMARTBILLS_CLIENT_ID!,
    keyId: process.env.SMARTBILLS_KEY_ID!,
    privateKey: readFileSync('keys/smartbills-private-key.pem', 'utf8'),
  },
});
// [end setup]

{
  // [start getEndpoint]
  const endpoint = await smartbills.endpoint.get();
  console.log(endpoint.baseUrl, endpoint.status);
  // [end getEndpoint]
}
{
  // [start putEndpoint]
  // Replaces the whole endpoint: a field you leave out goes back to its default.
  await smartbills.endpoint.update({
    baseUrl: 'https://pos.example.com/smartbills',
    version: API_VERSION,
    maxRequestsPerSecond: 50,
  });
  // [end putEndpoint]
}
{
  // [start runTestSearch]
  const result = await smartbills.endpoint.test('FOUND', 'sbtest-conformance');
  console.log(result);
  // [end runTestSearch]
}
{
  // [start getCertification]
  const certification = await smartbills.endpoint.getCertification();
  console.log(certification.certified);
  // [end getCertification]
}
{
  // [start listMerchants]
  const page = await smartbills.merchants.list({ status: 'ACTIVE', limit: 50 });
  for (const merchant of page.data) console.log(merchant.id);
  // Next page: pass cursor: page.nextCursor. For every page, use merchants.iterate.
  // [end listMerchants]
}
{
  // [start getMerchant]
  const merchant = await smartbills.merchants.getById('MLX0Z8K4QH');
  console.log(merchant.status, merchant.acceptors);
  // [end getMerchant]
}
{
  // [start putMerchant]
  await smartbills.merchants.upsert('MLX0Z8K4QH', {
    status: 'ACTIVE',
    countryCode: 'CA',
    acceptors: [{ id: '000441234567', terminalIds: ['T0012'], descriptors: ['SQ *EXAMPLE BISTRO MTL'], categoryCode: '5812' }],
  });
  // [end putMerchant]
}
{
  // [start deleteMerchant]
  await smartbills.merchants.delete('MLX0Z8K4QH');
  // [end deleteMerchant]
}
{
  // [start batchMerchants]
  const batch = await smartbills.merchants.batchUpdate([
    {
      operation: 'UPSERT',
      id: 'MLX0Z8K4QH',
      merchant: { status: 'ACTIVE', countryCode: 'CA', acceptors: [{ id: '000441234567' }] },
    },
    { operation: 'DELETE', id: 'MLX0OLD001' },
  ]);
  console.log(batch);
  // [end batchMerchants]
}
{
  // [start listMerchantImports]
  const page = await smartbills.merchantImports.list({ limit: 50 });
  for (const merchantImport of page.data) console.log(merchantImport.id, merchantImport.status);
  // [end listMerchantImports]
}
{
  // [start createMerchantImport]
  // Creates the import, uploads the file and waits until it ends:
  const merchantImport = await smartbills.merchantImports.run(readFileSync('merchants.ndjson'), { mode: 'UPSERT' });
  console.log(merchantImport.status);

  // Or only create it, and upload the file yourself:
  const created = await smartbills.merchantImports.create('UPSERT');
  // [end createMerchantImport]
  console.log(created);
}
{
  // [start getMerchantImport]
  const merchantImport = await smartbills.merchantImports.getById('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
  console.log(merchantImport.status);
  // [end getMerchantImport]
}
{
  // [start uploadMerchantImportFile]
  const created = await smartbills.merchantImports.create('UPSERT');
  await smartbills.merchantImports.uploadFile(created, readFileSync('merchants.ndjson'));
  // [end uploadMerchantImportFile]
}
{
  // [start confirmMerchantImport]
  // The number must equal the import's pendingDeletions.
  await smartbills.merchantImports.confirm('imp_01JF40A2B3C4D5E6F7G8H9J0K1', 1240);
  // [end confirmMerchantImport]
}
{
  // [start cancelMerchantImport]
  await smartbills.merchantImports.cancel('imp_01JF40A2B3C4D5E6F7G8H9J0K1');
  // [end cancelMerchantImport]
}
{
  // [start listSearches]
  const page = await smartbills.searches.list({ status: 'REJECTED', limit: 50 });
  for (const search of page.data) console.log(search.searchId, search.errors);
  // Next page: pass cursor: page.nextCursor. For every page, use searches.iterate.
  // [end listSearches]
}
{
  // [start updateReceipt]
  // The whole receipt as it now stands, with a higher version than the last one you sent.
  await smartbills.receipts.update('MLX0Z8K4QH', 'rcpt_8f41c2', { receiptVersion: 2, receipt: buildReceipt(sale) });
  // [end updateReceipt]
}
{
  // [start withdrawReceipt]
  await smartbills.receipts.withdraw('MLX0Z8K4QH', 'rcpt_8f41c2');
  // [end withdrawReceipt]
}
{
  // [start getJwks]
  // SmartbillsTokenVerifier fetches and caches these keys for you.
  const jwks = await smartbills.signingKeys.get();
  console.log(jwks.keys);
  // [end getJwks]
}
