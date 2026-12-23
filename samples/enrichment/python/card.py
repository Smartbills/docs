from pathlib import Path
from typing import Any


def store(transaction_id: str, receipt: Any) -> None: ...


# [start setup]
import os
from smartbills_transaction_enrichment import TransactionEnrichmentClient

smartbills = TransactionEnrichmentClient(
    client_id=os.environ["SMARTBILLS_CLIENT_ID"],
    key_id=os.environ["SMARTBILLS_KEY_ID"],
    private_key=open("keys/smartbills-private-key.pem", "rb").read(),
    environment_name="sandbox",
)
# [end setup]

# [start createAccessToken]
# The SDK gets tokens for you and reuses them.
# To get one yourself:
token = smartbills.oauth.get_token()
# [end createAccessToken]

# [start findReceipt]
transaction = smartbills.transactions.find_receipt(
    {
        "clientReference": "card-8f2a41c0",
        "purpose": "EXPENSE",
        "transaction": {
            "type": "CARD",
            "amounts": {"total": {"amount": "27.61", "currency": "CAD"}},
            "transactedAt": "2026-11-14T19:42:00-05:00",
            "merchant": {"acceptor": {"id": "000441234567", "descriptor": "SQ *EXAMPLE BISTRO MTL"}},
            "card": {"brand": "VISA", "first6": "424242", "last4": "4242"},
        },
    },
    idempotency_key="card-8f2a41c0",
)

receipt = transaction.get("receipt")
if transaction["status"] == "FOUND" and receipt:
    store(transaction["id"], receipt)
# PENDING: the result arrives by webhook, receipt.found or receipt.not_found.
# [end findReceipt]

# [start guideTestFound]
transaction = smartbills.transactions.find_receipt({
    "clientReference": "test-found-0001",
    "purpose": "EXPENSE",
    "transaction": {
        "type": "CARD",
        "amounts": {"total": {"amount": "27.61", "currency": "CAD"}},
        "transactedAt": "2026-11-14T19:42:00-05:00",
        "merchant": {"acceptor": {"descriptor": "SBTEST *FOUND"}},
        "card": {"last4": "4242"},
    },
})
print(transaction["status"], transaction.get("receipt"))
# [end guideTestFound]

# [start findReceipts]
batch = smartbills.transactions.find_receipts([
    {
        "clientReference": "card-8f2a41c0",
        "purpose": "EXPENSE",
        "transaction": {
            "type": "CARD",
            "amounts": {"total": {"amount": "27.61", "currency": "CAD"}},
            "transactedAt": "2026-11-14T19:42:00-05:00",
            "merchant": {"acceptor": {"descriptor": "SQ *EXAMPLE BISTRO MTL"}},
            "card": {"brand": "VISA", "last4": "4242"},
        },
    },
    # up to 100 transactions
])
print(batch)
# [end findReceipts]

# [start listTransactions]
page = smartbills.transactions.list(status="FOUND", limit=50)
for transaction in page["data"]:
    print(transaction["id"], transaction["clientReference"])
# Next page: pass cursor=page["nextCursor"]. For every page, use transactions.iterate.
# [end listTransactions]

# [start getTransaction]
transaction = smartbills.transactions.get_by_id("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
print(transaction["status"], transaction.get("cost"), transaction.get("receipt"))
# [end getTransaction]

# [start updateTransaction]
# The transaction settled, tip included: send it whole, as you know it now.
transaction = smartbills.transactions.update(
    "txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F",
    {
        "type": "CARD",
        "amounts": {"total": {"amount": "27.61", "currency": "CAD"}},
        "transactedAt": "2026-11-14T19:42:00-05:00",
        "settledDate": "2026-11-16",
        "merchant": {"acceptor": {"id": "000441234567", "descriptor": "SQ *EXAMPLE BISTRO MTL"}},
        "card": {"brand": "VISA", "first6": "424242", "last4": "4242"},
        "references": {"acquirerReferenceNumber": "74537606319123456789012"},
    },
)
print(transaction["status"])  # PENDING: the result arrives by webhook, receipt.found or receipt.not_found
# [end updateTransaction]

# [start getReceipt]
receipt = smartbills.transactions.get_receipt("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
print(receipt["lineItems"], receipt.get("attachment"))
# [end getReceipt]

# [start cancelTransaction]
# Stops the search, for example when the authorization was reversed.
smartbills.transactions.cancel("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
# [end cancelTransaction]

# [start listEvents]
page = smartbills.events.list(delivery_status="FAILED", limit=50)
for event in page["data"]:
    print(event["id"], event["type"])
# [end listEvents]

# [start redeliverEvent]
smartbills.events.redeliver("evt_01JF3ZKA0B1C2D3E4F5G6H7J8K")
# [end redeliverEvent]
