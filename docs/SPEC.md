# MedRoute — Product & Technical Specification

> Hackathon demo. **Source of truth** for all tasks. Visual details live in `docs/DESIGN_SYSTEM.md` (tokens, per-screen inventory, deviations); for UI work open the design images named in the task. Rules in §2 override the mockups.

## 1. Product

An emergency coordination platform for Baku (103 service):

- **Citizens** request help.
- **Dispatchers** assign an ambulance.
- **Hospitals** prepare for incoming patients.
- **Crews** report status and vitals.
- A **city-level dashboard** shows hospital load and incident density.

### 1.1 Demo disclaimers (mandatory)
- **All data is simulated.**
- Footer on every screen (web and mobile): **"Demo məlumatları — real 103 məlumatı deyil"**.
- Every hospital shows a small **"DEMO"** badge. Hospital names are fictional placeholders.
- UI languages: **Azerbaijani (default)** and English.

## 2. Non-negotiable rules (must hold in both code and UI)

| # | Rule |
|---|------|
| R1 | **Human-in-the-loop.** The system only RECOMMENDS. The dispatcher confirms the ambulance, and confirms the hospital after crew vitals arrive. **Never auto-dispatch.** One-click **"Sürətli təsdiq"** for speed. |
| R2 | **Two-stage flow.** Ambulance dispatch never waits for hospital selection. |
| R3 | Every state change creates an `incident_event` (type, status, actor_role, timestamp, payload) through ONE function: **`transition()`**. |
| R4 | Hospital data shows **"son yenilənmə"** (last updated). Data older than 15 min is flagged (yellow > 15 min, red > 30 min) and penalized in ranking. |
| R5 | Hospitals **never** see the patient's name or phone. |
| R6 | Recommendation = transparent **rule-based scoring with reasons**. UI name: **"Smart Recommendation"** (never "AI"). ML is roadmap only. |
| R7 | **No WebSocket.** Clients poll every **1.5 s**. No paid APIs. No external routing. Ambulance positions are computed from elapsed time along **precomputed polylines**. |
| R8 | **Privacy.** Consent is stored. The medical profile is visible to crew/dispatcher only with consent. Every read of patient data writes an `access_log`. The citizen can see who accessed their data. |

> Note: the design mockups say "AI ilə avtomatik ambulans seçimi" / "Göndəriş avtomatik icra edildi". **These rules override the mockups.** Use "Smart Recommendation" + "Tövsiyə olunur" + an explicit confirm button.

## 3. Roles & authentication

- Roles: `citizen`, `dispatcher`, `hospital`, `crew`, `admin`.
- JWT auth. Seeded demo accounts, one per role. Hospital users are linked to a hospital; crew users are linked to an ambulance.

## 4. Incident status flow

```
CREATED → DISPATCHED → EN_ROUTE → ON_SCENE → HOSPITAL_PROPOSED →
HOSPITAL_CONFIRMED → TRANSPORTING → ARRIVED → HANDED_OVER → CLOSED
```
- `CANCELLED` is allowed from CREATED, DISPATCHED, or EN_ROUTE (that is, until ON_SCENE) and requires `cancelled_reason`.
- A hospital decline returns the incident from HOSPITAL_PROPOSED to ON_SCENE for re-proposal (logged as an event).
- Every transition goes through `transition(incident, to_status, actor_role, payload)`. That function validates the allowed edge and writes an `incident_event`.

## 5. Data model (SQLModel + SQLite)

| Table | Key fields |
|---|---|
| `users` | id, email, password_hash, full_name, phone, role, hospital_id?, ambulance_id?, locale |
| `incidents` | id, code (MR-YYYY-NNNN), citizen_id, status, priority (LOW/MEDIUM/HIGH/CRITICAL), patient_sex, patient_age, symptoms (JSON), red_flags (JSON), address, address_details (JSON: bina, giriş, mərtəbə, mənzil, domofon, orientir), lat, lng, ambulance_id?, hospital_id?, is_seeded, created_at, cancelled_reason?, rating (1–5)?, feedback? |
| `incident_events` | id, incident_id, type, status, actor_role, actor_id?, timestamp, payload (JSON) |
| `ambulances` | id, code (A-127), type (BLS/ALS/ICU), status (IDLE/BUSY/OFFLINE), base_lat, base_lng, route polyline (JSON), route_started_at? |
| `hospitals` | id, name, district, lat, lng, capabilities (JSON), beds_available, status (OPEN/LIMITED/CLOSED), updated_at, is_demo=true |
| `vitals_readings` | id, incident_id, crew_user_id, bp_sys, bp_dia, pulse, spo2, temp, assessment, recorded_at |
| `hospital_assignments` | id, incident_id, hospital_id, status (PROPOSED/ACCEPTED/DECLINED/CONFIRMED), decline_reason?, checklist (JSON), created_at, updated_at |
| `dispatch_decisions` | id, incident_id, kind (AMBULANCE/HOSPITAL), recommended_id, chosen_id, override_reason?, actor_id, created_at, scores (JSON) |
| `consents` | id, user_id, type (location/medical_profile/data_sharing), granted, granted_at |
| `medical_profiles` | id, user_id, blood_type, allergies, chronic_conditions, emergency_contact |
| `access_logs` | id, actor_id, actor_role, incident_id, subject_user_id, resource, time |

