"""Read-only HTTP link audit; never update the guide catalog."""
import argparse
import collections
import datetime as dt
import html
import http.client
import json
import os
import re
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

AUTOMATED_HOSTS = frozenset({"gall.dcinside.com"})
MANUAL_ONLY_HOSTS = frozenset({"marvelsnap.helpshift.com", "marvelsnap.com", "m.blog.naver.com"})
HOSTS = AUTOMATED_HOSTS | MANUAL_ONLY_HOSTS
BOT = "MarvelSnapGuideLinkCheck"
UA = BOT + "/1.0 (+https://lilpan-create.github.io/marvelsnap-guide/)"
KST = dt.timezone(dt.timedelta(hours=9))
MIN_DELAY = 3
MAX_DELAY = 30
ROBOTS_LIMIT = 512 * 1024
PAGE_LIMIT = 64 * 1024
LABELS = {
    "http_reachable": "HTTP 응답 정상 (내용 미검증)",
    "redirect_review": "리디렉션 검토",
    "not_found_review": "404/410 확인 필요",
    "interstitial_review": "제한·오류 화면 의심",
    "access_restricted": "접근 제한",
    "rate_limited": "요청 제한",
    "temporary_error": "일시 오류",
    "http_other_review": "기타 HTTP 검토",
    "robots_disallowed": "robots.txt 제외",
    "robots_unavailable": "robots.txt 확인 불가",
    "skipped_host_restricted": "호스트 검사 중단",
    "invalid_url": "URL 검토",
    "manual_only": "공식 사이트 수동 확인 대상",
}


def now():
    return dt.datetime.now(KST).isoformat(timespec="seconds")


def valid_url(url):
    try:
        p = urlsplit(url)
        if (p.scheme == "https" and p.hostname in HOSTS and
                not p.username and not p.password and p.port in (None, 443)
                and p.netloc in (p.hostname, p.hostname + ":443")
                and not p.fragment and all(32 < ord(c) < 127 for c in url)):
            return p
    except (ValueError, TypeError):
        pass
    return None


@dataclass
class Response:
    status: int
    body: bytes = b""
    location: str = ""
    content_type: str = ""


def request(url, limit):
    """Direct HTTPS GET, no redirect, retry, cookie or alternate route."""
    p = valid_url(url)
    if p is None:
        raise ValueError("URL outside approved scope")
    if p.hostname not in AUTOMATED_HOSTS:
        raise ValueError("Host excluded from automated requests")
    conn = http.client.HTTPSConnection(p.hostname, timeout=10)
    target = (p.path or "/") + ("?" + p.query if p.query else "")
    try:
        conn.request("GET", target, headers={
            "User-Agent": UA, "Accept": "*/*", "Accept-Encoding": "identity",
            "Connection": "close",
        })
        with conn.getresponse() as res:
            return Response(res.status, res.read(limit + 1),
                            (res.getheader("Location") or "")[:1024],
                            res.getheader("Content-Type") or "")
    finally:
        conn.close()


@dataclass
class Robots:
    rules: list
    delay: float = MIN_DELAY

    def allows(self, url):
        p = urlsplit(url)
        target = (p.path or "/") + ("?" + p.query if p.query else "")
        matches = []
        for allow, path in self.rules:
            if not path:
                continue
            anchor = path.endswith("$")
            pattern = path[:-1] if anchor else path
            regex = "^" + ".*".join(re.escape(x) for x in pattern.split("*"))
            if anchor:
                regex += "$"
            if re.search(regex, target):
                matches.append((len(pattern.replace("*", "")), allow))
        return max(matches, default=(0, True))[1]


