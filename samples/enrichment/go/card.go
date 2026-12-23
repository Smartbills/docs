package main

import (
	"context"
	"fmt"
	"os"

	te "github.com/Smartbills/transaction-enrichment-sdk-go"
)

func newClient() (*te.Client, error) {
	// [start setup]
	pemBytes, err := os.ReadFile("keys/smartbills-private-key.pem")
	if err != nil {
		return nil, err
	}
	key, err := te.LoadPrivateKey(pemBytes)
	if err != nil {
		return nil, err
	}
	smartbills := te.NewClient(te.ClientOptions{
		Environment: te.Sandbox,
		Credentials: te.Credentials{
			ClientID:   os.Getenv("SMARTBILLS_CLIENT_ID"),
			KeyID:      os.Getenv("SMARTBILLS_KEY_ID"),
			PrivateKey: key,
		},
	})
	// [end setup]
	return smartbills, nil
}

func createAccessToken(ctx context.Context, smartbills *te.Client) error {
	// [start createAccessToken]
	// The SDK gets tokens for you and reuses them.
	// To get one yourself:
	token, err := smartbills.OAuth.GetToken(ctx)
	if err != nil {
		return err
	}
	// [end createAccessToken]
	fmt.Println(len(token))
	return nil
}

func findReceipt(ctx context.Context, smartbills *te.Client) error {
	// [start findReceipt]
	transaction, err := smartbills.Transactions.FindReceipt(ctx, te.TransactionRequest{
		ClientReference: "card-8f2a41c0",
		Purpose:         te.PurposeExpense,
		Transaction: te.Transaction{
			Type:         "CARD",
			Amounts:      te.TransactionAmounts{Total: te.Money{Amount: "27.61", Currency: "CAD"}},
			TransactedAt: "2026-11-14T19:42:00-05:00",
			Merchant:     te.TransactionMerchant{Acceptor: &te.TransactionAcceptor{ID: "000441234567", Descriptor: "SQ *EXAMPLE BISTRO MTL"}},
			Card:         &te.TransactionCard{Brand: "VISA", First6: "424242", Last4: "4242"},
		},
	}, &te.RequestOptions{IdempotencyKey: "card-8f2a41c0"})
	if err != nil {
		return err
	}

	if transaction.Status == "FOUND" {
		store(transaction.ID, transaction.Receipt)
	}
	// PENDING: the result arrives by webhook, receipt.found or receipt.not_found.
	// [end findReceipt]
	return nil
}

func guideTestFound(ctx context.Context, smartbills *te.Client) error {
	// [start guideTestFound]
	transaction, err := smartbills.Transactions.FindReceipt(ctx, te.TransactionRequest{
		ClientReference: "test-found-0001",
		Purpose:         te.PurposeExpense,
		Transaction: te.Transaction{
			Type:         "CARD",
			Amounts:      te.TransactionAmounts{Total: te.Money{Amount: "27.61", Currency: "CAD"}},
			TransactedAt: "2026-11-14T19:42:00-05:00",
			Merchant:     te.TransactionMerchant{Acceptor: &te.TransactionAcceptor{Descriptor: "SBTEST *FOUND"}},
			Card:         &te.TransactionCard{Last4: "4242"},
		},
	}, nil)
	if err != nil {
		return err
	}
	fmt.Println(transaction.Status)
	// [end guideTestFound]
	return nil
}

func findReceipts(ctx context.Context, smartbills *te.Client) error {
	// [start findReceipts]
	batch, err := smartbills.Transactions.FindReceipts(ctx, []te.TransactionRequest{
		{
			ClientReference: "card-8f2a41c0",
			Purpose:         te.PurposeExpense,
			Transaction: te.Transaction{
				Type:         "CARD",
				Amounts:      te.TransactionAmounts{Total: te.Money{Amount: "27.61", Currency: "CAD"}},
				TransactedAt: "2026-11-14T19:42:00-05:00",
				Merchant:     te.TransactionMerchant{Acceptor: &te.TransactionAcceptor{Descriptor: "SQ *EXAMPLE BISTRO MTL"}},
				Card:         &te.TransactionCard{Brand: "VISA", Last4: "4242"},
			},
		},
		// up to 100 transactions
	}, nil)
	if err != nil {
		return err
	}
	fmt.Println(batch)
	// [end findReceipts]
	return nil
}

