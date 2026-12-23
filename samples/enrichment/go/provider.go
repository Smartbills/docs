package main

import (
	"context"
	"fmt"
	"os"

	rp "github.com/Smartbills/receipt-provider-sdk-go"
)

func newClient() (*rp.Client, error) {
	// [start setup]
	pemBytes, err := os.ReadFile("keys/smartbills-private-key.pem")
	if err != nil {
		return nil, err
	}
	key, err := rp.LoadPrivateKey(pemBytes)
	if err != nil {
		return nil, err
	}
	smartbills := rp.NewClient(rp.ClientOptions{
		Environment: rp.Sandbox,
		Credentials: rp.Credentials{
			ClientID:   os.Getenv("SMARTBILLS_CLIENT_ID"),
			KeyID:      os.Getenv("SMARTBILLS_KEY_ID"),
			PrivateKey: key,
		},
	})
	// [end setup]
	return smartbills, nil
}

func getEndpoint(ctx context.Context, smartbills *rp.Client) error {
	// [start getEndpoint]
	endpoint, err := smartbills.Endpoint.Get(ctx)
	if err != nil {
		return err
	}
	fmt.Println(endpoint.BaseURL, endpoint.Status)
	// [end getEndpoint]
	return nil
}

func putEndpoint(ctx context.Context, smartbills *rp.Client) error {
	// [start putEndpoint]
	// Replaces the whole endpoint: a field you leave out goes back to its default.
	_, err := smartbills.Endpoint.Update(ctx, rp.EndpointWrite{
		BaseURL:              "https://pos.example.com/smartbills",
		Version:              rp.APIVersion,
		MaxRequestsPerSecond: 50,
	}, nil)
	if err != nil {
		return err
	}
	// [end putEndpoint]
	return nil
}

func runTestSearch(ctx context.Context, smartbills *rp.Client) error {
	// [start runTestSearch]
	result, err := smartbills.Endpoint.Test(ctx, "FOUND", "sbtest-conformance", nil)
	if err != nil {
		return err
	}
	fmt.Println(result)
	// [end runTestSearch]
	return nil
}

func getCertification(ctx context.Context, smartbills *rp.Client) error {
	// [start getCertification]
	certification, err := smartbills.Endpoint.GetCertification(ctx)
	if err != nil {
		return err
	}
	fmt.Println(certification.Certified)
	// [end getCertification]
	return nil
}

func listMerchants(ctx context.Context, smartbills *rp.Client) error {
	// [start listMerchants]
	page, err := smartbills.Merchants.List(ctx, rp.MerchantQuery{Status: "ACTIVE", Limit: 50})
	if err != nil {
		return err
	}
	for _, merchant := range page.Data {
		fmt.Println(merchant.ID)
	}
	// Next page: set Cursor to *page.NextCursor. For every page, use Merchants.Each.
	// [end listMerchants]
	return nil
}

func getMerchant(ctx context.Context, smartbills *rp.Client) error {
	// [start getMerchant]
	merchant, err := smartbills.Merchants.GetByID(ctx, "MLX0Z8K4QH")
	if err != nil {
		return err
	}
	fmt.Println(merchant.Status, merchant.Acceptors)
	// [end getMerchant]
	return nil
}

func putMerchant(ctx context.Context, smartbills *rp.Client) error {
	// [start putMerchant]
	_, err := smartbills.Merchants.Upsert(ctx, "MLX0Z8K4QH", rp.MerchantWrite{
		Status:      "ACTIVE",
		CountryCode: "CA",
		Acceptors: []rp.Acceptor{{
			ID:           "000441234567",
			TerminalIDs:  []string{"T0012"},
			Descriptors:  []string{"SQ *EXAMPLE BISTRO MTL"},
			Location:     &rp.NetworkLocation{City: "Montreal", Region: "QC", PostalCode: "H2X", CountryCode: "CA"},
			CategoryCode: "5812",
		}},
	}, nil)
	if err != nil {
		return err
	}
	// [end putMerchant]
	return nil
}

func deleteMerchant(ctx context.Context, smartbills *rp.Client) error {
	// [start deleteMerchant]
	err := smartbills.Merchants.Delete(ctx, "MLX0Z8K4QH", nil)
	if err != nil {
		return err
	}
	// [end deleteMerchant]
	return nil
}

func batchMerchants(ctx context.Context, smartbills *rp.Client) error {
	// [start batchMerchants]
	batch, err := smartbills.Merchants.BatchUpdate(ctx, []rp.MerchantOperation{
		{
			Operation: "UPSERT",
			ID:        "MLX0Z8K4QH",
			Merchant:  &rp.MerchantWrite{Status: "ACTIVE", CountryCode: "CA", Acceptors: []rp.Acceptor{{ID: "000441234567"}}},
		},
		{Operation: "DELETE", ID: "MLX0OLD001"},
	}, nil)
	if err != nil {
		return err
	}
	fmt.Println(batch)
	// [end batchMerchants]
	return nil
}

func listMerchantImports(ctx context.Context, smartbills *rp.Client) error {
	// [start listMerchantImports]
	page, err := smartbills.MerchantImports.List(ctx, 50, "")
	if err != nil {
		return err
	}
	for _, merchantImport := range page.Data {
		fmt.Println(merchantImport.ID, merchantImport.Status)
	}
	// [end listMerchantImports]
	return nil
}

