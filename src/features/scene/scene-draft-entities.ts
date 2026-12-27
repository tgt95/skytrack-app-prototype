import type { Entity, Viewer } from "cesium";

type CesiumNS = typeof import("cesium");
type DraftEntityOptions = Parameters<Viewer["entities"]["add"]>[0];

export interface DraftSyncContext {
  activeIds: Set<string>;
}

const entityOptionKeys = new WeakMap<Entity, Set<string>>();
const GRAPHIC_KEYS = new Set(["billboard", "ellipse", "label", "point", "polygon", "polyline", "wall"]);

export function beginDraftEntitySync(): DraftSyncContext {
  return { activeIds: new Set() };
}

function normalizeDraftValues(Cesium: CesiumNS, value: unknown, key = ""): unknown {
  if (key === "hierarchy" && Array.isArray(value)) return new Cesium.PolygonHierarchy(value);
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([childKey, child]) => [childKey, normalizeDraftValues(Cesium, child, childKey)]),
  );
}

function propertyValue(Cesium: CesiumNS, value: unknown, now: import("cesium").JulianDate): unknown {
  if (!value || typeof value !== "object") return value;
  const isKnownConstant = value instanceof Cesium.ConstantProperty || value instanceof Cesium.ConstantPositionProperty;
  const property = value as { getValue?: (time: unknown) => unknown };
  return isKnownConstant && typeof property.getValue === "function" ? property.getValue(now) : value;
}

function equivalentValue(Cesium: CesiumNS, current: unknown, next: unknown, now: import("cesium").JulianDate): boolean {
  if (Object.is(current, next)) return true;
  if (current instanceof Cesium.ColorMaterialProperty && next instanceof Cesium.Color) {
    const currentColor = current.color?.getValue(now);
    return currentColor instanceof Cesium.Color && Cesium.Color.equals(currentColor, next);
  }
  if (current instanceof Cesium.PolylineDashMaterialProperty && next instanceof Cesium.PolylineDashMaterialProperty) {
    return current.equals(next);
  }
  const left = propertyValue(Cesium, current, now);
  if (Object.is(left, next)) return true;
  if (!left || !next || typeof left !== "object" || typeof next !== "object") return false;
  if (Array.isArray(left) || Array.isArray(next)) {
    return (
      Array.isArray(left) &&
      Array.isArray(next) &&
      left.length === next.length &&
      left.every((value, index) => equivalentValue(Cesium, value, next[index], now))
    );
  }
  if (left instanceof Cesium.Cartesian3 && next instanceof Cesium.Cartesian3) {
    return Cesium.Cartesian3.equals(left, next);
  }
  if (left instanceof Cesium.Cartesian2 && next instanceof Cesium.Cartesian2) {
    return Cesium.Cartesian2.equals(left, next);
  }
  if (left instanceof Cesium.Color && next instanceof Cesium.Color) return Cesium.Color.equals(left, next);
  if (left instanceof Cesium.PolygonHierarchy) {
    const hierarchy = next instanceof Cesium.PolygonHierarchy ? next : null;
    return (
      hierarchy !== null &&
      equivalentValue(Cesium, left.positions, hierarchy.positions, now) &&
      equivalentValue(Cesium, left.holes, hierarchy.holes, now)
    );
  }
  const a = left as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(next)) return false;
  const leftKeys = Object.keys(a);
  const rightKeys = Object.keys(b);
  if (leftKeys.length === 0) return false;
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.hasOwn(b, key) && equivalentValue(Cesium, a[key], b[key], now))
  );
}

function applyEntityOptions(Cesium: CesiumNS, entity: Entity, options: Omit<DraftEntityOptions, "id">): void {
  const target = entity as unknown as Record<string, unknown>;
  const now = Cesium.JulianDate.now();
  for (const [key, value] of Object.entries(options)) {
    const current = target[key];
    if (
      GRAPHIC_KEYS.has(key) &&
      current &&
      typeof current === "object" &&
      value &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      const graphic = current as Record<string, unknown>;
      for (const [property, nextValue] of Object.entries(value)) {
        if (!equivalentValue(Cesium, graphic[property], nextValue, now)) graphic[property] = nextValue;
      }
    } else if (!equivalentValue(Cesium, current, value, now)) {
      target[key] = value;
    }
  }
}

export function markDraftEntitiesActive(sync: DraftSyncContext, ids: readonly string[]): void {
  for (const id of ids) sync.activeIds.add(id);
}

export function syncDraftEntity(
  context: DraftSyncContext,
  viewer: Viewer,
  Cesium: CesiumNS,
  options: DraftEntityOptions,
): Entity {
  const id = options.id;
  if (typeof id !== "string") throw new Error("Draft scene entities require a stable string ID");
  context.activeIds.add(id);
  const existing = viewer.entities.getById(id);
  const entity = existing ?? viewer.entities.add({ id });
  const { id: _id, ...entityOptions } = options;
  const next = normalizeDraftValues(Cesium, entityOptions) as Omit<DraftEntityOptions, "id">;
  if (existing) {
    const target = entity as unknown as Record<string, unknown>;
    for (const key of entityOptionKeys.get(entity) ?? []) {
      if (!(key in next)) target[key] = undefined;
    }
  }
  applyEntityOptions(Cesium, entity, next);
  entityOptionKeys.set(entity, new Set(Object.keys(next)));
  return entity;
}

export function finishDraftEntitySync(context: DraftSyncContext, viewer: Viewer): void {
  for (const entity of Array.from(viewer.entities.values)) {
    if (
      (entity.id === "ms-draw-plane" ||
        entity.id.startsWith("ms-draw-plane-grid-") ||
        entity.id.startsWith("ms-pending-")) &&
      !context.activeIds.has(entity.id)
    ) {
      viewer.entities.remove(entity);
    }
  }
}
