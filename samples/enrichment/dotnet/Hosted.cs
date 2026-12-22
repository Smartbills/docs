// [start hostedReceiptSearch]
using System.Text.Json;
using Smartbills.ReceiptSource;

var app = WebApplication.Create();
var verifier = new SmartbillsTokenVerifier(new TokenVerifierOptions
{
    BaseUrl = "https://pos.example.com/smartbills", // the baseUrl you registered, exactly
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
    var matches = await FindMatchesAsync(request.Transaction); // your sales, by the matching rules

    if (matches.Count == 0) return Json(SearchAnswers.NotFound(request, SearchReasons.NoMatchingSale));
    if (matches.Count > 1) return Json(SearchAnswers.MultipleFound(request, matches.Count)); // never pick one

    var (sale, rule, paymentIndex) = matches[0];
    if (request.Watch is { } watch) await SaveWatchAsync(sale, watch.Until); // report its changes until then
    return Json(SearchAnswers.Found(request, BuildReceipt(sale), rule, paymentIndex, sale.Version));
});
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
app.MapGet("/receipts/{receiptId}", async (HttpRequest http, string receiptId, string merchantId) =>
{
    var path = http.Path.ToUriComponent() + http.QueryString.ToUriComponent(); // relative to your baseUrl, query string included
    var call = await verifier.VerifyAsync(new IncomingCall(http.Headers.Authorization, "GET", path, default));
    if (!call.Ok) return Json(SearchAnswers.Unauthorized(), 401);

    var sale = await GetSaleAsync(merchantId, receiptId);
    if (sale is null) return Json(SearchAnswers.Problem(404, "NOT_FOUND", "Not found"), 404);
    if (sale.Withdrawn) return Json(SearchAnswers.Problem(410, "RECEIPT_GONE", "Receipt gone"), 410);

    return Json(new ReceiptWrite(sale.Version, BuildReceipt(sale)));
});
// [end hostedGetReceipt]

// [start hostedHealth]
app.MapGet("/health", () => Json(SearchAnswers.Health("UP", DateTimeOffset.UtcNow))); // or DEGRADED; answer 503 with DOWN
// [end hostedHealth]

static Task<List<(Sale Sale, string Rule, int PaymentIndex)>> FindMatchesAsync(Transaction transaction) => throw new NotImplementedException();
static Task SaveWatchAsync(Sale sale, DateTimeOffset until) => Task.CompletedTask;
static Task<Sale?> GetSaleAsync(string merchantId, string receiptId) => throw new NotImplementedException();
static Receipt BuildReceipt(Sale sale) => throw new NotImplementedException();

record Sale(int Version, bool Withdrawn);
