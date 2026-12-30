"""Read-only validation of the data contract used by the public guide."""
import argparse
import datetime as dt
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

FILES = ("categories", "guides", "season", "updates", "external-links")
ID = re.compile(r"[a-z0-9][a-z0-9_-]*")
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
TIMESTAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})")
MISSING = object()


def strict_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key!r}")
        result[key] = value
    return result


def invalid_constant(value):
    raise ValueError(f"invalid JSON constant: {value}")


def https_url(value):
    if not isinstance(value, str) or not value or any(c.isspace() or ord(c) < 32 or ord(c) == 127 or c == "\\" for c in value):
        return False
    try:
        parts = urlsplit(value)
        host = parts.hostname or ""
        # Only public HTTPS links, no user information or unusual ports.
        return (parts.scheme == "https" and "." in host and
                all(re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?", label)
                    for label in host.split(".")) and
                "@" not in parts.netloc and parts.port in (None, 443))
    except ValueError:
        return False


class HomeRefs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.source = []
        self.feedback = []
        self.in_feedback = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "section" and attrs.get("id") == "feedback":
            self.in_feedback = True
        if "data-guide" in attrs:
            self.refs.append(("guide", attrs["data-guide"], self.getpos()[0]))
        href = attrs.get("href")
        if isinstance(href, str) and href.startswith("#guides="):
            self.refs.append(("category", href[len("#guides="):], self.getpos()[0]))
        if attrs.get("id") == "source":
            self.source.append(href)
        if self.in_feedback and tag == "a":
            self.feedback.append(href)

    def handle_endtag(self, tag):
        if tag == "section":
            self.in_feedback = False


