# TruckSafe frontend

TruckSafe is a weather-aware truck trip planner. The frontend resolves places, requests road routes, asks the backend to evaluate weather at route checkpoints, and displays the returned route recommendation and map.

## Requirements

- Node.js 22.12+ (Vite 8 requirement) and npm
- Python 3.10+ for the Django backend
- An OpenRouteService API key for live route requests

## Local setup

1. From the repository root, copy `.env.example` to `.env` and set `OPENROUTESERVICE_API_KEY`. Keep `.env` local; do not commit credentials.
2. In one terminal, install and start the backend:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python manage.py migrate
   python manage.py runserver
   ```

3. In a second terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

Open the Vite URL printed in the frontend terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to `http://127.0.0.1:8000` during development.

## Environment configuration

Frontend values are read at build time and must not contain secrets:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | empty (same origin) | Optional base URL for the TruckSafe API. |
| `VITE_GEOCODER_URL` | `https://nominatim.openstreetmap.org` | Nominatim-compatible place search base URL. |

The backend reads `OPENROUTESERVICE_API_KEY` from the repository-root `.env`. Backend configuration and credentials belong on the server, never in `VITE_*` variables.

## Application flow and architecture

- `components/form` collects the origin, destination, departure time, and load. Place search is explicit; users can also enter `latitude, longitude` coordinates.
- `api/geocodeApi.js` calls Nominatim JSONv2 and normalizes its result to numeric `[longitude, latitude]` application values.
- `hooks/useTripPlanner.js` and `state/tripReducer.js` coordinate requests and UI state. The planner fetches routes once, then submits those returned route geometries to risk analysis.
- `api/routesApi.js` calls `POST /api/routes/`. `api/riskApi.js` calls `POST /api/risk/analyze/`; frontend validation follows the existing backend response contract.
- Route and risk API data keep GeoJSON coordinate order `[longitude, latitude]`. Conversion to Leaflet `[latitude, longitude]` happens at the map boundary in `lib/geo.js`.
- `components/results` shows the backend recommendation, route choices, risk summaries, and checkpoint details. Selecting a route synchronizes the map and results. Selecting a checkpoint synchronizes its map marker and details.
- The 0–48 hour slider changes the requested trip departure time in one-hour steps. It re-analyzes the existing route geometries, debounces changes, ignores/aborts superseded work, and caches responses by offset for the current trip. It does not fetch a new route for an offset.
- `components/map/RouteMap.jsx` draws OpenStreetMap tiles, route lines, endpoints, and the selected route's risk checkpoints/corridor shading. The map includes visible OpenStreetMap attribution.

## Demo instructions

1. Start both services as above.
2. Choose a demo preset, or search and select an origin and destination. Search uses the visible Search button; coordinates are also accepted directly.
3. Choose departure time and load, then select **Plan routes**.
4. Wait for routing and weather analysis. Select a route card or map line to synchronize the selected route. Select a checkpoint from its row or map marker to inspect weather and risk details.
5. Move the departure offset slider to re-run risk analysis at the shifted departure time. The prior result remains visible while a new analysis is pending. The recommendation and departure timestamp correspond to the analysis currently displayed.

## Commands

Run from `frontend/`:

```powershell
npm ci
npm test
npm run build
npm run dev
npm run preview
```

Run backend regression tests from `backend/`:

```powershell
python manage.py test
```

## External service limitations

### Nominatim

Place search uses the public Nominatim service by default. The client searches only after an explicit Search action, caches normalized queries in memory, and spaces request starts by at least one second within a browser runtime. This guard and cache are per tab/runtime; they do not enforce the policy's one-request-per-second ceiling across the whole application. The Nominatim policy requires an identifying `User-Agent` or valid `Referer`; browser requests cannot set a custom `User-Agent`, so deployment must verify that a valid application `Referer` is sent and is not suppressed by a restrictive referrer policy. Keep total traffic moderate and below the service limit across all users. Review the [current Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) before deployment. If the application cannot meet its identification, capacity, or traffic requirements, use a suitable provider or self-host. Coordinate entry remains available when search is unavailable.

### OpenStreetMap tiles

The demo uses `tile.openstreetmap.org` and displays its required attribution. The [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) also requires correct identification and caching behavior, prohibits bulk tile prefetch, and provides no service-level availability guarantee. Review the policy before deployment or high-volume use and select a suitable provider or self-hosted service if needed.

### Weather and risk

Weather analysis and recommendations are supplied by the backend. The frontend does not create forecast data. Risk corridor shading is a visual interpolation from checkpoint results, not a continuous weather surface; Unknown checkpoints use lighter corridor shading because forecast risk is unavailable. Forecast coverage and recommendation quality depend on the backend and its providers.

## Known interaction limitations

- Enter in a place field submits the trip form; use the Search button to run place search.
- The analysis cache is in memory and scoped to the current page session/trip.
- Alternative routes may be limited by the backend for long trips; the UI displays the routes the backend returns.
