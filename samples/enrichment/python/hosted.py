from dataclasses import dataclass
from typing import Any


@dataclass
class Sale:
    version: int
    withdrawn: bool


@dataclass
class Match:
    sale: Sale
    rule: str
    payment_index: int


def find_matches(transaction: Any) -> list[Match]: ...  # type: ignore[empty-body]
def save_watch(sale: Sale, until: str) -> None: ...
def get_sale(merchant_id: str, receipt_id: str) -> Sale | None: ...
def build_receipt(sale: Sale) -> Any: ...


# [start hostedReceiptSearch]
import json
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from smartbills_receipt_source import IncomingCall, SearchAnswers, SmartbillsTokenVerifier, unauthorized_problem

app = FastAPI()
verifier = SmartbillsTokenVerifier(
    base_url="https://pos.example.com/smartbills",  # the baseUrl you registered, exactly
    environment_name="sandbox",
)


@app.post("/receipts/search")
async def search(request: Request) -> JSONResponse:
    raw = await request.body()  # the raw bytes, before any JSON parsing
    call = verifier.verify(IncomingCall(request.headers.get("authorization"), "POST", "/receipts/search", raw))
    if not call.ok:
        return JSONResponse(unauthorized_problem(), status_code=401, media_type="application/problem+json")

    body = json.loads(raw)
    matches = find_matches(body["transaction"])  # your sales, by the matching rules

    if not matches:
        return JSONResponse(SearchAnswers.not_found(body, "NO_MATCHING_SALE"))
    if len(matches) > 1:
        return JSONResponse(SearchAnswers.multiple_found(body, len(matches)))  # never pick one

    match = matches[0]
    save_watch(match.sale, body["watch"]["until"])  # report its changes until then
    return JSONResponse(SearchAnswers.found(body, build_receipt(match.sale), match.rule, match.payment_index, match.sale.version))
# [end hostedReceiptSearch]


# [start hostedGetReceipt]
from smartbills_receipt_source import problem


@app.get("/receipts/{receipt_id}")
def get_receipt(request: Request, receipt_id: str, merchantId: str) -> JSONResponse:
    path = f"{request.url.path}?{request.url.query}"  # relative to your baseUrl, query string included
    call = verifier.verify(IncomingCall(request.headers.get("authorization"), "GET", path))
    if not call.ok:
        return JSONResponse(unauthorized_problem(), status_code=401, media_type="application/problem+json")

    sale = get_sale(merchantId, receipt_id)
    if sale is None:
        return JSONResponse(problem(404, "NOT_FOUND", "Not found"), status_code=404, media_type="application/problem+json")
    if sale.withdrawn:
        return JSONResponse(problem(410, "RECEIPT_GONE", "Receipt gone"), status_code=410, media_type="application/problem+json")

    return JSONResponse({"receiptVersion": sale.version, "receipt": build_receipt(sale)})
# [end hostedGetReceipt]


# [start hostedHealth]
from smartbills_receipt_source import health


@app.get("/health")
def get_health() -> JSONResponse:
    return JSONResponse(health("UP"))  # or DEGRADED; answer 503 with DOWN
# [end hostedHealth]
