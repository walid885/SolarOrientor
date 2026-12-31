# Roadmap

## Phase 1: Web app (offline PWA) ✅ first version

Done: engine, optimiser, explorer, heatmap, charts, skyline, climate import, CSV/JSON export.

Next improvements:
- [ ] Bundle a coarse offline global climate grid (e.g. 1° monthly GHI and temperature), so a
      site never falls back to the generic sky. Check the data licence first (NASA POWER is
      public domain).
- [ ] Row-to-row shading for ground-mounted arrays (row pitch, ground coverage ratio).
- [ ] Sky-view-factor reduction of diffuse light from the skyline.
- [ ] Multiple roof faces per project (e.g. east/west split) with a combined total.
- [ ] PDF report for the customer.
- [ ] French and Arabic translations (i18n). Arabic needs right-to-left layout.

## Phase 2: Mobile app (proof of concept in progress)

POC done: Capacitor Android project, native GPS, phone-as-inclinometer/compass with WMM2025
declination, and skyline capture by sighting. Still to do: build and test on real devices
(sensor accuracy near metal frames), app icon and splash, release signing, IndexedDB storage,
and camera-assisted skyline capture.

Wrap the same web app with **Capacitor**, so one codebase serves Android and iOS and the engine
is reused unchanged.
- Native GPS (`@capacitor/geolocation`): works offline and needs no HTTPS.
- **Phone as a measuring tool**: lay the phone on the panel and read the live tilt
  (accelerometer) and azimuth (magnetometer, corrected by the World Magnetic Model for magnetic
  declination, which works offline). Compare against the recommendation with a guided "turn
  left / tilt up" view.
- **Skyline capture**: sweep the camera along the horizon. The compass and inclinometer record
  the obstacles automatically.
- Projects stored on the device (IndexedDB / SQLite), with sync when online.

## Phase 3: Data acquisition and performance tracking

Goal: compare the real production of installed systems with the model, to validate and improve
it.
- Data sources: inverter APIs/exports, Modbus/SunSpec loggers (ESP32/Raspberry Pi), CSV upload.
- Reference measurements: irradiance sensor or reference cell in the plane of the array, plus
  module temperature.
- Backend: time-series storage, with the same engine run server-side for the expected values.
- KPIs: performance ratio, specific yield, measured-vs-expected deviation, soiling and
  degradation trends, alerts.
- Model calibration: tune losses, albedo and diffuse model per region from fleet data.

The phase-1 CSV export (expected monthly kWh per site) is already the baseline these comparisons
will use.
