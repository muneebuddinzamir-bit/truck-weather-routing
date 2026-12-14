# Weather-Aware Truck Routing

Compares three truck routes and recommends one, based on the weather the truck will meet at its
estimated arrival time along the way, the load weight, and the travel time.

Live app: https://truck-weather-routing-three.vercel.app

React, TypeScript, Material UI and MapLibre in front. Django REST Framework behind.

## Run the API

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py runserver
.venv/bin/pytest
```

No API keys are needed. `.env.example` lists the environment variables.

## Run the UI

```bash
cd frontend
npm install
npm run dev
npm test
```

Open http://localhost:5173. In development, Vite passes `/api` calls to Django on port 8000. In
production, both share one domain. If the API is on another domain, set `VITE_API_URL` to its address.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/geocode?q=dallas` | Place search (North America) |
| POST | `/api/plan` | Routes, checkpoints, recommendation and heatmap |

```json
{
  "origin": {"lat": 32.7763, "lon": -96.7969},
  "destination": {"lat": 29.7589, "lon": -95.3677},
  "departure": "2026-12-16T08:00:00-06:00",
  "load_lb": 42000,
  "interval_miles": 25
}
```

Risk levels are numbers: 0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel.

## How it works

1. `routing.py` asks Valhalla for truck routes. If it returns fewer than three, the code routes through points beside the direct line and drops near copies, very slow detours and there-and-back trips.
2. `service.py` places a checkpoint every 10, 25 or 50 miles and works out its ETA.
3. `weather.py` reads the Open-Meteo hourly forecast for that place at that ETA.
4. `risk.py` applies the thresholds and load rules. The worst of wind, rain and snow decides.
5. `recommend.py` compares routes by Severe miles, High miles, average risk, then time.
6. `corridor.py` builds the heatmap grid. All 49 hours are sent at once, so the slider needs no request.

In the browser:

- `lib/heat.ts` draws the heatmap. The server sends weather for up to 120 cells, and each pixel mixes the cells near it. Which cells affect which pixel is worked out once, so a slider move only mixes new numbers. MapLibre's built-in heatmap layer shows how many points are in a place, not their value, so it does not fit weather.
- `lib/route.ts` finds the truck's position at the slider time and the stretches of equal risk.
- `components/TripMap.tsx` is the only file that talks to MapLibre.

## Decisions where the brief was open

- **No Travel:** the preference list starts at Severe. A route with No Travel miles always ranks below one without. If every route has them, nothing is recommended.
- **Values between columns:** the wind table uses whole numbers, so 34.5 mph counts as 25-34. A value on a shared edge (0.25 in/hr of rain) gets the higher risk.
- **Wind** means sustained wind. Gusts are returned for display but do not change the risk.
- **Slider:** hour 0 is the departure time, not the current time. The truck on the map moves with it.
- **Heatmap colours:** the Wind view uses the thresholds for a light load. The Risk view uses the load you entered, so a heavy load can show a higher risk than the Wind view.
- **Times** are shown in the time zone of the browser.

## Deploy

`vercel.json` puts the UI and the API in one Vercel project on one domain. Set these variables there:
`DJANGO_DEBUG=0`, `DJANGO_SECRET_KEY` (a long random value) and `DJANGO_ALLOWED_HOSTS=.vercel.app`.

## Speed

A new 1,000-mile trip took about 6 seconds in my test, most of it waiting for the public routing server, which allows
one request per second. Routes are cached for an hour and forecasts for 30 minutes, so a second
request for the same trip with another departure time is much faster.

## Limits

- ETAs are driving time only. They do not include rest breaks, fuel stops or live traffic.
- Trips with stops over about 925 miles apart in a straight line use OSRM, which has a car profile. The response says which profile was used.
- Forecast points are rounded to 0.1 degree (about 7 miles).
- The heatmap has at most 120 cells, so cells get larger on long trips.
- The routing, search and weather services are free public servers with rate limits.

Data: OpenStreetMap contributors, Valhalla (FOSSGIS), OSRM, Photon, Open-Meteo, OpenFreeMap.
