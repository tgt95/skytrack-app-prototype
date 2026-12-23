export interface DraftHoverValue<TPoint> {
  point: TPoint | null;
  nearStart: boolean;
}

export interface DraftHoverScheduler<TPoint> {
  schedule(value: DraftHoverValue<TPoint>): void;
  cancel(): void;
  activate(): void;
  dispose(): void;
}

type RequestFrame = (callback: FrameRequestCallback) => number;
type CancelFrame = (frame: number) => void;

export function createDraftHoverScheduler<TPoint>(
  publish: (value: DraftHoverValue<TPoint>) => void,
  requestFrame: RequestFrame = (callback) => requestAnimationFrame(callback),
  cancelFrame: CancelFrame = (frame) => cancelAnimationFrame(frame),
): DraftHoverScheduler<TPoint> {
  let frame: number | null = null;
  let latest: DraftHoverValue<TPoint> | null = null;
  let generation = 0;
  let disposed = false;

  const cancel = () => {
    generation += 1;
    latest = null;
    if (frame !== null) cancelFrame(frame);
    frame = null;
  };

  return {
    schedule(value) {
      if (disposed) return;
      latest = value;
      if (frame !== null) return;

      const scheduledGeneration = generation;
      frame = requestFrame(() => {
        if (disposed || scheduledGeneration !== generation) return;
        frame = null;
        const valueToPublish = latest;
        latest = null;
        if (valueToPublish) publish(valueToPublish);
      });
    },
    cancel,
    activate() {
      disposed = false;
    },
    dispose() {
      if (disposed) return;
      cancel();
      disposed = true;
    },
  };
}
