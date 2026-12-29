import { useEffect, useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Input } from "skytrack-ui/input";
import type { GeoOrigin } from "@/domain/mission-types";
import type { WorldOriginMapFootprint } from "@/features/library/worlds/world-origin-map-overlays";
import {
  validateWorld2DCoordinateDrafts,
  type World2DGeographicCenter,
  type World2DCoordinateField,
} from "@/domain/world-2d-setup";

export interface WorldStepLocationProps {
  /** The wizard-owned canonical origin. A null value means no location is selected. */
  origin: GeoOrigin | null;
  /** Optional controlled description, such as the selected scene or terrain center. */
  locationLabel?: string;
  /** Geographic center offered as an explicit replacement action. */
  datasetCenter?: World2DGeographicCenter | null;
  onOriginChange: (origin: GeoOrigin) => void;
  onValidityChange: (valid: boolean) => void;
}

type CoordinateErrors = Partial<Record<World2DCoordinateField, string>>;

export type WorldStepLocationFootprints = readonly WorldOriginMapFootprint[];

function draftFor(value: number | undefined): string {
  if (value === undefined) return "";
  const sixDecimalDraft = value.toFixed(6);
  return Number(sixDecimalDraft) === value ? sixDecimalDraft : String(value);
}

function draftsFor(origin: GeoOrigin | null) {
  return {
    latitude: draftFor(origin?.lat),
    longitude: draftFor(origin?.lng),
  };
}

export function validateWorldStepLocationOrigin(origin: GeoOrigin | null) {
  const drafts = draftsFor(origin);
  const result = validateWorld2DCoordinateDrafts(drafts.latitude, drafts.longitude);
  return {
    ...drafts,
    valid: result.valid,
    errors: result.valid ? {} : result.errors,
  };
}

export function WorldStepLocation({
  origin,
  locationLabel,
  datasetCenter,
  onOriginChange,
  onValidityChange,
}: WorldStepLocationProps) {
  const initialDrafts = validateWorldStepLocationOrigin(origin);
  const [latitudeDraft, setLatitudeDraft] = useState(initialDrafts.latitude);
  const [longitudeDraft, setLongitudeDraft] = useState(initialDrafts.longitude);
  const [errors, setErrors] = useState<CoordinateErrors>(initialDrafts.errors);
  const [touched, setTouched] = useState<Partial<Record<World2DCoordinateField, boolean>>>(() =>
    origin ? { lat: Boolean(initialDrafts.errors.lat), lng: Boolean(initialDrafts.errors.lng) } : {},
  );
  const onValidityChangeRef = useRef(onValidityChange);
  onValidityChangeRef.current = onValidityChange;

  useEffect(() => {
    const incomingOrigin = validateWorldStepLocationOrigin(origin);
    if (!origin) {
      setLatitudeDraft(incomingOrigin.latitude);
      setLongitudeDraft(incomingOrigin.longitude);
      setErrors(incomingOrigin.errors);
      setTouched({});
      onValidityChangeRef.current(incomingOrigin.valid);
      return;
    }

    const currentDrafts = validateWorld2DCoordinateDrafts(latitudeDraft, longitudeDraft);
    if (
      incomingOrigin.valid &&
      currentDrafts.valid &&
      currentDrafts.origin.lat === origin.lat &&
      currentDrafts.origin.lng === origin.lng
    ) {
      setErrors(incomingOrigin.errors);
      setTouched({});
      onValidityChangeRef.current(incomingOrigin.valid);
      return;
    }

    setLatitudeDraft(incomingOrigin.latitude);
    setLongitudeDraft(incomingOrigin.longitude);
    setErrors(incomingOrigin.errors);
    setTouched(
      incomingOrigin.valid ? {} : { lat: Boolean(incomingOrigin.errors.lat), lng: Boolean(incomingOrigin.errors.lng) },
    );
    onValidityChangeRef.current(incomingOrigin.valid);
  }, [origin?.lat, origin?.lng]);

  const commitDrafts = (nextLatitude: string, nextLongitude: string) => {
    const result = validateWorld2DCoordinateDrafts(nextLatitude, nextLongitude);
    setErrors(result.valid ? {} : result.errors);
    onValidityChange(result.valid);
    if (result.valid) onOriginChange(result.origin);
  };

  const updateDraft = (field: World2DCoordinateField, value: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextLatitude = field === "lat" ? value : latitudeDraft;
    const nextLongitude = field === "lng" ? value : longitudeDraft;
    if (field === "lat") setLatitudeDraft(value);
    else setLongitudeDraft(value);
    commitDrafts(nextLatitude, nextLongitude);
  };

  const validatedDatasetCenter = datasetCenter
    ? validateWorld2DCoordinateDrafts(String(datasetCenter.lat), String(datasetCenter.lon))
    : null;
  const locationText = origin
    ? locationLabel || `Selected location · ${origin.lat.toFixed(6)}, ${origin.lng.toFixed(6)}`
    : null;

  const useDatasetCenter = () => {
    if (!validatedDatasetCenter?.valid) return;
    const nextOrigin = validatedDatasetCenter.origin;
    const nextLatitude = nextOrigin.lat.toFixed(6);
    const nextLongitude = nextOrigin.lng.toFixed(6);
    setLatitudeDraft(nextLatitude);
    setLongitudeDraft(nextLongitude);
    setErrors({});
    setTouched({});
    onOriginChange(nextOrigin);
    onValidityChange(true);
  };

  const visibleLatError = touched.lat ? errors.lat : undefined;
  const visibleLngError = touched.lng ? errors.lng : undefined;

  return (
    <section
      className="flex min-w-0 flex-col gap-4"
      aria-labelledby="world-step-location-heading"
      data-testid="world-step-location"
    >
      <h2 id="world-step-location-heading" className="m-0 text-lg font-medium text-(--foreground)">
        Location
      </h2>
      {locationText ? <p className="m-0 text-sm text-muted-foreground">{locationText}</p> : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldRoot name="world-2d-latitude" invalid={Boolean(visibleLatError)}>
          <FieldLabel>Latitude</FieldLabel>
          <Input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 10.762622"
            value={latitudeDraft}
            aria-label="Latitude"
            onChange={(event) => updateDraft("lat", event.currentTarget.value)}
            onBlur={() => setTouched((prev) => (prev.lat ? prev : { ...prev, lat: true }))}
          />
          <FieldDescription>Decimal degrees · −85 to 85</FieldDescription>
          {visibleLatError ? (
            <FieldError match={true} role="alert">
              {visibleLatError}
            </FieldError>
          ) : null}
        </FieldRoot>
        <FieldRoot name="world-2d-longitude" invalid={Boolean(visibleLngError)}>
          <FieldLabel>Longitude</FieldLabel>
          <Input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 106.660172"
            value={longitudeDraft}
            aria-label="Longitude"
            onChange={(event) => updateDraft("lng", event.currentTarget.value)}
            onBlur={() => setTouched((prev) => (prev.lng ? prev : { ...prev, lng: true }))}
          />
          <FieldDescription>Decimal degrees · −180 to 180</FieldDescription>
          {visibleLngError ? (
            <FieldError match={true} role="alert">
              {visibleLngError}
            </FieldError>
          ) : null}
        </FieldRoot>
      </div>
      {validatedDatasetCenter?.valid ? (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={useDatasetCenter}>
            Use dataset center
          </Button>
        </div>
      ) : null}
    </section>
  );
}
