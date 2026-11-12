# MedRoute — Demo script (3 minutes)

Click-by-click script for the live demo. The hidden **`/demo`** panel shows the current
**"Ssenari addımı"** (script step) with a red ring, so the presenter always knows the next click.
Rule to say out loud at least once: **the system only recommends; the dispatcher confirms** (SPEC R1).

All data is simulated ("Demo məlumatları — real 103 məlumatı deyil").

---

## 0. Setup (before the audience arrives, ~2 min)

| Screen | What | How |
|---|---|---|
| **A: projector** (1920×1080) | `/dispatcher` | Chrome → `http://localhost:3000/login` → **Dispetçer** |
| **B: presenter laptop** (side window) | `/demo` (hidden, admin) | New tab → `http://localhost:3000/demo`. It opens its **own** admin session for that tab, so screen A stays logged in as the dispatcher. |
| **C: phone** (optional, mirrored) | Citizen app (Expo Go) | Logged in as the demo citizen → **Müraciətlər** tab |
| D (optional) | `/hospital` | A **different browser/profile** (logins share one session per browser profile) → **Xəstəxana** |

Pre-flight checklist:
1. Backend `:8000` and web `:3000` are running; `.env` has `NEXT_PUBLIC_DEMO_PASSWORD_ADMIN`.
2. On B press **Reset**. Screen A shows *"Aktiv çağırış yoxdur"*. The script indicator marks step 1 *"indi"*.
3. Language **AZ**. Browser zoom 100%.

> Fallback: if anything breaks live, press **Reset**, then **Avtomatik demo**. That plays the canonical
> MR-2026-0148 timeline through `transition()` with the banner *"Demo avtomatik rejim"*.

---

## 1. Script

| Time | Click (screen) | What the audience sees | Say |
|---|---|---|---|
| **0:00–0:15** | — | A: empty dashboard, KPI tiles, navy sidebar | "103 dispatcher centre in Baku. Every minute counts." |
| **0:15–0:35** | B: **Yeni çağırış** | A: **MR-2026-0148** appears; stage 1: A-142 2,0 km **12 dəq** (sıx), **A-127 4,0 km 7 dəq** (orta) *Tövsiyə olunur*, A-103 5,6 km 9 dəq. A: click **"Niyə bu ambulans?"** to show the reasons. | "The closest ambulance is not the fastest. Smart Recommendation ranks by ETA, traffic and crew type, with its reasons on screen." |
| **0:35–0:50** | A: **Sürətli təsdiq** | *Təsdiqləndi: A-127*; SLA chip *Göndərişə* is green; stage 2 stays locked (*Briqadanın həyati göstəriciləri gözlənilir*). C: *Ambulans yoldadır*. | "One click, but it is the dispatcher's click. Hospital choice does not block dispatch." |
| **0:50–1:15** | B: **Trafik sıxlığı** | **Moment (a):** A: amber reroute banner *"Yolda sıxlıq yarandı — A-103 daha sürətlidir (−2,8 dəq)"*; **A-127's route turns red** on the map; text *"Vətəndaş tətbiqində ETA avtomatik yeniləndi."* C: ETA jumps up and *"Yolda tıxac — ETA avtomatik yeniləndi"* appears. | "Traffic jam. The system suggests a faster unit, but does not switch by itself." |
| **1:15–1:20** | A: banner **Təsdiqlə** | Banner disappears; A-103 is now assigned (*Ambulans dəyişdirildi*). | "The dispatcher decides." |
| **1:20–1:35** | B: **Növbəti addım** ×2 | 1st: crew *Yola çıxdı → Hadisə yerində*. 2nd: vitals **AT 150/95, nəbz 106, SpO₂ 94%, T° 36,8** → *Şübhəli koronar sindrom*. A: stage 2 unlocks; Bakı Klinik 12 dəq *Ən sürətli uyğun*, Respublika Kardiologiya 14 dəq *Ən ixtisaslaşmış*, Mərkəzi Klinika 17 dəq. | — |
| **1:35–1:45** | — (point at the info line above the hospital table) | **Moment (b):** *"Bakı Klinik Tibbi Mərkəz 2 dəq tez çatır; Respublika Kardiologiya Mərkəzi isə ən ixtisaslaşmışdır (+Angioqrafiya)."* | "Fastest versus most specialised, in one sentence." |
| **1:45–2:00** | B: **Xəstəxana məlumatı köhnəlsin** | **Moment (c):** A: Bakı Klinik badge turns **red** *Son yenilənmə: 35 dəq*; ranking changes: **Respublika Kardiologiya → #1 Tövsiyə olunur**, Bakı Klinik drops to #3; note *"…məlumat 35 dəq köhnədir — reytinqdə aşağı salındı."* | "Bed data older than 15 minutes is flagged and penalised. Stale data is not trusted blindly." |
| **2:00–2:15** | B: **Xəstəxana imtina etdi** | **Moment (d):** A: red line *"Bakı Klinik Tibbi Mərkəz imtina etdi: Boş yer yoxdur (demo). Növbəti tövsiyə: Respublika Kardiologiya Mərkəzi — yekun təsdiq dispetçerdədir."*; row shows *İmtina etdi*. B: **Növbəti addım** is disabled with *"Dispetçer qərarı gözlənilir"*. | "The hospital said no. The next suggestion is ready, and the dispatcher still confirms." |
| **2:15–2:25** | A: **Xəstəxananı təsdiqlə** | Button → *✓ Təsdiqləndi*. D (if open): incoming case without patient name or phone. | "Hospitals never see the patient's name or phone." |
| **2:25–2:40** | B: **Növbəti addım** ×3 | *Xəstə daşınır → Xəstəxanaya çatdı → Xəstə təhvil alındı*. Script indicator: every step ✓. | — |
| **2:40–3:00** | A: **Tam detal** (incident card header) | `/incidents/…`: full timeline with actor + role + time (Sistem / Dispetçer / Briqada / Xəstəxana), **Dispetçer qərarları** (recommended vs chosen, the reroute, the hospital), decline in the assignment history, vitals table, response / transport time. | "Every state change goes through one `transition()` and is audited. Every patient-data read is logged too: that is the admin **Audit** tab." |

