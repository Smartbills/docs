from typing import Any

sale: Any = None


def build_receipt(sale: Any) -> Any: ...


# [start setup]
import os
from smartbills_receipt_provider import API_VERSION, ReceiptProviderClient

smartbills = ReceiptProviderClient(
    client_id=os.environ["SMARTBILLS_CLIENT_ID"],
    key_id=os.environ["SMARTBILLS_KEY_ID"],
    private_key=open("keys/smartbills-private-key.pem", "rb").read(),
    environment_name="sandbox",
)
# [end setup]

# [start getEndpoint]
endpoint = smartbills.endpoint.get()
print(endpoint["baseUrl"], endpoint["status"])
# [end getEndpoint]

# [start putEndpoint]
# Replaces the whole endpoint: a field you leave out goes back to its default.
smartbills.endpoint.update({
    "baseUrl": "https://pos.example.com/smartbills",
    "version": API_VERSION,
    "maxRequestsPerSecond": 50,
})
# [end putEndpoint]

# [start runTestSearch]
result = smartbills.endpoint.test("FOUND", "sbtest-conformance")
print(result)
# [end runTestSearch]

# [start getCertification]
certification = smartbills.endpoint.get_certification()
print(certification["certified"])
# [end getCertification]

# [start listMerchants]
page = smartbills.merchants.list(status="ACTIVE", limit=50)
for merchant in page["data"]:
    print(merchant["id"])
# Next page: pass cursor=page["nextCursor"]. For every page, use merchants.iterate.
# [end listMerchants]

# [start getMerchant]
merchant = smartbills.merchants.get_by_id("MLX0Z8K4QH")
print(merchant["status"], merchant["acceptors"])
# [end getMerchant]

# [start putMerchant]
smartbills.merchants.upsert("MLX0Z8K4QH", {
    "status": "ACTIVE",
    "countryCode": "CA",
    "acceptors": [{
        "id": "000441234567",
        "terminalIds": ["T0012"],
        "descriptors": ["SQ *EXAMPLE BISTRO MTL"],
        "location": {"city": "Montreal", "region": "QC", "postalCode": "H2X", "countryCode": "CA"},
        "categoryCode": "5812",
    }],
})
# [end putMerchant]

# [start deleteMerchant]
smartbills.merchants.delete("MLX0Z8K4QH")
# [end deleteMerchant]

# [start batchMerchants]
batch = smartbills.merchants.batch_update([
    {
        "operation": "UPSERT",
        "id": "MLX0Z8K4QH",
        "merchant": {"status": "ACTIVE", "countryCode": "CA", "acceptors": [{"id": "000441234567"}]},
    },
    {"operation": "DELETE", "id": "MLX0OLD001"},
])
print(batch)
# [end batchMerchants]

# [start listMerchantImports]
page = smartbills.merchant_imports.list(limit=50)
for merchant_import in page["data"]:
    print(merchant_import["id"], merchant_import["status"])
# [end listMerchantImports]

# [start createMerchantImport]
# Creates the import, uploads the file and waits until it ends:
merchant_import = smartbills.merchant_imports.run(open("merchants.ndjson", "rb").read(), "UPSERT")
print(merchant_import["status"])

# Or only create it, and upload the file yourself:
created = smartbills.merchant_imports.create("UPSERT")
# [end createMerchantImport]

# [start getMerchantImport]
merchant_import = smartbills.merchant_imports.get_by_id("imp_01JF40A2B3C4D5E6F7G8H9J0K1")
print(merchant_import["status"])
# [end getMerchantImport]

# [start uploadMerchantImportFile]
created = smartbills.merchant_imports.create("UPSERT")
smartbills.merchant_imports.upload_file(created, open("merchants.ndjson", "rb").read())
# [end uploadMerchantImportFile]

# [start confirmMerchantImport]
# The number must equal the import's pendingDeletions.
smartbills.merchant_imports.confirm("imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240)
# [end confirmMerchantImport]

# [start cancelMerchantImport]
smartbills.merchant_imports.cancel("imp_01JF40A2B3C4D5E6F7G8H9J0K1")
# [end cancelMerchantImport]

# [start listSearches]
page = smartbills.searches.list(status="REJECTED", limit=50)
for search in page["data"]:
    print(search["searchId"], search["errors"])
# Next page: pass cursor=page["nextCursor"]. For every page, use searches.iterate.
# [end listSearches]

# [start updateReceipt]
# The whole receipt as it now stands, with a higher version than the last one you sent.
smartbills.receipts.update("MLX0Z8K4QH", "rcpt_8f41c2", {"receiptVersion": 2, "receipt": build_receipt(sale)})
# [end updateReceipt]

# [start withdrawReceipt]
smartbills.receipts.withdraw("MLX0Z8K4QH", "rcpt_8f41c2")
# [end withdrawReceipt]

# [start guideOptOut]
smartbills.merchants.upsert("MLX0Z8K4QH", {
    "status": "OPTED_OUT",
    "countryCode": "CA",
    "acceptors": [{
        "id": "000441234567",
        "terminalIds": ["T0012"],
        "descriptors": ["SQ *EXAMPLE BISTRO MTL"],
        "categoryCode": "5812",
    }],
})
# [end guideOptOut]

# [start guideTestTransaction]
result = smartbills.endpoint.test_transaction("MLX0Z8K4QH", {
    "type": "CARD",
    "amounts": {"total": {"amount": "27.61", "currency": "CAD"}},
    "transactedAt": "2026-11-14T19:42:00-05:00",
    "authorizations": [{"type": "INITIAL", "code": "A1B2C3", "amount": {"amount": "23.00", "currency": "CAD"}}],
    "merchant": {"acceptor": {"descriptor": "SQ *EXAMPLE BISTRO MTL", "categoryCode": "5812"}},
    "card": {"brand": "VISA", "last4": "4242"},
})
print(result)
# [end guideTestTransaction]

# [start guideWithdrawTest]
smartbills.receipts.withdraw("sbtest-conformance", "rcpt_test_001")
# [end guideWithdrawTest]

# [start getJwks]
# SmartbillsTokenVerifier fetches and caches these keys for you.
jwks = smartbills.signing_keys.get()
print(jwks["keys"])
# [end getJwks]
