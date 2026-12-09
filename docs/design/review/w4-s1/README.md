# W4-S1 device review (Door, Pane, Notebook, crisis card)

Date: 2026-12-07. Branch `ws/w4-s1-onboarding-chat`. Status: **no screenshots yet.**

## What ran

- The read-only `slowglass_api35` AVD on port 5560 crashed twice at boot on this host. The first try used the
  host GPU; the second used ANGLE and exited with a segfault (139). W1-S1 hit the same crash (see
  `../rig-spike.md`). No process was left running.
- Metro on port 8086 bundled the Android dev build (`apps/mobile/node_modules/expo-router/entry.bundle`,
  15.2 MB, HTTP 200). The bundle contains the onboarding flow, the Pane, the Notebook, the L0 automaton and
  the crisis card copy. Metro was stopped afterwards and the port is free.

## Before screenshots will show the real screens

The composition root (frozen, owned by O) does not yet pass the SQL driver to features. Until it does, every
W4 screen shows the "can't open your notebook" state on a device, though the crisis line still works. The
one-line change is in the PR body (`sql: p.driver`).

## To take the shots (anyone with a working emulator or phone)

```sh
emulator -avd slowglass_api35 -read-only -port 5560
cd apps/mobile && npx expo start --dev-client --port 8086
adb -s emulator-5560 reverse tcp:8086 tcp:8086
# Door → age → AI disclosure → consent → naming → Sitting → Pane; airplane mode for NET-01;
# a letter with "I want to die" for the crisis card; Bench → Notebook.
adb -s emulator-5560 exec-out screencap -p > docs/design/review/w4-s1/<screen>.png
```

The same flows are covered in RNTL: `features/onboarding/ui/onboarding-flow.test.tsx`,
`features/chat/ui/pane-screen.test.tsx`, `features/notebook/ui/notebook-screen.test.tsx` and
`shared/ui/crisis-card.test.tsx`.
