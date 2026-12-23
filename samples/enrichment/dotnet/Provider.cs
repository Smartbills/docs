// [start setup]
using Smartbills.ReceiptProvider;

var smartbills = new ReceiptProviderClient(new ReceiptProviderClientOptions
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

object sale = new();
{
    // [start getEndpoint]
    var endpoint = await smartbills.Endpoint.GetAsync();
    Console.WriteLine($"{endpoint.BaseUrl} {endpoint.Status}");
    // [end getEndpoint]
}
{
    // [start putEndpoint]
    // Replaces the whole endpoint: a field you leave out goes back to its default.
    await smartbills.Endpoint.UpdateAsync(new EndpointWrite
    {
        BaseUrl = "https://pos.example.com/smartbills",
        Version = SmartbillsEnvironment.ApiVersion,
        MaxRequestsPerSecond = 50,
    });
    // [end putEndpoint]
}
{
    // [start runTestSearch]
    var result = await smartbills.Endpoint.TestAsync(TestScenarios.Found, "sbtest-conformance");
    Console.WriteLine(result);
    // [end runTestSearch]
}
{
    // [start getCertification]
    var certification = await smartbills.Endpoint.GetCertificationAsync();
    Console.WriteLine(certification.Certified);
    // [end getCertification]
}
{
    // [start listMerchants]
    var page = await smartbills.Merchants.ListAsync(status: "ACTIVE", limit: 50);
    foreach (var merchant in page.Data) Console.WriteLine(merchant.Id);
    // Next page: pass cursor: page.NextCursor. For every page, use Merchants.IterateAsync.
    // [end listMerchants]
}
{
    // [start getMerchant]
    var merchant = await smartbills.Merchants.GetByIdAsync("MLX0Z8K4QH");
    Console.WriteLine($"{merchant.Status} {merchant.Acceptors.Count}");
    // [end getMerchant]
}
{
    // [start putMerchant]
    await smartbills.Merchants.UpsertAsync("MLX0Z8K4QH", new MerchantWrite
    {
        Status = "ACTIVE",
        CountryCode = "CA",
        Acceptors =
        [
            new Acceptor
            {
                Id = "000441234567",
                TerminalIds = ["T0012"],
                Descriptors = ["SQ *EXAMPLE BISTRO MTL"],
                Location = new NetworkLocation { City = "Montreal", Region = "QC", PostalCode = "H2X", CountryCode = "CA" },
                CategoryCode = "5812",
            },
        ],
    });
    // [end putMerchant]
}
{
    // [start deleteMerchant]
    await smartbills.Merchants.DeleteAsync("MLX0Z8K4QH");
    // [end deleteMerchant]
}
{
    // [start batchMerchants]
    var batch = await smartbills.Merchants.BatchUpdateAsync(
    [
        new MerchantOperation
        {
            Operation = "UPSERT",
            Id = "MLX0Z8K4QH",
            Merchant = new MerchantWrite { Status = "ACTIVE", CountryCode = "CA", Acceptors = [new Acceptor { Id = "000441234567" }] },
        },
        new MerchantOperation { Operation = "DELETE", Id = "MLX0OLD001" },
    ]);
    Console.WriteLine(batch);
    // [end batchMerchants]
}
{
    // [start listMerchantImports]
    var page = await smartbills.MerchantImports.ListAsync(limit: 50);
    foreach (var merchantImport in page.Data) Console.WriteLine($"{merchantImport.Id} {merchantImport.Status}");
    // [end listMerchantImports]
}
{
    // [start createMerchantImport]
    // Creates the import, uploads the file and waits until it ends:
    var merchantImport = await smartbills.MerchantImports.RunAsync(await File.ReadAllBytesAsync("merchants.ndjson"), "UPSERT");
    Console.WriteLine(merchantImport.Status);

    // Or only create it, and upload the file yourself:
    var created = await smartbills.MerchantImports.CreateAsync("UPSERT");
    // [end createMerchantImport]
}
{
    // [start getMerchantImport]
    var merchantImport = await smartbills.MerchantImports.GetByIdAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
    Console.WriteLine(merchantImport.Status);
    // [end getMerchantImport]
}
{
    // [start uploadMerchantImportFile]
    var created = await smartbills.MerchantImports.CreateAsync("UPSERT");
    await smartbills.MerchantImports.UploadFileAsync(created, await File.ReadAllBytesAsync("merchants.ndjson"));
    // [end uploadMerchantImportFile]
}
{
    // [start confirmMerchantImport]
    // The number must equal the import's pendingDeletions.
    await smartbills.MerchantImports.ConfirmAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240);
    // [end confirmMerchantImport]
}
{
    // [start cancelMerchantImport]
    await smartbills.MerchantImports.CancelAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
    // [end cancelMerchantImport]
}
{
    // [start listSearches]
    var page = await smartbills.Searches.ListAsync(status: "REJECTED", limit: 50);
    foreach (var search in page.Data) Console.WriteLine($"{search.SearchId} {search.Errors?.Count}");
    // [end listSearches]
}
{
    // [start updateReceipt]
    // The whole receipt as it now stands, with a higher version than the last one you sent.
    await smartbills.Receipts.UpdateAsync("MLX0Z8K4QH", "rcpt_8f41c2", new ReceiptWrite(2, BuildReceipt(sale)));
    // [end updateReceipt]
}
{
    // [start withdrawReceipt]
    await smartbills.Receipts.WithdrawAsync("MLX0Z8K4QH", "rcpt_8f41c2");
    // [end withdrawReceipt]
}
{
    // [start guideOptOut]
    await smartbills.Merchants.UpsertAsync("MLX0Z8K4QH", new MerchantWrite
    {
        Status = "OPTED_OUT",
        CountryCode = "CA",
        Acceptors = [new Acceptor { Id = "000441234567", TerminalIds = ["T0012"], Descriptors = ["SQ *EXAMPLE BISTRO MTL"], CategoryCode = "5812" }],
    });
    // [end guideOptOut]
}
{
    // [start guideTestTransaction]
    var result = await smartbills.Endpoint.TestTransactionAsync("MLX0Z8K4QH", new Transaction
    {
        Type = "CARD",
        Amounts = new TransactionAmounts { Total = new Money("27.61", "CAD") },
        TransactedAt = "2026-11-14T19:42:00-05:00",
        Authorizations = [new TransactionAuthorization { Type = "INITIAL", Code = "A1B2C3", Amount = new Money("23.00", "CAD") }],
        Merchant = new TransactionMerchant { Acceptor = new TransactionAcceptor { Descriptor = "SQ *EXAMPLE BISTRO MTL", CategoryCode = "5812" } },
        Card = new TransactionCard { Brand = "VISA", Last4 = "4242" },
    });
    Console.WriteLine(result);
    // [end guideTestTransaction]
}
{
    // [start guideWithdrawTest]
    await smartbills.Receipts.WithdrawAsync("sbtest-conformance", "rcpt_test_001");
    // [end guideWithdrawTest]
}
{
    // [start getJwks]
    // SmartbillsTokenVerifier fetches and caches these keys for you.
    var jwks = await smartbills.SigningKeys.GetAsync();
    Console.WriteLine(jwks);
    // [end getJwks]
}

static Receipt BuildReceipt(object sale) => throw new NotImplementedException();
