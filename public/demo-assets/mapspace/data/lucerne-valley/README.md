# Highway 18 / Lucerne Valley elevation import sample

A terrain window around State Route 18 through Lucerne Valley, San Bernardino
County, California, centred at 34.4439, -116.9678 (town centre on SR-18). In
New mission → Step 2, import `gedtm30-highway-18-window.tif` as elevation data.
There is no vector counterpart in this folder; use it alone to test the
elevation path, or pair it with any building file from another sample.

## Files

- `gedtm30-highway-18-window.tif` is a clipped, single-band GeoTIFF terrain
  raster, 360 × 360 pixels, 0.00025 degree spacing. Values are stored as int32
  decimetres with a 0.1 scale tag and `-2147483648` NoData, so the reader must
  apply the scale to get metres. Extent is
  `-117.01275,34.399,-116.92275,34.489` (west, south, east, north), about
  10 km. Horizontal CRS is EPSG:4326; vertical reference is EPSG:3855.
- `prepare-import-sample.py` rebuilds the clip from the global source COG using
  HTTP range reads, so the full ~30 GB raster is never downloaded. It is a
  maintenance script, not an import file.

Elevations in the window run from 865.1 m to 1150.9 m, mean 932.8 m. The town
centre pixel is 896.6 m, matching the published ~897 m valley-floor elevation.
The northwest SR-18 approach sits roughly 200–300 m above the valley floor, and
the northern edge of the window reaches the Ord Mountains foothills.

## Sources, licenses, and limits

- Elevation source: [GEDTM30](https://doi.org/10.5281/zenodo.15689805), global
  digital terrain model, release v20250611 (v1.1). Licensed CC BY 4.0. Cite
  Ho, Y. & Hengl, T. (2025), OpenGeoHub. Method paper:
  <https://doi.org/10.7717/peerj.19673>.
- The parent record describes the raster as 1 arc-second (~30 m) and also as
  120 m in its data table. The published asset is a 0.00025 degree grid, about
  28 m north-south and 23 m east-west at this latitude. Read the raster
  metadata, not the record table. A re-aligned 1 arc-second v1.2 exists
  (record 18887460, March 2026) and returns the same values here within 0.5 m;
  this sample pins v1.1 to stay consistent with the bundled demo scenes.
- GEDTM30 is a bare-earth model. It excludes buildings, vegetation canopy and
  bridge decks. Use it for terrain shape and visual context only, never as an
  obstacle or clearance source, and not for terrain-follow planning.
- The vertical reference is EGM2008 (EPSG:3855) and has not been verified
  against Mission Studio's mission datum. Local geoid separation in this part
  of California is several tens of metres relative to the WGS84 ellipsoid.
- The upstream record is marked for testing use. Expect revisions.

Source elevation raster:
<https://s3.opengeohub.org/global/edtm/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v20250611.tif>

Metadata and collection entry:
<https://stac.ecodatacube.eu/gedtm_rf/collection.json>
