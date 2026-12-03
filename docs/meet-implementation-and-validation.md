# Embedded Meet: frontend scope and validation

Prepared for review on 2026-12-03. Functional observations and the last complete frontend gate were recorded on 2026-12-02.

## Delivered UI

Project Meet uses the existing admin shell, authentication/BFF and UI primitives. It includes meeting creation/list/filter/cursor pagination, prejoin device preview and live presence; microphone/camera/speaker selection and speaker test; LiveKit audio/video, screen sharing, equal paginated grids, pin/speaker mode, participant status, raised hands, ephemeral chat, library-image reactions, invite copy, device settings, fullscreen, host end and ordinary leave.

Shared content fills the stage with its original aspect ratio. A separate control opens only the shared stage fullscreen. Members can be revealed by the disclosure or downward wheel in a compact translucent dock; one-page strips omit pagination. At low height the dock becomes a name row. The call and chat panel can scroll so controls are reachable in short windows. Responsive behavior, permission/query errors, reconnect states and keyboard/focus handling are included.

## Media and assistant boundaries

Browser media is provided by `livekit-client` rather than a custom WebRTC engine. Adaptive stream, dynacast, VP8 simulcast and explicit track subscription are enabled. Remote audio stays subscribed; camera subscriptions follow the visible page, with one focused shared screen. Capture targets 720p/30 with lower 180p/360p layers; these are configured targets, not guaranteed decoded resolutions.

The room policy is 50 humans plus one server-authorized assistant. The fixed assistant name is **Javis**, identity `javis` (called Jarvis in planning). Host invite/remove and unavailable private/shared views are implemented. `brainConnected:false` is explicit: this PR does not implement an LLM, document reasoning, STT/TTS, wake-word detection or realtime AI answers.

The feature depends on the companion DATN-BE Meet API/worker PR and its separate guarded database migration PR. Apply the original schema and subsequent 50-human capacity migration before enabling the backend. The backend validates org/project membership, host permissions and media admission; UI controls are not authorization enforcement.

## Validation and limits

- Final `npm run check` passed: **219 test files / 1,616 tests**, lint, TypeScript and production build. The gate includes the final short-window Room/SidePanel CSS; subsequent frontend changes are documentation only.
- Actual desktop browser observations include remote webcam/tab/window capture, native Stop sharing, separate share fullscreen, equal grids/pagination with 12 quiet authenticated participants, presence, chat, all six library reactions, raised hands, devices, clipboard, host leave/rejoin/end and a recoverable 35-second LiveKit interruption.
- Inspected wide/narrow light/dark screenshots and final short-window screenshots accompany the local QA ledger. At the final small-window check, share controls remained within the 100px stage; scrolling reached the chat composer/Send and Close, sending cleared the draft and closing restored toolbar focus.
- Exact 320px geometry is component-tested; native mobile browsers, multiple physical input/output devices and an independent human listening assessment remain unverified. The final CSS-only send follow-up observed the local log, not newly measured remote delivery.
- Capacity admission of 50 human RTC peers plus one agent passed in the companion integration; **stable ten-client or fifty-camera latency has not passed**. The failed native load scripts do not run this React UI. Full measured results and the 2-vCPU assumptions are documented in the backend `docs/meet-validation-2026-12-02.md` and `docs/meet-capacity-and-readiness.md`.

## Proposed 2-vCPU operating budget

There is no benchmark of the budgeted 2-vCPU server. With an assumed separate Linux SFU host, stable CPU availability, at least 4 GB RAM, adequate sustained network bandwidth, lower camera quality and at most four received cameras per client, the proposed initial scenarios to test are **one room of 8–10**, **two rooms of 4–5**, or **three rooms of 2–3** humans. These are alternative planning budgets across the whole node, not additive allowances, hard limits, deployed configuration or performance promises. AI inference, recording and competing product/database workloads are excluded.

The current application retains its 50-human policy and viewport-based camera pagination; it does not automatically enforce those proposed aggregate budgets. Stored/empty meeting count is different from active media-room concurrency. Review the backend capacity document before selecting an operating limit; fifty active cameras and the maximum concurrent-room count on 2 vCPU remain unverified.
