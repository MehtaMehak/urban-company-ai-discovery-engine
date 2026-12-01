#!/usr/bin/env python3
"""Build read-only, public-facing JSON data for the research dashboard.

Source of truth:
    ../google_play_reviews.csv  (relative to the web/ folder)

This script never writes to the source CSV. It validates the expected
5,015-row, seven-column dataset, sanitises review text for public display,
and writes generated JSON to web/public/data/.

Usage:
    python web/scripts/build_data.py
    python web/scripts/build_data.py --check-only
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import statistics
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

EXPECTED_ROWS = 5015
EXPECTED_COLUMNS = [
    "review_id",
    "review_text",
    "rating",
    "date",
    "app_version",
    "source",
    "helpful_votes",
]

WEB_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = WEB_ROOT.parent
DEFAULT_SOURCE = PROJECT_ROOT / "google_play_reviews.csv"
DEFAULT_OUTPUT_DIR = WEB_ROOT / "public" / "data"

# Privacy filters. These are intentionally conservative: it is safer to
# over-redact a public review than to publish a phone number or email address.
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", re.IGNORECASE)
HANDLE_RE = re.compile(r"(?<!\w)@[A-Za-z0-9_]{2,30}\b")
PHONE_RE = re.compile(r"(?<!\d)(?:\+?\d[\s().-]?){9,}\d(?!\d)")
LONG_NUMBER_RE = re.compile(r"(?<!\d)\d{8,}(?!\d)")
SECRET_RE = re.compile(
    r"(AIza[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|Bearer\s+[0-9A-Za-z._-]+|"
    r"api[_-]?key\s*[:=]\s*\S+|token\s*[:=]\s*\S+|password\s*[:=]\s*\S+|secret\s*[:=]\s*\S+)",
    re.IGNORECASE,
)

# Private originals / real data live OUTSIDE any public output directory.
PRIVATE_ROOT = PROJECT_ROOT / "private"
PRIVATE_ORIGINAL_REVIEWS = PRIVATE_ROOT / "originals" / "reviews.json"
PRIVATE_REAL_REVIEWS = PRIVATE_ROOT / "generated" / "reviews.sanitised.json"

# --- Synthetic public Feedback Explorer dataset ---------------------------
SYNTHETIC_COUNT = 40
SYNTHETIC_SOURCE = "synthetic_demo"
SYNTHETIC_ID_PREFIX = "demo-"
SYNTHETIC_GENERATED_AT = "2026-11-29T00:00:00+00:00"
SYNTHETIC_DATE_MIN = "2026-09-11"  # within existing supported range
SYNTHETIC_DATE_MAX = "2026-11-28"  # within existing supported range
SYNTHETIC_APP_VERSIONS: list[str | None] = ["demo-1.0.0", "demo-1.1.0", "demo-2.0.0", None]
SYNTHETIC_HELPFUL_VOTES = [0, 1, 2, 5, 10, 50, 0, 3, 0, 7]

# Fail-closed scan for public output (mirrors build_research_data.PROHIBITED_KEYS).
PUBLIC_PROHIBITED_KEYS = {
    "originaltext", "originalcomment", "originalcomments", "reviewtext", "reviewtexts",
    "rawtext", "rawcomment", "rawcomments", "customercomment", "customercomments",
    "sourcetext", "sourcetexts", "privateevidence", "evidence", "evidencefromcomment",
    "evidencetext", "quote", "excerpt", "rawquote", "verbatim", "aisummary",
    "customerneed", "customerproblem", "unmetneed", "possibleunmetneed",
    "reason", "reasonforlabel", "reasonforreturning", "reasonfornotreturning",
    "whyaiwasincorrect", "learning", "learningimprovement",
    "feedbackid", "feedback_id", "reviewid", "review_id", "customerid", "customer_id",
    "userid", "user_id", "authorid", "author_id", "sourceid", "source_id",
    "recordid", "record_id", "documentid", "document_id",
    "cachedresulturl", "sourcelink", "sourceurl", "source_url", "url", "uri", "href", "link",
    "credentials", "credential", "apikey", "api_key", "key", "token", "secret", "password",
    "auth", "authorization", "bearer", "webhook", "webhookid", "webhook_id",
    "instanceid", "instance_id", "generated_by", "source_workbook",
    "source_sha256", "sha256", "source_hash",
}
PUBLIC_PROHIBITED_KEY_NORMS = {re.sub(r"[^a-z0-9]", "", k.lower()) for k in PUBLIC_PROHIBITED_KEYS}
# Synthetic Feedback Explorer records are permitted review_text / review_id ONLY when verified synthetic.
SYNTHETIC_ALLOWED_KEY_NORMS = {"reviewtext", "reviewid"}
PRIVATE_STRING_MARKERS = (
    "private/", "private\\", "private/raw", "web/scripts", ".xlsx",
    "originals/", "google_play_reviews.csv",
)


class DataBuildError(Exception):
    """Raised when the source data does not match the expected contract."""


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_int(value: str) -> int | None:
    text = (value or "").strip()
    if not text:
        return None
    try:
        return int(float(text))
    except ValueError:
        return None


def parse_iso_date(value: str) -> date | None:
    text = (value or "").strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def sanitise_text(value: str) -> tuple[str, bool]:
    """Return public-safe review text and whether anything was redacted."""
    original = (value or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    cleaned = URL_RE.sub("[link removed]", original)
    cleaned = EMAIL_RE.sub("[email redacted]", cleaned)
    cleaned = HANDLE_RE.sub("[handle redacted]", cleaned)
    cleaned = PHONE_RE.sub("[phone redacted]", cleaned)
    cleaned = LONG_NUMBER_RE.sub("[number redacted]", cleaned)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    return cleaned, cleaned != original


def read_source(path: Path) -> tuple[list[str], list[dict[str, str]], str]:
    if not path.exists():
        raise DataBuildError(f"Source CSV not found: {path}")
    if not path.is_file():
        raise DataBuildError(f"Source path is not a file: {path}")

    before_hash = sha256(path)

    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = list(reader.fieldnames or [])
        rows = [dict(row) for row in reader]

    after_hash = sha256(path)
    if before_hash != after_hash:
        raise DataBuildError("Source CSV changed while it was being read.")

    return columns, rows, before_hash


def validate(columns: list[str], rows: list[dict[str, str]]) -> dict[str, Any]:
    if columns != EXPECTED_COLUMNS:
        raise DataBuildError(
            "Unexpected columns.\n"
            f"Expected: {EXPECTED_COLUMNS}\n"
            f"Found:    {columns}"
        )
    if len(rows) != EXPECTED_ROWS:
        raise DataBuildError(
            f"Expected {EXPECTED_ROWS:,} data rows, found {len(rows):,}."
        )

    ids = [(row.get("review_id") or "").strip() for row in rows]
    unique_ids = {value for value in ids if value}
    duplicate_ids = len(ids) - len(unique_ids)
    blank_ids = sum(1 for value in ids if not value)

    blank_text = sum(1 for row in rows if not (row.get("review_text") or "").strip())
    blank_rating = sum(1 for row in rows if not (row.get("rating") or "").strip())
    blank_date = sum(1 for row in rows if not (row.get("date") or "").strip())
    blank_version = sum(1 for row in rows if not (row.get("app_version") or "").strip())
    blank_source = sum(1 for row in rows if not (row.get("source") or "").strip())
    extra_field_rows = sum(1 for row in rows if None in row)

    invalid_ratings = 0
    invalid_dates = 0
    for row in rows:
        rating = parse_int(row.get("rating", ""))
        if rating is None or rating < 1 or rating > 5:
            invalid_ratings += 1
        if parse_iso_date(row.get("date", "")) is None:
            invalid_dates += 1

    if duplicate_ids or blank_ids:
        raise DataBuildError(
            f"Review IDs are not unique: {duplicate_ids} duplicates, "
            f"{blank_ids} blanks."
        )
    if invalid_ratings:
        raise DataBuildError(f"Found {invalid_ratings} invalid ratings.")
    if invalid_dates:
        raise DataBuildError(f"Found {invalid_dates} invalid dates.")
    if extra_field_rows:
        raise DataBuildError(
            f"Found {extra_field_rows} rows with more cells than the header."
        )

    return {
        "row_count": len(rows),
        "column_count": len(columns),
        "columns": columns,
        "unique_review_ids": len(unique_ids),
        "duplicate_review_ids": duplicate_ids,
        "blank_review_ids": blank_ids,
        "blank_review_text": blank_text,
        "blank_rating": blank_rating,
        "blank_date": blank_date,
        "blank_app_version": blank_version,
        "blank_source": blank_source,
        "invalid_ratings": invalid_ratings,
        "invalid_dates": invalid_dates,
        "extra_field_rows": extra_field_rows,
        "all_rows_have_expected_fields": all(
            None not in row and all(name in row for name in EXPECTED_COLUMNS)
            for row in rows
        ),
        "status": "passed",
    }


def build_payloads(
    columns: list[str],
    rows: list[dict[str, str]],
    source_hash: str,
    source_path: Path,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    quality = validate(columns, rows)

    ratings: list[int] = []
    dates: list[date] = []
    helpful: list[int] = []
    lengths: list[int] = []
    versions: Counter[str] = Counter()
    sources: Counter[str] = Counter()
    rating_counts: Counter[int] = Counter()
    month_counts: Counter[str] = Counter()
    sanitised_count = 0
    reviews: list[dict[str, Any]] = []

    for row in rows:
        rating = parse_int(row.get("rating", ""))
        parsed_date = parse_iso_date(row.get("date", ""))
        helpful_votes = parse_int(row.get("helpful_votes", ""))
        text = (row.get("review_text") or "").strip()
        version = (row.get("app_version") or "").strip()
        source = (row.get("source") or "").strip()

        assert rating is not None and parsed_date is not None

        ratings.append(rating)
        dates.append(parsed_date)
        rating_counts[rating] += 1
        month_counts[parsed_date.strftime("%Y-%m")] += 1
        versions[version] += 1
        sources[source] += 1
        lengths.append(len(text))
        if helpful_votes is not None:
            helpful.append(helpful_votes)

        public_text, changed = sanitise_text(text)
        if changed:
            sanitised_count += 1

        reviews.append(
            {
                "review_id": (row.get("review_id") or "").strip(),
                "review_text": public_text,
                "rating": rating,
                "date": parsed_date.isoformat(),
                "app_version": version or None,
                "source": source,
                "helpful_votes": helpful_votes,
                "text_length": len(public_text),
            }
        )

    min_date = min(dates)
    max_date = max(dates)
    span_days = (max_date - min_date).days + 1

    rating_total = sum(rating_counts.values())
    rating_distribution = []
    for stars in (5, 4, 3, 2, 1):
        count = rating_counts.get(stars, 0)
        rating_distribution.append(
            {
                "stars": stars,
                "count": count,
                "percentage": round(100 * count / rating_total, 2),
            }
        )

    low_star_count = rating_counts.get(1, 0) + rating_counts.get(2, 0)

    month_labels = {
        "01": "Jan",
        "02": "Feb",
        "03": "Mar",
        "04": "Apr",
        "05": "May",
        "06": "Jun",
        "07": "Jul",
        "08": "Aug",
        "09": "Sep",
        "10": "Oct",
        "11": "Nov",
        "12": "Dec",
    }
    monthly_volume = []
    for month in sorted(month_counts):
        year, month_number = month.split("-")
        monthly_volume.append(
            {
                "month": month,
                "label": f"{month_labels[month_number]} {year}",
                "count": month_counts[month],
            }
        )

    named_versions = {key: value for key, value in versions.items() if key}
    top_versions = [
        {"version": version, "count": count}
        for version, count in versions.most_common(10)
        if version
    ]

    helpful_total = sum(helpful)
    helpful_with_votes = sum(1 for value in helpful if value > 0)

    dashboard = {
        "generated_at": generated_at,
        "source": {
            "size_bytes": source_path.stat().st_size,
            "format": "CSV (UTF-8 with BOM, comma-delimited)",
        },
        "scope": {
            "source": "Google Play",
            "app_id": "com.urbanclap.urbanclap",
            "language": "en",
            "country": "in",
            "date_min": min_date.isoformat(),
            "date_max": max_date.isoformat(),
            "span_days": span_days,
            "collection_method": (
                "google-play-scraper, newest-first, batch size 200, "
                "maximum 1,000 genuinely new reviews per scheduled run"
            ),
        },
        "quality": quality,
        "ratings": {
            "total": rating_total,
            "average": round(sum(ratings) / len(ratings), 2),
            "distribution": rating_distribution,
            "low_star_count": low_star_count,
            "low_star_percentage": round(100 * low_star_count / rating_total, 2),
        },
        "monthly_volume": monthly_volume,
        "app_versions": {
            "distinct_values": len(versions),
            "named_versions": len(named_versions),
            "unknown_count": versions.get("", 0),
            "top": top_versions,
        },
        "helpful_votes": {
            "total": helpful_total,
            "reviews_with_votes": helpful_with_votes,
            "percentage_with_votes": round(
                100 * helpful_with_votes / len(rows), 2
            ),
            "max": max(helpful) if helpful else 0,
        },
        "text": {
            "mean_length": round(statistics.mean(lengths), 1),
            "median_length": statistics.median(lengths),
            "min_length": min(lengths),
            "max_length": max(lengths),
            "reviews_under_20_chars": sum(1 for value in lengths if value < 20),
        },
        "sources": [
            {"source": source, "count": count}
            for source, count in sources.most_common()
        ],
        "analysis_status": {
            "ai_analysis": "in_progress",
            "ai_analysed_reviews": None,
            "golden_set_reviews": None,
            "investigation_themes": None,
            "note": (
                "Raw and screened review metrics are available. AI needs, "
                "journey stages, Golden Set labels and opportunity themes are "
                "not yet available and are shown as pending."
            ),
        },
    }

    # Real sanitised corpus: PRIVATE ONLY. Never written to a public output dir.
    # Public Feedback Explorer output is synthetic (see synthetic_reviews_payload).
    real_reviews_payload = {
        "generated_at": generated_at,
        "count": len(reviews),
        "privacy": {
            "sanitised": True,
            "reviews_changed": sanitised_count,
            "rules": [
                "URLs replaced with [link removed]",
                "Email addresses replaced with [email redacted]",
                "Social handles replaced with [handle redacted]",
                "Phone-like number sequences replaced with [phone redacted]",
                "Standalone numbers of 8+ digits replaced with [number redacted]",
            ],
            "note": (
                "PRIVATE real sanitised corpus. Automated redaction reduces obvious "
                "personal identifiers but cannot guarantee every name or address is "
                "removed. Never publish; public output is synthetic only."
            ),
        },
        "reviews": reviews,
    }

    return dashboard, real_reviews_payload


def write_json(path: Path, payload: dict[str, Any], *, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(payload, ensure_ascii=False, indent=2)
    path.write_text(text + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_SOURCE,
        help=f"Source CSV (default: {DEFAULT_SOURCE})",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Output folder (default: {DEFAULT_OUTPUT_DIR})",
    )
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Validate the source without writing JSON files.",
    )
    parser.add_argument(
        "--synthetic-only",
        action="store_true",
        help=(
            "Write ONLY public synthetic reviews.json; do not read the source CSV "
            "and never touch genuine aggregates (dashboard.json)."
        ),
    )
    args = parser.parse_args(argv)

    source = args.input.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()

    # Synthetic-only: no source CSV required; never overwrites genuine aggregates.
    if args.synthetic_only:
        real_ids, real_texts = _load_private_real_index()
        synthetic = synthetic_reviews_payload()
        validate_synthetic_payload(
            synthetic,
            real_ids=real_ids,
            real_texts=real_texts,
            output_dir=output_dir,
        )
        write_json(output_dir / "reviews.json", synthetic, compact=True)
        scan_public_json(output_dir / "reviews.json", allow_review_keys=True)
        print(f"Wrote synthetic-only: {output_dir / 'reviews.json'}")
        print(f"Synthetic records: {synthetic['count']}")
        return 0

    columns, rows, source_hash = read_source(source)
    dashboard, real_reviews_payload = build_payloads(
        columns, rows, source_hash, source
    )

    if args.check_only:
        print(f"Validated {len(rows):,} rows and {len(columns)} columns.")
        print(f"SHA-256: {source_hash}")
        return 0

    # --- Privacy boundary -------------------------------------------------
    # Public output dir must not contain private real data.
    _assert_public_output_dir(output_dir)

    real_ids = {row.get("review_id", "").strip() for row in rows if row.get("review_id", "").strip()}
    real_ids |= {r["review_id"] for r in real_reviews_payload["reviews"] if r.get("review_id")}
    real_texts = {(row.get("review_text") or "").strip() for row in rows if (row.get("review_text") or "").strip()}
    real_texts |= {r["review_text"] for r in real_reviews_payload["reviews"] if r.get("review_text")}

    # Public genuine aggregates (no customer-level data, no source checksum).
    write_json(output_dir / "dashboard.json", dashboard)

    # Public Feedback Explorer: synthetic only, fully validated, fail closed.
    synthetic = synthetic_reviews_payload()
    validate_synthetic_payload(
        synthetic,
        real_ids=real_ids,
        real_texts=real_texts,
        output_dir=output_dir,
    )
    write_json(output_dir / "reviews.json", synthetic, compact=True)

    # PRIVATE real sanitised corpus: outside public output dir.
    private_real_path = PRIVATE_REAL_REVIEWS
    if _is_under(private_real_path, output_dir):
        raise DataBuildError("Refusing to write private real reviews under public output dir.")
    write_json(private_real_path, real_reviews_payload, compact=True)

    # Never publish public meta.json (not loaded; internal source metadata).
    # Fail-closed privacy scan of everything written to the public dir.
    scan_public_json(output_dir / "dashboard.json")
    scan_public_json(output_dir / "reviews.json", allow_review_keys=True)
    _assert_no_private_original_in_public(output_dir)

    print(f"Source: {source}")
    print(f"Rows: {len(rows):,}; columns: {len(columns)}")
    print(f"SHA-256 (private source; not published): {source_hash}")
    print(f"Wrote public aggregates: {output_dir / 'dashboard.json'}")
    print(f"Wrote public synthetic: {output_dir / 'reviews.json'} ({synthetic['count']} records)")
    print(f"Wrote PRIVATE real sanitised: {private_real_path}")
    print("No public meta.json emitted.")
    return 0


def synthetic_reviews_payload() -> dict[str, Any]:
    """Deterministic, harmless synthetic Feedback Explorer dataset (no real data)."""
    reviews: list[dict[str, Any]] = []
    span_start = date.fromisoformat(SYNTHETIC_DATE_MIN)
    span_end = date.fromisoformat(SYNTHETIC_DATE_MAX)
    span_days = (span_end - span_start).days + 1

    ratings = [1, 2, 3, 4, 5]
    bodies = [
        "This is a fabricated demonstration record for interface testing only.",
        "Synthetic feedback placeholder; no real customer comment is included.",
        "Demo text generated to exercise filters, sorting and pagination safely.",
        "Short synthetic note.",
        "A longer synthetic demonstration record used only to show layout, "
        "text-length filtering and search behaviour with harmless content that "
        "cannot identify any person, account, booking or real app review.",
        "Synthetic demo record about a booking flow; not a genuine review.",
        "Another fabricated entry for Golden-Set-independent UI testing.",
        "Harmless placeholder feedback created deterministically.",
    ]

    for index in range(SYNTHETIC_COUNT):
        ordinal = index + 1
        review_id = f"{SYNTHETIC_ID_PREFIX}{ordinal:04d}"
        body = bodies[index % len(bodies)]
        review_text = f"Synthetic demo record {ordinal:04d}. {body}"
        rating = ratings[index % len(ratings)]
        app_version = SYNTHETIC_APP_VERSIONS[index % len(SYNTHETIC_APP_VERSIONS)]
        helpful_votes = SYNTHETIC_HELPFUL_VOTES[index % len(SYNTHETIC_HELPFUL_VOTES)]
        day_offset = (index * 7) % span_days
        review_date = (span_start + timedelta(days=day_offset)).isoformat()
        reviews.append({
            "review_id": review_id,
            "review_text": review_text,
            "rating": rating,
            "date": review_date,
            "app_version": app_version,
            "source": SYNTHETIC_SOURCE,
            "helpful_votes": helpful_votes,
            "text_length": len(review_text),
        })

    return {
        "generated_at": SYNTHETIC_GENERATED_AT,
        "count": len(reviews),
        "privacy": {
            "sanitised": True,
            "synthetic": True,
            "dataset_kind": SYNTHETIC_SOURCE,
            "reviews_changed": 0,
            "rules": [
                "Fabricated synthetic demonstration records; no real customer data.",
                "No real customer comments, names, IDs, or source reviews are included.",
                "Unique demo-prefixed IDs; source='synthetic_demo'; not genuine Google Play reviews.",
            ],
            "note": (
                "SYNTHETIC DEMONSTRATION DATA. Fabricated records; not genuine "
                "Google Play reviews; no real customer comments or stable real review "
                "IDs. Genuine aggregate Google Play statistics are in dashboard.json. "
                "Not approved; no live verification."
            ),
        },
        "reviews": reviews,
    }


def validate_synthetic_payload(
    payload: dict[str, Any],
    *,
    real_ids: set[str],
    real_texts: set[str],
    output_dir: Path,
) -> None:
    """Fail closed: public review_text/review_id allowed ONLY for verified synthetic."""
    if not isinstance(payload, dict):
        raise DataBuildError("Synthetic payload is not an object.")
    privacy = payload.get("privacy")
    if not isinstance(privacy, dict):
        raise DataBuildError("Synthetic payload missing privacy object.")
    if privacy.get("sanitised") is not True:
        raise DataBuildError("Synthetic privacy.sanitised must be true.")
    if privacy.get("synthetic") is not True:
        raise DataBuildError("Synthetic privacy.synthetic must be true.")
    if privacy.get("dataset_kind") != SYNTHETIC_SOURCE:
        raise DataBuildError("Synthetic privacy.dataset_kind must be 'synthetic_demo'.")
    if privacy.get("reviews_changed") != 0:
        raise DataBuildError("Synthetic privacy.reviews_changed must be 0.")
    if not isinstance(privacy.get("note"), str) or not privacy["note"].strip():
        raise DataBuildError("Synthetic privacy.note must be a non-empty string.")
    if not isinstance(privacy.get("rules"), list) or not all(isinstance(r, str) for r in privacy["rules"]):
        raise DataBuildError("Synthetic privacy.rules must be a string array.")

    reviews = payload.get("reviews")
    if not isinstance(reviews, list):
        raise DataBuildError("Synthetic reviews must be an array.")
    count = payload.get("count")
    if not isinstance(count, int) or count != len(reviews):
        raise DataBuildError("Synthetic count must equal reviews length.")
    if not (1 <= count <= 100000):
        raise DataBuildError("Synthetic count invalid.")
    # Requirement: 30-50 synthetic demonstration records for Stage 1.
    if not (30 <= count <= 50):
        raise DataBuildError(f"Synthetic count {count} not within 30-50.")

    generated_at = payload.get("generated_at")
    if not isinstance(generated_at, str) or not generated_at.strip():
        raise DataBuildError("Synthetic generated_at must be a non-empty string.")

    _assert_public_output_dir(output_dir)

    seen_ids: set[str] = set()
    real_text_norm = {_norm_text(t) for t in real_texts if _norm_text(t)}
    real_id_norm = {i.strip() for i in real_ids if i.strip()}

    date_min = date.fromisoformat(SYNTHETIC_DATE_MIN)
    date_max = date.fromisoformat(SYNTHETIC_DATE_MAX)
    date_pattern = re.compile(r"^\d{4}-\d{2}-\d{2}$")

    for idx, review in enumerate(reviews):
        where = f"synthetic.reviews[{idx}]"
        if not isinstance(review, dict):
            raise DataBuildError(f"{where}: expected object.")
        # Exact required record schema (same as Feedback Explorer validator).
        required = {"review_id", "review_text", "rating", "date", "app_version",
                    "source", "helpful_votes", "text_length"}
        if set(review.keys()) != required:
            raise DataBuildError(f"{where}: keys must be exactly {sorted(required)}; got {sorted(review.keys())}.")

        rid = review["review_id"]
        if not isinstance(rid, str) or not rid.strip():
            raise DataBuildError(f"{where}.review_id: non-empty string required.")
        if not rid.startswith(SYNTHETIC_ID_PREFIX):
            raise DataBuildError(f"{where}.review_id: must start with '{SYNTHETIC_ID_PREFIX}'.")
        if rid in seen_ids:
            raise DataBuildError(f"{where}.review_id: duplicate {rid!r}.")
        seen_ids.add(rid)
        # No original customer IDs.
        if rid.strip() in real_id_norm:
            raise DataBuildError(f"{where}.review_id: matches an original ID.")

        text = review["review_text"]
        if not isinstance(text, str):
            raise DataBuildError(f"{where}.review_text: string required.")
        # No original customer text (exact or contained, non-trivial substrings).
        norm = _norm_text(text)
        if norm in real_text_norm:
            raise DataBuildError(f"{where}.review_text: matches an original review text.")
        for real in real_text_norm:
            if len(real) >= 12 and real in norm:
                raise DataBuildError(f"{where}.review_text: contains an original review text.")
        if text != text.strip() or any(ord(c) < 32 and c not in "\n\t" for c in text):
            raise DataBuildError(f"{where}.review_text: unsafe characters.")

        rating = review["rating"]
        if not isinstance(rating, int) or isinstance(rating, bool) or rating < 1 or rating > 5:
            raise DataBuildError(f"{where}.rating: integer 1-5 required.")

        d = review["date"]
        if not isinstance(d, str) or not date_pattern.match(d):
            raise DataBuildError(f"{where}.date: YYYY-MM-DD required.")
        parsed = date.fromisoformat(d)
        if parsed < date_min or parsed > date_max:
            raise DataBuildError(f"{where}.date: outside supported range {SYNTHETIC_DATE_MIN}..{SYNTHETIC_DATE_MAX}.")

        app_version = review["app_version"]
        if app_version is not None and not isinstance(app_version, str):
            raise DataBuildError(f"{where}.app_version: string or null required.")
        if isinstance(app_version, str) and not app_version.startswith("demo-"):
            raise DataBuildError(f"{where}.app_version: synthetic versions must be demo-prefixed or null.")

        if review["source"] != SYNTHETIC_SOURCE:
            raise DataBuildError(f"{where}.source: must be '{SYNTHETIC_SOURCE}'.")

        hv = review["helpful_votes"]
        if not isinstance(hv, int) or isinstance(hv, bool) or hv < 0:
            raise DataBuildError(f"{where}.helpful_votes: integer >=0 required.")

        tl = review["text_length"]
        if not isinstance(tl, int) or isinstance(tl, bool) or tl < 0:
            raise DataBuildError(f"{where}.text_length: integer >=0 required.")
        if tl != len(text):
            raise DataBuildError(f"{where}.text_length: {tl} != len(review_text)={len(text)}.")

    # Real source IDs must not appear anywhere in the synthetic public payload.
    blob = json.dumps(payload, ensure_ascii=False)
    for real_id in real_id_norm:
        if len(real_id) >= 4 and real_id in blob:
            raise DataBuildError("Synthetic payload contains an original customer ID.")
    # Real customer text must not appear anywhere in the synthetic public payload.
    for real in real_text_norm:
        if len(real) >= 12 and real in blob:
            raise DataBuildError("Synthetic payload contains original customer text.")


def scan_public_json(path: Path, *, allow_review_keys: bool = False) -> None:
    """Fail-closed privacy scan of a public JSON file. Never prints data."""
    issues: list[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        raise DataBuildError(f"Cannot scan public JSON {path.name}: {exc}") from exc

    def key_norm(key: str) -> str:
        return re.sub(r"[^a-z0-9]", "", key.lower())

    def walk(node: Any, location: str) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                kp = f"{location}.{key}" if location else key
                norm_key = key_norm(str(key))
                if norm_key in PUBLIC_PROHIBITED_KEY_NORMS:
                    if not (allow_review_keys and norm_key in SYNTHETIC_ALLOWED_KEY_NORMS):
                        issues.append(f"prohibited key at {kp}")
                walk(value, kp)
        elif isinstance(node, list):
            for i, item in enumerate(node):
                walk(item, f"{location}[{i}]")
        elif isinstance(node, str):
            if URL_RE.search(node):
                issues.append(f"URL-like string at {location}")
            if EMAIL_RE.search(node):
                issues.append(f"email-like string at {location}")
            if SECRET_RE.search(node):
                issues.append(f"credential-like string at {location}")
            if LONG_NUMBER_RE.search(node):
                issues.append(f"long numeric string at {location}")
            for marker in PRIVATE_STRING_MARKERS:
                if marker in node:
                    issues.append(f"private-path marker '{marker}' at {location}")

    walk(data, "")
    if issues:
        raise DataBuildError("Privacy scan failed for " + path.name + ":\n- " + "\n- ".join(issues))


def _norm_text(value: str) -> str:
    return re.sub(r"\s+", " ", (value or "").strip().lower())


def _is_under(child: Path, parent: Path) -> bool:
    try:
        child.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def _assert_public_output_dir(output_dir: Path) -> None:
    resolved = output_dir.resolve()
    if resolved == PRIVATE_ROOT.resolve() or _is_under(resolved, PRIVATE_ROOT.resolve()):
        raise DataBuildError("Public output dir must not be inside private/.")
    if resolved == PROJECT_ROOT.resolve():
        raise DataBuildError("Public output dir must not be the project root.")


def _assert_no_private_original_in_public(output_dir: Path) -> None:
    for name in ("dashboard.json", "reviews.json"):
        json_file = output_dir / name
        if not json_file.exists():
            continue
        text = json_file.read_text(encoding="utf-8")
        for marker in PRIVATE_STRING_MARKERS:
            if marker in text:
                raise DataBuildError(f"Private marker '{marker}' found in public {name}.")


def _load_private_real_index() -> tuple[set[str], set[str]]:
    """Read PRIVATE original real reviews to verify synthetic disjointness. No output of data."""
    real_ids: set[str] = set()
    real_texts: set[str] = set()
    if PRIVATE_ORIGINAL_REVIEWS.exists():
        try:
            payload = json.loads(PRIVATE_ORIGINAL_REVIEWS.read_text(encoding="utf-8"))
            for review in payload.get("reviews", []):
                rid = str(review.get("review_id", "")).strip()
                if rid:
                    real_ids.add(rid)
                txt = (review.get("review_text") or "").strip()
                if txt:
                    real_texts.add(txt)
        except (json.JSONDecodeError, OSError):
            pass
    return real_ids, real_texts


if __name__ == "__main__":
    try:
        sys.exit(main())
    except DataBuildError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