def parse_robots(body):
    """Parse applicable robots groups; longest matching path, Allow wins ties."""
    if len(body) > ROBOTS_LIMIT:
        raise ValueError("robots too large")
    content = body.decode("utf-8-sig")
    if content.lstrip().startswith("<") or "\x00" in content:
        raise ValueError("robots is not plain text")
    groups = []
    agents, rules = [], []
    recognized = False
    for raw in content.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        key, sep, value = line.partition(":")
        if not sep:
            continue
        key, value = key.strip().lower(), value.strip()
        if key == "user-agent":
            recognized = True
            if rules:
                groups.append((agents, rules))
                agents, rules = [], []
            agents.append(value.lower())
        elif key in ("allow", "disallow", "crawl-delay", "request-rate") and agents:
            rules.append((key, value))
        elif key == "sitemap":
            recognized = True
    if agents:
        groups.append((agents, rules))
    if not recognized and any(x.split("#", 1)[0].strip() for x in content.splitlines()):
        raise ValueError("unrecognized robots response")
    specific = [r for a, r in groups if BOT.lower() in a]
    selected = specific or [r for a, r in groups if "*" in a]
    result = Robots([])
    for group in selected:
        for key, value in group:
            if key in ("allow", "disallow"):
                if value and not value.startswith(("/", "*")):
                    raise ValueError("unrecognized robots path")
                result.rules.append((key == "allow", value))
            elif key == "crawl-delay":
                if not re.fullmatch(r"\d+(?:\.\d+)?", value):
                    raise ValueError("invalid crawl-delay")
                result.delay = max(result.delay, float(value))
            else:
                match = re.fullmatch(r"(\d+)\s*/\s*(\d+)", value)
                if not match or int(match[1]) == 0:
                    raise ValueError("invalid request-rate")
                result.delay = max(result.delay, int(match[2]) / int(match[1]))
    if result.delay > MAX_DELAY:
        raise ValueError("crawl interval exceeds run budget")
    return result


def classify(res):
    status = res.status
    if 200 <= status < 300:
        if status != 200:
            return "http_other_review"
        body = res.body.decode("utf-8", errors="replace")
        title_match = re.search(r"<title\b[^>]*>(.*?)</title\s*>", body, re.I | re.S)
        title = html.unescape(title_match.group(1)).strip().casefold() if title_match else ""
        suspicious = (
            re.search(r"^(?:just a moment|access denied|forbidden|page not found|404 not found|captcha|로그인|접근 제한|존재하지 않는 게시글|삭제된 게시글)(?:[\s.!:|–-]|$)", title)
            or re.search(r"alert\s*\(\s*['\"](?:삭제된 게시글|존재하지 않는 게시글|존재하지 않는 게시물|잘못된 접근|로그인이 필요한)", body, re.I)
            or re.search(r"<(?:form|div)\b[^>]*\bid=['\"](?:challenge-form|cf-challenge-running)['\"]", body, re.I)
        )
        if suspicious:
            return "interstitial_review"
        return "http_reachable"
    if 300 <= status < 400:
        return "redirect_review"
    if status in (404, 410):
        return "not_found_review"
    if status in (401, 403, 451):
        return "access_restricted"
    if status == 429:
        return "rate_limited"
    if status >= 500 or status == 408:
        return "temporary_error"
    return "http_other_review"


class Checker:
    def __init__(self, fetch=request, sleep=time.sleep, monotonic=time.monotonic):
        self.fetch = fetch
        self.sleep = sleep
        self.monotonic = monotonic
        self.last = {}
        self.policies = {}
        self.stopped = {}
        self.hosts = {}

    def paced_fetch(self, host, url, limit, delay=MIN_DELAY):
        p = valid_url(url)
        if p is None or p.hostname != host or host not in AUTOMATED_HOSTS:
            raise ValueError("Host excluded from automated requests")
        if host in self.last:
            self.sleep(max(0, delay - (self.monotonic() - self.last[host])))
        self.last[host] = self.monotonic()
        return self.fetch(url, limit)

    def policy(self, host):
        if host not in AUTOMATED_HOSTS:
            return None
        if host not in self.policies:
            record = {"checkedAt": now(), "httpStatus": None}
            try:
                res = self.paced_fetch(host, f"https://{host}/robots.txt", ROBOTS_LIMIT)
                record["httpStatus"] = res.status
                if res.status in (404, 410):
                    policy = Robots([])
                elif res.status == 200:
                    policy = parse_robots(res.body)
                else:
                    raise ValueError("robots HTTP " + str(res.status))
                record.update(status="allowed_subject_to_rules", delaySeconds=policy.delay)
            except (OSError, http.client.HTTPException, ValueError) as exc:
                policy = None
                record.update(status="robots_unavailable", reason=type(exc).__name__)
            self.policies[host] = policy
            self.hosts[host] = record
        return self.policies[host]

    def check(self, url):
        result = {"status": "invalid_url", "checkedAt": now(),
                  "httpStatus": None, "httpReachedAt": None}
        p = valid_url(url)
        if p is None:
            return result
        host = p.hostname
        if host in MANUAL_ONLY_HOSTS:
            result.update(status="manual_only", reason="official_site_manual_only")
            return result
        policy = self.policy(host)
        if policy is None:
            result["status"] = "robots_unavailable"
        elif host in self.stopped:
            result.update(status="skipped_host_restricted", reason=self.stopped[host])
        elif not policy.allows(url):
            result["status"] = "robots_disallowed"
        else:
            try:
                res = self.paced_fetch(host, url, PAGE_LIMIT, policy.delay)
                result.update(httpStatus=res.status, status=classify(res))
                if result["status"] == "http_reachable":
                    result["httpReachedAt"] = now()
                if result["status"] == "redirect_review" and res.location:
                    result["redirectLocation"] = res.location
            except (OSError, http.client.HTTPException, ValueError) as exc:
                result.update(status="temporary_error", reason=type(exc).__name__)
            if result["status"] in {"access_restricted", "rate_limited",
                                    "interstitial_review", "temporary_error"}:
                self.stopped[host] = result["status"]
        result["checkedAt"] = now()
        return result