**Close (one line):** "MedRoute recommends with transparent reasons; people decide; everything is audited."

---

## 2. Notes for the presenter
- `/demo` is not linked anywhere in the UI. Bookmark it.
- The script indicator steps are: Yeni çağırış → Sürətli təsdiq (dispetçer) → Tıxac → Hadisə yerində → Həyati göstəricilər → Köhnə məlumat → İmtina → Xəstəxana təsdiqi (dispetçer) → Təhvil. Optional moments (tıxac, köhnə məlumat, imtina) show *"ötürüldü"* if skipped.
- **Növbəti addım** only performs crew/hospital field actions (their roles, payload `{demo: true}`). It never dispatches and never confirms a hospital: those buttons exist only on `/dispatcher`.
- Response/transport times on the detail page are real elapsed times. In a fast live demo they are small; the seeded history cases (MR-2026-0112, MR-2026-0098) show realistic canonical times.
- Admin can also log in from `/login` → **Admin** → `/history` → tab **Audit** (dispatch decisions + access log).

## 3. Rehearsal log
The script was played end-to-end **twice** (2026-11-12) with Playwright (dispatcher tab 1920×1080 plus the `/demo` tab),
asserting each moment on screen. Both runs passed with no console errors:

| Beat | Asserted |
|---|---|
| Reset / Yeni çağırış | empty queue → MR-2026-0148, A-127 recommended, reasons open |
| Sürətli təsdiq | A-127 dispatched; script step "dispatch" ✓ |
| (a) Trafik sıxlığı | reroute banner + citizen-ETA note; red (#D53535) route on the map; accept → A-103. Citizen app (expo web 390×844): ETA 7 → 12 dəq + "Yolda tıxac" notice |
| (b) vitals | stage 2 unlocked; one sentence "Bakı Klinik Tibbi Mərkəz 2 dəq tez çatır; Respublika Kardiologiya Mərkəzi isə ən ixtisaslaşmışdır (+Angioqrafiya)." |
| (c) köhnəlsin | red freshness badge; #1 changes Bakı Klinik → Respublika Kardiologiya |
| (d) imtina | decline line with the next suggestion; "Növbəti addım" disabled until the dispatcher confirms |
| confirm + handover | hospital confirmed on /dispatcher; 3 field steps → HANDED_OVER; all script steps ✓ |
| Tam detal | 14 timeline rows with actor/role/time, decisions, vitals, durations |

The automated pass takes ~20 s; the 3:00 timings above are the narration budget for a human presenter.
