# GEDTM30 local terrain service

`npm run dev` starts Vite and this API together when it finds a Python environment with NumPy
and Rasterio. The launcher checks `GEDTM30_PYTHON` first, then the project-local `.venv` or
`venv`, then `python3`/`python`. It never installs Python packages. To set up the local
environment once:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/terrain/requirements.txt
```

On Windows, use `.venv\Scripts\python.exe`. To use another environment, set
`GEDTM30_PYTHON` to its Python executable before running `npm run dev`. If no complete Python
environment is available, Vite stays available and the launcher prints the setup steps; terrain
requests then report that the local service is unavailable. You can also run the service by hand:

```sh
.venv/bin/python scripts/terrain/server.py
```

The service listens only on `127.0.0.1:8794`. Vite can proxy
`/api/terrain` there. The only production data source is the pinned GEDTM30
v20250611 Cloud Optimized GeoTIFF; each request reads a bounded raster window.
Requests cannot provide a URL or file path. `GEDTM30_SOURCE_PATH` is an
operator-only local file override for tests, and `GEDTM30_CACHE_DIR` selects
the disk cache directory. `GEDTM30_HOST` and `GEDTM30_PORT` can change the
listener when needed.

Example:

```sh
curl -sS -X POST http://127.0.0.1:8794/api/terrain/prepare \
  -H 'Content-Type: application/json' \
  -d '{"lat":11.3044,"lng":108.725,"radiusMeters":1000}'
```

The result is a `MissionTerrainLayer`. Grid samples are offsets from
`baseElevationM`, which the existing terrain provider adds back. Radius is
constrained to 500–5000 m, the output grid is capped at 512 × 512, and areas
containing NoData fail with an `{ "error": "..." }` response. Cache keys
include the pinned source version and exact validated area coordinates.

Run the offline fixture suite:

```sh
.venv/bin/python -m unittest discover -s scripts/terrain -p 'test_*.py' -v
```

On Windows, run the same command with `.venv\Scripts\python.exe` in place of `.venv/bin/python`.

## Deploy to Vercel

Deploy the repository root as a Python API project. The Vercel project serves
`/api/terrain/prepare`; GitHub Pages serves the Vite frontend. Set
`GEDTM30_ALLOWED_ORIGINS` on Vercel to comma-separated GitHub Pages origins, without
repository paths (for example, `https://tgt95.github.io,https://tuantrinhatskytrack.github.io`).
Set `VITE_TERRAIN_API_URL=https://your-project.vercel.app` in each GitHub Pages build
environment. The frontend appends `/api/terrain/prepare`.

The function preloads the bundled MIT-licensed Expat library because Vercel's
Python runtime does not provide `libexpat.so.1`, which Rasterio 1.4.3 requires.

Rasterio/GDAL can exceed Vercel's standard 500 MB Python bundle limit. Set
`VERCEL_SUPPORT_LARGE_FUNCTIONS=1` for the project if the deployment reports that limit;
large functions require Fluid Compute with Active CPU enabled. Fluid Compute manages memory
through Vercel project settings.

The default cache at `/tmp/skytrack-gedtm30` is ephemeral and local to each function instance.
Cold starts may take longer because a new instance loads Rasterio and fetches its first
uncached window from the remote GEDTM30 raster.