def audit(catalog, checker):
    grouped = {}
    for guide in catalog["guides"]:
        grouped.setdefault(guide["url"], []).append({
            "id": guide["id"], "title": guide["title"],
            "priorVerifiedAt": guide.get("verifiedAt"),
        })
    results = []
    for url, guides in grouped.items():
        results.append({"url": url, "guides": guides, **checker.check(url)})
    counts = collections.Counter(r["status"] for r in results)
    return {"checkedAt": now(), "guideCount": len(catalog["guides"]),
            "placementCount": len(catalog["placements"]), "uniqueUrlCount": len(grouped),
            "counts": dict(sorted(counts.items())), "robots": checker.hosts, "results": results}


def cell(value):
    return html.escape(str(value or "—")).replace("|", "&#124;").replace("\n", " ").replace("\r", " ")


def markdown(report):
    lines = ["# 공략 링크 자동 검사", "",
             f"검사 완료 시각(KST): {report['checkedAt']}",
             f"공략 {report['guideCount']}개 · 배치 {report['placementCount']}개 · 고유 URL {report['uniqueUrlCount']}개",
             "", "HTTP 응답 검사이며 원문 일치·게시일·최신성 확인이 아닙니다. 기존 데이터는 변경하지 않습니다.",
             "공식 사이트 수동 확인 대상은 HTTP/robots.txt 요청을 하지 않았으며 링크 상태를 판정하지 않습니다.",
             "", "| 상태 | 건수 |", "|---|---:|"]
    for status, count in report["counts"].items():
        lines.append(f"| {LABELS[status]} | {count} |")
    lines += ["", "| 호스트 | robots HTTP | 정책 | 간격(초) |", "|---|---:|---|---:|"]
    for host, info in report["robots"].items():
        lines.append(f"| {cell(host)} | {cell(info.get('httpStatus'))} | {cell(info['status'])} | {cell(info.get('delaySeconds'))} |")
    lines += ["", "| 공략 ID | 제목 | 결과 | HTTP | 기존 수동 검증일 |",
              "|---|---|---|---:|---|"]
    for row in report["results"]:
        for guide in row["guides"]:
            lines.append(f"| {cell(guide['id'])} | {cell(guide['title'])} | {LABELS[row['status']]} | {cell(row['httpStatus'])} | {cell(guide['priorVerifiedAt'])} |")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default="data/guides.json")
    parser.add_argument("--output", default="link-check-report")
    args = parser.parse_args()
    catalog = json.loads(Path(args.input).read_text(encoding="utf-8"))
    report = audit(catalog, Checker())
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = markdown(report)
    (out / "report.md").write_text(summary, encoding="utf-8")
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(summary)
    print(summary)
    # Review states are findings, not script failures. Unexpected exceptions fail the job.


if __name__ == "__main__":
    main()
