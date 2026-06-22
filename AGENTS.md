# AGENTS.md

Guidance for AI agents (and humans) working in this repo.

## Project

openk8s is a terminal UI for Kubernetes, built with React 19 + `@opentui/react` on Bun.
Source lives in `src/`. Tests live next to the code under `__tests__/`.

## Commands

- Install: `npm install` (Bun runtime, npm for dep management)
- Run dev: `bun run dev`
- Run tests: `bun test`
- Run tests (watch): `bun run test:watch`
- Typecheck: `bun run typecheck` (runs `tsc --noEmit`)

Always run **both** `bun test` and `bun run typecheck` before considering work done. CI (`.github/workflows/test.yml`) runs `bun test` on push.

## TypeScript

- `tsconfig.json` enables `strict`, `noUncheckedIndexedAccess`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `verbatimModuleSyntax`.
- Prefer `import type { … }` for type-only imports (required by `verbatimModuleSyntax`).
- `noUncheckedIndexedAccess` widens array/record indexing to `T | undefined`; always guard or use `.find`/`.map`/`recordsOf` instead of bracket indexing.
- Don't reach for `as unknown as Record<string, unknown>`. Use the `asRecord`/`asString`/`asNumber`/`asBoolean`/`asArray`/`recordsOf` helpers from `src/lib/k8s/resource-parser.ts`.

## Conventions

- No comments unless asked.
- Named exports only. Thin module boundaries.
- React: hooks live in `src/app/hooks/`; keyboard handlers are split by concern under `src/app/hooks/keyboard/`. Shared key-matching helpers (`isUp`, `isDown`, `isSlash`) live in `src/app/hooks/keyboard/keys.ts`.
- K8s detail builders live in `src/lib/k8s/detail-builders/`; each exports `build<Kind>Sections(resource): ResourceDetailSection[]`.
- Theme tokens in `src/app/theme.ts`. Layout/polling constants in `src/app/constants.ts`. Shared overlay primitives (`DialogFrame`, `TextInput`, `KeyHintRow`) in `src/app/components/overlays/shared.tsx`.
- `"helmreleases"` kind: use `isHelmRelease(ref)` / `HELM_RELEASE_KIND` from `src/lib/kubectl/kubectl-helpers.ts` — don't inline the string.
- Child processes: use `startPersistentProcess` for long-lived kubectl children (logs/exec/port-forward/edit/helm) and `stopPersistentProcess`/`safeKill` to terminate. Never call `child.kill()` directly without guarding `ESRCH` — `safeKill` does this for you.
- Overlays: each overlay is a variant in `OverlayId` (in `src/lib/k8s/types.ts`), rendered via the ternary cascade in `app.tsx`. New overlays must be added to: `OverlayId` type, `OVERLAY_TITLES` map in `app.tsx`, `overlays/index.ts` exports, and a render branch in the overlay conditional. Keyboard handling goes in `use-app-keyboard.ts` (inline for simple overlays, or a dedicated handler in `src/app/hooks/keyboard/` for complex ones). `handleGenericEscape` and `handleOverlayNavigation` cover close + arrow keys generically — only add custom keys on top.
- Notifications: use the `useNotifications` hook (`src/app/hooks/use-notifications.ts`) for all toasts. `toast(tone, message, options?)` and `toastError(error, options?)` accept optional `ToastOptions` (`{ persistent?, actions? }`). Error toasts are persistent; others auto-dismiss after `TOAST_DURATION_MS` (4s). Action callbacks (e.g. retry) are passed via `actions: [{ label, onAction }]`. Kept in `ToastOptions` not on the `Notification` type — action callbacks are runtime-only and not persisted to history.
- Port forwards: `PortForwardsTray` was removed — active forwards are shown via `Shift+F` → `port-forward-list` overlay (uses `<select>` with X/C stop actions). Per-resource forward setup uses `F` → `port-forward` overlay. The overlay auto-closes when the last forward stops (side effect in `use-app-side-effects.ts`).
- Help overlay: `?` opens a scrollable two-column keyboard shortcuts reference (`src/app/components/overlays/help-overlay.tsx`). Two-column mode activates at ≥90 cols. When adding new shortcuts, update the `SECTIONS` arrays in that file.

## Testing

Tests are plain `bun:test` files under `__tests__/`. When fixing a bug, add a regression test in the relevant test file. Existing coverage: `app-state`, `utils`, `k8s-format`, `resource-detail-builder`, `resource-parser`, `kubectl-helpers`, `metrics-utils`, `spawn-utils`.
