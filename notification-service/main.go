package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
)

type Response struct {
	Event string `json:"event"`
	Data  string `json:"data"`
}

func getHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "healthy")
}

func orderNotify(w http.ResponseWriter, r *http.Request) {
	decoder := json.NewDecoder(r.Body)
	var res Response
	if err := decoder.Decode(&res); err != nil {
		writeError(w, http.StatusInternalServerError, "invalid input")
	}

	if res.Event != "order-created" {
		writeError(w, http.StatusInternalServerError, "invalid payload")
	}
	fmt.Println("[notification] order-created")
	writeJSON(w, http.StatusOK, res)
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", getHealth)
	mux.HandleFunc("POST /order-created", orderNotify)

	log.Fatal(http.ListenAndServe(":8081", mux))
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
