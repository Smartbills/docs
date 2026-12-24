package main

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"time"

	rp "github.com/Smartbills/receipt-provider-sdk-go"
)

type sale struct {
	paymentID string
	withdrawn bool
}

type match struct {
	sale      *sale
	rule      string
	paymentID string
}

func findSales(ctx context.Context, merchantID, retrievalReferenceNumber string) []*sale { return nil }

// [start guideFindSale]
func findMatches(ctx context.Context, transaction rp.Transaction) []match {
	if transaction.References == nil || transaction.References.RetrievalReferenceNumber == "" {
		return nil
	}

	var matches []match
	for _, s := range findSales(ctx, transaction.Merchant.ID, transaction.References.RetrievalReferenceNumber) {
		matches = append(matches, match{sale: s, rule: "RETRIEVAL_REFERENCE_NUMBER", paymentID: s.paymentID})
	}
	return matches
}

// [end guideFindSale]

func markShared(ctx context.Context, s *sale) {}

func getSale(ctx context.Context, merchantID, receiptID string) *sale { return nil }

func buildReceipt(s *sale) *rp.Receipt { return nil }

func forPurpose(r *rp.Receipt, purpose string) *rp.Receipt { return r }

// [start hostedReceiptSearch]
var verifier = rp.NewVerifier(rp.VerifierOptions{
	BaseURL:     "https://pos.example.com/smartbills",
	Environment: rp.Sandbox,
})

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	if status >= 400 {
		w.Header().Set("Content-Type", "application/problem+json")
	}
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}

func search(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body) // the raw bytes, before any JSON parsing
	call := verifier.Verify(r.Context(), rp.IncomingCall{Authorization: r.Header.Get("Authorization"), Method: "POST", PathAndQuery: "/receipts/search", Body: raw})
	if !call.OK {
		writeJSON(w, http.StatusUnauthorized, rp.UnauthorizedProblem())
		return
	}

	var request rp.SearchRequest
	if err := json.Unmarshal(raw, &request); err != nil {
		writeJSON(w, http.StatusBadRequest, rp.NewProblem(400, "BAD_REQUEST", "Bad request", ""))
		return
	}
	matches := findMatches(r.Context(), request.Transaction)

	switch len(matches) {
	case 0:
		writeJSON(w, http.StatusOK, rp.AnswerNotFound(&request, rp.ReasonNoMatchingSale))
	case 1:
		m := matches[0]
		markShared(r.Context(), m.sale)
		receipt := forPurpose(buildReceipt(m.sale), string(request.Purpose)) // a ride's exact addresses go to EXPENSE only
		writeJSON(w, http.StatusOK, rp.AnswerFound(&request, receipt, m.rule, m.paymentID))
	default:
		writeJSON(w, http.StatusOK, rp.AnswerMultipleFound(&request, len(matches)))
	}
}

// http.HandleFunc("POST /receipts/search", search)
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
func getReceipt(w http.ResponseWriter, r *http.Request) {
	path := r.URL.RequestURI()
	call := verifier.Verify(r.Context(), rp.IncomingCall{Authorization: r.Header.Get("Authorization"), Method: "GET", PathAndQuery: path})
	if !call.OK {
		writeJSON(w, http.StatusUnauthorized, rp.UnauthorizedProblem())
		return
	}

	sale := getSale(r.Context(), r.URL.Query().Get("merchantId"), r.PathValue("receiptId"))
	switch {
	case sale == nil:
		writeJSON(w, http.StatusNotFound, rp.NewProblem(404, "NOT_FOUND", "Not found", ""))
	case sale.withdrawn:
		writeJSON(w, http.StatusGone, rp.NewProblem(410, "RECEIPT_GONE", "Receipt gone", ""))
	default:
		writeJSON(w, http.StatusOK, rp.ReceiptFetchResponse{Receipt: buildReceipt(sale)})
	}
}

// http.HandleFunc("GET /receipts/{receiptId}", getReceipt)
// [end hostedGetReceipt]

// [start hostedHealth]
func health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, rp.HealthNow("UP", time.Now()))
}

// http.HandleFunc("GET /health", health)
// [end hostedHealth]

func main() {
	http.HandleFunc("POST /receipts/search", search)
	http.HandleFunc("GET /receipts/{receiptId}", getReceipt)
	http.HandleFunc("GET /health", health)
	log.Fatal(http.ListenAndServe(":8080", nil))
}
