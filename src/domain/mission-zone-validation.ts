import { isValidRing, pointInRing, pointOnOrInsideRing, polylineIntersectsRing, segmentWithinRingUnion } from './area-scan'
import { avoidBaseM, avoidTopM, isAuthoredWaypoint } from './avoid-detour'
import { zoneKindOf, type AvoidZone, type StudioMission, type ValidationIssue } from './mission-types'

export function validateZoneRules(mission: StudioMission): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const routeLine = [...mission.waypoints]
  const inclusions: AvoidZone[] = []
  const noLandings: AvoidZone[] = []
  for (const zone of mission.avoids) {
    const kind = zoneKindOf(zone)
    const label = kind === 'inclusion' ? 'Inclusion zone' : kind === 'noLanding' ? 'No landing zone' : 'Exclusion zone'
    if (!isValidRing(zone.points)) {
      issues.push({ id: `zone-${zone.id}`, level: 'error', message: `${label} “${zone.label}” needs a closed polygon with 3 or more non-crossing vertices.`, target: { kind: 'avoid', id: zone.id } })
      continue
    }
    if (kind === 'inclusion') { inclusions.push(zone); continue }
    if (kind === 'noLanding') { noLandings.push(zone); continue }
    const top = avoidTopM(zone)
    if (top <= 0) continue
    const base = avoidBaseM(zone)
    let insideBlocked = false
    for (const wp of mission.waypoints) {
      if (!isAuthoredWaypoint(wp) || wp.z > top || wp.z < base || !pointInRing({ x: wp.x, y: wp.y }, zone.points)) continue
      issues.push({ id: `avoid-inside-${zone.id}-${wp.id}`, level: 'error', message: `Waypoint ${wp.seq} is inside Exclusion volume “${zone.label}” below ${top.toFixed(1)} m. Move it outside the footprint or above that altitude. Authored route preserved.`, target: { kind: 'waypoint', id: wp.id } })
      insideBlocked = true
    }
    const crossesVolume = routeLine.some((point) => point.z <= top && point.z >= base && pointInRing(point, zone.points)) || routeLine.slice(1).some((point, index) => {
      const previous = routeLine[index]
      return Math.min(previous.z, point.z) <= top && Math.max(previous.z, point.z) >= base && polylineIntersectsRing([{ x: previous.x, y: previous.y }, { x: point.x, y: point.y }], zone.points)
    })
    if (crossesVolume && !insideBlocked) issues.push({ id: `avoid-x-${zone.id}`, level: 'error', message: `Route enters Exclusion volume “${zone.label}” or its ${(zone.clearanceM ?? 2).toFixed(1)} m clearance. Move route or resize zone.`, target: { kind: 'avoid', id: zone.id } })
  }
  if (inclusions.length) {
    const rings = inclusions.map((zone) => zone.points)
    const routePoints = [mission.spawn, ...mission.waypoints]
    if (mission.returnHomeOnEnd && mission.waypoints.length) routePoints.push(mission.spawn)
    let invalid = routePoints.some((point) => !rings.some((ring) => pointOnOrInsideRing(point, ring)))
    for (let index = 1; !invalid && index < routePoints.length; index += 1) invalid = !segmentWithinRingUnion(routePoints[index - 1], routePoints[index], rings)
    if (invalid) issues.push({ id: 'inclusion-flight-boundary', level: 'error', message: 'Home and every flight leg must stay inside the Inclusion zones.', target: { kind: 'avoid', id: inclusions[0].id } })
  }
  const landingZone = mission.returnHomeOnEnd && noLandings.find((zone) => pointOnOrInsideRing(mission.spawn, zone.points))
  if (landingZone) issues.push({ id: `no-landing-home-${landingZone.id}`, level: 'error', message: `Return Home lands inside No landing zone “${landingZone.label}”. Move Home or disable Return Home.`, target: { kind: 'avoid', id: landingZone.id } })
  return issues
}
