# MedRoute — Design System

> Visual source of truth for all UI work, together with the images in `docs/design/`.
> **Rules in SPEC §2 override the mockups.** Every allowed difference is in [§5 Deviations](#5-deviations-mockup--what-we-build).
> Anything not listed there must match the mockup.
>
> Legend: **S** = colour sampled from the image with Pillow (`regions`: dominant fill / ink of a box,
> JPEG-noise-filtered). **E** = estimated by eye or measurement from the image. Coordinates are
> image pixels: `03@(x,y)`.

Reference images:

| File | Size | Shows |
|---|---|---|
| `01-overview.jpg` | 1280×853 | EN overview: 6 phone screens, dispatch center (navy) + hospital portal (navy) laptops |
| `02-mobile-az.jpg` | 1280×720 | **AZ mobile, 6 screens** (primary mobile reference) + language dropdown |
| `03-dispatcher.jpg` | 1280×720 | **AZ dispatcher full screen**, light variant (primary dispatcher content reference) |
| `04-platform-b2c-b2g-b2b.jpg` | 1536×1024 | AZ platform: phone home, **dispatcher navy chrome**, **hospital portal** (primary hospital reference) |

---

## 1. Tokens

### 1.1 Colours

**Brand red (primary)**

| Token | Hex | Src | Where sampled / used |
|---|---|---|---|
| `red-500` | `#DA2833` | S | 04 dispatcher sidebar active item fill; flat primary, icons, active tab text |
| `red-grad-top` | `#F2303A` | S | top row of red buttons (02 CTA `#F73038`, 02 "Davam et" `#F42F38`, 04 `#EC313B`) |
| `red-grad-bottom` | `#BE0D19` | S | bottom row of red buttons (02 `#BE0D19`, 04 `#B00919`) |
| `red-btn` | `linear-gradient(180deg,#F2303A 0%,#CE1E2B 50%,#BE0D19 100%)` | S | all primary red CTAs (vertical gradient, flat left→right) |
| `red-700` | `#B10A16` | S | logo "Route" median; pressed state; dark red text |
| `red-badge` | `#F0323A` | S | count badges (03 "3" `#F4323A`, 04 "6" `#FF1622`) |
| `red-tint-50` | `#FEEBED` | S | 02 "Özüm üçün" selected card bg |
| `red-tint-100` | `#FEE5E5` | S | 03 "Aktiv hadisə" header strip; KPI red icon tile `#FEDFE1` |
| `red-tint-200` | `#FED4D6` | S | 03 priority pill "Yüksək (Təcili)" bg; 04 "Yüksək təcililik" `#FFE0E0` |
| `red-on-tint` | `#A4252A` | S | text on red tint pills |
| `eta-bad-bg` / `eta-bad-fg` | `#FEE0E1` / `#7D141C` | S | 03 ETA chip "12 dəq" (worst ETA) |

**Green / teal (success, confirm, stage headers)**

| Token | Hex | Src | Where |
|---|---|---|---|
| `teal-700` | `#027668` | S | 03 stage pill ("1-ci mərhələ") flat; gradient `#04A980 → #097264` (180deg) |
| `teal-nav` | `#02767A` | S | sidebar active (03 light `#027A74`; 04 hospital `#01757B`) |
| `green-confirm` | `linear-gradient(180deg,#03A178,#097B66 50%,#076C5B)` | S | 03 big "Xəstəxananı təsdiqlə" button, "Tövsiyə olunur" badge |
| `green-500` | `#0FA04F` | S | success checks (04 timeline `#0F9F44`, 02 check `#03B067`, 03 "Tövsiyə olunur" `#038B3E`) |
| `green-accept` | `linear-gradient(180deg,#08C25D,#05973D)` | S | 04 hospital "Qəbul et" button |
| `green-banner` | `#31B087` | S | 03 recommendation banner (under ambulance table) |
| `green-tint-50` | `#E1F8EB` | S | 02 "Müraciətiniz qəbul edildi" card; 02 "Ambulans yoldadır" `#E2F8EC` |
| `green-tint-100` | `#DAF9EB` | S | 03 selected/recommended table row bg; ring `#2FB47F` (E) 1.5px |
| `green-pill-bg` / `-fg` | `#CEF2D6` / `#2F7A3F` | S / E | "Tamamlanıb", "Sistemə qoşulub", "Onlayn" pills |
| `eta-good-bg` / `-fg` | `#BCF3D4` / `#034115` | S | 03 ETA chip "7 dəq" (best ETA) |
| `stage-band` | `#CEECEC` | S | 03 stage header band bg; info box `#E5F7F9` |

**Navy (dispatcher / hospital chrome, text)**

| Token | Hex | Src | Where |
|---|---|---|---|
| `navy-900` | `#0D2739` | S | 04 dispatcher sidebar (hospital `#092538`) |
| `navy-800` | `#142533` | S | 01 navy header bar (sidebar `#162937`) |
| `navy-700` | `#263E50` | S | 01 sidebar active item |
| `on-navy` | `#F2FCFF` / muted `#A9B6C3` | S / E | sidebar text / inactive items |
| `text-900` | `#0B1523` | S | logo "Med", headings, KPI numbers |
| `text-700` | `#2D3440` | S | body (03 `#2D2D2F`, 02 `#272E37`) |
| `text-500` | `#6D7480` | S | labels, inactive tabs (02 `#617A92`, 03 `#6D7075`) |
| `text-400` | `#A5ADB5` | S | placeholders (02 textarea) |

**Surfaces & borders**

| Token | Hex | Src | Where |
|---|---|---|---|
| `page-bg` | `#F8FAFE` | S | 04 content area; mobile screen `#F3F8FD` |
| `page-bg-dispatcher` | `#E7F4FD → #F8FAFE` | S | 03 page has a faint blue vertical wash |
| `card` | `#FFFFFF` (`#FDFDFF`) | S | all cards |
| `subtle` | `#F3F8FE` | S | note bars, info notes, textarea `#F4F7FC` |
| `border` | `#E3E8EF` | S | avg of 03 card `#EAEFF5`, 04 card `#DFE2E7` |
| `divider` | `#E9F0F8` | S | table row dividers, KPI tile edge |

**Info / warning / traffic**

| Token | Hex | Src | Where |
|---|---|---|---|
| `blue-pill-bg` / `-fg` | `#CDE6FF` / `#3D6CCB` | S | "Davam edir", "Ambulans təyin olunur" |
| `amber-bg` / `-fg` | `#F9F2E1` / `#9A6A2E` | S | 03 "Orta (78%)" fit, SpO₂ chip `#FFF7E6` |
| `traffic-light` (rahat) | `#2F9D42` (map line `#67B36D`) | S | 03 signal bars / map roads |
| `traffic-medium` (orta) | `#E6AF36` (map line `#E7CE61`) | S | |
| `traffic-heavy` (sıx) | `#D41D1D` (map line `#D53535`) | S | |
| `route-teal` | `#0FA185` | S | 01/02 ambulance route line; 02 map route `#1CAABC` |
| `route-red` | `#CF1F2B` | S | 01 congested alternative route |
| `freshness-warn` / `-stale` | `#E6AF36` / `#D41D1D` | — | SPEC R4 (>15 / >30 min); reuse traffic tokens |

### 1.2 Typography
- **Font: Inter** (variable, `latin-ext` subset is mandatory for ə ğ ı ş ç ö ü İ). The mockups use a
  geometric/grotesque sans; Inter is the closest free match. Weights: 400, 500, 600, 700.
- The **MedRoute wordmark is never typeset**: always the logo image.
- Numbers in KPIs, ETAs: `font-variant-numeric: tabular-nums`, weight 700.

**Web scale.** 03 is 1280×720 (16:9). Make the whole UI scale with the viewport so proportions
stay identical at 1920×1080 (×1.5) and 1366×768 (×1.067):
`html { font-size: clamp(14px, 100vw / 80, 24px) }` → 16px at 1280. Express every size below
in `rem` = mockup px / 16.

| Role | Mockup px @1280 (E) | rem | Weight |
|---|---|---|---|
| Page title (03 header) | 22 | 1.375 | 700 |
| Header subtitle | 10.5 | 0.656 | 400 |
| Stage band title ("1-ci mərhələ:" …) | 15 | 0.94 | 700 |
| Card title | 13 | 0.81 | 700 |
| KPI number | 20 | 1.25 | 700 |
| KPI label / table header / chip | 10.5 | 0.656 | 500 |
| Body / table cell | 11 | 0.69 | 400–500 |
| Sidebar item | 11.5 | 0.72 | 500 |
| Big confirm button | 17 | 1.06 | 600 |

**Mobile scale.** The 02 phone screen is ≈190 px wide for a 390 pt device → **×2.05**.

| Role | pt (E) | Weight |
|---|---|---|
| Home headline "Təcili tibbi yardım çağırın" | 28 | 700 |
| Screen title (nav bar) | 18 | 600 |
| Section title ("Problem nədir?") | 17 | 700 |
| Body | 15 | 400 |
| Caption / tab label / pill | 12 | 500 |
| ETA big number ("7 dəq") | 30 | 700 |
| Button | 17 | 600 |

### 1.3 Radii, shadows, spacing (E)

| Token | Web (rem, @1280 px) | Mobile (pt) |
|---|---|---|
| `radius-card` | 0.625 (10) | 16 |
| `radius-panel` (inner boxes, table) | 0.5 (8) | 12 |
| `radius-button` | 0.5 (8); big confirm 0.625 (10) | 14 |
| `radius-chip` | 0.375 (6) | 8 |
| `radius-pill` | 999 | 999 |
| `radius-icon-tile` (KPI icon squares) | 0.625 (10) | 12 |
| `shadow-card` | `0 1px 2px rgba(11,21,35,.06), 0 4px 12px rgba(11,21,35,.06)` | elevation 2 |
| `shadow-red-btn` | `0 4px 10px rgba(190,13,25,.28)` | same, iOS shadow |
| `shadow-green-btn` | `0 4px 10px rgba(7,108,91,.25)` | |
| spacing base | 4 px grid; card gap 0.5rem (8); card padding 0.75rem (12); page padding 0.5rem | 4 pt grid; screen padding 16; card gap 12 |

### 1.4 Icons
Web: **lucide-react**. Mobile: **@expo/vector-icons** (Ionicons, MaterialCommunityIcons = `MCI`).
Icons sit in tinted rounded squares (KPI) or bare, stroke 1.75–2.

| Meaning | lucide | expo |
|---|---|---|
| home / dashboard | `House` / `LayoutDashboard` | Ionicons `home` |
| active calls | `PhoneCall` | Ionicons `call` |
| ambulance | `Ambulance` | MCI `ambulance` |
| hospital | `Hospital` / `Building2` | MCI `hospital-building` |
| bed | `BedDouble` | MCI `bed` |
| clock / ETA | `Clock` / `Timer` | Ionicons `time-outline` |
| location | `MapPin` | Ionicons `location` |
| user / users | `User` / `Users` | Ionicons `person` / `people` |
| requests / reports | `FileText` / `ClipboardList` | Ionicons `document-text-outline` |
| analytics | `BarChart3` | — |
| settings | `Settings` | Ionicons `settings-outline` |
| bell | `Bell` | — |
| success check | `CircleCheck` / `Check` | Ionicons `checkmark-circle` |
| warning | `TriangleAlert` | Ionicons `warning` |
| info | `Info` | Ionicons `information-circle-outline` |
| chest pain | `Heart` | Ionicons `heart-outline` |
| breathing | `Wind` (no lungs in lucide) | MCI `lungs` |
| trauma | `Bandage` | MCI `bandage` |
| other | `CircleEllipsis` | MCI `dots-horizontal-circle-outline` |
| vitals | `HeartPulse` / `Activity` | MCI `heart-pulse` |
| equipment | `Stethoscope` | MCI `stethoscope` |
| traffic bars | `SignalHigh` / `SignalMedium` / `SignalLow` | — |
| recommendation | `Sparkles` → **not used** (AI connotation); use `Star` | Ionicons `star` |
| map zoom / locate / layers | `Plus` `Minus` `LocateFixed` `Layers` | — |
| chevrons | `ChevronRight` / `ChevronLeft` / `ChevronDown` | Ionicons `chevron-forward` / `chevron-back` |
| decline | `X` | Ionicons `close` |
| fast confirm | `Zap` | — |
| phone call 103 | `Phone` | Ionicons `call` |

---

## 2. Assets

Built by `scripts/design_assets.py` (Pillow + numpy). **The logo is never redrawn, re-typeset or replaced by text/emoji.**

Logo source comparison (trimmed native size, Laplacian sharpness at equal width):

| Source | Native | Sharpness | Chosen |
|---|---|---|---|
| `04` top-left (30,8)-(392,88) | 338×68 | highest in 2 of 3 runs | **yes**: largest, visibly sharpest |
| `02` top-left | 339×67 | lower, softer | no |
| `01` top-left | 306×64 | close | no (smaller) |
| `docs/design/logo.png` | 247×63 → 228×49 | lowest | no |

Background removal: gradient background fitted per channel from the crop border → alpha by
projection onto the nearest core foreground colour (edge colour decontamination) → 0.12 alpha
noise floor. The white cross + ECG line inside the heart are protected by a 4-direction ink hull
(flood fill leaks because the ECG line touches the heart edge). Upscale ×3 LANCZOS on
premultiplied alpha, no sharpening. Verified on white **and** on navy `#0D2739`: no halo, cross intact.
Note: "Med" is navy and disappears on navy. On navy surfaces use `logo-icon.png` + white text
(as in 01's navy headers), or the full logo on a white top bar (as in 04).

| Output | Type | From | Size |
|---|---|---|---|
| `web/public/design/logo.png` | crop + bg removed + ×3 | 04 | 1014×204 |
| `web/public/design/logo-icon.png` | heart part of the same crop, ×3 | 04 | 225×192 |
| `web/public/design/favicon.ico` | heart, transparent | 04 | 16/32/48/64 |
| `mobile/assets/logo.png` | = web logo | 04 | 1014×204 |
| `mobile/assets/icon.png` | heart at 68% on white | 04 | 1024×1024 (soft: ≈10× upscale) |
| `mobile/assets/adaptive-icon.png` | heart at 56%, transparent (Android safe zone) | 04 | 1024×1024 |
| `mobile/assets/splash.png` | full logo 860 px wide on white | 04 | 1284×2778 |
| `web/public/design/hero-skyline.png` | crop (ECG line + Baku skyline + ambulance) | 04 (1052,0)-(1536,118) | ×2 → 968×236 |
| `web/public/design/ambulance.png` | crop (ambulance "103" on road) | 02 (928,28)-(1098,130) | ×2 → 340×204 |
| `web/public/design/hospital-thumb.png` | crop (hospital building) | 04 (1208,259)-(1282,307) | ×2 → 148×96 |
| `web/public/design/dispatcher-header-left.png` | crop (ambulance + skyline) | 03 (0,0)-(140,74) | ×2 |
| `web/public/design/dispatcher-header-right.png` | crop (hospital building + trees) | 03 (846,0)-(1062,64) | ×2 |

Crops keep their background (rectangular): place them on the same light background as in the mockup.
Mobile screens use `ambulance.png`/`hero-skyline.png` (copy to `mobile/assets/` when the screen is built).

**Rebuilt in code (not crops):** every UI icon (lucide / vector-icons), the maps (Leaflet on web,
SVG schematic on mobile), KPI tiles, chips, pills, buttons, the stage stepper, the ECG line
divider in the 03 header (inline SVG polyline in `red-500`), the faint heart / skyline
watermarks of 03 (omitted: decorative, ≤ 10% opacity), avatars (lucide `User` in a circle),
status-bar/phone frames (not built: real device chrome).

---

## 3. Web screens

Global web rules: footer bar on every screen, `Demo məlumatları — real 103 məlumatı deyil`
(text-500, 0.656rem, centered, on `subtle`); language switcher `Azərbaycan dili / English` in the
top-right user area (02 dropdown style: globe icon, flag, check on active).

### 3.1 Dispatcher `/dispatcher`: 03 content + 04 navy chrome
Chrome comes from **04** (SPEC: dark navy), content and region order from **03**.

**A. Sidebar** (navy-900, width 140/1280 = 10.9vw): logo on white top bar (see B), items
(on-navy, icon + label, 0.72rem):
1. `İdarə paneli` (`LayoutDashboard`), active: red-500 fill, radius 8 (04 style)
2. `Aktiv çağırışlar` (`PhoneCall`) + red badge with count (from API)
3. `Xəstə daşımaları` (`Ambulance`)
4. `Ambulanslar` (`Ambulance`)
5. `Xəstəxanalar` (`Building2`)
6. `Hesabatlar və analitika` (`BarChart3`)
7. `Sistem parametrləri` (`Settings`)

**B. Top bar** (white, height ≈ 62/720 of viewport): left `logo.png` + divider + title
`103 Dispetçer Mərkəzi` (text-900, 700); centre-right pill `● Sistem aktivdir` (green-pill);
`Bell` with red badge; user chip (avatar circle, `Dispetçer` / `Əməliyyat Mərkəzi`, `ChevronDown`);
language switcher. Optional decoration: `dispatcher-header-right.png` left of the bell (03).

**C. KPI row** (4 tiles + stepper card, y 78–140 @720):
| Tile | Label | Icon tile | Value | Delta chip |
|---|---|---|---|---|
| 1 | `Aktiv çağırışlar` | red tint, `PhoneCall` red | API | red tint `↑ +n` |
| 2 | `Yolda olan ambulanslar` | green tint, `Ambulance` green | API | green tint `↑ +n` |
| 3 | `Gözləyən xəstələr` | green tint, `BedDouble` | API | — |
| 4 | `Orta çatma vaxtı (ETA)` | green tint, `Clock` | API `x,x dəq` (comma decimal) | green `↓ -x,x dəq` |
| 5 | Stepper card `Seçilmiş hadisənin icra mərhələləri` | 5 nodes: done = green-500 filled check, current = teal ring, pending = grey ring | | |
Stepper labels: `Çağırış daxil oldu` 09:41 · `Ambulans təsdiqləndi` 09:42 · `Xəstə götürüldü` 09:49 · `Xəstəxana seçimi` `icradadır` · `Dispetçer təsdiqi` `(Gözlənilir)`.

**D. Stage 1 band** (stage-band bg, radius 10): left pill (teal gradient, white `Ambulance` icon +
`1-ci mərhələ:`), title `Ambulans seçimi və göndəriş`; right info box (`Info` icon) text
`Smart Recommendation ambulansları ETA, yol vəziyyəti və briqada tipinə görə sıralayır. Göndərişi dispetçer təsdiqləyir.`

**E. Stage 1 row** (3 columns ≈ 20% / 24% / 42%):
1. *Incident card*: header strip red-tint `TriangleAlert` `Aktiv hadisə (icra olunur)`;
   `Hadisə ID-si: MR-2026-0148` (700); label/value rows with icons: `Xəstənin ünvanı:` `Bakı ş., Nəsimi r., Səməd Vurğun küç. 15` (`MapPin`);
   `Çağıran:` `Vətəndaş (xəstənin yaxını)` (`User`); `Bildirilən simptomlar:` `Sinə ağrısı, nəfəs çətinliyi, ümumi halsızlıq` (`ClipboardList`);
   `Prioritet:` pill `Yüksək (Təcili)` (red-tint-200 / red-on-tint) (`TriangleAlert` red).
2. *Map* (Leaflet, radius 10): traffic-coloured roads, red pin with label `Xəstə ünvanı` + pulse circle,
   ambulance markers (white rounded square, red `Ambulance` icon) with green code labels `A-103`, `A-127`, `A-142`, `A-118`;
   district labels `Nərimanov r.`, `Yasamal r.`, `Səbail r.`, `Bakı buxtası`; zoom `+`/`−` and `LocateFixed` buttons (bottom-right, white);
   legend bottom-left `Trafik: ● Rahat ● Orta ● Sıx`.
3. *Comparison card*: header `Ambulansların müqayisəsi və Smart Recommendation` (robot icon → `Star` in teal tile);
   table columns `Ambulans | Məsafə | Təxmini çatma vaxtı (ETA) | Yol vəziyyəti | Status | Uyğunluq`:
   | A-142 | 2,0 km | chip bad `12 dəq` | red bars `Sıx trafik` / `(uzun müddət)` | `Boş, hazır` | green-tint `Yüksək (xx%)` |
   | **A-127** | 4,0 km | chip good `7 dəq` | amber bars `Orta trafik` / `(sabit axın)` | `Boş, hazır` | `Yüksək (xx%)` + teal button `✓ Tövsiyə olunur` |
   | A-103 | 5,6 km | neutral `9 dəq` | green bars `Rahat trafik` / `(yüngül axın)` | `Boş, hazır` | amber `Orta (xx%)` |
   Recommended row: green-tint-100 bg + green ring. Below: action bar (green-banner bg, white text)
   `Tövsiyə: A-127 — ETA 7 dəq` | white button `Təyinatı təsdiqlə` | outline button `Zap` `Sürətli təsdiq`.
   Under it, collapsible `Niyə bu ambulans?` reasons list + `Başqa ambulans seç` (override, reason required).

**F. Stage 2 band**: pill `2-ci mərhələ:` (`BedDouble`), title `Xəstə götürüldükdən sonra xəstəxana seçimi`;
info `Sistem xəstənin kliniki vəziyyəti, tələb olunan avadanlıq və xidmətlər, xəstəxanalardakı mövcud yer (tutum) və ən sürətli marşrut əsasında uyğun xəstəxanaları sıralayır. Yekun təyinatı dispetçer təsdiq edir.`
Locked/greyed until crew vitals exist (SPEC R2).

**G. Stage 2 row** (≈ 30% / 70%):
1. *Clinical card* `Xəstənin kliniki vəziyyəti` `(götürüldükdən sonra)`: rows
   `İlkin qiymətləndirmə:` `Şübhəli koronar sindrom`;
   `Həyati göstəricilər:` chips `AT: 150/95 mmHg` (red text) · `Nəbz: 106/dəq` (red) · `SpO₂: 94%` (amber chip) · `T°: 36,8°C`;
   `Tələb olunan avadanlıq və xidmətlər:` green-check chips `Oksigen dəstəyi`, `Monitorinq (həyati göstəricilərin izlənməsi)`, `EKQ`, `Reanimasiya imkanı`, `Kardioloji qəbul`.
2. *Hospital ranking* `Uyğun xəstəxanalar` `(uyğunluq və marşrut üzrə sıralama)` (`Hospital` tile): columns
   `# | Xəstəxana | İxtisas uyğunluğu | Avadanlıq mövcudluğu | Boş yer | Qəbul imkanı | Çatma vaxtı | Status`, plus
   freshness `son yenilənmə` under the name (yellow > 15 min, red > 30 min) and the label chip.
   | 1 | [thumb+DEMO] Bakı Klinik Tibbi Mərkəz · chip `Ən sürətli uyğun` | `Kardiologiya (yüksək)` | `Oksigen, Monitorinq, EKQ, Reanimasiya ✓` | `4 yer` | `Dərhal (≤ 5 dəq)` | `12 dəq` | `★ Tövsiyə olunur` (green-confirm) |
   | 2 | Respublika Kardiologiya Mərkəzi · chip `Ən ixtisaslaşmış` | `Kardiologiya (yüksək, ixtisaslaşmış)` | `…, Angioqrafiya ✓` | `6 yer` | `10 dəq` | `14 dəq` | `Uyğun` (green tint) |
   | 3 | Mərkəzi Klinika Xəstəxanası | `Kardiologiya (yüksək)` | `Oksigen, Monitorinq, EKQ, Reanimasiya ✓` | `2 yer` | `Dərhal (≤ 5 dəq)` | `17 dəq` | `Uyğun` |
   Row order and the recommended row come from scoring (API), not hard-coded.

**H. Bottom bar**: note box (subtle, `Info`) `Qeyd: Sistem xəstənin kliniki vəziyyəti, tələb olunan tibbi avadanlıq və xidmətlər, xəstəxanalardakı mövcud tutum (boş yer) və ən sürətli marşrut əsasında uyğun xəstəxana variantlarını təqdim edir. Yekun xəstəxana seçimini dispetçer təsdiq edir.`
+ big button (green-confirm, radius 10, `Check`) `Xəstəxananı təsdiqlə` (≈ 20% width).
Plus a reroute banner (SPEC 8.1) above stage 1 when traffic jam: amber bg, `TriangleAlert`, new ETA + alternative.

**States:** loading skeleton cards; empty queue `Aktiv çağırış yoxdur`; stage 2 locked
(`Briqadanın həyati göstəriciləri gözlənilir`); confirmed (button → disabled `✓ Təsdiqləndi`).
SLA timers (SPEC 8.1) render as small chips in the incident card header: green / amber / red.

**Dark-navy variant (04) content, used for the incident queue/timeline view:**
KPIs `Aktiv hadisələr`, `Hərəkətdə ambulanslar`, `Qəbul hazır xəstəxanalar`, `Orta reaksiya vaxtı` (`Zap` amber, `↓ -18%`);
`Canlı hadisə (MR-2026-0148)` vertical timeline (green check done, red ring current, grey pending):
`Müraciət qəbul edildi 09:41` · `Ambulans təyin edildi (A-127) — 09:42` · `Ambulans yolda` `ETA: 7 dəq` · `Xəstə götürüldü 09:49` ·
`Xəstəxana seçimi` `(Dispetçer təsdiqi tələb olunur)` (pink card) · `Xəstəxanaya çatma`;
map with dark-red ETA chip `A-127` `ETA: 12 dəq`; right panel `Xəstəxana seçimi (Dispetçer təsdiqi)`:
`Xəstənin vəziyyəti` `Sinə ağrısı (şübhəli MI)` + `Yüksək təcililik`; `Tələb olunan imkanlar` chips
`Kardiologiya` `EKQ` `Reanimasiya` `Monitorinq`; `Smart Recommendation: tövsiyə olunan xəstəxanalar` radio list
(`Uyğunluq: xx%` · `ETA: 12 dəq` · `Boş çarpayı: 4`), selected = green ring + green-tint; red button `✓ Seçilmiş xəstəxananı təsdiqlə`.

### 3.2 Hospital portal `/hospital`: 04 layout + 01 checklist
**Sidebar** (navy-900; active = teal-nav fill): `İdarə paneli` · `Qəbul sorğuları` (red badge) · `Çarpayı və resurslar` · `Avadanlıqlar` · `Kadr` · `Hesabatlar` · `Parametrlər`
(icons `LayoutDashboard`, `ClipboardList`, `BedDouble`, `Stethoscope`, `Users`, `BarChart3`, `Settings`).
**Top bar** (white): `logo.png` | `Xəstəxana Portalı`; pill `● Onlayn`; user chip `Xəstəxana ▾`; language switcher.
**Content** (page-bg):
1. Hospital header card: `hospital-thumb` placeholder tile + **DEMO** badge, name `Bakı Klinik Tibbi Mərkəz` (700), pill `✓ Sistemə qoşulub`, `son yenilənmə: hh:mm` (freshness colour).
2. `Qəbul sorğuları` + red pill `n yeni`. Case card (white, radius 10): red `Ambulance` icon, `MR-2026-0148` (700),
   red-tint pill `Yüksək təcililik`, `MapPin` `Sinə ağrısı (şübhəli MI)`, `ETA: 12 dəq`, `ChevronRight`;
   buttons `✓ Qəbul et` (green-accept) and `✕ İmtina et` (white, red border + red text; opens reason).
   **No patient name / phone, ever** (SPEC R5). Ambulance: `Təyin olunmuş ambulans: A-127`.
3. `Hazırlıq statusu` (from 01 "Preparation Status"), card with pill `Gələn xəstə`: green checks
   `Çarpayı ayrıldı` · `Kardiologiya komandası xəbərdar edildi` · `Təcili resurslar hazırdır` (checklist, toggleable) + `Təhvil alındı` confirm.
4. `Resursların mövcudluğu (real vaxt)` grid 3×2 (white tiles, icon + label + value):
   `Boş çarpayı` 4 · `Reanimasiya` 2 · `Kardiologiya ✓ Hazır` · `EKQ ✓ Hazır` · `KT / MRT ✓ Hazır` · `Angioqrafiya ✓ Hazır`/`—`.
   Editable (capacity editor: beds, status OPEN/LIMITED/CLOSED, capabilities) with `son yenilənmə`.
**States:** no incoming case `Gələn xəstə yoxdur`; accepted (buttons → `✓ Qəbul edildi`); declined (reason chip).

### 3.3 Crew `/crew` (no mockup: reuse tokens)
Same chrome as hospital (navy sidebar, white top bar `logo` | `Briqada paneli`, pill with ambulance code `A-127`).
Content: (1) assigned incident card (03 incident card style, address details bina/giriş/mərtəbə/mənzil/domofon/orientir);
(2) status buttons, full-width row, in order `Yola çıxdı` (EN_ROUTE) · `Hadisə yerində` (ON_SCENE) · `Xəstə daşınır` (TRANSPORTING) · `Xəstəxanaya çatdı` (ARRIVED):
current = red-btn, done = green-500 outline with check, future = disabled grey;
(3) vitals form `Həyati göstəricilər`: AT (sys/dia), Nəbz, SpO₂, T° inputs (radius 8, border token) + `İlkin qiymətləndirmə` textarea
+ red button `Göstəriciləri göndər`. Submitted vitals render as the 03 vital chips.

### 3.4 Other web screens (login, /city, /demo)
No mockups. Reuse the same chrome, cards, KPI tiles and table styles; login = centred white card on page-bg with `logo.png`.

---

## 4. Mobile screens (02; Expo, 390×844 reference)

Global: page-bg `#F3F8FD`, nav bar = back `ChevronLeft` + centred title (18 pt, 600); bottom tabs
(white, top border): `Əsas` (`home`), `Müraciətlər` (`document-text-outline`), `Profil` (`person`): active red-500 icon+label, inactive text-500.
Always-visible **`103 ilə zəng et`** (SPEC 8.3): red pill FAB above the tab bar (Ionicons `call`).
Footer line above tabs: `Demo məlumatları — real 103 məlumatı deyil` (11 pt, text-500).

1. **Əsas (home)**: `logo.png` centred (≈ 45% width); hero `hero-skyline`/`ambulance` illustration (full width, ≈ 30% height);
   headline `Təcili tibbi yardım çağırın` (28 pt, 700, 2 lines); sub `Sürətli, təhlükəsiz və əlaqələndirilmiş yardım.`;
   two cards side by side (radius 16): `Özüm üçün` (selected: red-tint-50 bg, red-500 1.5 pt border, red `person` icon in red circle) / `Başqası üçün` (white, grey `people`);
   CTA red-btn full width `🚑 Təcili yardım çağır  ›` (MCI `ambulance` + `chevron-forward`); location card (white): red `location` icon, `Mövcud lokasiya`, address 2 lines, green `checkmark-circle` right.
2. **Müraciət məlumatları**: stepper 3 circles + labels `Məlumatlar` (active red filled) · `Lokasiya` · `Təsdiq` (grey ring), connector line;
   `Problem nədir?`; list rows (white, radius 12, red icon left, `chevron-forward` right):
   `Sinə ağrısı` (heart) · `Nəfəs çətinliyi` (lungs) · `Travma / Yaralanma` (bandage) · `Digər` (dots);
   `Əlavə məlumat` + `(istəyə bağlı)` muted; textarea placeholder `Vəziyyəti qısa şəkildə təsvir edin...`; red-btn `Davam et`.
   Then red-flag questions, `Lokasiya` step (address + bina, giriş, mərtəbə, mənzil, domofon, orientir), `Təsdiq` step: same card styles.
3. **Müraciət təsdiqləndi**: big green check (green-500 circle ⌀ 64 pt with 2 halo rings in green-tint);
   green-tint card `Müraciətiniz qəbul edildi` / `103 dispetçer mərkəzində emal olunur və ən uyğun ambulans təyin edilir.`;
   rows with icons: `Müraciət nömrəsi` `MR-2026-0148`; `Qəbul vaxtı` `10 noyabr 2026, 09:41`; `Status` blue pill `Ambulans təyin olunur`;
   step timeline (from 01): `Müraciət qəbul edildi 09:41` · `Ambulans təyin edildi 09:42` · `Yoldadır` · `Çatır` · `Xəstəxanada`;
   info note `Status avtomatik yenilənir`; text button `Müraciəti ləğv et` (until ON_SCENE, reason).
4. **Canlı izləmə**: green-tint card `Ambulans yoldadır` / `Təyin olunmuş ambulans hadisə yerinə gəlir.` (MCI `ambulance` green);
   SVG schematic map card (radius 16): light streets, water area, teal route, ambulance marker, red pin + bubble `Sizin lokasiyanız`, blue origin dot;
   row `Təxmini çatma vaxtı` + big green `7 dəq`; two stats `Məsafə` `4,0 km` · `Ambulans` `A-127`;
   outline green button `📞 103 ilə əlaqə`.
5. **Xəstəxana və müalicə**: green card `Xəstəxana təyin olundu` / `Sizin vəziyyətinizə uyğun xəstəxana seçildi və qəbulunuz təsdiqləndi.`;
   hospital card: placeholder thumb + DEMO badge, `Bakı Klinik Tibbi Mərkəz`, address from API, chevron;
   `Qəbul hazırdır` / `Tibbi heyət sizin gəlişinizə hazırdır.` (green); `Xəstəxanaya çatma vaxtı` `Təxminən 12 dəq`;
   `Marşrut və xidmət xülasəsi`: `Ümumi məsafə 8,2 km` · `Ambulans A-127` · `Təyin olunmuş xəstəxana Bakı Klinik Tibbi Mərkəz`.
6. **Müraciətlər tarixçəsi**: segmented tabs `Hamısı` (red filled) · `Tamamlanmış` · `Ləğv edilmiş` (white, border);
   cards: red ambulance icon, code (700), date `d noyabr yyyy • hh:mm`, symptom with green heart-pulse icon, status pill right
   (`Tamamlanıb` green · `Davam edir` blue · `Ləğv edilib` red-tint), `chevron-forward` → history detail timeline.
   Data from API: `MR-2026-0112` (nəfəs çətinliyi, tamamlanıb), `MR-2026-0098` (travma, tamamlanıb), plus live `MR-2026-0148` when present.
Extra SPEC screens (consent, `Məlumat giriş jurnalı`, first-aid `ümumi məlumat`): same card/list styles; no mockup.

Language switcher (02 top-right): card `🌐 Dil / Language ▾`, options `Azərbaycan dili` (✓, AZ flag) / `İngilis dili` (UK flag). On mobile it lives in Profil.

---

## 5. Deviations (mockup → what we build)

| # | Mockup | We build | Why |
|---|---|---|---|
| D1 | "AI ilə avtomatik ambulans seçimi və göndəriş", "AI ilə avtomatik seçim/göndəriş" | "Ambulans seçimi və göndəriş" + "Smart Recommendation" | SPEC R1, R6 |
| D2 | "AI seçimi" badge, "AI tərəfindən tövsiyə olunan xəstəxanalar", "AI Əməliyyatları", "AI analizi" | "Tövsiyə olunur", "Smart Recommendation: tövsiyə olunan xəstəxanalar" | R6: never "AI" in UI |
| D3 | "AI avtomatik seçdi və göndərdi: A-127" + "Göndəriş avtomatik icra edildi"; "Ambulans avtomatik təyin edildi" | "Tövsiyə: A-127 — ETA 7 dəq" + explicit **"Təyinatı təsdiqlə"** + **"Sürətli təsdiq"**; "Ambulans təyin edildi" | R1 never auto-dispatch |
| D4 | IDs `MR-2026-01482`, `MR-2026-014782` | `MR-2026-0148` | SPEC §6 |
| D5 | Ambulances "Ambulance A/B", "B-12", "A-07" | `A-127` (canonical set A-142/A-127/A-103/A-118/A-131) | SPEC §6 |
| D6 | "Respublika Təcili Yardım Xəstəxanası"; "Bakı Klinik**i** Tibbi Mərkəz", "Bakı Klinik Tibb Mərkəzi", "Baku Clinical Medical Center" | "Respublika Kardiologiya Mərkəzi"; "Bakı Klinik Tibbi Mərkəz" | SPEC §6 |
| D7 | Hospital ETAs 7/11/14 (03); beds 3 for Mərkəzi (04) | ETAs **12/14/17**, beds **4/6/2** | SPEC §6.1 canonical decision |
| D8 | KPI numbers 18 / 27 / 6 / 8,4 (03), 6 / 14 / 8 / 6.8 (04), deltas | computed from the API, never copied | no fake data |
| D9 | Uyğunluq % (85/95/78, 98/94/91) | computed by rule-based scoring | SPEC §7 |
| D10 | Timeline times 09:37 / 09:38 / 10:05 / 09:53 | canonical 09:41 / 09:42 / 09:49 / 09:56 / 09:57 / 09:58 / 10:10 / 10:13 | SPEC §6 |
| D11 | "Status yenilənmələri barədə sizə bildiriş göndəriləcək" / "We'll notify you at every step" | "Status avtomatik yenilənir" | no push built |
| D12 | Mobile real map (tiles) | styled **SVG schematic** (same colours, route, pins) | SPEC R7 |
| D13 | Hospital photos | placeholder tile (`hospital-thumb.png` or neutral tile) + **DEMO** badge | SPEC §1.1 |
| D14 | no disclaimer | footer **"Demo məlumatları — real 103 məlumatı deyil"** on every screen | SPEC §1.1 |
| D15 | 03 header wordmark (teal heart + green italic "MedRoute") | official `logo.png` | logo is never redrawn |
| D16 | 03 light sidebar | navy sidebar + white top bar from 04 | SPEC §12 dark navy |
| D17 | Symptom "Nəfəsalma çətinliyi"; "tənəffüslük"; "Kəskin koronar sindrom ehtimalı (şübhəli miokard infarktı)" | "Nəfəs çətinliyi"; canonical symptoms; "Şübhəli koronar sindrom" | SPEC §6 exact values |
| D18 | Mockup typos ("Ahürulanıs yoldadır", "Göndəriş") | corrected AZ ("Ambulans yoldadır") | typo |
| D19 | n/a | added: "Niyə bu ambulans?" reasons, override with reason, SLA timers, freshness "son yenilənmə", reroute banner, "Ən sürətli uyğun" / "Ən ixtisaslaşmış" chips, "103 ilə zəng et" FAB, cancel button | SPEC §8 |
| D20 | 01 English hospital portal labels | AZ translations (`Hazırlıq statusu`, `Çarpayı ayrıldı`, …); EN via i18n | az default |
| D21 | History dates/statuses (10 noyabr / 22 oktyabr / 5 oktyabr; 0112 "Davam edir") | from seed/API (0112 and 0098 completed) | SPEC §6 history seed |
| D22 | 04 hospital card "Sistemə qoşulub" photo | same layout, placeholder + DEMO | D13 |
| D23 | Marketing panels (goals, B2C/B2G/B2B banners, "Tam proses", "Dəyər təklifi") | not built (slides only) | not product UI |
| D24 | 03 faint heart/skyline watermarks | omitted | decorative |