- Capability flags: `oxygen`, `monitoring`, `ECG`, `resuscitation`, `cardiology`, `angiography`.
- **SLA values are computed from `incident_events`**. They are never stored separately.
- If `dispatch_decisions.chosen_id != recommended_id`, `override_reason` is required.

## 6. Canonical scenario (use these EXACT values in seed, API, web, and mobile)

**Incident MR-2026-0148**: priority HIGH, male, 58.
- Symptoms: sinə ağrısı, nəfəs çətinliyi, ümumi halsızlıq.
- Address: "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15" (≈ 40.4093, 49.8671).

**Ambulances**
| Code | Type | Distance | Traffic | ETA | Note |
|---|---|---|---|---|---|
| A-142 | BLS | 2.0 km | heavy (sıx) | 12 min | |
| A-127 | ALS | 4.0 km | medium (orta) | 7 min | **RECOMMENDED** |
| A-103 | ALS | 5.6 km | light (rahat) | 9 min | |
| A-118, A-131 | — | — | — | — | extra idle units |

**Timeline**
| Time | Event |
|---|---|
| 09:41 | created |
| 09:42 | dispatched (A-127) |
| 09:49 | on scene |
| 09:56 | crew vitals: AT 150/95, nəbz 106, SpO2 94%, temp 36.8 |
| 09:57 | hospital proposed; ilkin qiymətləndirmə: **şübhəli koronar sindrom** |
| 09:58 | hospital confirmed + transporting |
| 10:10 | arrived |
| 10:13 | handed over |

**Hospitals (demo names, DEMO badge)**
| Name | Beds | Distance | ETA (scene → hospital) | Capabilities | Label |
|---|---|---|---|---|---|
| Bakı Klinik Tibbi Mərkəz | 4 | 4.2 km | 12 min | oxygen, monitoring, ECG, resuscitation, cardiology | **"Ən sürətli uyğun"** |
| Respublika Kardiologiya Mərkəzi | 6 | 6.8 km | 14 min | all of the above + angiography | **"Ən ixtisaslaşmış"** |
| Mərkəzi Klinika Xəstəxanası | 2 | 7.4 km | 17 min | oxygen, monitoring, ECG, resuscitation, cardiology | — |

### 6.1 Canonical decision: hospital ETAs = 12 / 14 / 17 min
- **Bakı Klinik 12** ("Ən sürətli uyğun"), **Respublika Kardiologiya 14** ("Ən ixtisaslaşmış"), **Mərkəzi Klinika 17**.
- Why: the canonical timeline has transport 09:58 → 10:10 = **12 min**, and 3 of the 4 mockups show 12 min for the chosen hospital (01 "12 min", 02 "Təxminən 12 dəq", 04 "ETA: 12 dəq"). Mockup 03 (7/11/14) is superseded.
- Beds stay **4 / 6 / 2**. Ambulance ETAs (**12 / 7 / 9**) are unchanged.
- Bakı Klinik distance 4.2 km so approach (A-127, 4.0 km) + transport = **8,2 km** "Ümumi məsafə" (mockup 02).
- Single source: `backend/app/canonical.py` (tested in `tests/test_seed.py`).

**Citizen history seed**
- MR-2026-0112: nəfəs çətinliyi, completed, full event timeline.
- MR-2026-0098: travma, completed, full event timeline.

**City layer seed**
- 30 simulated past incidents spread across Baku districts and hours, labelled "simulated". Used by /city and the impact card.

## 7. Smart Recommendation (rule-based)

- **Ambulance score:** ETA (dominant term), type fit for priority (ALS/ICU preferred for HIGH/CRITICAL), and traffic. Returns score, rank, and human-readable reasons ("Niyə bu ambulans?"). With the canonical data the output must be A-127.
- **Hospital score:** required capabilities match, beds available, ETA, and status. Stale data is penalized (> 15 min and > 30 min tiers). Returns reasons and labels: "Ən sürətli uyğun" = lowest ETA among those meeting the required capabilities; "Ən ixtisaslaşmış" = most capabilities matched.
- Scoring is deterministic and unit-tested.

## 8. Features — P0 (must have)

### 8.1 Dispatcher (web, dark navy)
- Incident queue and incident detail with audit trail (events + decisions + access logs).
- Stage 1: ambulance comparison table, "Niyə bu ambulans?" reasons, confirm + **"Sürətli təsdiq"**, override with reason.
- Stage 2 (after vitals): hospital ranking with "Ən sürətli uyğun" / "Ən ixtisaslaşmış" labels, freshness badges, and confirm.
- Reroute banner (traffic jam → new ETA / alternative suggestion).
- SLA timers: çağırış→göndəriş, göndəriş→hadisə yeri, hadisə yeri→xəstəxana. Yellow/red thresholds: 2/3 min, 10/15 min, and 15/25 min respectively.
- Leaflet map (live ambulance positions computed from polylines).

