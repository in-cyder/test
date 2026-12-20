package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"sync"
	"time"
	//"time"
)

var (
	mu     sync.Mutex
	lastID int64
)

type Order struct {
	Item     string `json:"item"`
	Quantity int    `json:"quantity"`
}

type Payload struct {
	OrderId  int64  `json:"order_id"`
	Item     string `json:"item"`
	Quantity int    `json:"quantity"`
}

var httpClient = &http.Client{Timeout: 5 * time.Second}

func saveNewOrder(in Order) (Payload, error) {
	mu.Lock()
	defer mu.Unlock()

	p := Payload{
		OrderId:  lastID + 1,
		Item:     in.Item,
		Quantity: in.Quantity,
	}
	if err := appendToFile(p); err != nil {
		return Payload{}, err
	}
	lastID = p.OrderId
	return p, nil
}

func notify(p Payload) error {
	data, err := json.Marshal(p)
	if err != nil {
		return err
	}

	url := getenv("NOTIFICATION_URL", "http://localhost:8081") + "/order-created"
	resp, err := httpClient.Post(url, "application/json", bytes.NewReader(data))
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		return fmt.Errorf("notification service returned %s", resp.Status)
	}
	return nil
}

func createOrder(w http.ResponseWriter, r *http.Request) {
	var in Order
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	if in.Item == "" {
		writeError(w, http.StatusBadRequest, "Item is required")
		return
	}

	payload, err := saveNewOrder(in)
	if err != nil {
		log.Printf("save order: %v", err)
		writeError(w, http.StatusInternalServerError, "could not save order")
		return
	}

	if err := notify(payload); err != nil {
		log.Printf("notify order %d: %v", payload.OrderId, err)
		writeError(w, http.StatusBadGateway, "order saved but notification failed")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]int64{"order_id": payload.OrderId})
}

func searchOrder(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid order id")
		return
	}

	p, found, err := findOrder(id)
	if err != nil {
		log.Printf("search order %d: %v", id, err)
		writeError(w, http.StatusInternalServerError, "could not find order")
		return
	}
	if !found {
		writeError(w, http.StatusNotFound, "order not found")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func getHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "healthy")
}

func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		//start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s", r.Method, r.URL.Path)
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
	if err := initStore(); err != nil {
		log.Fatalf("init store: %v", err)
	}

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
