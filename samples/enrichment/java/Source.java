import com.fasterxml.jackson.core.type.TypeReference;
import io.smartbills.receiptsource.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

class Source {
    static ReceiptSourceClient client() throws Exception {
        // [start setup]
        var smartbills = ReceiptSourceClient.builder()
                .environment(SmartbillsEnvironment.SANDBOX)
                .clientId(System.getenv("SMARTBILLS_CLIENT_ID"))
                .keyId(System.getenv("SMARTBILLS_KEY_ID"))
                .privateKey(ClientCredentials.loadPrivateKey(Files.readString(Path.of("keys/smartbills-private-key.pem"))))
                .build();
        // [end setup]
        return smartbills;
    }

    static void getEndpoint(ReceiptSourceClient smartbills) throws Exception {
        // [start getEndpoint]
        var endpoint = smartbills.getEndpoint();
        System.out.println(endpoint.baseUrl() + " " + endpoint.status());
        // [end getEndpoint]
    }

    static void putEndpoint(ReceiptSourceClient smartbills) throws Exception {
        // [start putEndpoint]
        smartbills.putEndpoint(new EndpointWrite("https://pos.example.com/smartbills", SmartbillsEnvironment.API_VERSION, 50));
        // [end putEndpoint]
    }

    static void runTestSearch(ReceiptSourceClient smartbills) throws Exception {
        // [start runTestSearch]
        var result = smartbills.runTestSearch("FOUND", "sbtest-conformance");
        System.out.println(result);
        // [end runTestSearch]
    }

    static void getCertification(ReceiptSourceClient smartbills) throws Exception {
        // [start getCertification]
        var certification = smartbills.getCertification();
        System.out.println(certification.certified());
        // [end getCertification]
    }

    static void listMerchants(ReceiptSourceClient smartbills) throws Exception {
        // [start listMerchants]
        smartbills.forEachMerchant("ACTIVE", merchant -> System.out.println(merchant.id()));
        // [end listMerchants]
    }

    static void getMerchant(ReceiptSourceClient smartbills) throws Exception {
        // [start getMerchant]
        var merchant = smartbills.getMerchant("MLX0Z8K4QH");
        System.out.println(merchant.status() + " " + merchant.acceptors());
        // [end getMerchant]
    }

    static void putMerchant(ReceiptSourceClient smartbills) throws Exception {
        // [start putMerchant]
        smartbills.putMerchant("MLX0Z8K4QH", new MerchantWrite("ACTIVE", "CA", List.of(
                new Acceptor("000441234567", List.of("T0012"), List.of("SQ *EXAMPLE BISTRO MTL"), null, "5812", null, null, null))));
        // [end putMerchant]
    }

    static void deleteMerchant(ReceiptSourceClient smartbills) throws Exception {
        // [start deleteMerchant]
        smartbills.deleteMerchant("MLX0Z8K4QH");
        // [end deleteMerchant]
    }

    static void batchMerchants(ReceiptSourceClient smartbills) throws Exception {
        // [start batchMerchants]
        var merchant = new MerchantWrite("ACTIVE", "CA", List.of(
                new Acceptor("000441234567", null, null, null, null, null, null, null)));
        var batch = smartbills.batchMerchants(List.of(
                new MerchantOperation("UPSERT", "MLX0Z8K4QH", merchant),
                new MerchantOperation("DELETE", "MLX0OLD001", null)));
        System.out.println(batch);
        // [end batchMerchants]
    }

    static void listMerchantImports(ReceiptSourceClient smartbills) throws Exception {
        // [start listMerchantImports]
        var page = smartbills.call("GET", "/v1/merchant-imports?limit=50", null, null,
                new TypeReference<Page<MerchantImport>>() {});
        for (var merchantImport : page.data()) System.out.println(merchantImport.id() + " " + merchantImport.status());
        // [end listMerchantImports]
    }

    static void createMerchantImport(ReceiptSourceClient smartbills) throws Exception {
        // [start createMerchantImport]
        // Creates the import, uploads the file and waits until it ends:
        var merchantImport = smartbills.importMerchants(Files.readAllBytes(Path.of("merchants.ndjson")), "UPSERT", null, null);
        System.out.println(merchantImport.status());

        // Or only create it, and upload the file yourself:
        var created = smartbills.createImport("UPSERT", "NONE");
        // [end createMerchantImport]
    }

    static void getMerchantImport(ReceiptSourceClient smartbills) throws Exception {
        // [start getMerchantImport]
        var merchantImport = smartbills.getImport("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
        System.out.println(merchantImport.status());
        // [end getMerchantImport]
    }

    static void uploadMerchantImportFile(ReceiptSourceClient smartbills) throws Exception {
        // [start uploadMerchantImportFile]
        var created = smartbills.createImport("UPSERT", "NONE");
        smartbills.uploadImportFile(created, Files.readAllBytes(Path.of("merchants.ndjson")), "NONE");
        // [end uploadMerchantImportFile]
    }

    static void confirmMerchantImport(ReceiptSourceClient smartbills) throws Exception {
        // [start confirmMerchantImport]
        // The number must equal the import's pendingDeletions.
        smartbills.confirmImport("imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240);
        // [end confirmMerchantImport]
    }

    static void cancelMerchantImport(ReceiptSourceClient smartbills) throws Exception {
        // [start cancelMerchantImport]
        smartbills.cancelImport("imp_01JF40A2B3C4D5E6F7G8H9J0K1");
        // [end cancelMerchantImport]
    }

    static void listSearches(ReceiptSourceClient smartbills) throws Exception {
        // [start listSearches]
        var page = smartbills.listSearches(Map.of("status", "REJECTED", "limit", "50"));
        for (var search : page.data()) System.out.println(search.searchId() + " " + search.errors());
        // [end listSearches]
    }

    static void updateReceipt(ReceiptSourceClient smartbills) throws Exception {
        // [start updateReceipt]
        // The whole receipt as it now stands, with a higher version than the last one you sent.
        smartbills.updateReceipt("MLX0Z8K4QH", "rcpt_8f41c2", new ReceiptWrite(2, buildReceipt(sale)));
        // [end updateReceipt]
    }

    static void withdrawReceipt(ReceiptSourceClient smartbills) throws Exception {
        // [start withdrawReceipt]
        smartbills.withdrawReceipt("MLX0Z8K4QH", "rcpt_8f41c2");
        // [end withdrawReceipt]
    }

    static void getJwks(ReceiptSourceClient smartbills) throws Exception {
        // [start getJwks]
        // SmartbillsTokenVerifier fetches and caches these keys for you.
        var jwks = smartbills.getJwks();
        System.out.println(jwks);
        // [end getJwks]
    }

    static Object sale;

    static Receipt buildReceipt(Object sale) {
        return null;
    }
}
