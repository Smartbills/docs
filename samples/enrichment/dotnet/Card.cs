// [start setup]
using Smartbills.TransactionEnrichment;

var smartbills = new TransactionEnrichmentClient(new TransactionEnrichmentClientOptions
{
    Environment = SmartbillsEnvironment.Sandbox,
    Credentials = new ClientCredentialsOptions
    {
        ClientId = Environment.GetEnvironmentVariable("SMARTBILLS_CLIENT_ID")!,
        KeyId = Environment.GetEnvironmentVariable("SMARTBILLS_KEY_ID")!,
        PrivateKey = ClientCredentialsOptions.LoadPrivateKey(File.ReadAllText("keys/smartbills-private-key.pem")),
    },
});
// [end setup]

{
    // [start createAccessToken]
    // The SDK gets tokens for you and reuses them.
    // To get one yourself:
    var token = await smartbills.OAuth.GetTokenAsync();
    // [end createAccessToken]
    Console.WriteLine(token.Length);
}
{
    // [start findReceipt]
    var transaction = await smartbills.Transactions.FindReceiptAsync(new TransactionRequest
    {
        ClientReference = "card-8f2a41c0",
        Purpose = Purposes.Expense,
        Transaction = new Transaction
        {
            Type = "CARD",
            Amounts = new TransactionAmounts { Total = new Money("27.61", "CAD") },
            TransactedAt = "2026-11-14T19:42:00-05:00",
            Merchant = new TransactionMerchant { Acceptor = new TransactionAcceptor { Id = "000441234567", Descriptor = "SQ *EXAMPLE BISTRO MTL" } },
            Card = new TransactionCard { Brand = "VISA", First6 = "424242", Last4 = "4242" },
        },
    }, new RequestOptions { IdempotencyKey = "card-8f2a41c0" });

    if (transaction.Status == "FOUND") await StoreAsync(transaction.Id, transaction.Receipt);
    // PENDING: the result arrives by webhook, receipt.found or receipt.not_found.
    // [end findReceipt]
}
{
    // [start guideTestFound]
    var transaction = await smartbills.Transactions.FindReceiptAsync(new TransactionRequest
    {
        ClientReference = "test-found-0001",
        Purpose = Purposes.Expense,
        Transaction = new Transaction
        {
            Type = "CARD",
            Amounts = new TransactionAmounts { Total = new Money("27.61", "CAD") },
            TransactedAt = "2026-11-14T19:42:00-05:00",
            Merchant = new TransactionMerchant { Acceptor = new TransactionAcceptor { Descriptor = "SBTEST *FOUND" } },
            Card = new TransactionCard { Last4 = "4242" },
        },
    });
    Console.WriteLine(transaction.Status);
    // [end guideTestFound]
}
{
    // [start findReceipts]
    var batch = await smartbills.Transactions.FindReceiptsAsync(
    [
        new TransactionRequest
        {
            ClientReference = "card-8f2a41c0",
            Purpose = Purposes.Expense,
            Transaction = new Transaction
            {
                Type = "CARD",
                Amounts = new TransactionAmounts { Total = new Money("27.61", "CAD") },
                TransactedAt = "2026-11-14T19:42:00-05:00",
                Merchant = new TransactionMerchant { Acceptor = new TransactionAcceptor { Descriptor = "SQ *EXAMPLE BISTRO MTL" } },
                Card = new TransactionCard { Brand = "VISA", Last4 = "4242" },
            },
        },
        // up to 100 transactions
    ]);
    Console.WriteLine(batch);
    // [end findReceipts]
}
{
    // [start listTransactions]
    var page = await smartbills.Transactions.ListAsync(new TransactionQuery { Status = "FOUND" }, limit: 50);
    foreach (var transaction in page.Data) Console.WriteLine($"{transaction.Id} {transaction.ClientReference}");
    // Next page: pass cursor: page.NextCursor. For every page, use Transactions.IterateAsync.
    // [end listTransactions]
}
{
    // [start getTransaction]
    var transaction = await smartbills.Transactions.GetByIdAsync("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F");
    Console.WriteLine($"{transaction.Status} {transaction.Cost?.Amount} {transaction.Receipt}");
    // [end getTransaction]
}
{
    // [start updateTransaction]
    // The transaction settled, tip included: send it whole, as you know it now.
    var transaction = await smartbills.Transactions.UpdateAsync("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", new Transaction
    {
        Type = "CARD",
        Amounts = new TransactionAmounts { Total = new Money("27.61", "CAD") },
        TransactedAt = "2026-11-14T19:42:00-05:00",
        SettledDate = "2026-11-16",
        Merchant = new TransactionMerchant { Acceptor = new TransactionAcceptor { Id = "000441234567", Descriptor = "SQ *EXAMPLE BISTRO MTL" } },
        Card = new TransactionCard { Brand = "VISA", First6 = "424242", Last4 = "4242" },
        References = new TransactionReferences { AcquirerReferenceNumber = "74537606319123456789012" },
    });
    Console.WriteLine(transaction.Status); // PENDING: the result arrives by webhook, receipt.found or receipt.not_found
    // [end updateTransaction]
}
{
    // [start getReceipt]
    var receipt = await smartbills.Transactions.GetReceiptAsync("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F");
    Console.WriteLine($"{receipt.LineItems?.Count} items, {receipt.Attachment?.Url}");
    // [end getReceipt]
}
{
    // [start cancelTransaction]
    // Stops the search, for example when the authorization was reversed.
    await smartbills.Transactions.CancelAsync("txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F");
    // [end cancelTransaction]
}
{
    // [start listEvents]
    var page = await smartbills.Events.ListAsync(new EventQuery { DeliveryStatus = "FAILED" }, limit: 50);
    foreach (var delivery in page.Data) Console.WriteLine($"{delivery.Id} {delivery.Type}");
    // [end listEvents]
}
{
    // [start redeliverEvent]
    await smartbills.Events.RedeliverAsync("evt_01JF3ZKA0B1C2D3E4F5G6H7J8K");
    // [end redeliverEvent]
}

static Task StoreAsync(string transactionId, Receipt? receipt) => Task.CompletedTask;
