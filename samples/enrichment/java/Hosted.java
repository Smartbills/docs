import io.smartbills.receiptsource.*;
import java.time.Instant;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

abstract class Hosted {
    record Sale(int version, boolean withdrawn) {}

    record Match(Sale sale, String rule, int paymentIndex) {}

    abstract List<Match> findMatches(Transaction transaction);

    abstract void saveWatch(Sale sale, String until);

    abstract Sale getSale(String merchantId, String receiptId);

    abstract Receipt buildReceipt(Sale sale);

    // [start hostedReceiptSearch]
    private final SmartbillsTokenVerifier verifier = new SmartbillsTokenVerifier(
            "https://pos.example.com/smartbills", // the baseUrl you registered, exactly
            SmartbillsEnvironment.SANDBOX);

    private ResponseEntity<byte[]> json(int status, Object body) throws Exception {
        return ResponseEntity.status(status)
                .contentType(MediaType.parseMediaType(status < 400 ? "application/json" : "application/problem+json"))
                .body(SmartbillsJson.MAPPER.writeValueAsBytes(body));
    }

    @PostMapping("/receipts/search")
    public ResponseEntity<byte[]> search(@RequestHeader("Authorization") String authorization, @RequestBody byte[] raw) throws Exception {
        var call = verifier.verify(new SmartbillsTokenVerifier.IncomingCall(authorization, "POST", "/receipts/search", raw));
        if (!call.ok()) return json(401, SearchAnswers.unauthorized());

        var request = SmartbillsJson.MAPPER.readValue(raw, SearchRequest.class);
        var matches = findMatches(request.transaction()); // your sales, by the matching rules

        if (matches.isEmpty()) return json(200, SearchAnswers.notFound(request, SearchAnswers.NO_MATCHING_SALE));
        if (matches.size() > 1) return json(200, SearchAnswers.multipleFound(request, matches.size())); // never pick one

        var match = matches.get(0);
        saveWatch(match.sale(), request.watch().until()); // report its changes until then
        return json(200, SearchAnswers.found(request, buildReceipt(match.sale()), match.rule(), match.paymentIndex(), match.sale().version()));
    }
    // [end hostedReceiptSearch]

    // [start hostedGetReceipt]
    @GetMapping("/receipts/{receiptId}")
    public ResponseEntity<byte[]> getReceipt(@RequestHeader("Authorization") String authorization,
            @PathVariable String receiptId, @RequestParam String merchantId, HttpServletRequest http) throws Exception {
        var path = http.getRequestURI() + "?" + http.getQueryString(); // relative to your baseUrl, query string included
        var call = verifier.verify(new SmartbillsTokenVerifier.IncomingCall(authorization, "GET", path, null));
        if (!call.ok()) return json(401, SearchAnswers.unauthorized());

        var sale = getSale(merchantId, receiptId);
        if (sale == null) return json(404, SearchAnswers.problem(404, "NOT_FOUND", "Not found", null));
        if (sale.withdrawn()) return json(410, SearchAnswers.problem(410, "RECEIPT_GONE", "Receipt gone", null));

        return json(200, new ReceiptWrite(sale.version(), buildReceipt(sale)));
    }
    // [end hostedGetReceipt]

    // [start hostedHealth]
    @GetMapping("/health")
    public ResponseEntity<byte[]> health() throws Exception {
        return json(200, SearchAnswers.health("UP", Instant.now())); // or DEGRADED; answer 503 with DOWN
    }
    // [end hostedHealth]
}
