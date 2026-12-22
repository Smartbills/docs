package main

import (
	"context"
	"fmt"
	"os"

	rs "github.com/Smartbills/receipt-source-sdk-go"
)

func newClient() (*rs.Client, error) {
	// [start setup]
	pemBytes, err := os.ReadFile("keys/smartbills-private-key.pem")
	if err != nil {
		return nil, err
	}
	key, err := rs.LoadPrivateKey(pemBytes)
	if err != nil {
		return nil, err
	}
	smartbills := rs.NewClient(rs.ClientOptions{
		Environment: rs.Sandbox,
		Credentials: rs.Credentials{
			ClientID:   os.Getenv("SMARTBILLS_CLIENT_ID"),
			KeyID:      os.Getenv("SMARTBILLS_KEY_ID"),
			PrivateKey: key,
		},
	})
	// [end setup]
	return smartbills, nil
}

func getEndpoint(ctx context.Context, smartbills *rs.Client) error {
	// [start getEndpoint]
	endpoint, err := smartbills.GetEndpoint(ctx)
	if err != nil {
		return err
	}
	fmt.Println(endpoint.BaseURL, endpoint.Status)
	// [end getEndpoint]
	return nil
}

func putEndpoint(ctx context.Context, smartbills *rs.Client) error {
	// [start putEndpoint]
	_, err := smartbills.PutEndpoint(ctx, rs.EndpointWrite{
		BaseURL:              "https://pos.example.com/smartbills",
		Version:              rs.APIVersion,
		MaxRequestsPerSecond: 50,
	}, nil)
	if err != nil {
		return err
	}
	// [end putEndpoint]
	return nil
}

func runTestSearch(ctx context.Context, smartbills *rs.Client) error {
	// [start runTestSearch]
	result, err := smartbills.RunTestSearch(ctx, "FOUND", "sbtest-conformance", nil)
	if err != nil {
		return err
	}
	fmt.Println(result)
	// [end runTestSearch]
	return nil
}

func getCertification(ctx context.Context, smartbills *rs.Client) error {
	// [start getCertification]
	certification, err := smartbills.GetCertification(ctx)
	if err != nil {
		return err
	}
	fmt.Println(certification.Certified)
	// [end getCertification]
	return nil
}

func listMerchants(ctx context.Context, smartbills *rs.Client) error {
	// [start listMerchants]
	err := smartbills.EachMerchant(ctx, rs.MerchantQuery{Status: "ACTIVE"}, func(merchant rs.Merchant) error {
		fmt.Println(merchant.ID)
		return nil
	})
	if err != nil {
		return err
	}
	// [end listMerchants]
	return nil
}

func getMerchant(ctx context.Context, smartbills *rs.Client) error {
	// [start getMerchant]
	merchant, err := smartbills.GetMerchant(ctx, "MLX0Z8K4QH")
	if err != nil {
		return err
	}
	fmt.Println(merchant.Status, merchant.Acceptors)
	// [end getMerchant]
	return nil
}

func putMerchant(ctx context.Context, smartbills *rs.Client) error {
	// [start putMerchant]
	_, err := smartbills.PutMerchant(ctx, "MLX0Z8K4QH", rs.MerchantWrite{
		Status:      "ACTIVE",
		CountryCode: "CA",
		Acceptors: []rs.Acceptor{{
			ID:           "000441234567",
			TerminalIDs:  []string{"T0012"},
			Descriptors:  []string{"SQ *EXAMPLE BISTRO MTL"},
			CategoryCode: "5812",
		}},
	}, nil)
	if err != nil {
		return err
	}
	// [end putMerchant]
	return nil
}

func deleteMerchant(ctx context.Context, smartbills *rs.Client) error {
	// [start deleteMerchant]
	err := smartbills.DeleteMerchant(ctx, "MLX0Z8K4QH", nil)
	if err != nil {
		return err
	}
	// [end deleteMerchant]
	return nil
}