func createMerchantImport(ctx context.Context, smartbills *rp.Client) error {
	// [start createMerchantImport]
	file, err := os.ReadFile("merchants.ndjson")
	if err != nil {
		return err
	}

	// Creates the import, uploads the file and waits until it ends:
	merchantImport, err := smartbills.MerchantImports.Run(ctx, file, "UPSERT", 0)
	if err != nil {
		return err
	}
	fmt.Println(merchantImport.Status)

	// Or only create it, and upload the file yourself:
	created, err := smartbills.MerchantImports.Create(ctx, "UPSERT", "NONE", nil)
	if err != nil {
		return err
	}
	fmt.Println(created.ID)
	// [end createMerchantImport]
	return nil
}

func getMerchantImport(ctx context.Context, smartbills *rp.Client) error {
	// [start getMerchantImport]
	merchantImport, err := smartbills.MerchantImports.GetByID(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1")
	if err != nil {
		return err
	}
	fmt.Println(merchantImport.Status)
	// [end getMerchantImport]
	return nil
}

func uploadMerchantImportFile(ctx context.Context, smartbills *rp.Client) error {
	// [start uploadMerchantImportFile]
	file, err := os.ReadFile("merchants.ndjson")
	if err != nil {
		return err
	}
	created, err := smartbills.MerchantImports.Create(ctx, "UPSERT", "NONE", nil)
	if err != nil {
		return err
	}
	_, err = smartbills.MerchantImports.UploadFile(ctx, created, file, "NONE")
	if err != nil {
		return err
	}
	// [end uploadMerchantImportFile]
	return nil
}

func confirmMerchantImport(ctx context.Context, smartbills *rp.Client) error {
	// [start confirmMerchantImport]
	// The number must equal the import's pendingDeletions.
	_, err := smartbills.MerchantImports.Confirm(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240, nil)
	if err != nil {
		return err
	}
	// [end confirmMerchantImport]
	return nil
}

func cancelMerchantImport(ctx context.Context, smartbills *rp.Client) error {
	// [start cancelMerchantImport]
	_, err := smartbills.MerchantImports.Cancel(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1", nil)
	if err != nil {
		return err
	}
	// [end cancelMerchantImport]
	return nil
}

func listSearches(ctx context.Context, smartbills *rp.Client) error {
	// [start listSearches]
	page, err := smartbills.Searches.List(ctx, rp.SearchQuery{Status: "REJECTED", Limit: 50})
	if err != nil {
		return err
	}
	for _, search := range page.Data {
		fmt.Println(search.SearchID, search.Errors)
	}
	// [end listSearches]
	return nil
}

func updateReceipt(ctx context.Context, smartbills *rp.Client) error {
	// [start updateReceipt]
	// The whole receipt as it now stands, with a higher version than the last one you sent.
	err := smartbills.Receipts.Update(ctx, "MLX0Z8K4QH", "rcpt_8f41c2", rp.ReceiptWrite{ReceiptVersion: 2, Receipt: buildReceipt(sale)})
	if err != nil {
		return err
	}
	// [end updateReceipt]
	return nil
}

func withdrawReceipt(ctx context.Context, smartbills *rp.Client) error {
	// [start withdrawReceipt]
	err := smartbills.Receipts.Withdraw(ctx, "MLX0Z8K4QH", "rcpt_8f41c2")
	if err != nil {
		return err
	}
	// [end withdrawReceipt]
	return nil
}

func guideOptOut(ctx context.Context, smartbills *rp.Client) error {
	// [start guideOptOut]
	_, err := smartbills.Merchants.Upsert(ctx, "MLX0Z8K4QH", rp.MerchantWrite{
		Status:      "OPTED_OUT",
		CountryCode: "CA",
		Acceptors: []rp.Acceptor{{
			ID:           "000441234567",
			TerminalIDs:  []string{"T0012"},
			Descriptors:  []string{"SQ *EXAMPLE BISTRO MTL"},
			CategoryCode: "5812",
		}},
	}, nil)
	if err != nil {
		return err
	}
	// [end guideOptOut]
	return nil
}

func guideTestTransaction(ctx context.Context, smartbills *rp.Client) error {
	// [start guideTestTransaction]
	result, err := smartbills.Endpoint.TestTransaction(ctx, "MLX0Z8K4QH", rp.Transaction{
		Type:           "CARD",
		Amounts:        rp.TransactionAmounts{Total: rp.Money{Amount: "27.61", Currency: "CAD"}},
		TransactedAt:   "2026-11-14T19:42:00-05:00",
		Authorizations: []rp.TransactionAuthorization{{Type: "INITIAL", Code: "A1B2C3", Amount: rp.Money{Amount: "23.00", Currency: "CAD"}}},
		Merchant:       rp.TransactionMerchant{Acceptor: &rp.TransactionAcceptor{Descriptor: "SQ *EXAMPLE BISTRO MTL", CategoryCode: "5812"}},
		Card:           &rp.TransactionCard{Brand: "VISA", Last4: "4242"},
	}, "", nil)
	if err != nil {
		return err
	}
	fmt.Println(result)
	// [end guideTestTransaction]
	return nil
}

func guideWithdrawTest(ctx context.Context, smartbills *rp.Client) error {
	// [start guideWithdrawTest]
	err := smartbills.Receipts.Withdraw(ctx, "sbtest-conformance", "rcpt_test_001")
	if err != nil {
		return err
	}
	// [end guideWithdrawTest]
	return nil
}

func getJwks(ctx context.Context, smartbills *rp.Client) error {
	// [start getJwks]
	// The SDK's Verifier fetches and caches these keys for you.
	jwks, err := smartbills.SigningKeys.Get(ctx)
	if err != nil {
		return err
	}
	fmt.Println(jwks.Keys)
	// [end getJwks]
	return nil
}

var sale any

func buildReceipt(sale any) *rp.Receipt { return nil }

func main() {}
