# Hollis's world (SPEC-036)

`kit.ts` is plain three.js: `buildHollis()`, `buildGlasshouse({ timeOfDay })` and `createHollisScene()` that
puts them together with a camera rig and tap hit test. `hollis-world.tsx` mounts it natively:

```tsx
import { HollisWorld } from '../../src/shared/world/index';

<HollisWorld
  pose="wave" // idle | wave | happy | listening | writing | sitting | sleepy
  timeOfDay={timeOfDayForHour(hour)} // morning | afternoon | evening | night
  active={useStageActive()} // false while the screen is not focused
  onHollisTap={() => haptics.light()}
  label={t('home.hollisLabel', { name })}
/>;
```

`wave` and `happy` play once and return to the pose underneath, so a screen can keep `pose="sitting"` and
fire a one-shot by setting `happy` and, in a later render (an effect or the next event), setting `sitting` back:
the one-shot still plays to its end, and setting `happy` again replays it. Setting both in one handler is batched
into a single render, so only `sitting` lands and nothing plays. Taps on the scene make him look there; taps on him also call `onHollisTap`. The browser harness lives in `preview/` (see its README).

## Swapping the current Hollis uses over

Each swap is one import plus props; none is done in this slice (the files belong to their features' sessions).

| Where                                                              | Today                                                        | With HollisWorld                                                                                                                                                                                   |
| ------------------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home (`app/(home)/index.tsx`)                                      | `LiveHollis` from `shared/ui/hollis-3d` in the arched window | `<HollisWorld active={active} timeOfDay={timeOfDayForHour(hour)} pose={hour >= 22 \|\| hour < 5 ? 'sleepy' : 'idle'} letterWaiting={hasUnreadLetter} />`; first visit of the day plays `wave` once |
| Meet Hollis (`features/onboarding`, 2D `HollisFigure` pose `wave`) | 2D figure waves                                              | `<HollisWorld pose="wave" framing="hollis" />`; keep the 2D figure as the error-boundary fallback                                                                                                  |
| Sit with Hollis (`features/sit`, `HollisFigure` `idle` → `happy`)  | 2D figure                                                    | `pose="sitting"` while the sit runs, `happy` at the end; `wave` at the start screen                                                                                                                |
| Celebration (end of a sit)                                         | 2D `happy`                                                   | `pose="happy"` once, then `sitting`/`idle`                                                                                                                                                         |
| Pane while typing                                                  | none                                                         | `pose="listening"` while the composer has focus, `writing` while a reply is being drafted                                                                                                          |

Keep the 2D `HollisFigure` as the fallback inside each caller's error boundary (GL context lost, very old GPU)
and for reduce-data modes; `HollisWorld` already honours reduce motion itself.

## Cost

Measured in the preview at the default framing, afternoon, shadows on (numbers in the PR): draw calls include
the shadow pass. On a weak GPU pass `shadows={false}`: the sun's shadow map goes and Hollis gets a blob shadow.
