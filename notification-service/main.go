package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"
)

type Request struct {
	OrderId  int64  `json:"order_id"`
	Item     string `json:"item"`
	Quantity int    `json:"quantity"`
}

type ToastEvent struct {
	Type    string `json:"type"`
	Message string `json:"message"`
	Title   string `json:"title"`
}

type Hub struct {
	mu      sync.RWMutex
	clients map[chan []byte]struct{}
}

var hub = &Hub{
	clients: make(map[chan []byte]struct{}),
}

func (hub *Hub) Subscribe() chan []byte {
	ch := make(chan []byte, 8)
	hub.mu.Lock()
	hub.clients[ch] = struct{}{}
	hub.mu.Unlock()
	return ch
}

func (hub *Hub) Unsubscribe(ch chan []byte) {
	hub.mu.Lock()
	delete(hub.clients, ch)
	close(ch)
	hub.mu.Unlock()
}

func (hub *Hub) Broadcast(ev ToastEvent) {
	data, err := json.Marshal(ev)
	if err != nil {
		return
	}

	hub.mu.RLock()
	defer hub.mu.RUnlock()

	for ch := range hub.clients {
		select {
		case ch <- data:
		default:
		}
	}
}

func getHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "healthy")
}

func orderNotify(w http.ResponseWriter, r *http.Request) {
	decoder := json.NewDecoder(r.Body)
	var res Request
	if err := decoder.Decode(&res); err != nil {
		writeError(w, http.StatusInternalServerError, "invalid input")
		return
	}

	fmt.Println("[notification] order-created: ", res.OrderId)

	hub.Broadcast(ToastEvent{
		Type:    "success",
		Title:   fmt.Sprintf("Order #%d created", res.OrderId),
		Message: fmt.Sprintf("%dx %s", res.Quantity, res.Item),
	})

	writeJSON(w, http.StatusOK, res)
}

func events(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}

	ch := hub.Subscribe()
	defer hub.Unsubscribe(ch)

	fmt.Fprint(w, ": connected\n\n")
	flusher.Flush()

	for {
		select {
		case <-r.Context().Done():
			return
		case msg := <-ch:
			fmt.Fprintf(w, "data: %s\n\n", msg)
			flusher.Flush()
		}
	}
}

func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s %s", r.Method, r.URL.Path, time.Since(start))
	})
}

func eventStreaming(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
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
	mux.HandleFunc("POST /order-created", orderNotify)
	mux.Handle("GET /events", eventStreaming(http.HandlerFunc(events)))

	log.Fatal(http.ListenAndServe(":8081", cors(logging(mux))))
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
