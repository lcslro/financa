# Personal Finance System

Full-stack application for importing bank statements and credit card invoices,
organizing expenses and generating financial insights.

---

## Overview

Manually tracking expenses across different banks and credit cards is error-prone.
This system imports transaction data from bank statements and credit card invoices
(Nubank and Inter), runs it through an ETL pipeline — validation, normalization,
automatic categorization and deduplication — and stores everything in a relational
database, exposed through a REST API and visualized in a web dashboard.

## ✨ Features

- 🏦 Bank statement import (CSV/XLSX) with dedicated parsers for Nubank and Inter
- 📄 Credit card invoice PDF processing (Nubank, Inter) with installment and fee detection
- 🔄 ETL import pipeline: validation → normalization → classification → deduplication → persistence
- 🏷️ Rule-based automatic expense categorization (contains / regex / equals / prefix / suffix rules with priorities)
- 💳 Account management with balances
- 🎯 Financial goals tracking
- 📈 Investment tracking with history
- 📊 Dashboard with monthly charts and expense breakdown by category
- 🔍 Transaction listing, editing and manual entry

## 🏗 Architecture

```
┌─────────────────────┐        ┌──────────────────┐        ┌─────────────────────┐
│  Next.js frontend   │───────▶│ FastAPI REST API │───────▶│ PostgreSQL / SQLite │
│  (React, TypeScript)│        │  + ETL pipeline  │        │  (async SQLAlchemy) │
└─────────────────────┘        └──────────────────┘        └─────────────────────┘
```

- **Backend** (`backend/`) — FastAPI application organized in routers (accounts,
  categories, transactions, goals, imports, investments, dashboard). File imports
  are processed by a staged ETL pipeline; statement/invoice parsing is isolated in
  parser classes per bank (CSV and PDF).
- **Frontend** (`frontend/`) — Next.js App Router SPA with server-state management
  via TanStack Query, forms with react-hook-form + zod, and charts with Recharts.

## 🛠 Tech Stack

**Backend**
- Python · FastAPI · SQLAlchemy 2 (async) · Pydantic v2
- SQLite (default) or PostgreSQL via `DATABASE_URL` (asyncpg)
- pdfplumber for invoice PDF extraction · pandas/openpyxl for spreadsheets

**Frontend**
- Next.js (App Router) · React · TypeScript
- Tailwind CSS · shadcn/ui-style components · TanStack Query · Recharts

## 🚀 Setup

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows (use source venv/bin/activate on Linux/macOS)
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API starts at `http://localhost:8000` (health check at `/api/health`,
interactive docs at `/docs`).

Environment variables (optional, via `backend/.env`):

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `sqlite+aiosqlite:///./financa.db` | Any SQLAlchemy async URL, e.g. `postgresql+asyncpg://user:pass@host/db` |

On startup the database schema is created automatically and default expense
categories are seeded.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Base URL of the backend API |

## 📁 Project Structure

```
financa/
├── backend/
│   └── app/
│       ├── main.py            # FastAPI app, CORS, startup seeding
│       ├── routers/           # accounts, categories, transactions, goals,
│       │                      # imports, investments, dashboard
│       ├── models.py          # SQLAlchemy models (Account, Category, Transaction,
│       │                      # Goal, Import, Investment, ClassificationRule...)
│       ├── schemas.py         # Pydantic request/response schemas
│       └── services/
│           ├── etl/           # staged pipeline: validator, normalizer,
│           │                  # classifier, deduplicator, persister
│           ├── parsers/       # CSV/statement parsers (Nubank, Inter, generic)
│           └── pdf_import/    # PDF extractors, bank detection, invoice parsers
├── frontend/
│   └── src/
│       ├── app/               # pages: dashboard, transactions, imports,
│       │                      # accounts, categories, goals, investments
│       ├── components/        # UI components and charts
│       └── services/api.ts    # API client
└── scripts/                   # database maintenance / migration utilities
```
