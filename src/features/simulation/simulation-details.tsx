import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from 'skytrack-ui/accordion'
import { Progress, ProgressIndicator, ProgressTrack } from 'skytrack-ui/progress'
import {
  equivalentWindSpeedFromForce,
  MISSION_DRONE_COLOR_HEX,
  windEnvironmentOf,
  type StudioMission
} from '@/domain/mission-model'
import type { SimDroneTelemetry, SimPlan, SimSettings, SimStatus } from './simulation-types'
import { droneStatusTextClass } from './simulation-status-appearance'
import {
  distanceToDisplay,
  distanceUnit,
  formatDistance,
  speedToDisplay,
  speedUnit,
  useMeasurementSystem
} from '@/shared/measurement-units'

export interface SimulationDetailsProps {
  mission: StudioMission
  plan: SimPlan
  telemetry: SimDroneTelemetry[]
  status: SimStatus
  simT: number
  totalT: number
  runIndex: number
  settings: SimSettings
}

export default function SimulationDetails ({
  mission,
  plan,
  telemetry,
  status,
  simT,
  totalT,
  runIndex,
  settings
}: SimulationDetailsProps) {
  const unitSystem = useMeasurementSystem()
  const wind = windEnvironmentOf(mission)
  const windSpeedMS = wind.controlBy === 'force' ? equivalentWindSpeedFromForce(wind.forceN) : wind.speedMS
  const running = status === 'running'
  const paused = status === 'paused'
  const pct = totalT > 0 ? Math.min(100, (simT / totalT) * 100) : 0
  const currentTelemetry =
    telemetry.find(drone => drone.status === 'running' || drone.status === 'paused') ?? telemetry[0]
  const currentSeq = currentTelemetry?.targetSeq ?? null
  return (
    <>
      {telemetry.length > 1 ? (
        <section className='flex flex-col gap-4 border-b border-border p-4' aria-label='Per-drone progress'>
          <div className='text-lg font-medium'>Drone progress</div>
          <ul className='m-0 flex list-none flex-col gap-4 p-0' data-testid='ms-sim-drone-progress-list'>
            {telemetry.map(drone => (
              <li className='flex min-w-0 flex-col gap-1.5' key={drone.droneId} data-testid='ms-sim-drone-progress'>
                <div className='flex min-w-0 items-center gap-2 text-xs'>
                  <span
                    className='size-2 shrink-0 rounded-full'
                    style={{
                      backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken as keyof typeof MISSION_DRONE_COLOR_HEX]
                    }}
                    aria-hidden='true'
                  />
                  <span className='min-w-0 flex-1 truncate font-medium'>{drone.droneName}</span>
                  <span className={`shrink-0 text-xs sub-heading ${droneStatusTextClass(drone.status)}`}>
                    {drone.status}
                  </span>
                  <span className='shrink-0 tabular-nums'>{Math.round(drone.progressPct)}%</span>
                </div>
                <Progress value={drone.progressPct} aria-label={`${drone.droneName} progress`}>
                  <ProgressTrack>
                    <ProgressIndicator />
                  </ProgressTrack>
                </Progress>
                <p className='text-xs text-muted-foreground'>
                  {formatDistance((drone.totalDist * drone.progressPct) / 100, unitSystem)} of{' '}
                  {formatDistance(drone.totalDist, unitSystem)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Accordion
        aria-label='Route details'
        multiple
        defaultValue={['route']}
        // className='px-4'
      >
        <AccordionItem value='route'>
          <AccordionHeader>
            <AccordionTrigger className='text-base font-semibold px-4'>
              Route — {mission.waypoints.length} waypoints
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel className='px-4 pb-3'>
            <Progress value={pct} aria-label='Route progress' className='my-3'>
              <ProgressTrack>
                <ProgressIndicator />
              </ProgressTrack>
            </Progress>
            <p className='m-0 text-sm text-muted-foreground leading-[1.5]' data-testid='ms-route-progress'>
              {pct.toFixed(0)}% · {formatDistance(plan.totalDist, unitSystem)} · run {runIndex + 1}/{settings.runTimes}
            </p>
            <ol
              className='[list-style:none] mt-4 flex flex-col gap-0 overflow-y-auto border border-border rounded-(--radius) bg-card-nested'
              data-testid='ms-route-list'
            >
              {mission.waypoints.map(wp => (
                <li
                  key={wp.id}
                  className={[
                    currentSeq === wp.seq && (running || paused) ? 'is-active' : '',
                    'flex flex-col gap-px px-3 py-2 border-b border-border text-sm [&.is-active]:text-base [&.is-active]:bg-accent [&.is-active]:text-primary'
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-testid='ms-route-item'
                >
                  <span className='font-medium'>
                    {wp.seq} — ({distanceToDisplay(wp.x, unitSystem).toFixed(1)},{' '}
                    {distanceToDisplay(wp.y, unitSystem).toFixed(1)}, {distanceToDisplay(wp.z, unitSystem).toFixed(1)}{' '}
                    {distanceUnit(unitSystem)})
                  </span>
                  {wp.actions.length > 0 ? (
                    <span className='text-xs text-muted-foreground'>{wp.actions.map(a => a.label).join(' · ')}</span>
                  ) : null}
                </li>
              ))}
            </ol>
            <div className='mt-2 text-sm text-muted-foreground leading-[1.5]'>
              END — {mission.returnHomeOnEnd ? 'Return home' : 'Land in place'}
            </div>
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
      {/* <p className="px-4 text-xs text-muted-foreground">
        {settings.runTimes}× run · {settings.speedFactor.toFixed(2).replace(/\.?0+$/, "")}× speed ·{" "}
        {wind.enabled ? `wind ${speedToDisplay(windSpeedMS, unitSystem)} ${speedUnit(unitSystem)} · ` : "wind off · "}
        {settings.reducedMotion ? "reduced motion" : "full motion"}
        {settings.mockFailureAtSeq > 0 ? ` · failure at WP ${settings.mockFailureAtSeq}` : ""}
      </p> */}
    </>
  )
}
