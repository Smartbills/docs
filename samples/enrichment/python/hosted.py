from dataclasses import dataclass
from typing import Any


@dataclass
class Sale:
    payment_id: str
    withdrawn: bool


@dataclass
class Match:
    sale: Sale
    rule: str
    payment_id: str


class Pos:
    def find_sales(self, merchant_id: str, retrieval_reference_number: str) -> list[Sale]: ...  # type: ignore[empty-body]


pos = Pos()


def mark_shared(sale: Sale) -> None: ...
def get_sale(merchant_id: str, receipt_id: str) -> Sale | None: ...
def build_receipt(sale: Sale) -> Any: ...
def for_purpose(receipt: Any, purpose: str) -> Any: ...


# [start guideFindSale]
def find_matches(transaction: Any) -> list[Match]:
    reference = (transaction.get("references") or {}).get("retrievalReferenceNumber")
    if not reference:
        return []

    sales = pos.find_sales(merchant_id=transaction["merchant"]["id"], retrieval_reference_number=reference)
    return [Match(sale, "RETRIEVAL_REFERENCE_NUMBER", sale.payment_id) for sale in sales]
# [end guideFindSale]


# [start hostedReceiptSearch]
import json
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from smartbills_receipt_provider import IncomingCall, SearchAnswers, SmartbillsTokenVerifier, unauthorized_problem

app = FastAPI()
verifier = SmartbillsTokenVerifier(
    base_url="https://pos.example.com/smartbills",
    environment_name="sandbox",
)


@app.post("/receipts/search")
async def search(request: Request) -> JSONResponse:
    raw = await request.body()  # the raw bytes, before any JSON parsing
    call = verifier.verify(IncomingCall(request.headers.get("authorization"), "POST", "/receipts/search", raw))
    if not call.ok:
        return JSONResponse(unauthorized_problem(), status_code=401, media_type="application/problem+json")

    body = json.loads(raw)
    matches = find_matches(body["transaction"])

    if not matches:
        return JSONResponse(SearchAnswers.not_found(body, "NO_MATCHING_SALE"))
    if len(matches) > 1:
        return JSONResponse(SearchAnswers.multiple_found(body, len(matches)))

    match = matches[0]
    mark_shared(match.sale)
    receipt = for_purpose(build_receipt(match.sale), body["purpose"])  # a ride's exact addresses go to EXPENSE only
    return JSONResponse(SearchAnswers.found(body, receipt, match.rule, match.payment_id))
# [end hostedReceiptSearch]


# [start hostedGetReceipt]
from smartbills_receipt_provider import problem


@app.get("/receipts/{receipt_id}")
def get_receipt(request: Request, receipt_id: str, merchantId: str) -> JSONResponse:
    path = f"{request.url.path}?{request.url.query}"
    call = verifier.verify(IncomingCall(request.headers.get("authorization"), "GET", path))
    if not call.ok:
        return JSONResponse(unauthorized_problem(), status_code=401, media_type="application/problem+json")

    sale = get_sale(merchantId, receipt_id)
    if sale is None:
        return JSONResponse(problem(404, "NOT_FOUND", "Not found"), status_code=404, media_type="application/problem+json")
    if sale.withdrawn:
        return JSONResponse(problem(410, "RECEIPT_GONE", "Receipt gone"), status_code=410, media_type="application/problem+json")

    return JSONResponse({"receipt": build_receipt(sale)})
# [end hostedGetReceipt]


# [start hostedHealth]
from smartbills_receipt_provider import health


@app.get("/health")
def get_health() -> JSONResponse:
    return JSONResponse(health("UP"))
# [end hostedHealth]