class Validator:
    def __init__(self):
        self.errors = []
        self.counts = {}

    def error(self, path, message):
        self.errors.append(f"{path}: {message}")

    def read(self, root, name):
        path = f"data/{name}.json"
        try:
            return json.loads((root / path).read_text(encoding="utf-8"),
                              object_pairs_hook=strict_object, parse_constant=invalid_constant)
        except (OSError, UnicodeError, ValueError) as exc:
            self.error(path, str(exc))
            return MISSING

    def obj(self, value, path):
        if not isinstance(value, dict):
            self.error(path, "expected object")
            return {}
        return value

    def array(self, value, path, nonempty=False):
        if not isinstance(value, list):
            self.error(path, "expected array")
            return []
        if nonempty and not value:
            self.error(path, "must not be empty")
        return value

    def string(self, value, path, empty=False):
        if not isinstance(value, str) or (not empty and not value.strip()):
            self.error(path, "expected string" if empty else "expected nonempty string")
            return None
        return value

    def identifier(self, value, path):
        if not isinstance(value, str) or not ID.fullmatch(value):
            self.error(path, "invalid ID (use lowercase letters, digits, hyphen or underscore)")
            return None
        return value

    def url(self, value, path):
        if not https_url(value):
            self.error(path, "expected absolute HTTPS URL without credentials")
            return None
        return value

    def date(self, value, path, nullable=False):
        if value is None and nullable:
            return None
        if isinstance(value, str) and DATE.fullmatch(value):
            try:
                return dt.date.fromisoformat(value)
            except ValueError:
                pass
        self.error(path, "expected valid YYYY-MM-DD date")
        return None

    def timestamp(self, value, path, kst=False):
        if isinstance(value, str) and TIMESTAMP.fullmatch(value) and (not kst or value.endswith("+09:00")):
            try:
                return dt.datetime.fromisoformat(value)
            except ValueError:
                pass
        self.error(path, "expected valid ISO 8601 timestamp" + (" with +09:00 offset" if kst else " with explicit timezone"))
        return None

    def metadata_date(self, value, path):
        if value is None:
            return None
        if isinstance(value, str) and DATE.fullmatch(value):
            return self.date(value, path)
        return self.timestamp(value, path)

    def unique(self, value, seen, path):
        if value is None:
            return
        if value in seen:
            self.error(path, f"duplicate value {value!r}")
        seen.add(value)

    def links(self, value, path):
        rows = self.array(value, path)
        for i, row in enumerate(rows):
            p = f"{path}[{i}]"
            row = self.obj(row, p)
            self.string(row.get("title"), p + ".title")
            self.url(row.get("url"), p + ".url")
        return len(rows)

    def categories(self, value):
        path = "data/categories.json"
        rows = self.array(value, path, nonempty=True)
        ids = set()
        for i, row in enumerate(rows):
            p = f"{path}[{i}]"
            row = self.obj(row, p)
            self.unique(self.identifier(row.get("id"), p + ".id"), ids, p + ".id")
            self.string(row.get("name"), p + ".name")
            color = row.get("color")
            if not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
                self.error(p + ".color", "expected #RRGGBB")
        self.counts["categories"] = len(rows)
        return ids

    def guides(self, value, category_ids):
        path = "data/guides.json"
        data = self.obj(value, path)
        self.url(data.get("sourceUrl"), path + ".sourceUrl")
        feedback = self.obj(data.get("feedback"), path + ".feedback")
        for key in ("title", "description"):
            self.string(feedback.get(key), path + ".feedback." + key)
        self.url(feedback.get("url"), path + ".feedback.url")
        guides = self.array(data.get("guides"), path + ".guides", nonempty=True)
        placements = self.array(data.get("placements"), path + ".placements", nonempty=True)
        ids, urls, lookup, memberships = set(), set(), {}, {}
        for i, row in enumerate(guides):
            p = f"{path}.guides[{i}]"
            row = self.obj(row, p)
            gid = self.identifier(row.get("id"), p + ".id")
            self.unique(gid, ids, p + ".id")
            self.string(row.get("title"), p + ".title")
            self.string(row.get("description"), p + ".description", empty=True)
            if "display" in row:
                display = self.obj(row["display"], p + ".display")
                fields = [("title", 64), ("description", 200), ("context", 80)]
                if "preview" in display:
                    fields.append(("preview", 58))
                for key, max_length in fields:
                    value = self.string(display.get(key), p + ".display." + key)
                    if value is not None and len(value) > max_length:
                        self.error(p + ".display." + key, f"exceeds {max_length} characters")
            self.unique(self.url(row.get("url"), p + ".url"), urls, p + ".url")
            cats = set()
            for j, cat in enumerate(self.array(row.get("categories"), p + ".categories", nonempty=True)):
                cp = f"{p}.categories[{j}]"
                cat = self.identifier(cat, cp)
                self.unique(cat, cats, cp)
                if cat is not None and cat not in category_ids:
                    self.error(cp, "unknown category")
            if gid is not None:
                lookup[gid] = row
                memberships[gid] = cats
            for key in ("tags", "aliases"):
                if key == "aliases" and key not in row:
                    continue
                for j, label in enumerate(self.array(row.get(key), p + "." + key)):
                    self.string(label, f"{p}.{key}[{j}]")
            if "image" in row and row["image"] is not None:
                self.string(row["image"], p + ".image")
            for key in ("publishedAt", "updatedAt"):
                self.metadata_date(row.get(key, MISSING), p + "." + key)
            status = self.string(row.get("status"), p + ".status")
            self.date(row.get("verifiedAt", MISSING), p + ".verifiedAt", nullable=status != "link-verified")
            self.string(row.get("freshness"), p + ".freshness")
            self.string(row.get("freshnessNote"), p + ".freshnessNote")
            if "freshnessWarning" in row:
                self.string(row["freshnessWarning"], p + ".freshnessWarning")
        pairs = set()
        for i, row in enumerate(placements):
            p = f"{path}.placements[{i}]"
            row = self.obj(row, p)
            gid = self.identifier(row.get("id"), p + ".id")
            cat = self.identifier(row.get("category"), p + ".category")
            self.string(row.get("title"), p + ".title")
            self.string(row.get("description"), p + ".description", empty=True)
            self.url(row.get("url"), p + ".url")
            if gid is not None and cat is not None:
                self.unique((gid, cat), pairs, p)
            if gid not in lookup:
                self.error(p + ".id", "unknown guide")
            else:
                if cat not in memberships[gid]:
                    self.error(p + ".category", "category missing from guide")
                if row.get("url") != lookup[gid].get("url"):
                    self.error(p + ".url", "does not match guide URL")
            if cat not in category_ids:
                self.error(p + ".category", "unknown category")
        for gid, cats in memberships.items():
            for cat in sorted(cats):
                if (gid, cat) not in pairs:
                    self.error(path + ".placements", f"missing placement for {gid}/{cat}")
        self.counts.update(guides=len(guides), placements=len(placements))
        return ids, data.get("sourceUrl"), feedback.get("url")

    def season(self, value):
        path = "data/season.json"
        data = self.obj(value, path)
        rows = self.array(data.get("events"), path + ".events")
        self.string(data.get("title"), path + ".title", empty=not rows)
        self.date(data.get("verifiedAt", MISSING), path + ".verifiedAt", nullable=not rows)
        if "timingVerifiedAt" in data:
            self.date(data["timingVerifiedAt"], path + ".timingVerifiedAt")
        self.links(data.get("links"), path + ".links")
        ids = set()
        self.season_events(data, path, rows, ids)
        self.counts["events"] = len(rows)
        # The next season waits in the same file until its own start.
        if "next" in data:
            q = path + ".next"
            later = self.obj(data["next"], q)
            later_rows = self.array(later.get("events"), q + ".events")
            self.string(later.get("title"), q + ".title")
            self.timestamp(later.get("startsAt"), q + ".startsAt", kst=True)
            self.date(later.get("verifiedAt", MISSING), q + ".verifiedAt")
            self.links(later.get("links"), q + ".links")
            self.season_events(later, q, later_rows, ids)

    def season_events(self, data, path, rows, ids):
        for i, row in enumerate(rows):
            p = f"{path}.events[{i}]"
            row = self.obj(row, p)
            self.unique(self.identifier(row.get("id"), p + ".id"), ids, p + ".id")
            for key in ("title", "kind"):
                self.string(row.get(key), p + "." + key)
            self.url(row.get("url"), p + ".url")
            if "titleEn" in row:
                self.string(row["titleEn"], p + ".titleEn")
            if "note" in row:
                self.string(row["note"], p + ".note", empty=True)
            start = self.date(row.get("startDate"), p + ".startDate")
            end = self.date(row["endDate"], p + ".endDate") if "endDate" in row else None
            if start and end and end < start:
                self.error(p + ".endDate", "before startDate")
            shown = [self.date(row[key], p + "." + key) for key in ("kstStartDate", "kstEndDate") if key in row]
            if len(shown) == 2 and all(shown) and shown[1] < shown[0]:
                self.error(p + ".kstEndDate", "before kstStartDate")
            times = {key: self.timestamp(row[key], p + "." + key, kst=True)
                     for key in ("startsAt", "endsAt") if key in row}
            if times.get("startsAt") and times.get("endsAt") and times["endsAt"] < times["startsAt"]:
                self.error(p + ".endsAt", "before startsAt")
            # Source date and KST date can differ; never equate them artificially.
            if "timeBasis" in row:
                if row["timeBasis"] not in ("server-reset", "weekly-reset", "reported-utc", "ota-schedule"):
                    self.error(p + ".timeBasis", "unknown time basis")
                if not times:
                    self.error(p + ".timeBasis", "requires KST timestamp")
                self.url(row.get("timeSource"), p + ".timeSource")
            if "timeNote" in row:
                self.string(row["timeNote"], p + ".timeNote")
            if "forecast" in row and row["forecast"] is not True:
                self.error(p + ".forecast", "must be true or absent")
        main_ids = set()
        for i, value in enumerate(self.array(data.get("mainEventIds", []), path + ".mainEventIds")):
            q = f"{path}.mainEventIds[{i}]"
            event_id = self.identifier(value, q)
            self.unique(event_id, main_ids, q)
            if event_id not in ids:
                self.error(q, "unknown event ID")
        for key, fields in (("passCards", ("title", "kind")), ("otherCards", ("title", "note"))):
            if key in data:
                for i, row in enumerate(self.array(data[key], path + "." + key)):
                    p = f"{path}.{key}[{i}]"
                    row = self.obj(row, p)
                    for field in fields:
                        self.string(row.get(field), p + "." + field)

    def updates(self, value):
        path = "data/updates.json"
        data = self.obj(value, path)
        rows = self.array(data.get("entries"), path + ".entries")
        self.date(data.get("verifiedAt", MISSING), path + ".verifiedAt", nullable=not rows)
        self.links(data.get("links"), path + ".links")
        ids = set()
        for i, row in enumerate(rows):
            p = f"{path}.entries[{i}]"
            row = self.obj(row, p)
            self.unique(self.identifier(row.get("id"), p + ".id"), ids, p + ".id")
            self.date(row.get("date"), p + ".date")
            for key in ("title", "kind", "note"):
                self.string(row.get(key), p + "." + key)
            if row.get("kind") not in ("밸런스 조정 (OTA)", "OTA", "클라이언트 패치"):
                self.error(p + ".kind", "unknown update type")
            self.url(row.get("url"), p + ".url")
            for j, change in enumerate(self.array(row.get("changes", []), p + ".changes")):
                q = f"{p}.changes[{j}]"
                change = self.obj(change, q)
                self.string(change.get("name"), q + ".name")
                if change.get("type") not in ("nerf", "buff", "adjust"):
                    self.error(q + ".type", "unknown change type")
                if ("from" in change) != ("to" in change) or not ("to" in change or "text" in change):
                    self.error(q, "needs from and to, or text")
        self.counts["updates"] = len(rows)

    def external(self, value):
        path = "data/external-links.json"
        data = self.obj(value, path)
        self.counts["externalLinks"] = self.links(data.get("links"), path + ".links")
        self.counts["shortcuts"] = self.links(data.get("shortcuts"), path + ".shortcuts")
        self.counts["externalSites"] = self.links(data.get("externalSites"), path + ".externalSites")

    def home(self, root, guide_ids, category_ids, source, feedback):
        try:
            parser = HomeRefs()
            parser.feed((root / "index.html").read_text(encoding="utf-8"))
            parser.close()
        except (OSError, UnicodeError, ValueError) as exc:
            self.error("index.html", str(exc))
            return
        for kind, value, line in parser.refs:
            ids = guide_ids if kind == "guide" else category_ids
            if value not in ids:
                self.error(f"index.html:{line}", f"unknown {kind} reference {value!r}")
        if parser.source != [source] or not https_url(source):
            self.error("index.html#source", "must match guides.json sourceUrl")
        if feedback not in parser.feedback or not https_url(feedback):
            self.error("index.html#feedback", "missing guides.json feedback URL")
        self.counts["homeRefs"] = len(parser.refs)

    def run(self, root):
        root = Path(root)
        data = {name: self.read(root, name) for name in FILES}
        # Stop schema validation when parsing failed; do not emit misleading cascades.
        if self.errors:
            return self
        cats = self.categories(data["categories"])
        ids, source, feedback = self.guides(data["guides"], cats)
        self.season(data["season"])
        self.updates(data["updates"])
        self.external(data["external-links"])
        self.home(root, ids, cats, source, feedback)
        return self


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1],
                        help="repository or test fixture root")
    args = parser.parse_args()
    result = Validator().run(args.root)
    if result.errors:
        for error in result.errors:
            print(error, file=sys.stderr)
        print(f"Data validation FAILED: {len(result.errors)} error(s); do not deploy.", file=sys.stderr)
        return 1
    print("Data validation PASSED: " + ", ".join(f"{k}={v}" for k, v in result.counts.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
