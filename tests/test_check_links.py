import copy
import unittest
from unittest.mock import patch
from pathlib import Path
import json

from scripts.check_links import (
    AUTOMATED_HOSTS, MANUAL_ONLY_HOSTS, BOT, Checker, Response, audit, classify, markdown, parse_robots, request, valid_url,
)

DC = "https://gall.dcinside.com"
ONE = DC + "/mgallery/board/view/?id=marvelsnap&no=1"
TWO = ONE[:-1] + "2"


class Fake:
    def __init__(self, responses):
        self.responses = responses
        self.calls = []
        self.clock = 0

    def fetch(self, url, limit):
        self.calls.append((url, self.clock))
        response = self.responses[url]
        if isinstance(response, Exception):
            raise response
        return response

    def sleep(self, value):
        self.clock += value

    def checker(self):
        return Checker(self.fetch, self.sleep, lambda: self.clock)


class LinkCheckTests(unittest.TestCase):
    def test_url_scope(self):
        self.assertIsNotNone(valid_url(ONE))
        for url in ("http://gall.dcinside.com/a", "https://evil.example/a",
                    "https://gall.dcinside.com.evil.example/a", "https://u@gall.dcinside.com/a",
                    "https://gall.dcinside.com:444/a", ONE + "#fragment", ONE + "\n"):
            self.assertIsNone(valid_url(url))

    def test_robots_longest_query_wildcard_and_tie(self):
        rules = parse_robots(b"""User-agent: *
Allow: /
Disallow: /mgallery/*?id=blocked*
Disallow: /private
Allow: /private/public$
Disallow: /same
Allow: /same
Crawl-delay: 5
""")
        self.assertTrue(rules.allows(ONE))
        self.assertFalse(rules.allows(DC + "/mgallery/board/view/?id=blocked&no=1"))
        self.assertFalse(rules.allows(DC + "/private/public-extra"))
        self.assertTrue(rules.allows(DC + "/private/public"))
        self.assertTrue(rules.allows(DC + "/same"))
        self.assertEqual(rules.delay, 5)

    def test_specific_group_and_request_rate(self):
        rules = parse_robots(f"User-agent: *\nDisallow: /\nUser-agent: {BOT}\nAllow: /\nUser-agent: {BOT}\nDisallow: /secret\nRequest-rate: 1/8\n".encode())
        self.assertTrue(rules.allows(ONE))
        self.assertFalse(rules.allows(DC + "/secret"))
        self.assertEqual(rules.delay, 8)

    def test_uncertain_robots(self):
        for value in (b"<html>Forbidden</html>", b"invalid", b"User-agent: *\nCrawl-delay: 99", b"User-agent: *\nRequest-rate: 0/1"):
            with self.assertRaises(ValueError):
                parse_robots(value)
        for response in (Response(403), Response(302, location="https://other.example"), TimeoutError(), Response(200, b"<html>error</html>")):
            fake = Fake({DC + "/robots.txt": response})
            checker = fake.checker()
            self.assertEqual(checker.check(ONE)["status"], "robots_unavailable")
            self.assertEqual(checker.check(TWO)["status"], "robots_unavailable")
            self.assertEqual(len(fake.calls), 1)

    def test_robots_denied_and_pacing(self):
        url = DC + "/private"
        fake = Fake({DC + "/robots.txt": Response(200, b"User-agent: *\nAllow: /\nDisallow: /private\nCrawl-delay: 4"),
                     ONE: Response(200, b"<title>Guide</title>"), TWO: Response(404)})
        checker = fake.checker()
        self.assertEqual(checker.check(url)["status"], "robots_disallowed")
        result = checker.check(ONE)
        self.assertEqual(result["status"], "http_reachable")
        self.assertIsNotNone(result["httpReachedAt"])
        self.assertEqual(checker.check(TWO)["status"], "not_found_review")
        self.assertEqual([t for _, t in fake.calls], [0, 4, 8])

    def test_http_classification(self):
        mapping = {200:"http_reachable", 204:"http_other_review", 301:"redirect_review",
                   404:"not_found_review", 410:"not_found_review", 403:"access_restricted",
                   401:"access_restricted", 451:"access_restricted", 429:"rate_limited",
                   503:"temporary_error", 408:"temporary_error", 400:"http_other_review"}
        for status, expected in mapping.items():
            self.assertEqual(classify(Response(status)), expected)
        self.assertEqual(classify(Response(200, b"<title>Just a moment...</title>")), "interstitial_review")
        self.assertEqual(classify(Response(200, "<script>alert('삭제된 게시글입니다.')</script>".encode())), "interstitial_review")
        self.assertEqual(classify(Response(200, b"<title>Guide</title><p>How to deal with captcha</p>")), "http_reachable")

    def test_host_stop_no_retry(self):
        for response, expected in [(Response(429), "rate_limited"), (Response(403), "access_restricted"),
                                   (Response(503), "temporary_error"), (TimeoutError(), "temporary_error"),
                                   (Response(200, b"<title>Access denied</title>"), "interstitial_review")]:
            fake = Fake({DC + "/robots.txt": Response(404), ONE: response})
            checker = fake.checker()
            self.assertEqual(checker.check(ONE)["status"], expected)
            self.assertEqual(checker.check(TWO)["status"], "skipped_host_restricted")
            self.assertEqual(len(fake.calls), 2)

    def test_redirection_not_followed(self):
        fake = Fake({DC + "/robots.txt": Response(404), ONE: Response(301, location=TWO)})
        res = fake.checker().check(ONE)
        self.assertEqual(res["redirectLocation"], TWO)
        self.assertIsNone(res["httpReachedAt"])
        self.assertEqual(len(fake.calls), 2)

    def test_dedup_and_preservation(self):
        catalog = {"guides": [
            {"id":"a", "title":"Guide | <test>", "url":ONE, "verifiedAt":"2026-12-26"},
            {"id":"b", "title":"Duplicate URL", "url":ONE},
        ], "placements": ["a", "b", "a"]}
        snapshot = copy.deepcopy(catalog)
        fake = Fake({DC + "/robots.txt": Response(404), ONE: Response(200)})
        report = audit(catalog, fake.checker())
        self.assertEqual(report["counts"], {"http_reachable": 1})
        self.assertEqual((report["guideCount"], report["placementCount"], report["uniqueUrlCount"]), (2, 3, 1))
        self.assertEqual(catalog, snapshot)
        self.assertEqual(len(fake.calls), 2)
        self.assertIn("Guide &#124; &lt;test&gt;", markdown(report))

    def test_official_domains_no_network(self):
        fake = Fake({})
        checker = fake.checker()
        for host in ("marvelsnap.com", "marvelsnap.helpshift.com"):
            url = "https://" + host + "/test"
            self.assertIsNotNone(valid_url(url))
            result = checker.check(url)
            self.assertEqual(result["status"], "manual_only")
            self.assertIsNone(result["httpStatus"])
            self.assertIsNone(result["httpReachedAt"])
            self.assertIsNone(checker.policy(host))
            with self.assertRaises(ValueError):
                checker.paced_fetch(host, url, 10)
            with patch("scripts.check_links.http.client.HTTPSConnection") as connection:
                with self.assertRaises(ValueError):
                    request(url, 10)
                connection.assert_not_called()
        self.assertEqual(fake.calls, [])
        self.assertEqual(checker.hosts, {})

    def test_repository_catalog(self):
        catalog = json.loads(Path("data/guides.json").read_text(encoding="utf-8"))
        urls = {g["url"] for g in catalog["guides"]}
        self.assertTrue(urls)
        self.assertTrue(all(valid_url(u) for u in urls))
        automatic = {u for u in urls if valid_url(u).hostname in AUTOMATED_HOSTS}
        manual = {u for u in urls if valid_url(u).hostname in MANUAL_ONLY_HOSTS}
        self.assertEqual(automatic | manual, urls)
        responses = {u:Response(200, b"<title>Guide</title>") for u in automatic}
        responses.update({f"https://{valid_url(u).hostname}/robots.txt":Response(404) for u in automatic})
        fake = Fake(responses)
        snapshot = copy.deepcopy(catalog)
        report = audit(catalog, fake.checker())
        self.assertEqual(report["uniqueUrlCount"], len(urls))
        self.assertEqual(report["counts"].get("http_reachable", 0), len(automatic))
        self.assertEqual(report["counts"].get("manual_only", 0), len(manual))
        self.assertTrue(all(valid_url(u).hostname in AUTOMATED_HOSTS for u, _ in fake.calls))
        self.assertTrue(all(r["httpStatus"] is None and r["httpReachedAt"] is None
                            for r in report["results"] if r["url"] in manual))
        self.assertEqual(set(report["robots"]), {valid_url(u).hostname for u in automatic})
        self.assertIn("공식 사이트 수동 확인 대상", markdown(report))
        self.assertEqual(catalog, snapshot)


if __name__ == "__main__":
    unittest.main()
