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

# [start findReceipt]
transaction = smartbills.find_receipt(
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
    store(transaction["id"], receipt["content"])
# PENDING: the result arrives in a receipt.completed webhook.
# [end findReceipt]

# [start findReceipts]
batch = smartbills.find_receipts([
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
for transaction in smartbills.iter_transactions(status="FOUND"):
    print(transaction["id"], transaction["clientReference"])
# [end listTransactions]

# [start getTransaction]
transaction = smartbills.get_transaction("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
print(transaction["status"], transaction.get("receipt"))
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
print(transaction["status"])  # PENDING: the result arrives in a receipt.completed webhook
# [end updateTransaction]

# [start getReceipt]
receipt = smartbills.get_receipt("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
print(receipt["content"])

# The same receipt as a PDF:
Path("receipt.pdf").write_bytes(smartbills.get_receipt_pdf("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F"))
# [end getReceipt]

# [start deleteReceipt]
# Pass the version you stored: a newer one is never deleted unseen.
smartbills.delete_receipt("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", 1)
# [end deleteReceipt]

# [start listEvents]
page = smartbills.list_events(delivery_status="FAILED", limit=50)
for event in page["data"]:
    print(event["id"], event["type"])
# [end listEvents]

# [start redeliverEvent]
smartbills.redeliver_event("evt_01JF3ZKA0B1C2D3E4F5G6H7J8K")
# [end redeliverEvent]
