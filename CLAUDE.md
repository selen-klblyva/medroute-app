# CLAUDE.md — MedRoute

The source of truth is `docs/SPEC.md`; visual source of truth is `docs/DESIGN_SYSTEM.md` + `docs/design/`. Monorepo layout: `backend/` (FastAPI), `web/` (Next.js), `mobile/` (Expo).

## Preamble (applies to every task)
- Environment: Windows PowerShell. Python: `py -3.12` (NOT 3.14); venv `backend\.venv`. If activation is blocked use `backend\.venv\Scripts\python.exe -m ...`. Windows-compatible commands only (no bash syntax).
- Read CLAUDE.md and docs/SPEC.md first. For ANY UI task ALSO read docs/DESIGN_SYSTEM.md and open the specific design images named in the task (docs/design/01..04). Rules in SPEC §2 override the mockups; the deviations are listed in DESIGN_SYSTEM.md §Deviations.
- FIDELITY PROTOCOL (non-negotiable): the UI must be visually identical to the mockups in docs/design: same layout, region order, colours, radii, shadows, icons, label text, spacing proportions, and the official logo files (`web/public/design/logo.png`, `logo-icon.png`, built from docs/design by `scripts/design_assets.py`; never redrawn). Only the listed Deviations may differ. A screen is NOT done until it has been screenshotted with Playwright, put side by side with the reference image, every visible difference listed, and fixed. Report the final side-by-side image path.
- Work in small verifiable steps. Do not ask questions; decide, and list assumptions at the end (only exception: ask before a large refactor).
- End every task with: files changed, verified vs NOT verified (max 15 lines), commit (feature branch only), exact `git push` command + PR title.

## Key product rules (details in SPEC §2)
- The system only RECOMMENDS. The dispatcher confirms the ambulance and the hospital. NEVER auto-dispatch. "Sürətli təsdiq" = one-click confirm.
- Two stages: ambulance dispatch never waits for hospital selection.
- Every state change goes through ONE `transition()` function, which writes an `incident_event`.
- Hospital freshness: "son yenilənmə"; data older than 15 min → yellow/red + ranking penalty.
- Hospitals never see the patient's name or phone. Patient-data reads write an `access_log`. Consent gates the medical profile.
- The UI says "Smart Recommendation", never "AI". Rule-based scoring with reasons.
- No WebSocket (poll every 1.5 s), no paid APIs, no external routing; positions come from time along precomputed polylines.
- All data is simulated: the footer "Demo məlumatları — real 103 məlumatı deyil" and a "DEMO" badge on hospitals. az (default) + en.
- Use the canonical scenario values (SPEC §6) EXACTLY everywhere.

## Tech rules
- Leaflet components: `dynamic(() => import(...), { ssr: false })`, with a plain grid fallback if tiles fail. The mobile map is an SVG schematic with no external map dependency.
- Seeded history uses fixed canonical times; live incidents use real timestamps. Never mix them in one timeline.
- Mobile first-aid tips: generic, non-diagnostic, marked "ümumi məlumat", in ONE constants file (`mobile/constants/firstAid.ts`).
- Do not rewrite files outside the current task. Do not ask questions; ask only before a large refactor.

## Token efficiency rules
- UI work: read docs/DESIGN_SYSTEM.md and open the images named in the task. After building a screen, take a Playwright screenshot (web: 1920x1080 and 1366x768; mobile: expo web at 390x844), compare side-by-side with the reference, list differences, fix, repeat until ≤ minor diffs.
- Non-UI work: do not open the design images.
- Read only the files needed for the task; use targeted search (grep) instead of opening whole files or directories.
- Never print large files, full logs, or full test output. Show only failing lines plus a one-line summary.
- Do not repeat code back in chat. After editing, report: files changed, what was verified, and what was not (max 15 lines).
- While developing, run only relevant tests; run the full suite once at the end of a task.
- Do not install packages or scaffold with heavy generators if a minimal manual file works.
- Plan in at most 8 bullet lines before coding. No long essays.
- Quality is not negotiable: verify every requirement of the task against SPEC.md before saying "done".

## Git workflow
- Work only on the current feature branch. Never commit to `main`.
- Small commits with conventional messages (`feat:`, `fix:`, `docs:`, `chore:`).
- Never commit `.env`, secrets, databases (`*.db`, `*.sqlite`), or `node_modules`.
- After finishing a task: run tests, commit, then give the exact `git push` command and PR title.

## Task template
```
Read CLAUDE.md and docs/SPEC.md (UI task: also docs/DESIGN_SYSTEM.md +
images <01..04>). Task: <one sentence>. Requirements: <short list>.
Done when: <check> (UI: side-by-side screenshot vs reference, ≤ minor
diffs). Then: run relevant tests, list verified vs not verified, commit.
```

## Mobile
- Mobile: use the latest Expo SDK compatible with the current Expo Go (check before installing).
