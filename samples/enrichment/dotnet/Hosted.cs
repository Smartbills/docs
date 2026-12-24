// [start hostedReceiptSearch]
using System.Text.Json;
using Smartbills.ReceiptProvider;

var app = WebApplication.Create();
var verifier = new SmartbillsTokenVerifier(new TokenVerifierOptions
{
    BaseUrl = "https://pos.example.com/smartbills",
    Environment = SmartbillsEnvironment.Sandbox,
});

IResult Json(object body, int status = 200) =>
    Results.Json(body, SmartbillsJson.Options, status < 400 ? "application/json" : "application/problem+json", status);

app.MapPost("/receipts/search", async (HttpRequest http) =>
{
    using var buffer = new MemoryStream();
    await http.Body.CopyToAsync(buffer); // the raw bytes, before any JSON parsing
    var call = await verifier.VerifyAsync(new IncomingCall(http.Headers.Authorization, "POST", "/receipts/search", buffer.ToArray()));
    if (!call.Ok) return Json(SearchAnswers.Unauthorized(), 401);

    var request = JsonSerializer.Deserialize<SearchRequest>(buffer.ToArray(), SmartbillsJson.Options)!;
    var matches = await FindMatchesAsync(request.Transaction);

    if (matches.Count == 0) return Json(SearchAnswers.NotFound(request, SearchReasons.NoMatchingSale));
    if (matches.Count > 1) return Json(SearchAnswers.MultipleFound(request, matches.Count));

    var (sale, rule, paymentId) = matches[0];
    await MarkSharedAsync(sale);
    var receipt = ForPurpose(BuildReceipt(sale), request.Purpose); // a ride's exact addresses go to EXPENSE only
    return Json(SearchAnswers.Found(request, receipt, rule, paymentId));
});
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
app.MapGet("/receipts/{receiptId}", async (HttpRequest http, string receiptId, string merchantId) =>
{
    var path = http.Path.ToUriComponent() + http.QueryString.ToUriComponent();
    var call = await verifier.VerifyAsync(new IncomingCall(http.Headers.Authorization, "GET", path, default));
    if (!call.Ok) return Json(SearchAnswers.Unauthorized(), 401);

    var sale = await GetSaleAsync(merchantId, receiptId);
    if (sale is null) return Json(SearchAnswers.Problem(404, "NOT_FOUND", "Not found"), 404);
    if (sale.Withdrawn) return Json(SearchAnswers.Problem(410, "RECEIPT_GONE", "Receipt gone"), 410);

    return Json(new ReceiptFetchResponse(BuildReceipt(sale)));
});
// [end hostedGetReceipt]

// [start hostedHealth]
app.MapGet("/health", () => Json(SearchAnswers.Health("UP", DateTimeOffset.UtcNow)));
// [end hostedHealth]

// [start guideFindSale]
async Task<List<(Sale Sale, string Rule, string PaymentId)>> FindMatchesAsync(Transaction transaction)
{
    if (transaction.References?.RetrievalReferenceNumber is not { } reference) return [];

    var sales = await FindSalesAsync(transaction.Merchant.Id, reference);
    return sales.Select(sale => (sale, "RETRIEVAL_REFERENCE_NUMBER", sale.PaymentId)).ToList();
}
// [end guideFindSale]

static Task<List<Sale>> FindSalesAsync(string? merchantId, string retrievalReferenceNumber) => throw new NotImplementedException();
static Task MarkSharedAsync(Sale sale) => Task.CompletedTask;
static Task<Sale?> GetSaleAsync(string merchantId, string receiptId) => throw new NotImplementedException();
static Receipt BuildReceipt(Sale sale) => throw new NotImplementedException();
static Receipt ForPurpose(Receipt receipt, string? purpose) => throw new NotImplementedException();

record Sale(string PaymentId, bool Withdrawn);
