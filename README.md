# Warehouse Management System

A complete warehouse management module for an admin interface.

## Features

- Product management
- Stock deliveries
- Stock corrections
- Sales tracking
- Stock movement history
- Admin dashboard with low stock alerts

## Tech Stack

- Backend: Node.js, Express, Sequelize, SQLite
- Frontend: React, Vite, Axios

## Setup

1. Install Node.js and npm.

2. For backend:
   ```
   cd backend
   npm install
   npm run dev
   ```

3. For frontend:
   ```
   cd frontend
   npm install
   npm run dev
   ```

4. Open http://localhost:5173 for frontend, backend runs on http://localhost:3001.

## API Endpoints

- GET /products
- POST /products
- POST /products/{id}/delivery
- POST /products/{id}/correction
- POST /sales
- GET /stock-movements
- GET /sales

## Fakturoid v3 Integration

The backend now targets Fakturoid API v3 and expects these environment variables in `backend/.env`:

- `FAKTUROID_API_URL=https://app.fakturoid.cz/api/v3`
- `FAKTUROID_OAUTH_FLOW=client_credentials`
- `FAKTUROID_CLIENT_ID`
- `FAKTUROID_CLIENT_SECRET`
- `FAKTUROID_ACCOUNT_SLUG`
- `FAKTUROID_USER_AGENT` (required by Fakturoid API)

Optional values for later OAuth authorization-code support:

- `FAKTUROID_REDIRECT_URI`
- `FAKTUROID_ACCESS_TOKEN`
- `FAKTUROID_REFRESH_TOKEN`