### 8.2 Crew (web page)
- Assigned incident; status buttons (EN_ROUTE, ON_SCENE, TRANSPORTING, ARRIVED); vitals form + initial assessment. The crew is the source of vitals and field statuses.

### 8.3 Citizen (mobile, Expo)
- Report flow: problem type → red-flag questions → location + address details (bina, giriş, mərtəbə, mənzil, domofon, orientir) → confirm.
- Request confirmed screen with step timeline.
- Live tracking on an **SVG schematic map** with ETA, distance, and ambulance code.
- History list + history DETAIL timeline.
- Cancel request (until ON_SCENE, with reason).
- Consent screen (location / medical_profile / data_sharing).
- "Məlumat giriş jurnalı" (access-log screen).
- Always-visible **"103 ilə zəng et"** button.
- First-aid tips: generic, non-diagnostic, marked "ümumi məlumat", kept in one constants file.

### 8.4 Hospital portal (web)
- Capacity editor (beds, status, capabilities) with "son yenilənmə".
- Incoming cases (no patient name/phone): accept / decline with reason.
- Preparation checklist; hand-over confirmation.

### 8.5 City overview `/city`
- Hospital load by district on the map; incident density by hour and district; "ambulans yerləşdirmə tövsiyəsi" derived from simulated data. Labelled as simulated.

### 8.6 Impact card "Klassik rejim vs MedRoute"
- Simulated comparison with editable assumptions. Labelled **"simulyasiya nəticəsidir"**. Never presented as real data.

### 8.7 Demo panel `/demo`
- Reset, auto-play of the canonical scenario, traffic jam (reroute), stale hospital, hospital decline.

## 9. Optional (only after all P0 works)
- Citizen medical profile screen.
- Rating/feedback screen.
- "Son 6 ayda oxşar müraciət" hint (only with data_sharing consent).

## 10. Roadmap only (slides; do NOT build)
Duplicate-call merging, mass-casualty mode, SMS fallback, Russian language, family live-share, chat, PDF certificate, ML-ETA, HL7 FHIR, TƏBİB/103 integration.

## 11. Tech stack & architecture

| Part | Stack |
|---|---|
| `backend/` | Python 3.11+, FastAPI, SQLModel, SQLite, JWT (python-jose), passlib, pytest |
| `web/` | Next.js App Router, TypeScript, Tailwind, Leaflet/react-leaflet. Routes: /login, **/dispatcher** (not /dispatch), /crew, /hospital, /city, /demo |
| `mobile/` | Expo + expo-router, TypeScript, react-native-svg |

- Polling interval: 1.5 s (shared constant on each client).
- Leaflet is loaded via `dynamic(..., { ssr: false })`, with a plain grid fallback if tiles fail.
- Seeded history uses fixed canonical times; live incidents use real timestamps. **Never mix them in one timeline.**
- i18n: az (default) + en dictionaries per client.

## 12. Visual reference (summary of docs/design)
> Authoritative tokens, per-screen inventories and the Deviations table are in **`docs/DESIGN_SYSTEM.md`** (colours sampled from the images with Pillow). This section is a short summary only.
- Light UI: near-white background, red primary (sampled **#DA2833**), green success (sampled **#0FA04F**, teal **#027A70**), soft red/pink accents, rounded cards, subtle shadows.
- Dispatcher center: **dark navy** sidebar/header. Layout: KPI tiles (aktiv çağırışlar, yolda olan ambulanslar, gözləyən xəstələr, orta çatma vaxtı); stage stepper; "1-ci mərhələ" (incident card + map + ambulance comparison table: Ambulans, Məsafə, ETA, Yol vəziyyəti, Status, Uyğunluq); "2-ci mərhələ" (clinical state + vitals chips + required equipment chips + hospital ranking table: İxtisas uyğunluğu, Avadanlıq, Boş yer, Qəbul imkanı, Çatma vaxtı, Status); big green "Xəstəxananı təsdiqlə" button.
- Mobile citizen: home "Təcili tibbi yardım çağırın" with "Özüm üçün / Başqası üçün", red CTA "Təcili yardım çağır", current location card; 3-step report (Məlumatlar → Lokasiya → Təsdiq); confirmed screen with green check; "Canlı izləmə" with ETA and a "103 ilə əlaqə" button; "Xəstəxana və müalicə"; "Müraciətlər tarixçəsi" with tabs Hamısı/Tamamlanmış/Ləğv edilmiş and status pills. Bottom tabs: Əsas, Müraciətlər, Profil.
- Hospital portal: dark header, incoming cases list, case card (MR code, complaint, ETA, ambulance) + "Preparation Status" checklist with green checks.
- Language switcher (Azərbaycan dili / English) in the top right.
