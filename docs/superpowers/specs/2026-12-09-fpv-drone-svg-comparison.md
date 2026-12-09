# FPV Drone SVG comparison

## Purpose

Record the differences between the committed drone illustration and the current replacement, and explain why their line weights looked different in the normalized drone empty state.

## Compared versions

- **Previous:** `src/assets/fpv-drone-custom.svg` at `HEAD` for this comparison, before the current working-tree replacement.
- **Current:** `src/assets/fpv-drone-custom.svg` in the working tree on 2026-12-09.
- Both use the same `viewBox` (`-300 -225 600 450`) and the same orthographic camera angle (`H 135°`, `V 35.3°`).

## Source comparison

| Property | Previous SVG | Current SVG |
| --- | ---: | ---: |
| Illustration label | Fpv Drone Custom | Custom FPV Quadrotor (HTX-415) |
| `<path>` elements | 1,209 | 1,304 |
| Path geometry bounds | 485.6 × 387 | 220.6 × 175 |
| `stroke-width` in source | 1.4 | 0.63 |
| `viewBox` | 600 × 450 | 600 × 450 |

The geometry bounds are the min/max path coordinates, excluding stroke expansion. Both files use `M`/`L` path commands for the measured artwork.

## Normalization and line weight

The drone empty state imports this asset through `src/ui/components/library-empty-thumbnail.tsx`. `src/shared/normalize-empty-state-svg.ts` measures the artwork bounds and scales the artwork group to the configured occupancy. The default occupancy is `0.85`.

With a `600 × 450` viewBox, the normalizer's target bounds are `510 × 382.5`:

| Calculation | Previous SVG | Current SVG |
| --- | ---: | ---: |
| Normalizer scale (`min(510 / width, 382.5 / height)`) | 0.988× | 2.186× |
| Effective stroke (`source stroke × scale`) | 1.384 | 1.377 |

The previous artwork nearly filled the viewBox, so it needed almost no enlargement. The replacement artwork occupies less of the same viewBox and is enlarged about 2.19×. That enlargement also scaled its original 1.4 stroke, making the rendered lines look much thicker. Reducing the replacement's source stroke to 0.63 keeps the normalized line weight close to the previous asset while preserving the new illustration's geometry and framing.

## Intended state

- Keep the current illustration geometry, `viewBox`, camera angle, and shared normalizer.
- Keep the current source `stroke-width` at approximately `0.63` to match the previous normalized line weight.
- If the illustration geometry or occupancy changes later, recalculate the source stroke as:

  `new source stroke = target rendered stroke ÷ normalizer scale`

- Treat the effective rendered values above as estimates; confirm the final appearance in the drone empty state after any asset re-export.
