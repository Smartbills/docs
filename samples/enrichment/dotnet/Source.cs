// [start setup]
using Smartbills.ReceiptSource;

var smartbills = new ReceiptSourceClient(new ReceiptSourceClientOptions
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
    var endpoint = await smartbills.GetEndpointAsync();
    Console.WriteLine($"{endpoint.BaseUrl} {endpoint.Status}");
    // [end getEndpoint]
}
{
    // [start putEndpoint]
    await smartbills.PutEndpointAsync(new EndpointWrite
    {
        BaseUrl = "https://pos.example.com/smartbills",
        Version = SmartbillsEnvironment.ApiVersion,
        MaxRequestsPerSecond = 50,
    });
    // [end putEndpoint]
}
{
    // [start runTestSearch]
    var result = await smartbills.RunTestSearchAsync(TestScenarios.Found, "sbtest-conformance");
    Console.WriteLine(result);
    // [end runTestSearch]
}
{
    // [start getCertification]
    var certification = await smartbills.GetCertificationAsync();
    Console.WriteLine(certification.Certified);
    // [end getCertification]
}
{
    // [start listMerchants]
    await foreach (var merchant in smartbills.IterateMerchantsAsync(status: "ACTIVE"))
    {
        Console.WriteLine(merchant.Id);
    }
    // [end listMerchants]
}
{
    // [start getMerchant]
    var merchant = await smartbills.GetMerchantAsync("MLX0Z8K4QH");
    Console.WriteLine($"{merchant.Status} {merchant.Acceptors.Count}");
    // [end getMerchant]
}
{
    // [start putMerchant]
    await smartbills.PutMerchantAsync("MLX0Z8K4QH", new MerchantWrite
    {
        Status = "ACTIVE",
        CountryCode = "CA",
        Acceptors = [new Acceptor { Id = "000441234567", TerminalIds = ["T0012"], Descriptors = ["SQ *EXAMPLE BISTRO MTL"], CategoryCode = "5812" }],
    });
    // [end putMerchant]
}
{
    // [start deleteMerchant]
    await smartbills.DeleteMerchantAsync("MLX0Z8K4QH");
    // [end deleteMerchant]
}
{
    // [start batchMerchants]
    var batch = await smartbills.BatchMerchantsAsync(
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
    var page = await smartbills.ListImportsAsync(limit: 50);
    foreach (var merchantImport in page.Data) Console.WriteLine($"{merchantImport.Id} {merchantImport.Status}");
    // [end listMerchantImports]
}
{
    // [start createMerchantImport]
    // Creates the import, uploads the file and waits until it ends:
    var merchantImport = await smartbills.ImportMerchantsAsync(await File.ReadAllBytesAsync("merchants.ndjson"), "UPSERT");
    Console.WriteLine(merchantImport.Status);

    // Or only create it, and upload the file yourself:
    var created = await smartbills.CreateImportAsync("UPSERT");
    // [end createMerchantImport]
}
{
    // [start getMerchantImport]
    var merchantImport = await smartbills.GetImportAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
    Console.WriteLine(merchantImport.Status);
    // [end getMerchantImport]
}
{
    // [start uploadMerchantImportFile]
    var created = await smartbills.CreateImportAsync("UPSERT");
    await smartbills.UploadImportFileAsync(created, await File.ReadAllBytesAsync("merchants.ndjson"));
    // [end uploadMerchantImportFile]
}
{
    // [start confirmMerchantImport]
    // The number must equal the import's pendingDeletions.
    await smartbills.ConfirmImportAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240);
    // [end confirmMerchantImport]
}
{
    // [start cancelMerchantImport]
    await smartbills.CancelImportAsync("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
    // [end cancelMerchantImport]
}
{
    // [start listSearches]
    var page = await smartbills.ListSearchesAsync(status: "REJECTED", limit: 50);
    foreach (var search in page.Data) Console.WriteLine($"{search.SearchId} {search.Errors?.Count}");
    // [end listSearches]
}
{
    // [start updateReceipt]
    // The whole receipt as it now stands, with a higher version than the last one you sent.
    await smartbills.UpdateReceiptAsync("MLX0Z8K4QH", "rcpt_8f41c2", new ReceiptWrite(2, BuildReceipt(sale)));
    // [end updateReceipt]
}
{
    // [start withdrawReceipt]
    await smartbills.WithdrawReceiptAsync("MLX0Z8K4QH", "rcpt_8f41c2");
    // [end withdrawReceipt]
}
{
    // [start getJwks]
    // SmartbillsTokenVerifier fetches and caches these keys for you.
    var jwks = await smartbills.GetJwksAsync();
    Console.WriteLine(jwks);
    // [end getJwks]
}

static Receipt BuildReceipt(object sale) => throw new NotImplementedException();
