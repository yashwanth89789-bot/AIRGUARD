# AIRGUARD AI

**Autonomous Environmental Survival Intelligence** — a full-stack web platform and Progressive Web App (PWA) that turns live urban air-quality telemetry into actionable family protection, indoor ventilation decisions, Maps-grounded safe-zone discovery, and measurable household carbon savings.

---

## Overview

AIRGUARD AI bridges real-time atmospheric science and everyday household decisions across six built-in metropolitan sectors (**Hyderabad**, **New Delhi**, **Bengaluru**, **Mumbai**, **London**, **Los Angeles**) plus custom browser GPS coordinates.

### Key Features

- **Living City Voice & Live Telemetry (`Command`)**
  - Pulls live pollutant concentrations (**US AQI, PM2.5, PM10, NO₂, SO₂, CO, O₃**) and meteorology (temperature, humidity, wind speed & direction) from Open-Meteo with a calibrated urban baseline fallback.
  - Generates first-person city atmospheric briefings via server-side **Gemini AI** (`POST /api/ai/briefing`).
- **Geospatial Atmospheric Map & Grounded Explorer**
  - Interactive **Google Maps** integration (`@vis.gl/react-google-maps`) with Google Air Quality API current conditions and heatmap tile overlays (`US_AQI`, `UAQI_RED_GREEN`, `PM25_INDIGO_PERSIAN`, `IND_CPCB`).
  - Automatic schematic **Fallback Dispersion Grid** when Maps quota is reached or unavailable.
  - **Grounded Survival Explorer** (`POST /api/ai/explore-places`) using Gemini + Google Maps grounding to locate nearby clean-air parks, metro/low-emission transit corridors, and pulmonary clinics.
- **Indoor Air Defense & Family Protection (`Indoor & Family`)**
  - Deterministic indoor ventilation safety evaluation (window open/close directives based on PM2.5, wind dispersion, and humidity).
  - Household member profiles (`Child`, `Elderly`, `Outdoor Worker`, `School Commuter`, `General Adult`) with sensitivity-adjusted outdoor window and mask guidance.
- **AI Lifestyle Reprogrammer & Carbon Receipt (`Lifestyle`)**
  - Gemini-tailored household routines (`POST /api/ai/reprogram`) spanning Commute, Outdoor Timing, Energy, and Cooking & Shopping.
  - Interactive **Carbon Receipt** tracking daily avoided CO₂e (kg) and a household Sustainability Score.
- **Pollution Time Machine (`Time Machine`)**
  - 24-hour diurnal AQI/PM2.5 forecast curve and lifestyle-shift impact simulation.
- **Community Pollution Network (`Community`)**
  - Neighborhood citizen observations (dust, waste burning, traffic congestion, clean corridors), upvoting, and local cleanup drives—clearly separated from verified sensor telemetry.
- **AIRGUARD Survival Assistant**
  - Slide-over conversational assistant (`POST /api/ai/chat`) grounded in the active city's live telemetry, household profiles, and Google Maps sources.
- **Installable PWA**
  - Configured with `vite-plugin-pwa` for offline-resilient UI shells and cached last-known telemetry while keeping `/api/*` strictly `NetworkOnly`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, Motion |
| **Maps & Geo** | `@vis.gl/react-google-maps`, Google Air Quality API, Open-Meteo APIs |
| **Backend** | Node.js (`>=22`), Express 4 (`server.ts`) |
| **AI SDK** | `@google/genai` (`gemini-4-hydrogen` with automatic `gemini-3.1-flash-lite` fallback & Google Maps grounding) |
| **Auth & Storage** | File-backed JSON store (`data/airguard-store.json`), `scrypt` password hashing, HMAC-SHA256 tokens |
| **PWA** | `vite-plugin-pwa` (Workbox) |

---

## Project Structure

