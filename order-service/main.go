package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"sync/atomic"
	//"time"
)

var nextId atomic.Int64

type Order struct {
	Item     string `json:"item"`
	Quantity int    `json:"quantity"`
}

type Payload struct {
	OrderId  int64  `json:"order_id"`
	Item     string `json:"item"`
	Quantity int    `json:"quantity"`
}

func createOrder(w http.ResponseWriter, r *http.Request) {
	decoder := json.NewDecoder(r.Body)
	var in Order
	if err := decoder.Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if in.Item == "" {
		writeError(w, http.StatusBadRequest, "Item is required")
		return
	}

	fmt.Printf("Item: %s\nQuantity: %d\n", in.Item, in.Quantity)

	id := nextId.Add(1)
	payload := Payload{
		OrderId:  id,
		Item:     in.Item,
		Quantity: in.Quantity,
	}
	data, err := json.Marshal(payload)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	resp, err := http.Post(os.Getenv("NOTIFICATION_URL")+"/order-created", "application/json", bytes.NewBuffer(data))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer resp.Body.Close()
	fmt.Println("Webhook sent")
	// fmt.Println("Response: ", resp)

	writeJSON(w, http.StatusCreated, map[string]int64{"order_id": id})
}

func searchOrder(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	fmt.Println(id)
}

func getHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "healthy")
}

func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		//start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s %s", r.Method, r.URL.Path)
	})
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:5173")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", getHealth)
	mux.Handle("POST /orders", logging(http.HandlerFunc(createOrder)))
	mux.HandleFunc("GET /orders/{id}", searchOrder)

	log.Fatal(http.ListenAndServe(":8080", cors(mux)))
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