func listTransactions(ctx context.Context, smartbills *te.Client) error {
	// [start listTransactions]
	page, err := smartbills.Transactions.List(ctx, te.TransactionQuery{Status: "FOUND", Limit: 50})
	if err != nil {
		return err
	}
	for _, transaction := range page.Data {
		fmt.Println(transaction.ID, transaction.ClientReference)
	}
	// Next page: set Cursor to *page.NextCursor. For every page, use Transactions.Each.
	// [end listTransactions]
	return nil
}

func getTransaction(ctx context.Context, smartbills *te.Client) error {
	// [start getTransaction]
	transaction, err := smartbills.Transactions.GetByID(ctx, "txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
	if err != nil {
		return err
	}
	fmt.Println(transaction.Status, transaction.Cost, transaction.Receipt)
	// [end getTransaction]
	return nil
}

func updateTransaction(ctx context.Context, smartbills *te.Client) error {
	// [start updateTransaction]
	// The transaction settled, tip included: send it whole, as you know it now.
	transaction, err := smartbills.Transactions.Update(ctx, "txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", te.Transaction{
		Type:         "CARD",
		Amounts:      te.TransactionAmounts{Total: te.Money{Amount: "27.61", Currency: "CAD"}},
		TransactedAt: "2026-11-14T19:42:00-05:00",
		SettledDate:  "2026-11-16",
		Merchant:     te.TransactionMerchant{Acceptor: &te.TransactionAcceptor{ID: "000441234567", Descriptor: "SQ *EXAMPLE BISTRO MTL"}},
		Card:         &te.TransactionCard{Brand: "VISA", First6: "424242", Last4: "4242"},
	}, "") // "": the default deadline
	if err != nil {
		return err
	}
	fmt.Println(transaction.Status) // PENDING: the result arrives by webhook, receipt.found or receipt.not_found
	// [end updateTransaction]
	return nil
}

func getReceipt(ctx context.Context, smartbills *te.Client) error {
	// [start getReceipt]
	receipt, err := smartbills.Transactions.GetReceipt(ctx, "txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F")
	if err != nil {
		return err
	}
	fmt.Println(receipt.LineItems, receipt.Attachment)
	// [end getReceipt]
	return nil
}

func cancelTransaction(ctx context.Context, smartbills *te.Client) error {
	// [start cancelTransaction]
	// Stops the search, for example when the authorization was reversed.
	_, err := smartbills.Transactions.Cancel(ctx, "txn_01JF3ZK8Q2M7T5W9XA4BC6DE8F", nil)
	if err != nil {
		return err
	}
	// [end cancelTransaction]
	return nil
}

func listEvents(ctx context.Context, smartbills *te.Client) error {
	// [start listEvents]
	page, err := smartbills.Events.List(ctx, te.EventQuery{DeliveryStatus: "FAILED", Limit: 50})
	if err != nil {
		return err
	}
	for _, event := range page.Data {
		fmt.Println(event.ID, event.Type)
	}
	// [end listEvents]
	return nil
}

func redeliverEvent(ctx context.Context, smartbills *te.Client) error {
	// [start redeliverEvent]
	_, err := smartbills.Events.Redeliver(ctx, "evt_01JF3ZKA0B1C2D3E4F5G6H7J8K", nil)
	if err != nil {
		return err
	}
	// [end redeliverEvent]
	return nil
}

func store(transactionID string, receipt *te.Receipt) {}

func main() {}
