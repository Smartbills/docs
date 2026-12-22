from typing import Any

sale: Any = None


def build_receipt(sale: Any) -> Any: ...


# [start setup]
import os
from smartbills_receipt_source import API_VERSION, ReceiptSourceClient

smartbills = ReceiptSourceClient(
    client_id=os.environ["SMARTBILLS_CLIENT_ID"],
    key_id=os.environ["SMARTBILLS_KEY_ID"],
    private_key=open("keys/smartbills-private-key.pem", "rb").read(),
    environment_name="sandbox",
)
# [end setup]

# [start getEndpoint]
endpoint = smartbills.get_endpoint()
print(endpoint["baseUrl"], endpoint["status"])
# [end getEndpoint]

# [start putEndpoint]
smartbills.put_endpoint({
    "baseUrl": "https://pos.example.com/smartbills",
    "version": API_VERSION,
    "maxRequestsPerSecond": 50,
})
# [end putEndpoint]

# [start runTestSearch]
result = smartbills.run_test_search("FOUND", "sbtest-conformance")
print(result)
# [end runTestSearch]

# [start getCertification]
certification = smartbills.get_certification()
print(certification["certified"])
# [end getCertification]

# [start listMerchants]
for merchant in smartbills.iter_merchants(status="ACTIVE"):
    print(merchant["id"])
# [end listMerchants]

# [start getMerchant]
merchant = smartbills.get_merchant("MLX0Z8K4QH")
print(merchant["status"], merchant["acceptors"])
# [end getMerchant]

# [start putMerchant]
smartbills.put_merchant("MLX0Z8K4QH", {
    "status": "ACTIVE",
    "countryCode": "CA",
    "acceptors": [{
        "id": "000441234567",
        "terminalIds": ["T0012"],
        "descriptors": ["SQ *EXAMPLE BISTRO MTL"],
        "categoryCode": "5812",
    }],
})
# [end putMerchant]

# [start deleteMerchant]
smartbills.delete_merchant("MLX0Z8K4QH")
# [end deleteMerchant]

# [start batchMerchants]
batch = smartbills.batch_merchants([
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
page = smartbills.list_imports(limit=50)
for merchant_import in page["data"]:
    print(merchant_import["id"], merchant_import["status"])
# [end listMerchantImports]

# [start createMerchantImport]
# Creates the import, uploads the file and waits until it ends:
merchant_import = smartbills.import_merchants(open("merchants.ndjson", "rb").read(), "UPSERT")
print(merchant_import["status"])

# Or only create it, and upload the file yourself:
created = smartbills.create_import("UPSERT")
# [end createMerchantImport]

# [start getMerchantImport]
merchant_import = smartbills.get_import("imp_01JF40A2B3C4D5E6F7G8H9J0K1")
print(merchant_import["status"])
# [end getMerchantImport]

# [start uploadMerchantImportFile]
created = smartbills.create_import("UPSERT")
smartbills.upload_import_file(created, open("merchants.ndjson", "rb").read())
# [end uploadMerchantImportFile]

# [start confirmMerchantImport]
# The number must equal the import's pendingDeletions.
smartbills.confirm_import("imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240)
# [end confirmMerchantImport]

# [start cancelMerchantImport]
smartbills.cancel_import("imp_01JF40A2B3C4D5E6F7G8H9J0K1")
# [end cancelMerchantImport]

# [start listSearches]
for search in smartbills.iter_searches(status="REJECTED"):
    print(search["errors"])
# [end listSearches]

# [start updateReceipt]
# The whole receipt as it now stands, with a higher version than the last one you sent.
smartbills.update_receipt("MLX0Z8K4QH", "rcpt_8f41c2", {"receiptVersion": 2, "receipt": build_receipt(sale)})
# [end updateReceipt]

# [start withdrawReceipt]
smartbills.withdraw_receipt("MLX0Z8K4QH", "rcpt_8f41c2")
# [end withdrawReceipt]

# [start getJwks]
# SmartbillsTokenVerifier fetches and caches these keys for you.
jwks = smartbills.get_jwks()
print(jwks["keys"])
# [end getJwks]
