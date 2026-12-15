# GeoSched — paper-informed simulator and interactive explainer

A new independent implementation of the method described in **Reducing Cloud Workload Costs in Geographically Distributed Data Centers with GeoSched**, by Vishnuvajjhula Pranav Sai and Harsh Raj (IEEE, 2023).

[Explainer](https://harsh-github007.github.io/GeoSched/) · [Paper](https://ieeexplore.ieee.org/document/10307394) · [Preprint PDF](https://harsh-github007.github.io/GeoSched/paper/preprint.pdf) · [Model specification](https://raw.githubusercontent.com/harsh-github007/GeoSched/main/MODEL.md)

## What is implemented

A discrete-time simulator with individual task-to-node placement, atomic resource reservations, stale per-node snapshots, latency-class routing, queues, job completion, and whole-site IT/cooling/cost accounting. Five-second steps and five-minute sharing follow the paper. Power constants, queue policy, profile interpolation and other unspecified choices are documented in `MODEL.md`.

The implementation prevents pooled capacity from masking machine fragmentation, avoids counting idle power per job, clips energy to the run window, and reports unserved work.

## Run locally

Python 3.9+; the simulator uses only the standard library.

```bash
python3 -m unittest discover -s tests -p 'test_*.py' -v
python3 -m simulator.run --all-months --output results/demo.json
python3 -m http.server 4175
```

The included result is a **synthetic demonstration**: 500 jobs, 8 machines per site, one-hour windows, six seasonal profiles. It is not the paper's Google trace and does not establish reproduction of the paper's reported savings.

For a prepared normalized task trace (schema in `MODEL.md`):

```bash
python3 -m simulator.run --trace your-trace.json --full-capacity \
  --seconds 432000 --all-months --output results/your-run.json
```

This selects five days and Table IV node capacities. Pass `--settings settings.json` to override power constants, supply temperature or time intervals; the complete settings and input fingerprint are recorded in every result. This command accepts your own prepared inputs. The committed results remain a synthetic demonstration; no full experiment starts automatically.

## Check the cutoff

Count arrivals from time zero up to, but excluding, the end of the window. A job that arrives after the last dispatch waits at its origin. A completion counts when the release tick occurs, including a tick exactly at the cutoff. For example, a six-second job that starts at time zero still runs at second seven. It completes at second ten with the default five-second step. Only seven seconds of energy enter a seven-second run.

For each policy, sum the site counts for completed, running, queued and rejected jobs. This total must equal `arrived_jobs`. Add `not_arrived` to recover `input_jobs`. Check these counts before you compare costs.

## Browser model

```bash
npm test
```

Open [the local site](http://localhost:4175/) after starting the HTTP server above. The site uses native ES modules and needs no build step. The map and playground share one job. Pick a site on the map to change the origin, step through the weeks or change the job settings. The highlighted site is the placement after applying workload class and availability. If no site qualifies, the job queues locally. The reset button restores the original example.

The browser estimates the incremental cost of one hypothetical job. Only the task-level Python simulator checks individual machines and counts whole-site idle power. The year chart and its accessible table use the weekly figure-derived profiles in `data/`. Synthetic results come from `results/demo.json`. Cost and energy comparisons are shown only when both policies finish the entire workload.

The map uses [Natural Earth](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) public-domain land data. Its arcs illustrate placement choices, not measured network paths. DM Sans and Newsreader are provided under the SIL Open Font License, and Tabler Icons under the MIT License. Fonts, icons, licenses and Chart.js are served locally from `assets/vendor/`.

## Original reference source

Anirudh Jayakumar's cost-aware simulator is available [upstream at commit `44a629e3fd173c71fe0f1d285d79d354bfd772bb`](https://bitbucket.org/anirudhnair/geosched/src/44a629e3fd173c71fe0f1d285d79d354bfd772bb/). The new engine does not use that source. It is linked rather than copied into this repository; its one-day defaults and historical implementation choices differ from the published settings.

## Result integrity

The paper reports 11.7% lower cost and 8.2% less energy. Those values are **not** targets to tune this implementation toward. New results are published with their inputs, settings and unfinished-work counts. See `MODEL.md` for every assumption and known limitation.
