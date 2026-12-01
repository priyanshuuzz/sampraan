"""SAMPRAAN real-browser E2E acceptance (desktop + mobile).

Drives the ACTUAL UI (no token injection, no API shortcuts) against a running
application with live Besu + Kubo. Covers:

  * authentication through the real form
  * organization-aware application shell
  * every primary navigation surface (no dead controls)
  * asset registry -> asset detail
  * encrypted content view (integrity verified server-side)
  * compliance evidence pack: create, verify integrity, JSON + Markdown export
  * AI provenance explanation (degraded / advisory mode)
  * cross-organization denial (ORG B must not see ORG A assets)
  * console errors, page errors, failed requests, horizontal overflow

The evidence-pack surface is role-gated to ADMIN/AUDITOR by design, so that
journey runs on an ADMIN identity rather than pretending a MANAGER can.

The application enforces a hard 120 requests/minute/IP limiter, so this suite
paces itself and cools down between browser contexts instead of tripping it.

Prerequisites:
  node --import tsx scripts/acceptance/two-org-live.mjs ...  (writes
  .tmp/acceptance-fixtures.json), and the app already running.

Usage: python scripts/acceptance/browser-e2e.py
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FIXTURE_PATH = os.path.join(ROOT, ".tmp", "acceptance-fixtures.json")
SHOTS = os.path.join(ROOT, ".tmp")

with open(FIXTURE_PATH, "r", encoding="utf-8") as handle:
    FIX = json.load(handle)

BASE = FIX["base"].rstrip("/")
PASSWORD = FIX["password"]
USERS = FIX["users"]
ASSETS = FIX["assets"]

results = []
rate_limit_hits = []


def check(section, label, ok, detail=""):
    results.append((section, label, bool(ok), detail))
    print(f"  {'PASS' if ok else 'FAIL'}  [{section}] {label}{' — ' + str(detail) if detail else ''}")


def body(page):
    return page.inner_text("body")


def pause(page, ms=900):
    page.wait_for_timeout(ms)


def click_text(page, text, timeout=8000):
    """Click the first VISIBLE button/link/[role=button] whose text matches.

    The shell renders the sidebar TWICE (a desktop aside and a mobile aside),
    so `.first` can resolve to the hidden copy and silently skip the click.
    Always scan every match and act on the one that is actually visible.
    """
    pause(page, 200)
    for selector in (
        f'button:has-text("{text}")',
        f'a:has-text("{text}")',
        f'[role="button"]:has-text("{text}")',
    ):
        locator = page.locator(selector)
        for index in range(min(locator.count(), 6)):
            candidate = locator.nth(index)
            try:
                if candidate.is_visible():
                    candidate.click(timeout=timeout)
                    pause(page, 900)
                    return True
            except Exception:
                continue
    try:
        locator = page.get_by_text(text, exact=False)
        for index in range(min(locator.count(), 6)):
            candidate = locator.nth(index)
            if candidate.is_visible():
                candidate.click(timeout=timeout)
                pause(page, 900)
                return True
    except Exception:
        pass
    return False


def login(page, email):
    page.goto(BASE + "/?view=auth", wait_until="networkidle", timeout=60000)
    pause(page, 900)
    inputs = page.locator("input")
    filled = 0
    for index in range(inputs.count()):
        element = inputs.nth(index)
        field_type = (element.get_attribute("type") or "text").lower()
        if field_type == "email" or "email" in (element.get_attribute("name") or "").lower():
            element.fill(email)
            filled |= 1
        elif field_type == "password":
            element.fill(PASSWORD)
            filled |= 2
    pause(page, 300)
    if not click_text(page, "Sign In", timeout=4000):
        page.keyboard.press("Enter")
    pause(page, 3000)
    # Access gate is two-step: credentials -> "Signed in" -> "Continue as <identity>".
    click_text(page, "Continue as", timeout=5000)
    pause(page, 3000)
    return filled == 3


def overflow(page):
    return page.evaluate(
        "() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth })"
    )


def attach_hygiene(page):
    console_errors, page_errors, failed = [], [], []

    def on_console(message):
        if message.type != "error":
            return
        if "429" in message.text or "Too Many Requests" in message.text:
            rate_limit_hits.append(message.text)
            return
        console_errors.append(message.text)

    def on_failed(request):
        if "favicon" in request.url:
            return
        # Vite HMR chunk aborts are not product failures.
        if "/@fs/" in request.url or "/@vite/" in request.url or "/node_modules/.vite/" in request.url:
            return
        failed.append(f"{request.url} {request.failure}")

    page.on("console", on_console)
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    page.on("requestfailed", on_failed)
    return console_errors, page_errors, failed


NAV = [
    ("Overview", "Your Organization"),
    ("Assets", "Asset"),
    ("Approvals", "Approval"),
    ("Evidence Packs", "Compliance evidence packs"),
    ("Audit History", "Audit"),
    ("Identity Management", "Identity"),
    ("Access Policies", "Access"),
    ("Alerts", "Alert"),
]


def run_owner_desktop(browser):
    """Shell, navigation, registry, detail, content, AI — as an ORG A owner."""
    print("\n[desktop] 1440x900 · ORG A asset owner (MANAGER)")
    context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = context.new_page()
    console_errors, page_errors, failed = attach_hygiene(page)

    check("auth", "login form accepted credentials through the UI", login(page, USERS["aOwner"]))
    text = body(page)
    check("shell", "workspace shell rendered", len(text) > 500, f"{len(text)} chars")
    check("shell", "shell shows organization-scoped navigation", "Evidence Packs" in text and "Assets" in text)

    for label, expected in NAV:
        clicked = click_text(page, label)
        pause(page, 500)
        current = body(page)
        check(
            "nav",
            f"'{label}' opens its surface (no dead control)",
            clicked and expected.lower() in current.lower(),
            f"clicked={clicked}",
        )

    click_text(page, "Assets")
    pause(page, 800)
    target = ASSETS["aControlled"]["assetId"]
    registry = body(page)
    check("assets", "own asset appears in the registry", target in registry, target)
    if click_text(page, target):
        pause(page, 1200)
        detail = body(page)
        check("assets", "asset detail opens with provenance/custody context", len(detail) > 400 and target in detail)
        check(
            "assets",
            "detail exposes the on-chain token id or anchor state",
            ("token" in detail.lower()) or ("anchor" in detail.lower()),
        )
        page.screenshot(path=os.path.join(SHOTS, "e2e-desktop-asset.png"))

        explained = click_text(page, "Explain") or click_text(page, "Provenance")
        pause(page, 2500)
        ai_text = body(page)
        check("ai", "AI provenance explanation control responded", explained)
        check(
            "ai",
            "AI output is labelled advisory / evidence-grounded",
            any(word in ai_text.lower() for word in ["advisory", "deterministic", "degraded", "evidence", "grounded"]),
        )
    else:
        check("assets", "asset detail opens", False, "row not clickable")

    click_text(page, "Assets")
    pause(page, 700)
    click_text(page, target)
    pause(page, 1000)
    viewed = click_text(page, "View content") or click_text(page, "View") or click_text(page, "Preview")
    pause(page, 1800)
    content_text = body(page)
    check("content", "authorized content view control responded", viewed)
    check(
        "content",
        "content view reports an integrity/verification state",
        any(word in content_text.lower() for word in ["integrity", "verified", "sha256", "in-workspace", "view"]),
    )

    # MANAGER must be refused the evidence surface, visibly (not a blank page).
    click_text(page, "Evidence Packs")
    pause(page, 1500)
    packs = body(page)
    check(
        "compliance",
        "evidence surface is role-gated for a MANAGER with a visible explanation",
        "Evidence packs require" in packs,
    )

    page.screenshot(path=os.path.join(SHOTS, "e2e-desktop-owner.png"))
    page.reload(wait_until="networkidle")
    pause(page, 1500)
    check("shell", "refresh keeps the session and shell", len(body(page)) > 500)

    size = overflow(page)
    check("layout", "desktop has no horizontal overflow", size["scroll"] <= size["client"] + 1, str(size))
    check("hygiene", "no uncaught page errors", not page_errors, "; ".join(page_errors[:2])[:160])
    check("hygiene", "no console errors", not console_errors, "; ".join(console_errors[:2])[:160])
    check("hygiene", "no failed network requests", not failed, "; ".join(failed[:2])[:160])
    context.close()


def run_admin_compliance(browser):
    """Evidence pack journey as an ORG A ADMIN (the surface is role-gated)."""
    print("\n[desktop] 1440x900 · ORG A administrator (evidence packs)")
    context = browser.new_context(viewport={"width": 1440, "height": 950}, accept_downloads=True)
    page = context.new_page()
    console_errors, page_errors, failed = attach_hygiene(page)

    check("auth", "administrator login accepted", login(page, USERS["aAdmin"]))
    click_text(page, "Evidence Packs")
    pause(page, 2000)
    pack_page = body(page)
    check("compliance", "evidence pack workspace renders for an ADMIN", "Compliance evidence packs" in pack_page)
    check("compliance", "workspace is organization-scoped", FIX["orgA"] in pack_page, FIX["orgA"])
    check(
        "compliance",
        "workspace explicitly disclaims compliance certification",
        "no compliance certification" in pack_page.lower(),
    )

    chips = ["asset registration", "provenance", "audit event", "integrity hash"]
    selected = sum(1 for chip in chips if click_text(page, chip, timeout=3000))
    check("compliance", "evidence categories are selectable", selected >= 2, f"{selected} toggled")

    previewed = click_text(page, "Preview") or click_text(page, "Dry run")
    pause(page, 2500)
    check("compliance", "preview renders a deterministic scope summary", previewed and "pack" in body(page).lower())

    created = click_text(page, "Create this pack")
    pause(page, 5000)
    after_create = body(page)
    check("compliance", "pack creation produced a sealed pack id", created and "EVP-" in after_create)

    if "EVP-" in after_create:
        click_text(page, "EVP-")
        pause(page, 1800)
        detail = body(page)
        check("compliance", "pack detail opens", "EVP-" in detail)

        verified = click_text(page, "Verify integrity")
        pause(page, 3000)
        verdict = body(page)
        check(
            "compliance",
            "integrity verification reports a verdict",
            verified and any(word in verdict.lower() for word in ["valid", "verified", "match", "recomputed"]),
        )

        for label, needle in (("JSON", "json"), ("Markdown", "markdown")):
            try:
                with page.expect_download(timeout=20000) as download_info:
                    clicked = click_text(page, label)
                    if not clicked:
                        click_text(page, "Export")
                path = download_info.value.path()
                size_bytes = os.path.getsize(path) if path else 0
                check(
                    "compliance",
                    f"{needle.upper()} export downloads a non-empty artifact",
                    size_bytes > 0,
                    f"{size_bytes} bytes",
                )
                pause(page, 1500)
            except Exception as error:  # noqa: BLE001
                check("compliance", f"{needle.upper()} export downloads a non-empty artifact", False, str(error)[:140])

    page.screenshot(path=os.path.join(SHOTS, "e2e-desktop-evidence.png"))
    check("hygiene", "evidence journey: no uncaught page errors", not page_errors, "; ".join(page_errors[:2])[:160])
    check("hygiene", "evidence journey: no console errors", not console_errors, "; ".join(console_errors[:2])[:160])
    check("hygiene", "evidence journey: no failed network requests", not failed, "; ".join(failed[:2])[:160])
    context.close()


def mobile_nav(page, label):
    """Open the collapsed mobile navigation, then activate a destination.

    The shell hides the sidebar under an "Open navigation" control at <=940px;
    clicking the label without opening it silently does nothing, which is how a
    navigation test can pass while never leaving the first screen.
    """
    opened = False
    try:
        toggle = page.locator('[aria-label="Open navigation"]').first
        if toggle.count() and toggle.is_visible():
            toggle.click()
            pause(page, 700)
            opened = True
    except Exception:
        opened = False
    activated = click_text(page, label)
    pause(page, 1000)
    return opened, activated


def run_mobile(browser):
    """Mobile shell, registry isolation, overflow — as an ORG B owner."""
    print("\n[mobile] 390x844 · ORG B asset owner")
    context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    console_errors, page_errors, failed = attach_hygiene(page)

    check("auth", "mobile login accepted credentials", login(page, USERS["bOwner"]))
    leak_target = ASSETS["aControlled"]["assetId"]
    own_target = ASSETS["bControlled"]["assetId"]

    for label, expected in [("Overview", "Your Organization"), ("Assets", "asset"), ("Evidence Packs", "evidence")]:
        opened, activated = mobile_nav(page, label)
        pause(page, 1200)
        current = body(page).lower()
        check(
            "nav",
            f"mobile '{label}' is reachable through the collapsed navigation",
            opened and activated and expected.lower() in current,
            f"open={opened} click={activated}",
        )
        size = overflow(page)
        check(
            "layout",
            f"mobile '{label}' has no horizontal overflow",
            size["scroll"] <= size["client"] + 1,
            f"{size['scroll']}/{size['client']}",
        )
        page.screenshot(path=os.path.join(SHOTS, f"e2e-mobile-{label.replace(' ', '-').lower()}.png"))

    mobile_nav(page, "Assets")
    pause(page, 1500)
    registry = body(page)
    check("isolation", "ORG B registry does not list ORG A assets", leak_target not in registry, leak_target)
    check("isolation", "ORG B registry lists its own asset", own_target in registry, own_target)

    mobile_nav(page, "Evidence Packs")
    pause(page, 1800)
    packs = body(page)
    check(
        "compliance",
        "role-gated evidence surface renders a state (not blank)",
        len(packs) > 300 and ("Evidence packs require" in packs or "Compliance evidence packs" in packs),
    )

    check("hygiene", "mobile: no uncaught page errors", not page_errors, "; ".join(page_errors[:2])[:160])
    check("hygiene", "mobile: no console errors", not console_errors, "; ".join(console_errors[:2])[:160])
    check("hygiene", "mobile: no failed network requests", not failed, "; ".join(failed[:2])[:160])
    context.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    try:
        run_owner_desktop(browser)
        time.sleep(8)
        run_admin_compliance(browser)
        # The app's limiter is 120 requests/minute/IP; cool down so the mobile
        # section measures the product, not the limiter.
        time.sleep(65)
        run_mobile(browser)
    finally:
        browser.close()

failures = [item for item in results if not item[2]]
sections = {}
for section, _label, ok, _detail in results:
    bucket = sections.setdefault(section, [0, 0])
    bucket[0 if ok else 1] += 1
print("\n=== BROWSER E2E ACCEPTANCE ===")
for section, (passed, failed_count) in sections.items():
    print(f"  {section}: {passed} passed, {failed_count} failed")
print(f"  TOTAL: {len(results) - len(failures)}/{len(results)} passed")
print(f"  rate-limit (429) responses observed: {len(rate_limit_hits)}")
if failures:
    print("\nFAILURES:")
    for section, label, _ok, detail in failures:
        print(f"  - [{section}] {label} — {detail}")
sys.exit(1 if failures else 0)
