import type { MissionInsightSample } from "./mission-insights-data";
import {
  asRecord,
  numberValue,
  reportArtifacts,
  type JsonRecord,
} from "./mission-insights-report-data";

export type FlightCoordinateOrigin = {
  latitudeDeg: number;
  longitudeDeg: number;
};

const EARTH_RADIUS_METERS = 6_378_137;

export function flightCoordinateOrigin(
  report: JsonRecord,
  sample: MissionInsightSample,
): FlightCoordinateOrigin | null {
  const gpsCapture = reportArtifacts(report).find((artifact) => {
    const metadata = asRecord(artifact.metadata);
    const file = asRecord(metadata.file);
    const pose = asRecord(metadata.capture_pose);
    return (
      numberValue(file.latitude_deg) !== null &&
      numberValue(file.longitude_deg) !== null &&
      numberValue(pose.x_m) !== null &&
      numberValue(pose.y_m) !== null
    );
  });

  if (gpsCapture) {
    const metadata = asRecord(gpsCapture.metadata);
    const file = asRecord(metadata.file);
    const pose = asRecord(metadata.capture_pose);
    const captureLatitude = numberValue(file.latitude_deg)!;
    const captureLongitude = numberValue(file.longitude_deg)!;
    const eastOffset = numberValue(pose.x_m)!;
    const northOffset = numberValue(pose.y_m)!;
    const latitudeDeg =
      captureLatitude - (northOffset / EARTH_RADIUS_METERS) * (180 / Math.PI);
    const longitudeDeg =
      captureLongitude -
      (eastOffset /
        (EARTH_RADIUS_METERS * Math.cos((latitudeDeg * Math.PI) / 180))) *
        (180 / Math.PI);

    return { latitudeDeg, longitudeDeg };
  }

  return sample.coordinateOrigin ?? null;
}

export function localMetersToLatLon(
  eastMeters: number,
  northMeters: number,
  origin: FlightCoordinateOrigin,
) {
  const latitudeDeg =
    origin.latitudeDeg + (northMeters / EARTH_RADIUS_METERS) * (180 / Math.PI);
  const longitudeDeg =
    origin.longitudeDeg +
    (eastMeters /
      (EARTH_RADIUS_METERS * Math.cos((origin.latitudeDeg * Math.PI) / 180))) *
      (180 / Math.PI);

  return { latitudeDeg, longitudeDeg };
}

export function formatLatLon(latitudeDeg: number, longitudeDeg: number) {
  const latitudeHemisphere = latitudeDeg < 0 ? "S" : "N";
  const longitudeHemisphere = longitudeDeg < 0 ? "W" : "E";
  return `Lat ${Math.abs(latitudeDeg).toFixed(6)}° ${latitudeHemisphere} · Lon ${Math.abs(longitudeDeg).toFixed(6)}° ${longitudeHemisphere}`;
}
