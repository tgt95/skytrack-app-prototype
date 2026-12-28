import {
  getMissionEnd,
  getMissionHomeDepartures,
  getMissionHomeReturns,
  getMissionLandingPoint,
  getMissionStart,
  groupMissionDroneHomes,
  groupMissionDroneLands,
} from "@/domain/mission-model";
import { enuToLngLat, missionDroneIdentityColor } from "./mission-scene-helpers";
import type { CommittedEntityContext } from "./committed-entity-context";
import {
  missionGroundElevation,
  missionRenderedHeight,
  missionWaypointRenderedHeight,
} from "./mission-ground-elevation";

/** Add Take-off point(s) and departure/return connectors. */
export function addHomeConnectorEntities({ viewer, Cesium, mission, origin, cssColor }: CommittedEntityContext): void {
  const home = mission.spawn;
  const landing = getMissionLandingPoint(mission) ?? home;
  const drones = mission.drones ?? [];
  const isMultiDrone = drones.length > 1;
  const landingGeo = enuToLngLat(landing.x, landing.y, origin);
  const renderedHeight = (point: { x: number; y: number; z: number }) =>
    missionRenderedHeight(viewer, Cesium, mission, origin, point);
  const renderedMissionPoint = (point: { x: number; y: number; z: number }) => {
    const waypoint = mission.waypoints.find(
      (candidate) => candidate.generatedByArea && Math.hypot(candidate.x - point.x, candidate.y - point.y) <= 0.05,
    );
    return waypoint
      ? missionWaypointRenderedHeight(viewer, Cesium, mission, origin, { ...waypoint, z: point.z })
      : renderedHeight(point);
  };

  const addHomeMarker = (
    id: string,
    point: { x: number; y: number },
    labelText: string,
    color: import("cesium").Color,
    entityName = labelText,
  ) => {
    const geo = enuToLngLat(point.x, point.y, origin);
    const elevation = missionGroundElevation(viewer, Cesium, mission, origin, point);
    viewer.entities.add({
      id,
      name: entityName,
      position: Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, elevation),
      point: {
        pixelSize: isMultiDrone ? 15 : 18,
        color,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 3,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: labelText,
        font: "700 11px sans-serif",
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: color.withAlpha(0.92),
        backgroundPadding: new Cesium.Cartesian2(7, 4),
        pixelOffset: new Cesium.Cartesian2(0, -25),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  };

  const homeGroups = groupMissionDroneHomes(mission);
  if (isMultiDrone) {
    homeGroups.forEach((group) => {
      const firstDrone = group.drones[0];
      const usePrimaryColor = group.drones.length === drones.length || group.includesPrimary;
      const color =
        group.drones.length > 1 && group.drones.length === drones.length
          ? cssColor("--primary", 1)
          : (firstDrone && missionDroneIdentityColor(Cesium, mission, firstDrone.id, 1)) ||
            (usePrimaryColor ? cssColor("--primary", 1) : cssColor("--primary", 1));
      const markerId = group.includesPrimary ? "ms-home-point" : `ms-home-point-${firstDrone?.id ?? group.key}`;
      addHomeMarker(markerId, group.point, group.label, color, group.description);
    });
  } else {
    addHomeMarker("ms-home-point", home, "TAKE-OFF", cssColor("--primary", 1), "Drone Take-off point");
  }

  const departures = getMissionHomeDepartures(mission);
  if (departures.length > 1 || (isMultiDrone && departures.length > 0)) {
    departures.forEach((departure) => {
      const depGround = { x: departure.home.x, y: departure.home.y, z: 0 };
      const depLaunch = {
        x: departure.home.x,
        y: departure.home.y,
        z: Math.max(0.8, mission.takeoffAltM),
      };
      const departurePoints = [depGround, depLaunch, departure.start].flatMap((point) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        const height = point === departure.start ? renderedMissionPoint(point) : renderedHeight(point);
        return [geo.lng, geo.lat, height];
      });
      const departureColor =
        missionDroneIdentityColor(Cesium, mission, departure.droneId, 0.88) ?? cssColor("--primary", 0.72);
      viewer.entities.add({
        id: `ms-home-departure-${departure.droneId}`,
        name: `${departure.droneName} Take-off to mission start`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(departurePoints),
          width: 2.5,
          material: new Cesium.PolylineDashMaterialProperty({
            color: departureColor,
            dashLength: 12,
          }),
          arcType: Cesium.ArcType.NONE,
        },
      });
    });
  } else {
    const singleDeparture = departures[0];
    const depHome = singleDeparture?.home ?? home;
    const homeGround = { x: depHome.x, y: depHome.y, z: 0 };
    const homeLaunch = {
      x: depHome.x,
      y: depHome.y,
      z: Math.max(0.8, mission.takeoffAltM),
    };
    const missionStart = singleDeparture?.start ?? getMissionStart(mission);
    const departurePoints = [homeGround, homeLaunch, missionStart].flatMap((point) => {
      const geo = enuToLngLat(point.x, point.y, origin);
      const height = point === missionStart ? renderedMissionPoint(point) : renderedHeight(point);
      return [geo.lng, geo.lat, height];
    });
    const departureColor =
      (singleDeparture && missionDroneIdentityColor(Cesium, mission, singleDeparture.droneId, 0.82)) ||
      cssColor("--primary", 0.72);
    viewer.entities.add({
      id: "ms-home-departure",
      name: "Take-off to mission start",
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights(departurePoints),
        width: 2.5,
        material: new Cesium.PolylineDashMaterialProperty({
          color: departureColor,
          dashLength: 12,
        }),
        arcType: Cesium.ArcType.NONE,
      },
    });
  }
  const addLandMarker = (
    id: string,
    point: { x: number; y: number },
    labelText: string,
    color: import("cesium").Color,
    entityName = labelText,
  ) => {
    const geo = enuToLngLat(point.x, point.y, origin);
    const elevation = missionGroundElevation(viewer, Cesium, mission, origin, point);
    viewer.entities.add({
      id,
      name: entityName,
      position: Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, elevation),
      point: {
        pixelSize: isMultiDrone ? 14 : 16,
        color,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 3,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: labelText,
        font: "700 10px sans-serif",
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
        backgroundColor: color.withAlpha(0.92),
        backgroundPadding: new Cesium.Cartesian2(6, 3),
        pixelOffset: new Cesium.Cartesian2(0, -23),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  };

  const landGroups = groupMissionDroneLands(mission);
  if (landGroups.length > 0) {
    landGroups.forEach((group) => {
      const firstDrone = group.drones[0];
      const color =
        group.drones.length > 1 && group.drones.length === drones.length
          ? cssColor("--success", 1)
          : !isMultiDrone
            ? cssColor("--success", 1)
            : (firstDrone && missionDroneIdentityColor(Cesium, mission, firstDrone.id, 1)) || cssColor("--success", 1);
      const markerId = group.includesPrimary ? "ms-home-safe-landing" : `ms-land-point-${firstDrone?.id ?? group.key}`;
      addLandMarker(markerId, group.point, group.label, color, group.description);
    });
  }

  const lastMissionPoint = getMissionEnd(mission);
  const returns = getMissionHomeReturns(mission);
  const shouldRenderReturn = (hasCustomLand: boolean) => mission.returnHomeOnEnd || hasCustomLand;
  if (returns.length > 1 || (isMultiDrone && returns.length > 0)) {
    returns.forEach((ret) => {
      if (!shouldRenderReturn(ret.hasCustomLand)) return;
      const endHeight = renderedMissionPoint(ret.end);
      const returnPoints = [
        ret.end,
        { x: ret.landing.x, y: ret.landing.y, z: ret.end.z },
        { x: ret.landing.x, y: ret.landing.y, z: 0 },
      ].flatMap((point, index) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        const height = index < 2 ? endHeight : renderedHeight(point);
        return [geo.lng, geo.lat, height];
      });
      const returnColor =
        missionDroneIdentityColor(Cesium, mission, ret.droneId, 0.78) ??
        cssColor(ret.hasCustomLand ? "--success" : "--primary", 0.72);
      viewer.entities.add({
        id: `ms-home-return-${ret.droneId}`,
        name: ret.hasCustomLand ? `${ret.droneName} return to Land point` : `${ret.droneName} return to Take-off`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(returnPoints),
          width: 2.5,
          material: new Cesium.PolylineDashMaterialProperty({
            color: returnColor,
            dashLength: 12,
          }),
          arcType: Cesium.ArcType.NONE,
        },
      });
    });
  } else if (lastMissionPoint && (mission.returnHomeOnEnd || landGroups.length > 0)) {
    if (landGroups.length === 0 && (landing.x !== home.x || landing.y !== home.y)) {
      viewer.entities.add({
        id: "ms-home-safe-landing",
        name: "Safe return landing point",
        position: Cesium.Cartesian3.fromDegrees(
          landingGeo.lng,
          landingGeo.lat,
          renderedHeight({ x: landing.x, y: landing.y, z: 0.8 }),
        ),
        point: {
          pixelSize: 16,
          color: cssColor("--success", 1),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 3,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: "LAND",
          font: "700 10px sans-serif",
          fillColor: Cesium.Color.WHITE,
          showBackground: true,
          backgroundColor: cssColor("--success", 0.92),
          backgroundPadding: new Cesium.Cartesian2(6, 3),
          pixelOffset: new Cesium.Cartesian2(0, -23),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }
    const returnLanding = returns[0]?.landing ?? landing;
    const endHeight = renderedMissionPoint(lastMissionPoint);
    const homeReturn = [
      { x: lastMissionPoint.x, y: lastMissionPoint.y, z: lastMissionPoint.z },
      { x: returnLanding.x, y: returnLanding.y, z: lastMissionPoint.z },
      { x: returnLanding.x, y: returnLanding.y, z: 0 },
    ].flatMap((point, index) => {
      const geo = enuToLngLat(point.x, point.y, origin);
      return [geo.lng, geo.lat, index < 2 ? endHeight : renderedHeight(point)];
    });
    viewer.entities.add({
      id: "ms-home-return",
      name:
        returnLanding.x !== home.x || returnLanding.y !== home.y
          ? "Mission end to landing point"
          : "Mission end to Take-off",
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights(homeReturn),
        width: 2.5,
        material: new Cesium.PolylineDashMaterialProperty({
          color: cssColor(returns[0]?.hasCustomLand ? "--success" : "--primary", 0.72),
          dashLength: 12,
        }),
        arcType: Cesium.ArcType.NONE,
      },
    });
  }
}
