package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type Loan struct {
	ID        int64  `json:"id"`
	Direction string `json:"direction"` // "lent" or "borrowed"
	Person    string `json:"person"`
	Amount    int64  `json:"amount"`
	Paid      int64  `json:"paid"`
	DueOn     string `json:"due_on"`
}

func validDate(s string) bool {
	_, err := time.Parse("2006-01-02", s)
	return err == nil
}

func registerLoans(mux *http.ServeMux, db *sql.DB) {
	for _, q := range []string{
		`CREATE TABLE IF NOT EXISTS loans (
			id INTEGER PRIMARY KEY,
			direction TEXT NOT NULL CHECK (direction IN ('lent','borrowed')),
			person TEXT NOT NULL,
			amount INTEGER NOT NULL CHECK (amount > 0),
			loaned_on TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS loan_payments (
			id INTEGER PRIMARY KEY,
			loan_id INTEGER NOT NULL,
			amount INTEGER NOT NULL CHECK (amount > 0),
			paid_on TEXT NOT NULL)`,
	} {
		if _, err := db.Exec(q); err != nil {
			log.Fatal(err)
		}
	}

	// Adds the due date to an existing table. loaned_on stays, but is no longer shown.
	_, err := db.Exec(`ALTER TABLE loans ADD COLUMN due_on TEXT NOT NULL DEFAULT ''`)
	if err != nil && !strings.Contains(err.Error(), "duplicate column") {
		log.Fatal(err)
	}

	mux.HandleFunc("PUT /api/loans/{id}/due", func(w http.ResponseWriter, r *http.Request) {
		var l Loan
		if err := json.NewDecoder(r.Body).Decode(&l); err != nil || !validDate(l.DueOn) {
			http.Error(w, "invalid date", http.StatusBadRequest)
			return
		}
		res, err := db.Exec(`UPDATE loans SET due_on = ? WHERE id = ?`, l.DueOn, r.PathValue("id"))
		if changed(w, res, err) {
			w.WriteHeader(http.StatusNoContent)
		}
	})

	mux.HandleFunc("GET /api/loans", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT l.id, l.direction, l.person, l.amount,
			COALESCE(SUM(p.amount), 0), l.due_on
			FROM loans l LEFT JOIN loan_payments p ON p.loan_id = l.id
			GROUP BY l.id ORDER BY l.due_on = '', l.due_on, l.id`)
		if err != nil {
			fail(w, err)
			return
		}
		defer rows.Close()
		list := []Loan{}
		for rows.Next() {
			var l Loan
			if err := rows.Scan(&l.ID, &l.Direction, &l.Person, &l.Amount, &l.Paid, &l.DueOn); err != nil {
				fail(w, err)
				return
			}
			list = append(list, l)
		}
		if err := rows.Err(); err != nil {
			fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, list)
	})

	mux.HandleFunc("POST /api/loans", func(w http.ResponseWriter, r *http.Request) {
		var l Loan
		err := json.NewDecoder(r.Body).Decode(&l)
		if err != nil || (l.Direction != "lent" && l.Direction != "borrowed") ||
			strings.TrimSpace(l.Person) == "" || l.Amount <= 0 || !validDate(l.DueOn) {
			http.Error(w, "invalid loan", http.StatusBadRequest)
			return
		}
		_, err = db.Exec(`INSERT INTO loans (direction, person, amount, loaned_on, due_on)
			VALUES (?, ?, ?, date('now'), ?)`, l.Direction, strings.TrimSpace(l.Person), l.Amount, l.DueOn)
		if err != nil {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusCreated)
	})

	mux.HandleFunc("POST /api/loans/{id}/payments", func(w http.ResponseWriter, r *http.Request) {
		id, idErr := strconv.ParseInt(r.PathValue("id"), 10, 64)
		var p struct {
			Amount int64  `json:"amount"`
			PaidOn string `json:"paid_on"`
		}
		err := json.NewDecoder(r.Body).Decode(&p)
		if idErr != nil || err != nil || p.Amount <= 0 || !validDate(p.PaidOn) {
			http.Error(w, "invalid payment", http.StatusBadRequest)
			return
		}
		// Inserts only if the payment does not exceed what is still owed.
		res, err := db.Exec(`INSERT INTO loan_payments (loan_id, amount, paid_on)
			SELECT id, ?, ? FROM loans WHERE id = ? AND amount - COALESCE(
				(SELECT SUM(amount) FROM loan_payments WHERE loan_id = loans.id), 0) >= ?`,
			p.Amount, p.PaidOn, id, p.Amount)
		if changed(w, res, err) {
			w.WriteHeader(http.StatusCreated)
		}
	})

	mux.HandleFunc("DELETE /api/loans/{id}/payments/last", func(w http.ResponseWriter, r *http.Request) {
		res, err := db.Exec(`DELETE FROM loan_payments WHERE id =
			(SELECT MAX(id) FROM loan_payments WHERE loan_id = ?)`, r.PathValue("id"))
		if changed(w, res, err) {
			w.WriteHeader(http.StatusNoContent)
		}
	})

	mux.HandleFunc("DELETE /api/loans/{id}", func(w http.ResponseWriter, r *http.Request) {
		tx, err := db.Begin()
		if err != nil {
			fail(w, err)
			return
		}
		defer tx.Rollback()
		for _, q := range []string{
			`DELETE FROM loan_payments WHERE loan_id = ?`,
			`DELETE FROM loans WHERE id = ?`,
		} {
			if _, err := tx.Exec(q, r.PathValue("id")); err != nil {
				fail(w, err)
				return
			}
		}
		if err := tx.Commit(); err != nil {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}