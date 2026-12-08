# Vĩnh Hảo toll station elevation import sample

A terrain window around Trạm Thu phí Vĩnh Hảo, the toll station at the Vĩnh Hảo
interchange of the Cam Lâm – Vĩnh Hảo expressway (CT.01), in Tuy Phong district,
Bình Thuận, Vietnam. In New mission → Step 2, import
`gedtm30-vinh-hao-window.tif` as elevation data. There is no vector counterpart
in this folder; use it alone to test the elevation path, or pair it with any
building file from another sample.

## Files

- `gedtm30-vinh-hao-window.tif` is a clipped, single-band GeoTIFF terrain
  raster, 512 × 512 pixels, 0.00025 degree spacing. Values are stored as int32
  decimetres with a 0.1 scale tag and `-2147483648` NoData, so the reader must
  apply the scale to get metres. Extent is
  `108.661,11.2405,108.789,11.3685` (west, south, east, north), about 14 km on
  a side. Horizontal CRS is EPSG:4326; vertical reference is EPSG:3855.
- `gedtm30-vinh-hao-window-10km.tif` is the earlier 360 × 360 window over
  `108.68,11.2595,108.77,11.3495`, about 10 km on a side. Same int32 decimetre
  encoding with the 0.1 scale tag. Choose this one when the smaller extent
  matters; choose the 14 km file for more of the ridge and coastline.
- `gedtm30-vinh-hao-window-meters.tif` covers the same 14 km extent as float32
  metres, scale 1.0, NoData `-9999`. Use it when a reader ignores the GeoTIFF
  scale tag and you want the stored numbers to already be metres.
- `prepare-import-sample.py` rebuilds all three clips from the global source COG
  using HTTP range reads, so the full ~30 GB raster is never downloaded. It is
  a maintenance script, not an import file.

The toll station pixel is 27.0 m. Within 1 km the ground stays between 21.5 m
and 31.9 m, a flat coastal shelf. Within 3 km it rises to 227.1 m on the hills
west of the expressway. Across the full window elevations run from 0.0 m to
637.6 m with a mean of 111.8 m: the South China Sea fills the eastern half, and
the ridge behind the station rises toward the Vĩnh Hảo pass.

The window contains 13,616 NoData pixels (5.2%) along the seaward edge. Inland
sea pixels that do carry a value sit at 0.0 m. GEDTM30 has no bathymetry, so a
flat zero is the expected sea surface, not a measured seabed. The 10 km variant
runs from 0.0 m to 598.0 m with a mean of 96.1 m and holds 963 NoData pixels.

## Location check

OpenStreetMap places two `barrier=toll_booth` nodes named "Trạm Thu phí Vĩnh
Hảo" at 11.30435, 108.72502 and 11.30444, 108.72504, matching the Google Maps
pin at 11.3043986, 108.7250775. The connected ways are
`highway=motorway_link` with `destination:ref=CT.01` and a separate link to
`QL.1`, so the station sits on the expressway interchange, not on National
Route 1A. OSM data is ODbL 1.0 and requires attribution if reused.

## Sources, licenses, and limits

- Elevation source: [GEDTM30](https://doi.org/10.5281/zenodo.15689805), global
  digital terrain model, release v20250611 (v1.1). Licensed CC BY 4.0. Cite
  Ho, Y. & Hengl, T. (2025), OpenGeoHub. Method paper:
  <https://doi.org/10.7717/peerj.19673>.
- The parent record describes the raster as 1 arc-second (~30 m) and also as
  120 m in its data table. The published asset is a 0.00025 degree grid, about
  27.8 m in both directions near the equator. Read the raster metadata, not the
  record table. A re-aligned 1 arc-second v1.2 exists (record 18887460, March
  2026) with the same values; this sample pins v1.1 to stay consistent with the
  bundled demo scenes.
- GEDTM30 is a bare-earth model. It excludes buildings, vegetation canopy and
  bridge decks, and the toll gantry itself is not in the raster. Use it for
  terrain shape and visual context only, never as an obstacle or clearance
  source, and not for terrain-follow planning.
- The vertical reference is EGM2008 (EPSG:3855) and has not been verified
  against Mission Studio's mission datum.
- The upstream record is marked for testing use. Expect revisions.

Source elevation raster:
<https://s3.opengeohub.org/global/edtm/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v20250611.tif>

Metadata and collection entry:
<https://stac.ecodatacube.eu/gedtm_rf/collection.json>
