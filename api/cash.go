package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
)

// baseline = cash entered + all expenses at that moment,
// so cash left = baseline - all expenses now.
func registerCash(mux *http.ServeMux, db *sql.DB) {
	_, err := db.Exec(`CREATE TABLE IF NOT EXISTS cash (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		baseline INTEGER NOT NULL)`)
	if err != nil {
		log.Fatal(err)
	}

	mux.HandleFunc("GET /api/cash", func(w http.ResponseWriter, r *http.Request) {
		var left int64
		err := db.QueryRow(`SELECT baseline -
			(SELECT COALESCE(SUM(amount), 0) FROM expenses) FROM cash WHERE id = 1`).Scan(&left)
		if errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, http.StatusOK, map[string]any{"left": nil})
			return
		}
		if err != nil {
			fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"left": left})
	})

	mux.HandleFunc("PUT /api/cash", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Amount *int64 `json:"amount"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil ||
			body.Amount == nil || *body.Amount < 0 {
			http.Error(w, "invalid amount", http.StatusBadRequest)
			return
		}
		_, err := db.Exec(`INSERT INTO cash (id, baseline)
			SELECT 1, ? + COALESCE(SUM(amount), 0) FROM expenses WHERE true
			ON CONFLICT (id) DO UPDATE SET baseline = excluded.baseline`, *body.Amount)
		if err != nil {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}