# Daily flow evaluation

Open **Hydrology > Daily flow evaluation**. The chart compares daily mean flow in m³/s.
The shaded period is held out. Hover over a date for the observed and simulated values.
Changing the date or warm-up interval only changes this inspection. It does not tune a scene.

## Input

Import one discharge gauge under Data and daily weather covering the same dates. Example headers:

```csv
date,flow_m3s,drainage_area_km2,station_id
2020-01-01,2.1,149.7,A
```

```csv
date,prcp,tmean
2020-01-01,3.5,8.2
```

Use calendar dates, daily total precipitation in mm and daily mean air temperature in °C.
Station coordinates are needed for spatial channel matching, not for this lumped calculation.
The contributing area takes precedence over total drainage area. The model never infers an
area or flow multiplier from the observations.

- Each source contributes at most once per date. Identical duplicates collapse; conflicting
  values invalidate that source-day. The daily weather input averages valid source-days equally.
- Missing gauge data do not stop the model. Missing weather interrupts the run. The next
  valid day starts a fresh storage state. The first 30 days of each segment are excluded by
  default. Storage resets are not counted as rainfall or flow.
- By default the last 30% of the forcing calendar is held out for imported data.
  The example uses calendar year 2019. The split does not reset storage. Both periods need
  at least 30 paired days and 80% coverage, including gaps and warm-up in the denominator.
  These are reporting rules, not universal performance criteria.

## Water balance

The daily benchmark is a lumped catchment, separate from the annual grid routing.
The fixed parameters in [dailyHydrology.js](../outputs/geo-sim/src/dailyHydrology.js)
are exploratory defaults. No observed discharge enters the state update.

1. All precipitation at or below 0 °C enters snow storage. Melt is limited by available
   snow and 3 mm per positive degree per day.
2. Soil starts at 75 mm with capacity 150 mm. The fast input is the greater of overflow
   and liquid input multiplied by the cube of relative saturation before wetting.
3. Evapotranspiration demand is 0.15 × max(0, T + 3) mm/day, reduced linearly below
   half saturation and capped by available water. Base drainage is 0.025 × soil² / capacity.
4. Fast and slow stores start empty and release a fraction 1 − exp(−1/τ) after daily
   input, with τ of 1.25 and 32 days. One mm over one km² is 1,000 m³.
5. Daily residual equals precipitation minus evapotranspiration, runoff and the change in
   snow, soil and both stores. CSV retains unscored days and leaves unavailable fields blank.

## Reading the results

The baseline predicts the reference period's paired observed mean every holdout day.
MSE skill is 1 − SSE(model) / SSE(baseline), evaluated on exactly the same days.
NSE instead uses the observed mean of the scoring period. KGE uses the 2009 formulation:
1 − √[(r − 1)² + (SD ratio − 1)² + (mean ratio − 1)²]. Both ratios use simulation
over observation. Bias is positive for overprediction. Undefined metrics remain null.
See [Knoben, Freer and Woods (2019)](https://hess.copernicus.org/articles/23/4323/2019/)
for the different reference levels of KGE and NSE.

## Difficult Run, Virginia

[USGS 01646000](https://waterdata.usgs.gov/monitoring-location/USGS-01646000/statistics/)
drains 57.8 mi². The [offline series](../outputs/geo-sim/examples/difficult-run.json)
pairs daily mean discharge (00060, statistic 00003; ft³/s × 0.028316846592) with
[NOAA GHCN-Daily](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)
station USW00093738 at Dulles, 2017–2019. Only approved, non-estimated flows are scored.
The station's daily temperature is the midpoint of the minimum and maximum; precipitation
is a point measurement, not a catchment average. Trace precipitation retains the reported
numeric value. No time-of-observation correction is applied.

| Period | Paired days | KGE | NSE | RMSE (m³/s) | SD ratio |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2017–2018 | 675 / 730 | 0.515 | 0.478 | 3.26 | 0.659 |
| 2019 | 357 / 365 | 0.215 | 0.207 | 4.04 | 0.438 |

The holdout error is below the reference-mean RMSE of 4.54 m³/s, but variability is
underestimated. The result characterises this benchmark and forcing, not the 3D river model.

The JSON metadata records source URLs, SHA-256 hashes and column order. To rebuild the
fixture from the two source responses, run from `outputs/geo-sim`:

```sh
node tools/prepare-difficult-run.mjs noaa.json usgs.json
node --test tests/dailyHydrology.test.mjs
```
