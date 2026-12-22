package main

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"time"

	rs "github.com/Smartbills/receipt-source-sdk-go"
)

type sale struct {
	version   int
	withdrawn bool
}

type match struct {
	sale         *sale
	rule         string
	paymentIndex int
}

func findMatches(ctx context.Context, transaction rs.Transaction) []match { return nil }

func saveWatch(ctx context.Context, s *sale, until string) {}

func getSale(ctx context.Context, merchantID, receiptID string) *sale { return nil }

func buildReceipt(s *sale) *rs.Receipt { return nil }

// [start hostedReceiptSearch]
var verifier = rs.NewVerifier(rs.VerifierOptions{
	BaseURL:     "https://pos.example.com/smartbills", // the baseUrl you registered, exactly
	Environment: rs.Sandbox,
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
	call := verifier.Verify(r.Context(), rs.IncomingCall{Authorization: r.Header.Get("Authorization"), Method: "POST", PathAndQuery: "/receipts/search", Body: raw})
	if !call.OK {
		writeJSON(w, http.StatusUnauthorized, rs.UnauthorizedProblem())
		return
	}

	var request rs.SearchRequest
	if err := json.Unmarshal(raw, &request); err != nil {
		writeJSON(w, http.StatusBadRequest, rs.NewProblem(400, "BAD_REQUEST", "Bad request", ""))
		return
	}
	matches := findMatches(r.Context(), request.Transaction) // your sales, by the matching rules

	switch len(matches) {
	case 0:
		writeJSON(w, http.StatusOK, rs.AnswerNotFound(&request, rs.ReasonNoMatchingSale))
	case 1:
		m := matches[0]
		saveWatch(r.Context(), m.sale, request.Watch.Until) // report its changes until then
		writeJSON(w, http.StatusOK, rs.AnswerFound(&request, buildReceipt(m.sale), m.rule, m.paymentIndex, m.sale.version))
	default:
		writeJSON(w, http.StatusOK, rs.AnswerMultipleFound(&request, len(matches))) // never pick one
	}
}

// http.HandleFunc("POST /receipts/search", search)
// [end hostedReceiptSearch]

// [start hostedGetReceipt]
func getReceipt(w http.ResponseWriter, r *http.Request) {
	path := r.URL.RequestURI() // relative to your baseUrl, query string included
	call := verifier.Verify(r.Context(), rs.IncomingCall{Authorization: r.Header.Get("Authorization"), Method: "GET", PathAndQuery: path})
	if !call.OK {
		writeJSON(w, http.StatusUnauthorized, rs.UnauthorizedProblem())
		return
	}

	sale := getSale(r.Context(), r.URL.Query().Get("merchantId"), r.PathValue("receiptId"))
	switch {
	case sale == nil:
		writeJSON(w, http.StatusNotFound, rs.NewProblem(404, "NOT_FOUND", "Not found", ""))
	case sale.withdrawn:
		writeJSON(w, http.StatusGone, rs.NewProblem(410, "RECEIPT_GONE", "Receipt gone", ""))
	default:
		writeJSON(w, http.StatusOK, rs.ReceiptWrite{ReceiptVersion: sale.version, Receipt: buildReceipt(sale)})
	}
}

// http.HandleFunc("GET /receipts/{receiptId}", getReceipt)
// [end hostedGetReceipt]

// [start hostedHealth]
func health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, rs.HealthNow("UP", time.Now())) // or DEGRADED; answer 503 with DOWN
}

// http.HandleFunc("GET /health", health)
// [end hostedHealth]

func main() {
	http.HandleFunc("POST /receipts/search", search)
	http.HandleFunc("GET /receipts/{receiptId}", getReceipt)
	http.HandleFunc("GET /health", health)
	log.Fatal(http.ListenAndServe(":8080", nil))
}
