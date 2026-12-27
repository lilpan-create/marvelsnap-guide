"""Offline card catalog intake. Does not fetch, upload or publish data."""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

FIELDS = {"id", "nameKo", "nameEn", "cost", "power", "effectSummary", "series", "released", "verifiedAt", "sourceId", "aliases", "triggers", "roles", "archetypes", "synergies", "constraints", "analysisSourceId"}
REQUIRED = {"id", "nameKo", "nameEn", "cost", "power", "effectSummary", "series", "released", "verifiedAt", "sourceId"}
ROLES = {"power", "utility", "tech"}
TRIGGERS = {"on-reveal", "ongoing", "end-of-turn", "end-of-game", "game-start", "activate", "objective", "other", "none"}
SOURCE_FIELDS = {"id", "name", "url", "basis", "evidence", "verifiedAt", "scope"}

def reject_duplicates(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError("Duplicate JSON key: " + key)
        out[key] = value
    return out

def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"), object_pairs_hook=reject_duplicates,
                      parse_constant=lambda value: (_ for _ in ()).throw(ValueError("Invalid number: " + value)))

def nonempty(v):
    return isinstance(v, str) and bool(v.strip())

def date(v):
    if not isinstance(v, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
        return None
    try:
        return dt.date.fromisoformat(v)
    except ValueError:
        return None

def https(v):
    if not isinstance(v, str) or any(c.isspace() or ord(c) < 32 for c in v):
        return False
    try:
        u = urlsplit(v)
        return u.scheme == "https" and bool(u.hostname) and not u.username and not u.password
    except ValueError:
        return False

def identifier(v):
    return isinstance(v, str) and bool(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", v))

def string_list(v):
    return isinstance(v, list) and all(nonempty(s) for s in v) and len({s.strip().casefold() for s in v}) == len(v)

def validate(data, as_of, previous=None):
    errors = []
    def check(ok, msg):
        if not ok:
            errors.append(msg)
    if not isinstance(data, dict):
        return ["Root must be an object"], {}
    check(set(data) == {"schemaVersion", "snapshotDate", "patch", "coverage", "expectedIds", "coverageSourceId", "sources", "cards"}, "Root fields mismatch")
    check(type(data.get("schemaVersion")) is int and data.get("schemaVersion") == 1, "schemaVersion must be 1")
    snapshot = date(data.get("snapshotDate"))
    check(snapshot == as_of, "snapshotDate must match requested verification date")
    check(nonempty(data.get("patch")), "Patch/version required")
    check(data.get("coverage") == "released-collectible", "Coverage must be released-collectible")
    expected = data.get("expectedIds")
    expected_ok = isinstance(expected, list) and bool(expected) and all(identifier(s) for s in expected)
    check(expected_ok, "Non-empty independently confirmed released card ID list required")
    expected_set = {s.casefold() for s in expected} if expected_ok else set()
    if expected_ok:
        check(len(expected_set) == len(expected), "Duplicate expected card IDs")
    sources = {}
    raw_sources = data.get("sources")
    check(isinstance(raw_sources, list) and bool(raw_sources), "Sources required")
    for i, src in enumerate(raw_sources if isinstance(raw_sources, list) else []):
        loc = f"sources[{i}]"
        if not isinstance(src, dict):
            errors.append(loc + ": object required"); continue
        check(set(src) == SOURCE_FIELDS, loc + ": fields mismatch")
        sid = src.get("id")
        sid_ok = identifier(sid)
        check(sid_ok and sid not in sources, loc + ": unique ID required")
        if sid_ok and sid not in sources:
            sources[sid] = src
        check(nonempty(src.get("name")), loc + ": name required")
        basis = src.get("basis")
        check(basis in ("own", "licensed"), loc + ": own or licensed basis required")
        check(nonempty(src.get("evidence")), loc + ": rights evidence required")
        verified = date(src.get("verifiedAt"))
        check(verified is not None and verified <= as_of, loc + ": rights verification date invalid")
        check(https(src.get("url")) if basis == "licensed" else src.get("url") is None or https(src.get("url")), loc + ": source URL invalid")
        scope = src.get("scope")
        check(string_list(scope) and bool(scope) and all(s in {"card-data", "coverage", "analysis"} for s in scope), loc + ": rights scope invalid")
    def source_ok(sid, scope):
        if not isinstance(sid, str):
            return False
        s = sources.get(sid, {})
        return isinstance(s.get("scope"), list) and scope in s["scope"]
    check(source_ok(data.get("coverageSourceId"), "coverage"), "Coverage source with confirmed scope required")
    cards = data.get("cards")
    check(isinstance(cards, list) and bool(cards), "Non-empty card list required")
    ids = {}
    for i, card in enumerate(cards if isinstance(cards, list) else []):
        loc = f"cards[{i}]"
        if not isinstance(card, dict):
            errors.append(loc + ": object required"); continue
        check(REQUIRED <= card.keys() <= FIELDS, loc + ": fields mismatch")
        cid = card.get("id")
        cid_ok = identifier(cid)
        check(cid_ok and cid.casefold() not in ids, loc + ": unique card ID required")
        if cid_ok and cid.casefold() not in ids:
            ids[cid.casefold()] = card
        for key in ("nameKo", "nameEn", "effectSummary", "series"):
            check(nonempty(card.get(key)), loc + ": " + key + " required")
        for key in ("cost", "power"):
            check(type(card.get(key)) is int, loc + ": " + key + " integer required")
        check(card.get("released") is True, loc + ": only confirmed released collectible cards")
        check(date(card.get("verifiedAt")) == as_of, loc + ": verify card on snapshot date")
        check(source_ok(card.get("sourceId"), "card-data"), loc + ": card data source required")
        for key in ("aliases", "triggers", "roles", "archetypes", "synergies", "constraints"):
            if key in card:
                check(string_list(card[key]), loc + ": " + key + " invalid")
        for key, values in (("roles", ROLES), ("triggers", TRIGGERS)):
            if key in card and string_list(card[key]):
                check(set(card[key]) <= values, loc + ": unknown " + key)
        if any(key in card and card[key] for key in ("roles", "archetypes", "synergies", "constraints", "triggers", "aliases")) or "analysisSourceId" in card:
            check(source_ok(card.get("analysisSourceId"), "analysis"), loc + ": analysis source required")
    missing = sorted(expected_set - ids.keys())
    unexpected = sorted(ids.keys() - expected_set)
    check(not missing, "Missing expected IDs: " + ", ".join(missing))
    check(not unexpected, "Unexpected IDs: " + ", ".join(unexpected))
    report = {"expected": len(expected_set), "records": len(ids), "missing": missing, "unexpected": unexpected}
    if previous is not None:
        if not isinstance(previous, list) or not all(identifier(s) for s in previous) or len({s.casefold() for s in previous}) != len(previous):
            errors.append("Previous ID list invalid")
        else:
            old = {s.casefold() for s in previous}
            report["addedSincePrevious"] = sorted(ids.keys() - old)
            report["removedSincePrevious"] = sorted(old - ids.keys())
    return errors, report

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file")
    parser.add_argument("--as-of", required=True, help="KST verification date YYYY-MM-DD")
    parser.add_argument("--previous-ids", help="Private JSON array of prior IDs")
    args = parser.parse_args()
    try:
        as_of = date(args.as_of)
        today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
        if as_of is None or as_of > today:
            raise ValueError("Invalid or future verification date")
        errors, report = validate(read_json(args.file), as_of, read_json(args.previous_ids) if args.previous_ids else None)
        print(json.dumps({"status": "invalid" if errors else "structurally-valid", "errors": errors, "report": report,
                          "note": "Human verification of scope, rights, source truth, game accuracy and publication approval is required."}, ensure_ascii=False, indent=2))
        return 1 if errors else 0
    except (OSError, ValueError, TypeError) as exc:
        print("Invalid input: " + str(exc), file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
