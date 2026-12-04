# Custom icons

Put SVG files in this directory. Name each file `<icon-name>-<weight>.svg`:

```text
icons/
  icAirplaneLandingSplash-thin.svg
  icAirplaneLandingSplash-light.svg
  icAirplaneLandingSplash-regular.svg
  icAirplaneLandingSplash-bold.svg
  icAirplaneLandingSplash-fill.svg
  icAirplaneLandingSplash-duotone.svg
```

Grouped folders also work: `icons/<icon-name>/<weight>.svg`.

Run `npm run build:icons` from this project directory. The generator writes
`src/ui/components/custom-icons.tsx`. Import generated components from that
file:

```tsx
import { GpsAltIcon } from "@/ui/components/custom-icons";
import type { IconWeight } from "@/ui/components/custom-icons";

const regular: IconWeight = "regular";

<GpsAltIcon weight={regular} size={20} />
```

Icon names become PascalCase component names with an `Icon` suffix. A leading
`ic` prefix is removed, so `icGpsAlt-regular.svg` generates `GpsAltIcon`. SVGs
must have a root `viewBox` and use standard SVG elements and attributes. If an
icon lacks a regular variant, its first available weight becomes default and fallback.
