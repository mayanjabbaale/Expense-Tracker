package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"time"

	_ "modernc.org/sqlite"
)

type Expense struct {
	ID       int64  `json:"id"`
	Amount   int64  `json:"amount"` // whole shillings
	Category string `json:"category"`
	Note     string `json:"note"`
	SpentOn  string `json:"spent_on"` // YYYY-MM-DD
}

func decode(w http.ResponseWriter, r *http.Request) (Expense, bool) {
	var e Expense
	err := json.NewDecoder(r.Body).Decode(&e)
	_, dateErr := time.Parse("2006-01-02", e.SpentOn)
	if err != nil || dateErr != nil || e.Amount <= 0 || e.Category == "" {
		http.Error(w, "invalid expense", http.StatusBadRequest)
		return e, false
	}
	return e, true
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, err error) {
	log.Println(err)
	http.Error(w, "server error", http.StatusInternalServerError)
}

// changed reports a 404 if the statement matched no row.
func changed(w http.ResponseWriter, res sql.Result, err error) bool {
	if err != nil {
		fail(w, err)
		return false
	}
	n, err := res.RowsAffected()
	if err != nil {
		fail(w, err)
		return false
	}
	if n == 0 {
		http.Error(w, "not found", http.StatusNotFound)
		return false
	}
	return true
}

func main() {
	db, err := sql.Open("sqlite", "expenses.db")
	if err != nil {
		log.Fatal(err)
	}
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS expenses (
		id INTEGER PRIMARY KEY,
		amount INTEGER NOT NULL CHECK (amount > 0),
		category TEXT NOT NULL,
		note TEXT NOT NULL DEFAULT '',
		spent_on TEXT NOT NULL)`)
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/expenses", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT id, amount, category, note, spent_on
			FROM expenses ORDER BY spent_on DESC, id DESC`)
		if err != nil {
			fail(w, err)
			return
		}
		defer rows.Close()
		list := []Expense{}
		for rows.Next() {
			var e Expense
			if err := rows.Scan(&e.ID, &e.Amount, &e.Category, &e.Note, &e.SpentOn); err != nil {
				fail(w, err)
				return
			}
			list = append(list, e)
		}
		if err := rows.Err(); err != nil {
			fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, list)
	})

	mux.HandleFunc("POST /api/expenses", func(w http.ResponseWriter, r *http.Request) {
		e, ok := decode(w, r)
		if !ok {
			return
		}
		res, err := db.Exec(`INSERT INTO expenses (amount, category, note, spent_on)
			VALUES (?, ?, ?, ?)`, e.Amount, e.Category, e.Note, e.SpentOn)
		if err != nil {
			fail(w, err)
			return
		}
		e.ID, _ = res.LastInsertId()
		writeJSON(w, http.StatusCreated, e)
	})

	mux.HandleFunc("PUT /api/expenses/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil {
			http.Error(w, "invalid id", http.StatusBadRequest)
			return
		}
		e, ok := decode(w, r)
		if !ok {
			return
		}
		res, err := db.Exec(`UPDATE expenses SET amount=?, category=?, note=?, spent_on=?
			WHERE id=?`, e.Amount, e.Category, e.Note, e.SpentOn, id)
		if changed(w, res, err) {
			e.ID = id
			writeJSON(w, http.StatusOK, e)
		}
	})

	mux.HandleFunc("DELETE /api/expenses/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil {
			http.Error(w, "invalid id", http.StatusBadRequest)
			return
		}
		res, err := db.Exec(`DELETE FROM expenses WHERE id=?`, id)
		if changed(w, res, err) {
			w.WriteHeader(http.StatusNoContent)
		}
	})

	log.Fatal(http.ListenAndServe("127.0.0.1:8080", mux))
}