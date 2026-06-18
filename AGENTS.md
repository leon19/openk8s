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

## Testing

Tests are plain `bun:test` files under `__tests__/`. When fixing a bug, add a regression test in the relevant test file. Existing coverage: `app-state`, `utils`, `inspector-tokens`, `k8s-format`, `resource-detail-builder`, `resource-parser`, `kubectl-helpers`, `metrics-utils`, `spawn-utils`.
