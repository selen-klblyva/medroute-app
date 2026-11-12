"""P9 i18n audit: no hard-coded Azerbaijani UI text outside the i18n files, az/en parity, and
every backend-generated reason/assessment has an English rendering (no mixed-language UI)."""
import re
from pathlib import Path

from sqlmodel import select

from app import canonical as C
from app.models import Ambulance, Hospital

ROOT = Path(__file__).resolve().parents[2]
AZ = re.compile(r"[əışçöüğƏİŞÇÖÜĞ]")
SRC_DIRS = ["web/app", "web/components", "web/lib", "mobile/app", "mobile/components", "mobile/lib",
            "mobile/constants"]
# Files whose job is to hold Azerbaijani text: dictionaries, translators, first-aid (az+en pairs),
# canonical data values that are sent to the API (SPEC §6).
ALLOWED_FILES = {"web/lib/i18n/az.ts", "web/lib/i18n/en.ts", "web/lib/i18n/server.ts",
                 "mobile/lib/i18n/az.ts", "mobile/lib/i18n/en.ts", "mobile/lib/i18n/server.ts",
                 "mobile/constants/firstAid.ts", "mobile/constants/canonical.ts"}
# Data values (stored API values / dictionary keys / proper names), never shown untranslated.
ALLOWED_LITERALS = {
    "giriş", "mərtəbə", "mənzil",                                   # address_details keys
    "sinə ağrısı", "nəfəs çətinliyi", "ümumi halsızlıq", "huşun itirilməsi", "ürəkdöyünmə",  # symptom keys
    "Nərimanov r.", "Səbail r.",                                     # map district labels (place names)
    "Məlumat ",                                                      # prefix match on a server reason
}
STRING = re.compile(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'|`((?:[^`\\]|\\.)*)`')
COMMENT = re.compile(r"/\*.*?\*/|(?<![:\"'])//[^\n]*|\{/\*.*?\*/\}", re.S)


def _sources():
    for d in SRC_DIRS:
        for p in (ROOT / d).rglob("*.ts*"):
            rel = p.relative_to(ROOT).as_posix()
            if "node_modules" not in p.parts and rel not in ALLOWED_FILES:
                yield rel, p.read_text(encoding="utf-8")


def test_no_hardcoded_azerbaijani_outside_i18n():
    offenders = []
    for rel, src in _sources():
        code = COMMENT.sub("", src)
        for m in STRING.finditer(code):
            lit = next(g for g in m.groups() if g is not None)
            if AZ.search(lit) and lit not in ALLOWED_LITERALS:
                offenders.append(f"{rel}: {lit[:60]!r}")
        # JSX text between tags, e.g. <Text>Təsdiq</Text>
        for m in re.finditer(r">([^<>{}\n]*[əışçöüğƏİŞÇÖÜĞ][^<>{}\n]*)<", code):
            offenders.append(f"{rel}: JSX {m.group(1).strip()[:60]!r}")
    assert not offenders, "\n".join(offenders)


def _keys(path: str) -> set[str]:
    return set(re.findall(r'^\s*"([^"]+)":', (ROOT / path).read_text(encoding="utf-8"), re.M))


def test_az_en_dictionaries_have_the_same_keys():
    for client in ("web", "mobile"):
        az, en = _keys(f"{client}/lib/i18n/az.ts"), _keys(f"{client}/lib/i18n/en.ts")
        assert az == en, (client, sorted(az ^ en)[:20])


def test_english_values_are_english():
    """Only the mandatory bilingual footer and proper names may carry Azerbaijani letters."""
    ok = ("Demo məlumatları — real 103 məlumatı deyil", "Bakı Klinik")
    for client in ("web", "mobile"):
        src = (ROOT / f"{client}/lib/i18n/en.ts").read_text(encoding="utf-8")
        for key, val in re.findall(r'^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"', src, re.M):
            stripped = val
            for o in ok:
                stripped = stripped.replace(o, "")
            assert not AZ.search(stripped), (client, key, val)


def _translator():
    src = (ROOT / "web/lib/i18n/server.ts").read_text(encoding="utf-8")
    exact = set(re.findall(r'^\s*"([^"]+)":\s*$|^\s*"([^"]+)": "', src, re.M))
    exact = {a or b for a, b in exact}
    rules = [re.compile(r) for r in re.findall(r"^\s*\[/(\^.*?\$)/,", src, re.M)]
    return exact, rules


def test_mobile_translator_mirrors_web():
    strip = lambda s: [l for l in s.splitlines() if "Mirror" not in l]  # noqa: E731
    web = (ROOT / "web/lib/i18n/server.ts").read_text(encoding="utf-8")
    mob = (ROOT / "mobile/lib/i18n/server.ts").read_text(encoding="utf-8")
    assert strip(web) == strip(mob)


def test_every_backend_reason_has_an_english_rendering(client, auth, session):
    exact, rules = _translator()
    covered = lambda s: s in exact or any(r.match(s) for r in rules)  # noqa: E731
    ids = {a.code: a.id for a in session.exec(select(Ambulance)).all()}
    ids.update({h.name: h.id for h in session.exec(select(Hospital)).all()})
    d, adm = auth("dispatcher"), auth("admin")
    iid = client.post("/demo/new-incident", headers=adm).json()["id"]
    texts: list[str] = []
    amb = client.get(f"/incidents/{iid}/recommendations", headers=d).json()["ambulance"]
    texts += [r for c in amb["candidates"] for r in c["reasons"]]
    client.post(f"/incidents/{iid}/dispatch", json={"ambulance_id": ids["A-127"], "quick": True}, headers=d)
    client.post("/demo/step", headers=adm)
    client.post("/demo/step", headers=adm)
    client.post("/demo/stale-hospital", headers=adm)  # adds the "köhnədir" variant
    rec = client.get(f"/incidents/{iid}/recommendations", headers=d).json()["hospital"]
    texts += [r for c in rec["candidates"] for r in c["reasons"]]
    texts.append(rec["preliminary_assessment"]["assessment"])
    texts += [c["acceptance"]["label"] for c in rec["candidates"]]
    texts.append(C.CANONICAL_ASSESSMENT)
    for code in ("MR-2026-0112", "MR-2026-0098"):  # seeded history (mobile history detail)
        hist = client.get("/incidents", params={"include_seeded": True}, headers=d).json()
        hid = next(i["id"] for i in hist if i["code"] == code)
        det = client.get(f"/incidents/{hid}", headers=d).json()
        texts += [v["assessment"] for v in det["vitals"] if v["assessment"]]
        for dec in det["dispatch_decisions"]:
            texts += dec.get("chosen_reasons") or []
            if dec.get("override_reason"):
                texts.append(dec["override_reason"])
    missing = sorted({t for t in texts if AZ.search(t) and not covered(t)})
    assert not missing, missing
