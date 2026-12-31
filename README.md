# SolarOrientor

Offline-first tool for solar installers: given the site's GPS position, it finds the panel
orientation (tilt + azimuth) that captures the most energy, and lets you try any other
orientation to see how it performs.

**Runs with no internet connection.** All calculations happen on the device. After the first
visit the app is cached (PWA) and can be installed to the home screen / desktop.

## Features (phase 1 — web app)

- **Location** from the device GPS (works offline on phones) or typed coordinates.
- **Best orientation** for the whole year, winter or summer, inside your constraints
  (fixed roof pitch, allowed azimuth sector).
- **Orientation explorer**: sliders plus top and side drawings, with energy and "% of best".
- **Heatmap** of every tilt × azimuth combination; click or drag to try one.
- **Monthly production**, a **daily power curve** and a **sun path** with your obstacles.
- **Obstacles / skyline**: azimuth:elevation pairs measured on site. They block direct sun.
- **Weather**: a generic sky by default, which can be replaced by:
  - NASA POWER long-term monthly data (one click when online; stored afterwards),
  - an imported file (NASA POWER JSON, or CSV with 12 monthly GHI [+ temperature] rows),
  - values typed by hand.
- **Comparison** with flat, vertical, single-axis and dual-axis trackers.
- **Export**: expected monthly production as CSV (the baseline for later performance tracking),
  and the full project as JSON.

## Run it

```bash
npm install
npm run dev        # development server
npm test           # engine unit tests
npm run build      # production build in dist/ (includes the service worker)
npm run preview    # serve the production build
```

GPS (`navigator.geolocation`) needs a **secure context**: `https://` or `localhost`. To test on a
phone over the LAN, serve over HTTPS, or wait for the native app (phase 2).

## How it works

`src/engine/` is pure TypeScript with no DOM and no network, so the mobile app and a future backend
can reuse it unchanged.

| Step | Model |
|---|---|
| Sun position | NOAA solar calculator (Meeus); ≈0.003° from the NREL SPA reference case |
| Typical year | One representative day per month (Klein), 5-minute steps |
| Diffuse / beam split | Erbs monthly correlation + Collares-Pereira–Rabl / Liu–Jordan hourly profiles |
| Plane of array | Hay–Davies (isotropic + circumsolar) + ground reflection (albedo) |
| Optics | ASHRAE incidence-angle modifier |
| Temperature | NOCT cell-temperature model, power temperature coefficient |
| Shading | Skyline profile blocks beam + circumsolar irradiance |
| Optimiser | 5° grid search, then 1° refinement, within constraints |

Sanity checks in the tests: Tunis → 32° S, ≈1570 kWh/kWp. Paris (real NASA POWER data) →
38° S, ≈1170 kWh/kWp. Both are close to published PVGIS values.

**Conventions:** azimuth in degrees clockwise from **true** North (180 = South). Times are local
solar time, so no timezone database is needed offline.

## Project layout

```
src/engine/        solar engine (shared with future mobile app / backend)
src/data/          projects storage (localStorage), GPS, NASA POWER download
src/components/    UI panels and SVG charts
docs/ROADMAP.md    phases 2 (mobile) and 3 (data acquisition & performance)
```