func batchMerchants(ctx context.Context, smartbills *rs.Client) error {
	// [start batchMerchants]
	batch, err := smartbills.BatchMerchants(ctx, []rs.MerchantOperation{
		{
			Operation: "UPSERT",
			ID:        "MLX0Z8K4QH",
			Merchant:  &rs.MerchantWrite{Status: "ACTIVE", CountryCode: "CA", Acceptors: []rs.Acceptor{{ID: "000441234567"}}},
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

func listMerchantImports(ctx context.Context, smartbills *rs.Client) error {
	// [start listMerchantImports]
	page, err := smartbills.ListImports(ctx, 50, "")
	if err != nil {
		return err
	}
	for _, merchantImport := range page.Data {
		fmt.Println(merchantImport.ID, merchantImport.Status)
	}
	// [end listMerchantImports]
	return nil
}

func createMerchantImport(ctx context.Context, smartbills *rs.Client) error {
	// [start createMerchantImport]
	file, err := os.ReadFile("merchants.ndjson")
	if err != nil {
		return err
	}

	// Creates the import, uploads the file and waits until it ends:
	merchantImport, err := smartbills.ImportMerchants(ctx, file, "UPSERT", 0)
	if err != nil {
		return err
	}
	fmt.Println(merchantImport.Status)

	// Or only create it, and upload the file yourself:
	created, err := smartbills.CreateImport(ctx, "UPSERT", "NONE", nil)
	if err != nil {
		return err
	}
	fmt.Println(created.ID)
	// [end createMerchantImport]
	return nil
}

func getMerchantImport(ctx context.Context, smartbills *rs.Client) error {
	// [start getMerchantImport]
	merchantImport, err := smartbills.GetImport(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1")
	if err != nil {
		return err
	}
	fmt.Println(merchantImport.Status)
	// [end getMerchantImport]
	return nil
}

func uploadMerchantImportFile(ctx context.Context, smartbills *rs.Client) error {
	// [start uploadMerchantImportFile]
	file, err := os.ReadFile("merchants.ndjson")
	if err != nil {
		return err
	}
	created, err := smartbills.CreateImport(ctx, "UPSERT", "NONE", nil)
	if err != nil {
		return err
	}
	_, err = smartbills.UploadImportFile(ctx, created, file, "NONE")
	if err != nil {
		return err
	}
	// [end uploadMerchantImportFile]
	return nil
}

func confirmMerchantImport(ctx context.Context, smartbills *rs.Client) error {
	// [start confirmMerchantImport]
	// The number must equal the import's pendingDeletions.
	_, err := smartbills.ConfirmImport(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1", 1240, nil)
	if err != nil {
		return err
	}
	// [end confirmMerchantImport]
	return nil
}

func cancelMerchantImport(ctx context.Context, smartbills *rs.Client) error {
	// [start cancelMerchantImport]
	_, err := smartbills.CancelImport(ctx, "imp_01JF40A2B3C4D5E6F7G8H9J0K1", nil)
	if err != nil {
		return err
	}
	// [end cancelMerchantImport]
	return nil
}

func listSearches(ctx context.Context, smartbills *rs.Client) error {
	// [start listSearches]
	page, err := smartbills.ListSearches(ctx, rs.SearchQuery{Status: "REJECTED", Limit: 50})
	if err != nil {
		return err
	}
	for _, search := range page.Data {
		fmt.Println(search.SearchID, search.Errors)
	}
	// [end listSearches]
	return nil
}

func updateReceipt(ctx context.Context, smartbills *rs.Client) error {
	// [start updateReceipt]
	// The whole receipt as it now stands, with a higher version than the last one you sent.
	err := smartbills.UpdateReceipt(ctx, "MLX0Z8K4QH", "rcpt_8f41c2", rs.ReceiptWrite{ReceiptVersion: 2, Receipt: buildReceipt(sale)})
	if err != nil {
		return err
	}
	// [end updateReceipt]
	return nil
}

func withdrawReceipt(ctx context.Context, smartbills *rs.Client) error {
	// [start withdrawReceipt]
	err := smartbills.WithdrawReceipt(ctx, "MLX0Z8K4QH", "rcpt_8f41c2")
	if err != nil {
		return err
	}
	// [end withdrawReceipt]
	return nil
}

func getJwks(ctx context.Context, smartbills *rs.Client) error {
	// [start getJwks]
	// The SDK's Verifier fetches and caches these keys for you.
	jwks, err := smartbills.GetJWKS(ctx)
	if err != nil {
		return err
	}
	fmt.Println(jwks.Keys)
	// [end getJwks]
	return nil
}

var sale any

func buildReceipt(sale any) *rs.Receipt { return nil }

func main() {}
