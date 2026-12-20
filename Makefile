.PHONY: db-up db-down dev dev-backend dev-frontend test test-backend test-frontend seed migrate install help

# Relative to Evaluation_backend, where these recipes run
ifeq ($(OS),Windows_NT)
PYTHON ?= venv/Scripts/python.exe
else
PYTHON ?= venv/bin/python
endif
NPM ?= npm

help:
	@echo "Evaluation Management System"
	@echo "----------------------------"
	@echo "Available commands:"
	@echo "  make dev          - Instructions to run backend and frontend"
	@echo "  make db-up        - Start Oracle in Docker on port 1522"
	@echo "  make db-down      - Stop Oracle (data is kept)"
	@echo "  make dev-backend  - Start Django API server on http://localhost:8000"
	@echo "  make dev-frontend - Start Next.js App on http://localhost:3000"
	@echo "  make test         - Run backend and frontend automated test suites"
	@echo "  make test-backend - Run Django test suite (oracledb + PKG_EVALUATION)"
	@echo "  make test-frontend- Run Playwright E2E test suite"
	@echo "  make seed         - Seed evaluation cycles, forms, and demo records"
	@echo "  make migrate      - Apply Django administrative migrations"
	@echo "  make install      - Install Python dependencies and Node modules"

install:
	cd Evaluation_backend && $(PYTHON) -m pip install -r requirements.txt
	cd evaluation_front && $(NPM) install

seed:
	cd Evaluation_backend && $(PYTHON) manage.py seed_demo_data

migrate:
	cd Evaluation_backend && $(PYTHON) manage.py migrate

test: test-backend test-frontend

test-backend:
	cd Evaluation_backend && $(PYTHON) manage.py test

test-frontend:
	cd evaluation_front && $(NPM) run test:e2e

db-up:
	cd Evaluation_backend && docker compose up -d --wait --wait-timeout 600

db-down:
	cd Evaluation_backend && docker compose stop

dev-backend:
	cd Evaluation_backend && $(PYTHON) manage.py runserver 0.0.0.0:8000

dev-frontend:
	cd evaluation_front && $(NPM) run dev

dev:
	@echo "To run both servers in parallel:"
	@echo "  Terminal 1: make dev-backend"
	@echo "  Terminal 2: make dev-frontend"
