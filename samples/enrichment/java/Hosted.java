import io.smartbills.receiptprovider.*;
import java.time.Instant;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

abstract class Hosted {
    record Sale(String paymentId, boolean withdrawn) {}

    record Match(Sale sale, String rule, String paymentId) {}

    abstract List<Sale> findSales(String merchantId, String retrievalReferenceNumber);

    // [start guideFindSale]
    List<Match> findMatches(Transaction transaction) {
        var references = transaction.references();
        if (references == null || references.retrievalReferenceNumber() == null) return List.of();

        return findSales(transaction.merchant().id(), references.retrievalReferenceNumber()).stream()
                .map(sale -> new Match(sale, "RETRIEVAL_REFERENCE_NUMBER", sale.paymentId()))
                .toList();
    }
    // [end guideFindSale]

    abstract void markShared(Sale sale);

    abstract Sale getSale(String merchantId, String receiptId);

    abstract Receipt buildReceipt(Sale sale);

    abstract Receipt forPurpose(Receipt receipt, String purpose);

    // [start hostedReceiptSearch]
    private final SmartbillsTokenVerifier verifier = new SmartbillsTokenVerifier(
            "https://pos.example.com/smartbills",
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
        var matches = findMatches(request.transaction());

        if (matches.isEmpty()) return json(200, SearchAnswers.notFound(request, SearchAnswers.NO_MATCHING_SALE));
        if (matches.size() > 1) return json(200, SearchAnswers.multipleFound(request, matches.size()));

        var match = matches.get(0);
        markShared(match.sale());
        Receipt receipt = forPurpose(buildReceipt(match.sale()), request.purpose()); // a ride's exact addresses go to EXPENSE only
        return json(200, SearchAnswers.found(request, receipt, match.rule(), match.paymentId()));
    }
    // [end hostedReceiptSearch]

    // [start hostedGetReceipt]
    @GetMapping("/receipts/{receiptId}")
    public ResponseEntity<byte[]> getReceipt(@RequestHeader("Authorization") String authorization,
            @PathVariable String receiptId, @RequestParam String merchantId, HttpServletRequest http) throws Exception {
        var path = http.getRequestURI() + "?" + http.getQueryString();
        var call = verifier.verify(new SmartbillsTokenVerifier.IncomingCall(authorization, "GET", path, null));
        if (!call.ok()) return json(401, SearchAnswers.unauthorized());

        var sale = getSale(merchantId, receiptId);
        if (sale == null) return json(404, SearchAnswers.problem(404, "NOT_FOUND", "Not found", null));
        if (sale.withdrawn()) return json(410, SearchAnswers.problem(410, "RECEIPT_GONE", "Receipt gone", null));

        return json(200, new ReceiptFetchResponse(buildReceipt(sale)));
    }
    // [end hostedGetReceipt]

    // [start hostedHealth]
    @GetMapping("/health")
    public ResponseEntity<byte[]> health() throws Exception {
        return json(200, SearchAnswers.health("UP", Instant.now()));
    }
    // [end hostedHealth]
}
