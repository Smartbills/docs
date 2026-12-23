import io.smartbills.transactionenrichment.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

class Card {
    static TransactionEnrichmentClient client() throws Exception {
        // [start setup]
        var smartbills = TransactionEnrichmentClient.builder()
                .environment(SmartbillsEnvironment.SANDBOX)
                .clientId(System.getenv("SMARTBILLS_CLIENT_ID"))
                .keyId(System.getenv("SMARTBILLS_KEY_ID"))
                .privateKey(ClientCredentials.loadPrivateKey(Files.readString(Path.of("keys/smartbills-private-key.pem"))))
                .build();
        // [end setup]
        return smartbills;
    }

    static void createAccessToken(TransactionEnrichmentClient smartbills) {
        // [start createAccessToken]
        // The SDK gets tokens for you and reuses them.
        // To get one yourself:
        String token = smartbills.oauth().getToken();
        // [end createAccessToken]
    }

    static void findReceipt(TransactionEnrichmentClient smartbills) throws Exception {
        // [start findReceipt]
        var card = new Transaction("CARD", null,
                new TransactionAmounts(new Money("27.61", "CAD"), null, null),
                "2026-11-14T19:42:00-05:00", null, null,
                new TransactionMerchant(new TransactionAcceptor("000441234567", null, "SQ *EXAMPLE BISTRO MTL", null, null, null)),
                new TransactionCard("VISA", "424242", "4242", null, null),
                null);
        var transaction = smartbills.transactions().findReceipt(
                new TransactionRequest("card-8f2a41c0", "EXPENSE", null, null, card),
                "card-8f2a41c0"); // the idempotency key

        if ("FOUND".equals(transaction.status())) store(transaction.id(), transaction.receipt());
        // PENDING: the result arrives by webhook, receipt.found or receipt.not_found.
        // [end findReceipt]
    }

    static void guideTestFound(TransactionEnrichmentClient smartbills) throws Exception {
        // [start guideTestFound]
        var card = new Transaction("CARD", null,
                new TransactionAmounts(new Money("27.61", "CAD"), null, null),
                "2026-11-14T19:42:00-05:00", null, null,
                new TransactionMerchant(new TransactionAcceptor(null, null, "SBTEST *FOUND", null, null, null)),
                new TransactionCard(null, null, "4242", null, null),
                null);
        var transaction = smartbills.transactions().findReceipt(new TransactionRequest("test-found-0001", "EXPENSE", null, null, card), "test-found-0001");
        System.out.println(transaction.status());
        // [end guideTestFound]
    }

    static void findReceipts(TransactionEnrichmentClient smartbills) throws Exception {
        // [start findReceipts]
        var card = new Transaction("CARD", null,
                new TransactionAmounts(new Money("27.61", "CAD"), null, null),
                "2026-11-14T19:42:00-05:00", null, null,
                new TransactionMerchant(new TransactionAcceptor(null, null, "SQ *EXAMPLE BISTRO MTL", null, null, null)),
                new TransactionCard("VISA", null, "4242", null, null),
                null);
        var batch = smartbills.transactions().findReceipts(
                List.of(new TransactionRequest("card-8f2a41c0", "EXPENSE", null, null, card)), // up to 100
                null);
        System.out.println(batch);
        // [end findReceipts]
    }

    static void listTransactions(TransactionEnrichmentClient smartbills) throws Exception {
        // [start listTransactions]
        var page = smartbills.transactions().list(Map.of("status", "FOUND", "limit", "50"));
        for (var transaction : page.data()) System.out.println(transaction.id() + " " + transaction.clientReference());
        // Next page: add "cursor", page.nextCursor(). For every page, use transactions().forEach.
        // [end listTransactions]
    }

    static void getTransaction(TransactionEnrichmentClient smartbills) throws Exception {
        // [start getTransaction]
        var transaction = smartbills.transactions().getById("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F");
        System.out.println(transaction.status() + " " + transaction.cost() + " " + transaction.receipt());
        // [end getTransaction]
    }

    static void updateTransaction(TransactionEnrichmentClient smartbills) throws Exception {
        // [start updateTransaction]
        // The transaction settled, tip included: send it whole, as you know it now.
        var card = new Transaction("CARD", null,
                new TransactionAmounts(new Money("27.61", "CAD"), null, null),
                "2026-11-14T19:42:00-05:00", "2026-11-16", null,
                new TransactionMerchant(new TransactionAcceptor("000441234567", null, "SQ *EXAMPLE BISTRO MTL", null, null, null)),
                new TransactionCard("VISA", "424242", "4242", null, null),
                null);
        var transaction = smartbills.transactions().update("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", card, null); // null: the default deadline
        System.out.println(transaction.status()); // PENDING: the result arrives by webhook, receipt.found or receipt.not_found
        // [end updateTransaction]
    }

    static void getReceipt(TransactionEnrichmentClient smartbills) throws Exception {
        // [start getReceipt]
        var receipt = smartbills.transactions().getReceipt("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F");
        System.out.println(receipt.lineItems() + " " + receipt.attachment());
        // [end getReceipt]
    }

    static void cancelTransaction(TransactionEnrichmentClient smartbills) throws Exception {
        // [start cancelTransaction]
        // Stops the search, for example when the authorization was reversed.
        smartbills.transactions().cancel("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", null);
        // [end cancelTransaction]
    }

    static void listEvents(TransactionEnrichmentClient smartbills) throws Exception {
        // [start listEvents]
        var page = smartbills.events().list(Map.of("deliveryStatus", "FAILED", "limit", "50"));
        for (var event : page.data()) System.out.println(event.id() + " " + event.type());
        // [end listEvents]
    }

    static void redeliverEvent(TransactionEnrichmentClient smartbills) throws Exception {
        // [start redeliverEvent]
        smartbills.events().redeliver("evt_01JF3ZKA0B1C2D3E4F5G6H7J8K", null);
        // [end redeliverEvent]
    }

    static void store(String transactionId, Receipt receipt) {}
}