```text
├── server.ts                    # Express server, API routes, Vite dev middleware & prod static serving
├── server/
│   ├── envService.ts            # Open-Meteo AQ/Weather client, 10-min cache & baseline fallback
│   ├── geminiService.ts         # Server-side @google/genai calls, caching & Maps grounding
│   └── store.ts                 # Auth, family profiles, carbon activities & community persistence
├── src/
│   ├── App.tsx                  # Main application shell & workspace state
│   ├── components/              # Modular feature panels, map, modals & chat drawer
│   ├── data/cities.ts           # Seeded metro stations, hotspots & baseline telemetry
│   ├── types/airguard.ts        # Shared TypeScript domain contracts
│   └── utils/                   # Pure math, API retry client, map projection & node:test suites
├── public/                      # PWA icons & static assets
├── vite.config.ts               # Vite, Tailwind, chunking & Workbox PWA configuration
└── package.json                 # Scripts & dependencies
```

---

## Getting Started

### Prerequisites

- **Node.js 22+** (required to run `node server.ts` natively in production)
- A **Gemini API key** (server-side only)
- Optional: A **Google Maps Platform API key** with Maps JavaScript API and Air Quality API enabled

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env` file in the project root (see `.env.example`):

```env
GEMINI_API_KEY="your_gemini_api_key"
VITE_GOOGLE_MAPS_API_KEY="your_google_maps_api_key"
GOOGLE_MAPS_API_KEY="your_google_maps_api_key"
AUTH_SESSION_SECRET="optional_long_random_secret"
PORT=3000
```

> **Security Note:** `GEMINI_API_KEY` is read exclusively by `server.ts` / `server/geminiService.ts` and is never exposed to browser bundles.

### Run Locally (Development)

```bash
npm run dev
```

Starts the full-stack Express + Vite middleware server at `http://localhost:3000`.

### Build & Run in Production

```bash
npm run build
npm start
```

- `npm run build` compiles the React + PWA bundle into `dist/`.
- `npm start` executes `node server.ts`, serving `dist/` alongside all `/api/*` endpoints on `process.env.PORT` (default `3000`).

---

## Testing & Verification

Run TypeScript typechecking and the unit test suite (`node:test` via `tsx`):

```bash
npm run lint
npx --yes tsx --test src/utils/environmentalMath.test.ts src/utils/apiClient.test.ts src/utils/mapGridMath.test.ts
```

---

## API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health probe |
| `GET` | `/api/cities` | List supported metropolitan sectors |
| `GET` | `/api/environment` | Live Open-Meteo telemetry or calibrated fallback (`cityId` or `lat`/`lng`) |
| `GET` | `/api/maps/config` | Returns browser Maps key availability |
| `POST` | `/api/maps/air-quality` | Proxies Google Air Quality current conditions lookup |
| `GET` | `/api/maps/aq-tile/:mapType/:z/:x/:y` | Proxies Air Quality heatmap PNG tiles |
| `POST` | `/api/ai/briefing` | Gemini Living City Voice atmospheric briefing |
| `POST` | `/api/ai/reprogram` | Gemini personalized lifestyle recommendations |
| `POST` | `/api/ai/chat` | Gemini survival assistant with optional Maps grounding |
| `POST` | `/api/ai/explore-places` | Gemini Maps-grounded safe parks, transit & clinics search |
| `POST` | `/api/auth/register` · `/login` · `/demo` | Citizen account auth & demo session |
| `GET/POST/DELETE` | `/api/family` | Household member profile management (auth required for writes) |
| `GET/POST` | `/api/receipt` · `/api/lifestyle/adopt` | Carbon Receipt log & routine adoption (auth required for writes) |
| `GET/POST` | `/api/community` | Neighborhood reports, upvotes & cleanup campaigns |

---

## Deployment

AIRGUARD AI is a **full-stack Node.js application**. Deploy it to a Node-compatible host such as **Google Cloud Run** where both the build and start commands execute:

- **Build command:** `npm run build`
- **Start command:** `npm start` (`node server.ts`)

> Static-only hosting providers or static shared preview URLs that only serve `dist/` without executing `server.ts` will return `HTTP 404` for `/api/*` routes.
