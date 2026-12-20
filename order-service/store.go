package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sync"
)

var (
	ordersFile = filepath.Join(getenv("DATA_DIR", "/data"), "orders.jsonl")
	fileMu     sync.Mutex
)

func initStore() error {
	if err := os.MkdirAll(filepath.Dir(ordersFile), 0o755); err != nil {
		return err
	}
	lastID = loadLastID()
	return nil
}

// appendToFile must be called with mu held
func appendToFile(p Payload) error {
	f, err := os.OpenFile(ordersFile, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()

	if err := json.NewEncoder(f).Encode(p); err != nil {
		return err
	}
	return f.Sync() // flush to disk before we report success
}

func findOrder(id int64) (Payload, bool, error) {
	f, err := os.Open(ordersFile)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Payload{}, false, nil
		}
		return Payload{}, false, err
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	for sc.Scan() {
		var p Payload
		if err := json.Unmarshal(sc.Bytes(), &p); err != nil {
			continue // partial line - still writing to it
		}
		if p.OrderId == id {
			return p, true, nil
		}
	}
	return Payload{}, false, nil
}

func loadLastID() int64 {
	f, err := os.Open(ordersFile)
	if err != nil {
		return 0
	}
	defer f.Close()

	var last int64
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		var p Payload
		if json.Unmarshal(sc.Bytes(), &p) == nil && p.OrderId > last {
			last = p.OrderId
		}
	}
	return last
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
