#!/usr/bin/env python3
"""Generate privacy-safe research JSON from local raw artifacts.

Reads:
  private/raw/Urban company discovery engine.xlsx
  private/raw/n8n workflows/*.json

Writes only new generated JSON files under web/public/data/.
Never modifies source workbook, workflow exports, website pages, components,
CSS, or existing TypeScript. Existing dashboard.json, reviews.json, meta.json
are protected and checked before/after.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import xml.etree.ElementTree as ET

SCRIPT_NAME = "web/scripts/build_research_data.py"
SCHEMA_VERSION = "1.0.0"

M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
OD_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

WEB_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = WEB_ROOT.parent
OUTPUT_DIR = WEB_ROOT / "public" / "data"
PRIVATE_ROOT = PROJECT_ROOT / "private"
PRIVATE_ORIGINAL_REVIEWS = PRIVATE_ROOT / "originals" / "reviews.json"
WORKBOOK_PATH = PROJECT_ROOT / "private" / "raw" / "Urban company discovery engine.xlsx"
WORKFLOW_DIR = PROJECT_ROOT / "private" / "raw" / "n8n workflows"

PROTECTED_EXISTING = ("dashboard.json", "reviews.json")

EXPECTED_SHEETS = [
    "Raw Feedback",
    "Google Play AI Analysis",
    "AI Analyzer",
    "Relevance Screening",
    "Relevance Screening - Batch 2",
    "Golden dataset",
    "AI evidence log",
    "Customer Insights.",
    "Opportunity analysis",
    "Company Research",
    "Company Research Backup",
]

EXPECTED_WORKFLOW_FILES = [
    "Urban Company – Google Play Review Analysis.json",
    "Urban Company – Central AI Analyzer.json",
    "Urban Company – YouTube Feedback Collector.json",
    "Urban Company – Company Research Collector.json",
    "Urban company discovery engine.json",
]

GENERATED_FILES = [
    "research-manifest.json",
    "research-source-registry.json",
    "raw-feedback.json",
    "google-play-ai-analysis.json",
    "ai-analyzer.json",
    "relevance-screening.json",
    "relevance-screening-batch-2.json",
    "golden-set.json",
    "ai-evidence-log.json",
    "customer-insights.json",
    "opportunity-analysis.json",
    "company-research.json",
    "company-research-backup.json",
    "n8n-workflows.json",
]

PROHIBITED_KEYS = {
    "originaltext", "originalcomment", "originalcomments", "reviewtext", "reviewtexts",
    "rawtext", "rawcomment", "rawcomments", "customercomment", "customercomments",
    "sourcetext", "sourcetexts", "privateevidence", "evidence", "evidencefromcomment",
    "evidencetext", "quote", "excerpt", "rawquote", "verbatim", "ai_summary", "aisummary",
    "summary", "summaries", "customerneed", "customerproblem", "unmetneed", "possibleunmetneed",
    "reason", "reasonforlabel", "reasonforreturning", "reasonfornotreturning",
    "whyaiwasincorrect", "learning", "learningimprovement", "learning/improvement",
    "feedbackid", "feedback_id", "reviewid", "review_id", "customerid", "customer_id",
    "userid", "user_id", "authorid", "author_id", "clean_deedback_id", "cleandeedbackid",
    "sourceid", "source_id", "recordid", "record_id", "documentid", "document_id",
    "cachedresulturl", "cached_result_url", "sourcelink", "source_link",
    "sourceurl", "source_url", "url", "uri", "website", "href", "link",
    "credentials", "credential", "apikey", "api_key", "key", "token", "secret", "password",
    "auth", "authorization", "bearer", "groqapi", "groq_api", "googlesheetsoauth2api",
    "webhook", "webhookid", "webhook_id", "pindata", "pin_data", "pindataexample",
    "instanceid", "instance_id", "templatecredssetupcompleted", "credssetupcompleted",
    "generatedby", "generated_by", "sourceworkbook", "source_workbook",
    "sha256", "checksum", "sourcechecksum", "source_checksum",
}

PROHIBITED_KEY_NORMS = {re.sub(r"[^a-z0-9]", "", key.lower()) for key in PROHIBITED_KEYS}

URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", re.IGNORECASE)
LONG_NUMBER_RE = re.compile(r"(?<!\d)\d{8,}(?!\d)")
SECRET_RE = re.compile(
    r"(AIza[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|Bearer\s+[0-9A-Za-z._-]+|"
    r"groqApi\s*[:=]|googleSheetsOAuth2Api\s*[:=]|api[_-]?key\s*[:=]\s*\S+|"
    r"token\s*[:=]\s*\S+|password\s*[:=]\s*\S+|secret\s*[:=]\s*\S+)",
    re.IGNORECASE,
)


class DataError(Exception):
    pass


def sha256_file(path: Path) -> str:
    import hashlib
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def protected_snapshot() -> dict[str, str | None]:
    snap: dict[str, str | None] = {}
    for name in PROTECTED_EXISTING:
        path = OUTPUT_DIR / name
        snap[name] = sha256_file(path) if path.exists() else None
    return snap


def colnum(ref: str) -> int:
    match = re.match(r"([A-Z]+)", ref)
    if not match:
        return 0
    n = 0
    for ch in match.group(1):
        n = n * 26 + ord(ch) - 64
    return n - 1


def cell_text(cell: ET.Element, shared_strings: list[str]) -> str:
    cell_type = cell.attrib.get("t")
    v = cell.find(f"{{{M}}}v")
    if cell_type == "inlineStr":
        is_node = cell.find(f"{{{M}}}is")
        if is_node is None:
            return ""
        return "".join(t.text or "" for t in is_node.iter(f"{{{M}}}t"))
    if v is None:
        return ""
    text = v.text or ""
    if cell_type == "s":
        try:
            return shared_strings[int(text)]
        except (ValueError, IndexError):
            return ""
    if cell_type == "b":
        return "TRUE" if text == "1" else "FALSE"
    return text


def read_xlsx(path: Path) -> tuple[list[str], dict[str, list[dict[str, str]]], dict[str, int]]:
    if not path.exists():
        raise DataError(f"Workbook not found: {path}")
    if not path.is_file():
        raise DataError(f"Workbook is not a file: {path}")

    with zipfile.ZipFile(path, "r") as z:
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            ss_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            shared_strings = [
                "".join(t.text or "" for t in si.iter(f"{{{M}}}t"))
                for si in ss_root.findall(f"{{{M}}}si")
            ]

        rels: dict[str, str] = {}
        if "xl/_rels/workbook.xml.rels" in z.namelist():
            rel_root = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
            for rel in rel_root.findall(f"{{{PKG_REL_NS}}}Relationship"):
                rid = rel.attrib.get("Id", "")
                target = rel.attrib.get("Target", "")
                if rid and target:
                    rels[rid] = target

        wb_root = ET.fromstring(z.read("xl/workbook.xml"))
        sheets_node = wb_root.find(f"{{{M}}}sheets")
        if sheets_node is None:
            raise DataError("Workbook has no sheets.")

        sheet_names: list[str] = []
        sheet_paths: dict[str, str] = {}
        for sheet in sheets_node.findall(f"{{{M}}}sheet"):
            name = sheet.attrib.get("name", "")
            rid = sheet.attrib.get(f"{{{OD_REL_NS}}}id", "")
            target = rels.get(rid, "")
            if not name or not target:
                continue
            if target.startswith("/"):
                sheet_path = target.lstrip("/")
            else:
                sheet_path = "xl/" + target.lstrip("/")
            sheet_names.append(name)
            sheet_paths[name] = sheet_path

        data: dict[str, list[dict[str, str]]] = {}
        physical_rows: dict[str, int] = {}
        for name in sheet_names:
            sheet_path = sheet_paths[name]
            if sheet_path not in z.namelist():
                raise DataError(f"Missing sheet XML for {name!r}: {sheet_path}")
            root = ET.fromstring(z.read(sheet_path))
            sheet_data = root.find(f"{{{M}}}sheetData")
            rows_xml = sheet_data.findall(f"{{{M}}}row") if sheet_data is not None else []
            physical_rows[name] = max(0, len(rows_xml) - 1)  # exclude header

            if not rows_xml:
                data[name] = []
                continue

            header_row = rows_xml[0]
            header_cells: dict[int, str] = {}
            max_col = -1
            for cell in header_row.findall(f"{{{M}}}c"):
                col = colnum(cell.attrib.get("r", ""))
                header_cells[col] = cell_text(cell, shared_strings).strip()
                max_col = max(max_col, col)
            header_len = max_col + 1
            header = [header_cells.get(i, "") for i in range(header_len)]
            header = [h if h else f"__unnamed_{i}" for i, h in enumerate(header)]

            records: list[dict[str, str]] = []
            for row in rows_xml[1:]:
                values: dict[int, str] = {}
                row_max = -1
                for cell in row.findall(f"{{{M}}}c"):
                    col = colnum(cell.attrib.get("r", ""))
                    values[col] = cell_text(cell, shared_strings)
                    row_max = max(row_max, col)
                width = max(header_len, row_max + 1)
                padded = [values.get(i, "") for i in range(width)]
                rec = {header[i]: padded[i] for i in range(header_len)}
                records.append(rec)
            data[name] = records

        return sheet_names, data, physical_rows


def norm(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def dist(records: list[dict[str, str]], column: str, *, nonempty_only: bool = True) -> dict[str, int]:
    counter: Counter[str] = Counter()
    for rec in records:
        value = norm(rec.get(column, ""))
        if value or not nonempty_only:
            counter[value] += 1
    return dict(sorted(counter.items(), key=lambda kv: (kv[0] == "", kv[0].lower(), kv[0])))


def present_count(records: list[dict[str, str]], column: str) -> int:
    return sum(1 for rec in records if norm(rec.get(column, "")) != "")


def non_empty_records(records: list[dict[str, str]]) -> list[dict[str, str]]:
    return [rec for rec in records if any(norm(v) != "" for v in rec.values())]


def canonical(value: str) -> str:
    v = norm(value).lower()
    v = re.sub(r"\s+", " ", v)
    return v


def is_case_variant_high_low(value: str) -> str:
    v = canonical(value)
    if v == "high":
        return "High"
    if v == "medium":
        return "Medium"
    if v == "low":
        return "Low"
    return norm(value)


def confidence_dist(records: list[dict[str, str]], column: str = "Confidence") -> dict[str, int]:
    counter: Counter[str] = Counter()
    for rec in records:
        value = norm(rec.get(column, ""))
        if value:
            counter[is_case_variant_high_low(value)] += 1
    return dict(sorted(counter.items()))


def base_payload(name: str, record_count: int, **extra: Any) -> dict[str, Any]:
    payload = {
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset_name": name,
        "record_count": record_count,
        "approval_status": "not_approved",
        "raw_customer_comments_withheld": True,
        "feedback_ids_withheld": True,
        "raw_source_urls_withheld": True,
        "private_evidence_withheld": True,
        "not_verified_live_execution": True,
        "not_population_estimate": True,
        "not_causal_finding": True,
        "not_verified_retention_or_churn": True,
    }
    payload.update(extra)
    return payload


def raw_feedback_payload(records: list[dict[str, str]], physical_rows: int) -> dict[str, Any]:
    actual = non_empty_records(records)
    source_dist = dist(actual, "Source")
    relevance_dist = dist(actual, "Relevance")
    ai_status_dist = dist(actual, "AI Analysis Status")
    language_dist = dist(actual, "Language")
    service_dist = dist(actual, "Service Category")
    return base_payload(
        "Raw Feedback",
        len(actual),
        sheet_name="Raw Feedback",
        physical_data_rows=physical_rows,
        non_empty_records=len(actual),
        blank_trailing_rows=max(0, physical_rows - len(actual)),
        source_breakdown=source_dist,
        source_breakdown_total=sum(source_dist.values()),
        relevance_distribution=relevance_dist,
        relevance_populated_count=present_count(actual, "Relevance"),
        ai_analysis_status_distribution=ai_status_dist,
        ai_analysis_status_populated_count=present_count(actual, "AI Analysis Status"),
        language_distribution=language_dist,
        service_category_distribution=service_dist,
        duplicate_field_populated_count=present_count(actual, "Duplicate"),
        feedback_id_populated_count=present_count(actual, "Feedback ID"),
        source_url_populated_count=present_count(actual, "Source URL"),
        original_text_populated_count=present_count(actual, "Original Text"),
        raw_source_urls_withheld=True,
        raw_customer_comments_withheld=True,
        google_play_records_in_this_tab=source_dist.get("google_play", 0),
        separate_from_google_play_primary=True,
    )


def google_play_ai_analysis_payload(records: list[dict[str, str]], public_corpus_count: int | None) -> dict[str, Any]:
    ids = [norm(rec.get("Review ID", "")) for rec in records if norm(rec.get("Review ID", ""))]
    unique = set(ids)
    app_version_blank = sum(1 for rec in records if norm(rec.get("App Version", "")) == "")
    source_dist = dist(records, "Source")
    rating_dist = dist(records, "Rating")
    helpful_total = 0
    for rec in records:
        try:
            helpful_total += int(float(norm(rec.get("Helpful Votes", "")) or "0"))
        except ValueError:
            pass

    # Compare against the PRIVATE real sanitised corpus only to prove no double-counting.
    # The PUBLIC reviews.json is now synthetic and MUST NOT be used for real-ID matching.
    # Real IDs are used internally for matching and are NOT emitted. Counts only.
    overlap_count: int | None = None
    not_found_count: int | None = None
    real_ids: set[str] = set()
    reviews_path = PRIVATE_ORIGINAL_REVIEWS
    if reviews_path.exists():
        try:
            payload = json.loads(reviews_path.read_text(encoding="utf-8"))
            real_ids = {
                norm(r.get("review_id", ""))
                for r in payload.get("reviews", [])
                if norm(r.get("review_id", ""))
            }
        except (json.JSONDecodeError, OSError):
            real_ids = set()
    if real_ids:
        overlap_count = len(unique & real_ids)
        not_found_count = len(unique - real_ids)
    # Genuine corpus size = real private count, NOT public synthetic reviews.json length.
    if public_corpus_count is None and real_ids:
        public_corpus_count = len(real_ids)

    return base_payload(
        "Google Play AI Analysis",
        len(records),
        sheet_name="Google Play AI Analysis",
        unique_id_count=len(unique),
        duplicate_id_occurrences=len(ids) - len(unique),
        public_google_play_corpus_count=public_corpus_count,
        overlap_with_public_google_play_corpus=overlap_count,
        not_found_in_public_google_play_corpus=not_found_count,
        not_additional_google_play_reviews=True,
        overlay_on_existing_reviews=True,
        source_distribution=source_dist,
        sentiment_distribution=dist(records, "Sentiment"),
        topic_distribution=dist(records, "Topic"),
        rating_distribution=rating_dist,
        helpful_votes_total=helpful_total,
        app_version_populated_count=len(records) - app_version_blank,
        app_version_blank_count=app_version_blank,
        review_text_withheld=True,
        review_id_withheld=True,
        ai_summary_withheld=True,
        raw_source_urls_withheld=True,
        not_approved_analysis=True,
    )


def ai_analyzer_payload(records: list[dict[str, str]]) -> dict[str, Any]:
    return base_payload(
        "AI Analyzer",
        len(records),
        sheet_name="AI Analyzer",
        experience_distribution=dist(records, "Experience"),
        journey_stage_distribution=dist(records, "Journey Stage"),
        repeat_behaviour_distribution=dist(records, "Repeat Behaviour"),
        confidence_distribution=confidence_dist(records),
        reason_for_returning_populated_count=present_count(records, "Reason for Returning"),
        reason_for_not_returning_populated_count=present_count(records, "Reason for Not Returning"),
        alternative_used_populated_count=present_count(records, "Alternative Used"),
        unmet_need_populated_count=present_count(records, "Unmet Need"),
        customer_need_populated_count=present_count(records, "Customer Need"),
        evidence_populated_count=present_count(records, "Evidence"),
        feedback_id_populated_count=present_count(records, "Feedback ID"),
        repeat_behaviour_not_verified_retention_churn=True,
        not_approved_analysis=True,
        raw_customer_comments_withheld=True,
        private_evidence_withheld=True,
        note="Repeat-behaviour labels are workbook AI fields; not verified retention, churn, repeat booking, or causal findings.",
    )


def relevance_payload(name: str, records: list[dict[str, str]], has_original_comment: bool) -> dict[str, Any]:
    return base_payload(
        name,
        len(records),
        sheet_name=name,
        relevance_category_distribution=dist(records, "Relevance Category"),
        confidence_distribution=confidence_dist(records),
        reason_populated_count=present_count(records, "Reason"),
        evidence_populated_count=present_count(records, "Evidence"),
        feedback_id_populated_count=present_count(records, "Feedback ID"),
        original_comment_populated_count=present_count(records, "Original Comment") if has_original_comment else 0,
        raw_customer_comments_withheld=True,
        private_evidence_withheld=True,
        not_total_screened_corpus=True,
        separate_from_other_relevance_tab=True,
    )


def golden_set_payload(records: list[dict[str, str]], physical_rows: int) -> dict[str, Any]:
    actual = [rec for rec in records if norm(rec.get("Feedback ID", "")) != ""]
    safe_records: list[dict[str, Any]] = []
    agreement_counter: Counter[str] = Counter()
    human_counter: Counter[str] = Counter()
    ai_counter: Counter[str] = Counter()

    for rec in actual:
        human = norm(rec.get("Human Label", ""))
        ai = norm(rec.get("AI Label", ""))
        agreement = norm(rec.get("AI Agreement", ""))
        if human:
            human_counter[human] += 1
        if ai:
            ai_counter[ai] += 1
        if agreement:
            agreement_counter[agreement] += 1
        safe_records.append({
            "record_ordinal": len(safe_records) + 1,
            "human_label": human or None,
            "ai_label": ai or None,
            "ai_agreement": agreement or None,
            "human_label_present": human != "",
            "ai_label_present": ai != "",
            "reason_for_label_present": norm(rec.get("Reason for Label", "")) != "",
            "original_comment_withheld": True,
            "feedback_id_withheld": True,
        })

    agree_count = agreement_counter.get("Agree", 0)
    disagree_count = agreement_counter.get("Disagree", 0)
    agreement_total = agree_count + disagree_count

    return base_payload(
        "Golden dataset",
        len(actual),
        sheet_name="Golden dataset",
        physical_data_rows=physical_rows,
        non_empty_records=len(actual),
        records=safe_records,
        human_label_distribution=dict(sorted(human_counter.items())),
        ai_label_distribution=dict(sorted(ai_counter.items())),
        ai_agreement_distribution=dict(sorted(agreement_counter.items())),
        agreement_total=agreement_total,
        agree_count=agree_count,
        disagree_count=disagree_count,
        agreement_rate=round(agree_count / agreement_total, 4) if agreement_total else None,
        original_comment_withheld=True,
        reason_for_label_withheld=True,
        feedback_id_withheld=True,
        approval_status="not_approved",
        not_production_accuracy=True,
        not_verified_inter_coder_reliability=True,
        note="Workbook-local human/AI labels; not verified approved Golden Set; raw comments and reasons withheld.",
    )


def ai_evidence_log_payload(records: list[dict[str, str]]) -> dict[str, Any]:
    safe_records: list[dict[str, Any]] = []
    for idx, rec in enumerate(records, start=1):
        metric = norm(rec.get("Evaluation Metric", ""))
        result = norm(rec.get("Result", ""))
        safe_records.append({
            "record_ordinal": idx,
            "evaluation_metric": metric or None,
            "result": result or None,
            "evaluation_metric_present": metric != "",
            "result_present": result != "",
            "feedback_id_withheld": True,
            "original_comment_withheld": True,
            "ai_label_withheld": True,
            "human_label_withheld": True,
            "why_ai_was_incorrect_withheld": True,
            "learning_improvement_withheld": True,
            "raw_evidence_withheld": True,
        })

    return base_payload(
        "AI evidence log",
        len(records),
        sheet_name="AI evidence log",
        records=safe_records,
        evaluation_metric_result_count=sum(1 for r in safe_records if r["evaluation_metric_present"] or r["result_present"]),
        metric_result_pairs=sum(1 for r in safe_records if r["evaluation_metric_present"] and r["result_present"]),
        evaluation_metric_distribution=dist(records, "Evaluation Metric"),
        result_distribution=dist(records, "Result"),
        feedback_id_populated_count=present_count(records, "Feedback ID"),
        original_comment_populated_count=present_count(records, "Original Comment"),
        ai_label_populated_count=present_count(records, "AI Label"),
        human_label_populated_count=present_count(records, "Human Label"),
        why_ai_was_incorrect_populated_count=present_count(records, "Why AI Was Incorrect"),
        learning_improvement_populated_count=present_count(records, "Learning / Improvement"),
        raw_customer_comments_withheld=True,
        private_evidence_withheld=True,
        not_causal_finding=True,
        not_approved=True,
    )


def customer_insights_payload(records: list[dict[str, str]]) -> dict[str, Any]:
    safe_records: list[dict[str, Any]] = []
    for rec in records:
        safe_records.append({
            "service_category": norm(rec.get("Service Category", "")) or None,
            "journey_stage": norm(rec.get("Journey Stage", "")) or None,
            "customer_problem_present": norm(rec.get("Customer Problem", "")) != "",
            "evidence_from_comment_present": norm(rec.get("Evidence from Comment", "")) != "",
            "possible_unmet_need_present": norm(rec.get("Possible Unmet Need", "")) != "",
            "feedback_id_withheld": True,
            "evidence_withheld": True,
        })
    return base_payload(
        "Customer Insights.",
        len(records),
        sheet_name="Customer Insights.",
        records=safe_records,
        service_category_distribution=dist(records, "Service Category"),
        journey_stage_distribution=dist(records, "Journey Stage"),
        customer_problem_populated_count=present_count(records, "Customer Problem"),
        evidence_from_comment_populated_count=present_count(records, "Evidence from Comment"),
        possible_unmet_need_populated_count=present_count(records, "Possible Unmet Need"),
        feedback_id_populated_count=present_count(records, "Feedback ID"),
        raw_customer_comments_withheld=True,
        private_evidence_withheld=True,
        not_approved_analysis=True,
        not_causal_finding=True,
    )


def opportunity_analysis_payload(records: list[dict[str, str]]) -> dict[str, Any]:
    safe_records: list[dict[str, Any]] = []
    for rec in records:
        theme = norm(rec.get("Opportunity Theme", ""))
        safe_records.append({
            "record_ordinal": len(safe_records) + 1,
            "opportunity_theme": theme or None,
            "opportunity_theme_present": theme != "",
            "customer_problem_present": norm(rec.get("Customer Problem", "")) != "",
            "evidence_present": norm(rec.get("Evidence", "")) != "",
            "potential_user_impact_present": norm(rec.get("Potential User Impact", "")) != "",
            "validation_needed_present": norm(rec.get("Validation Needed", "")) != "",
            "evidence_withheld": True,
            "customer_problem_withheld": True,
            "potential_user_impact_withheld": True,
            "validation_needed_withheld": True,
        })
    return base_payload(
        "Opportunity analysis",
        len(records),
        sheet_name="Opportunity analysis",
        records=safe_records,
        opportunity_theme_populated_count=present_count(records, "Opportunity Theme"),
        customer_problem_populated_count=present_count(records, "Customer Problem"),
        evidence_populated_count=present_count(records, "Evidence"),
        potential_user_impact_populated_count=present_count(records, "Potential User Impact"),
        validation_needed_populated_count=present_count(records, "Validation Needed"),
        raw_customer_comments_withheld=True,
        private_evidence_withheld=True,
        not_approved_analysis=True,
        not_causal_finding=True,
        not_verified_retention_or_churn=True,
        actual_record_count=len(records),
        note="Sheet has six rows; no verified four-theme approval; incomplete fields; not a causal or retention finding.",
    )


def company_research_payload(name: str, records: list[dict[str, str]], backup: bool) -> dict[str, Any]:
    source_dist = dist(records, "Source")
    confidence = confidence_dist(records)
    publication_dist = dist(records, "Publication Date")
    return base_payload(
        name,
        len(records),
        sheet_name=name,
        source_distribution=source_dist,
        confidence_distribution=confidence,
        publication_date_distribution=publication_dist,
        document_title_populated_count=present_count(records, "Document Title"),
        key_finding_populated_count=present_count(records, "Key Finding"),
        business_metric_populated_count=present_count(records, "Business Metric"),
        product_implication_populated_count=present_count(records, "Product Implication"),
        evidence_populated_count=present_count(records, "Evidence"),
        source_url_populated_count=present_count(records, "Source URL"),
        chunk_index_populated_count=present_count(records, "Chunk Index"),
        record_id_populated_count=present_count(records, "Record ID"),
        source_id_populated_count=present_count(records, "Source ID"),
        raw_source_urls_withheld=True,
        private_evidence_withheld=True,
        key_finding_withheld=True,
        business_metric_withheld=True,
        product_implication_withheld=True,
        original_documents_not_present=True,
        source_approval_status="not_verified",
        backup=backup,
        counted_with_primary=False if backup else True,
        note=("Backup sheet; kept separate; not counted with primary Company Research." if backup
              else "Primary official research extract; original documents not present; source URLs withheld; not verified."),
    )


def workflow_known_limitations(name: str) -> list[str]:
    common = [
        "Exported workflow configuration only; live execution is not verified.",
        "Published status is not present; not proof of live output or approval.",
        "Credential values, private source URLs, sheet identifiers, webhook identifiers, and pinned sample data are withheld.",
        "Output schemas are workflow configuration; not human-approved or verified against live sheets.",
    ]
    specific: dict[str, list[str]] = {
        "Urban Company – Google Play Review Analysis": [
            "Schedule trigger and exported active flag are not proof of current live execution.",
            "Local input file path in export is not verified; source CSV is not present in workspace.",
            "Prompt mentions Mixed sentiment but structured schema omits Mixed; schema mismatch.",
            "Limit node caps analysis batch; not a claim of full-corpus live analysis.",
        ],
        "Urban Company – Central AI Analyzer": [
            "Exported active=false.",
            "Prompt says YouTube but filter is Source=Reddit; mismatch.",
            "Limit and batching mean not all records are processed in one run.",
            "Relevance output is not verified human review.",
        ],
        "Urban Company – YouTube Feedback Collector": [
            "Exported active=false.",
            "API credential presence in private export is not verified live; key value withheld.",
            "Video scope and collection dates are not verified.",
            "Source field naming issue in export noted; not a verified live schema.",
        ],
        "Urban Company – Company Research Collector": [
            "Exported active=false.",
            "PDF Chunk Summary node is disabled; PDF chunk output not proven.",
            "Original official documents are not present locally.",
            "Hardcoded resume checkpoint; current resume state not verified.",
            "Filter includes document types but extraction path is not verified.",
        ],
        "Urban company discovery engine": [
            "Exported active=false.",
            "Local input file path not verified.",
            "Convert to File has no confirmed final output destination; no Google Sheets output.",
            "Not connected to website data.",
        ],
    }
    return common + specific.get(name, [])


def workflow_payload(workflow: dict[str, Any], export_file_name: str) -> dict[str, Any]:
    nodes = workflow.get("nodes", []) or []
    name = workflow.get("name", "")
    active_in_export = bool(workflow.get("active", False))
    disabled_count = sum(1 for n in nodes if bool(n.get("disabled", False)))

    # Trim internal node/export details; expose only safe inferred summaries.
    # export_file_name, per-node name/type/typeVersion, per-workflow schema,
    # credentials, URLs, webhooks, sheet IDs, pinned data are NOT emitted.
    return {
        "workflow_name": name,
        "node_count": len(nodes),
        "disabled_node_count": disabled_count,
        "active_in_export": active_in_export,
        "live_execution_verified": False,
        "published_status": "not_verified",
        "not_proof_of_live_execution": True,
        "not_human_approved": True,
        "not_connected_to_website": True,
        "purpose": infer_workflow_purpose(nodes),
        "architecture": infer_architecture(nodes),
        "known_limitations": workflow_known_limitations(name),
    }


def n8n_workflows_payload(workflow_dir: Path) -> dict[str, Any]:
    if not workflow_dir.exists():
        raise DataError(f"Workflow directory not found: {workflow_dir}")
    workflows: list[dict[str, Any]] = []
    for filename in EXPECTED_WORKFLOW_FILES:
        path = workflow_dir / filename
        if not path.exists():
            raise DataError(f"Missing workflow export: {path}")
        try:
            workflow = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise DataError(f"Invalid workflow JSON: {path}: {exc}") from exc
        workflows.append(workflow_payload(workflow, filename))

    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "workflow_count": len(workflows),
        "workflows": workflows,
        "live_execution_verified": False,
        "published_status": "not_verified",
        "not_proof_of_live_execution": True,
        "not_human_approved": True,
        "not_connected_to_website": True,
        "raw_customer_comments_withheld": True,
        "credentials_withheld": True,
        "raw_source_urls_withheld": True,
        "private_evidence_withheld": True,
    }


def source_registry_payload(workbook_tabs: list[str], workflow_count: int) -> dict[str, Any]:
    sources = [
        {"name": "Google Play primary corpus", "type": "Google Play", "origin": "generated sanitized JSON", "website_connected": True, "raw_data_private": True, "approval_status": "not_approved", "notes": "Primary 5,015-record corpus; not combined with overlays."},
        {"name": "Raw Feedback", "type": "workbook tab", "origin": "YouTube + Reddit", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "1,180 actual records; not merged with Google Play."},
        {"name": "Google Play AI Analysis", "type": "workbook tab", "origin": "AI overlay", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "658 records; 656 unique IDs; not additional Google Play reviews."},
        {"name": "AI Analyzer", "type": "workbook tab", "origin": "AI analysis", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "76 records; no verified retention/churn."},
        {"name": "Relevance Screening", "type": "workbook tab", "origin": "relevance screening", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "5 records; separate from Batch 2."},
        {"name": "Relevance Screening - Batch 2", "type": "workbook tab", "origin": "relevance screening", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "58 records; separate from Relevance Screening."},
        {"name": "Golden dataset", "type": "workbook tab", "origin": "human/AI evaluation", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "20 actual records; local agreement results; not production accuracy."},
        {"name": "AI evidence log", "type": "workbook tab", "origin": "evaluation log", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "12 rows; 11 metric/result rows; not causal."},
        {"name": "Customer Insights.", "type": "workbook tab", "origin": "customer insights", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "18 records; raw evidence withheld."},
        {"name": "Opportunity analysis", "type": "workbook tab", "origin": "opportunity analysis", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "6 records; incomplete; no verified four-theme approval."},
        {"name": "Company Research", "type": "workbook tab", "origin": "official research extract", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "109 primary records; source URLs/evidence withheld; original documents not present."},
        {"name": "Company Research Backup", "type": "workbook tab", "origin": "backup", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": "26 records; separate backup; not counted with primary."},
        {"name": "n8n workflow exports", "type": "n8n JSON", "origin": "n8n workflow exports (not published)", "website_connected": False, "raw_data_private": True, "approval_status": "not_approved", "notes": f"{workflow_count} exports; configuration only; not live execution."},
    ]
    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "workbook_tab_count": len(workbook_tabs),
        "workbook_tabs": workbook_tabs,
        "workflow_export_count": workflow_count,
        "sources": sources,
        "raw_customer_comments_withheld": True,
        "raw_source_urls_withheld": True,
        "credentials_withheld": True,
        "backup_separate": True,
        "not_verified_live_execution": True,
        "not_approved": True,
    }


def scan_public_json(path: Path) -> list[str]:
    issues: list[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return [f"Invalid JSON: {path}: {exc}"]

    def key_norm(key: str) -> str:
        return re.sub(r"[^a-z0-9]", "", key.lower())

    def walk(node: Any, location: str) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                key_path = f"{location}.{key}" if location else key
                norm_key = key_norm(key)
                if norm_key in PROHIBITED_KEY_NORMS:
                    issues.append(f"Prohibited key {key!r} at {key_path}")
                walk(value, key_path)
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                walk(item, f"{location}[{idx}]")
        elif isinstance(node, str):
            if URL_RE.search(node):
                issues.append(f"Raw URL-like string at {location}")
            if EMAIL_RE.search(node):
                issues.append(f"Email-like string at {location}")
            if SECRET_RE.search(node):
                issues.append(f"Credential-like string at {location}")
            if LONG_NUMBER_RE.search(node):
                # ISO timestamps and short model names do not trigger; 8+ digit sequences are blocked.
                issues.append(f"Long numeric string at {location}")

    walk(data, "")
    return issues


def validate_expected_structures(output_dir: Path) -> list[str]:
    issues: list[str] = []

    def load(name: str) -> dict[str, Any]:
        path = output_dir / name
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError) as exc:
            issues.append(f"Cannot read {name}: {exc}")
            return {}

    expected_counts = {
        "raw-feedback.json": ("record_count", 1180),
        "google-play-ai-analysis.json": ("record_count", 658),
        "ai-analyzer.json": ("record_count", 76),
        "relevance-screening.json": ("record_count", 5),
        "relevance-screening-batch-2.json": ("record_count", 58),
        "golden-set.json": ("record_count", 20),
        "ai-evidence-log.json": ("record_count", 12),
        "customer-insights.json": ("record_count", 18),
        "opportunity-analysis.json": ("record_count", 6),
        "company-research.json": ("record_count", 109),
        "company-research-backup.json": ("record_count", 26),
    }
    for name, (field, expected) in expected_counts.items():
        payload = load(name)
        if payload.get(field) != expected:
            issues.append(f"{name}: expected {field}={expected}, got {payload.get(field)!r}")

    raw = load("raw-feedback.json")
    if raw.get("source_breakdown", {}).get("YouTube") != 1163:
        issues.append("raw-feedback.json: YouTube breakdown != 1163")
    if raw.get("source_breakdown", {}).get("Reddit") != 17:
        issues.append("raw-feedback.json: Reddit breakdown != 17")

    gp = load("google-play-ai-analysis.json")
    if gp.get("not_additional_google_play_reviews") is not True:
        issues.append("google-play-ai-analysis.json: not_additional_google_play_reviews not true")

    golden = load("golden-set.json")
    if len(golden.get("records", [])) != 20:
        issues.append("golden-set.json: records length != 20")
    if golden.get("agreement_total") != 20:
        issues.append(f"golden-set.json: agreement_total != 20 (got {golden.get('agreement_total')!r})")

    evidence = load("ai-evidence-log.json")
    if len(evidence.get("records", [])) != 12:
        issues.append("ai-evidence-log.json: records length != 12")

    ci = load("customer-insights.json")
    if len(ci.get("records", [])) != 18:
        issues.append("customer-insights.json: records length != 18")

    opp = load("opportunity-analysis.json")
    if len(opp.get("records", [])) != 6:
        issues.append("opportunity-analysis.json: records length != 6")

    primary = load("company-research.json")
    backup = load("company-research-backup.json")
    if primary.get("backup") is not False:
        issues.append("company-research.json: backup should be false")
    if backup.get("backup") is not True:
        issues.append("company-research-backup.json: backup should be true")
    if backup.get("counted_with_primary") is not False:
        issues.append("company-research-backup.json: counted_with_primary should be false")

    workflows = load("n8n-workflows.json")
    if workflows.get("workflow_count") != 5:
        issues.append("n8n-workflows.json: workflow_count != 5")
    if len(workflows.get("workflows", [])) != 5:
        issues.append("n8n-workflows.json: workflows length != 5")
    for wf in workflows.get("workflows", []):
        if not isinstance(wf.get("node_count"), int) or wf.get("node_count") < 0:
            issues.append(f"n8n-workflows.json: invalid node_count for {wf.get('workflow_name')}")
        if wf.get("live_execution_verified") is not False:
            issues.append(f"n8n-workflows.json: live_execution_verified not false for {wf.get('workflow_name')}")
        if wf.get("published_status") != "not_verified":
            issues.append(f"n8n-workflows.json: published_status not verified for {wf.get('workflow_name')}")

    manifest = load("research-manifest.json")
    if manifest.get("workbook_tab_count") != 11:
        issues.append("research-manifest.json: workbook_tab_count != 11")
    if len(manifest.get("workbook_tabs", [])) != 11:
        issues.append("research-manifest.json: workbook_tabs length != 11")

    return issues


def validate_generated(output_dir: Path, protected_before: dict[str, str | None]) -> list[str]:
    issues: list[str] = []

    for name in GENERATED_FILES:
        path = output_dir / name
        if not path.exists():
            issues.append(f"Missing generated file: {name}")
            continue
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            issues.append(f"Invalid JSON syntax: {name}: {exc}")
        issues.extend(scan_public_json(path))

    issues.extend(validate_expected_structures(output_dir))

    for name in PROTECTED_EXISTING:
        path = output_dir / name
        before = protected_before.get(name)
        after = sha256_file(path) if path.exists() else None
        if before != after:
            issues.append(f"Protected existing file changed: {name}")

    return issues


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-only", action="store_true", help="Validate existing generated files without writing.")
    args = parser.parse_args(argv)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    protected_before = protected_snapshot()

    if not args.check_only:
        sheet_names, sheets, physical_rows = read_xlsx(WORKBOOK_PATH)

        missing = [name for name in EXPECTED_SHEETS if name not in sheets]
        if missing:
            raise DataError(f"Missing workbook tabs: {missing}")
        extra = [name for name in sheet_names if name not in EXPECTED_SHEETS]
        if extra:
            raise DataError(f"Unexpected workbook tabs: {extra}")
        if len(sheet_names) != 11:
            raise DataError(f"Expected 11 workbook tabs, found {len(sheet_names)}")

        raw_feedback = sheets["Raw Feedback"]
        google_play_ai = sheets["Google Play AI Analysis"]
        ai_analyzer = sheets["AI Analyzer"]
        relevance = sheets["Relevance Screening"]
        relevance_batch2 = sheets["Relevance Screening - Batch 2"]
        golden = sheets["Golden dataset"]
        evidence_log = sheets["AI evidence log"]
        customer_insights = sheets["Customer Insights."]
        opportunity = sheets["Opportunity analysis"]
        company_research = sheets["Company Research"]
        company_research_backup = sheets["Company Research Backup"]

        # Genuine corpus size from the PRIVATE real corpus; NOT public synthetic reviews.json.
        public_corpus_count: int | None = None
        real_reviews_path = PRIVATE_ORIGINAL_REVIEWS
        if real_reviews_path.exists():
            try:
                public_corpus_count = len(json.loads(real_reviews_path.read_text(encoding="utf-8")).get("reviews", []))
            except (json.JSONDecodeError, OSError):
                public_corpus_count = None

        raw_feedback_out = raw_feedback_payload(raw_feedback, physical_rows["Raw Feedback"])
        google_play_payload = google_play_ai_analysis_payload(google_play_ai, public_corpus_count)
        ai_analyzer_out = ai_analyzer_payload(ai_analyzer)
        relevance_screening_payload = relevance_payload("Relevance Screening", relevance, has_original_comment=False)
        relevance_batch2_payload = relevance_payload("Relevance Screening - Batch 2", relevance_batch2, has_original_comment=True)
        golden_payload = golden_set_payload(golden, physical_rows["Golden dataset"])
        evidence_payload = ai_evidence_log_payload(evidence_log)
        insights_payload = customer_insights_payload(customer_insights)
        opportunity_payload = opportunity_analysis_payload(opportunity)
        company_payload = company_research_payload("Company Research", company_research, backup=False)
        backup_payload = company_research_payload("Company Research Backup", company_research_backup, backup=True)

        workflows_payload = n8n_workflows_payload(WORKFLOW_DIR)

        generated: dict[str, dict[str, Any]] = {
            "raw-feedback.json": raw_feedback_out,
            "google-play-ai-analysis.json": google_play_payload,
            "ai-analyzer.json": ai_analyzer_out,
            "relevance-screening.json": relevance_screening_payload,
            "relevance-screening-batch-2.json": relevance_batch2_payload,
            "golden-set.json": golden_payload,
            "ai-evidence-log.json": evidence_payload,
            "customer-insights.json": insights_payload,
            "opportunity-analysis.json": opportunity_payload,
            "company-research.json": company_payload,
            "company-research-backup.json": backup_payload,
            "n8n-workflows.json": workflows_payload,
        }

        workbook_tab_summary = []
        for name in EXPECTED_SHEETS:
            physical = physical_rows.get(name, 0)
            actual = len(non_empty_records(sheets[name]))
            workbook_tab_summary.append({
                "name": name,
                "physical_data_rows": physical,
                "non_empty_records": actual,
                "safe_output_file": {
                    "Raw Feedback": "raw-feedback.json",
                    "Google Play AI Analysis": "google-play-ai-analysis.json",
                    "AI Analyzer": "ai-analyzer.json",
                    "Relevance Screening": "relevance-screening.json",
                    "Relevance Screening - Batch 2": "relevance-screening-batch-2.json",
                    "Golden dataset": "golden-set.json",
                    "AI evidence log": "ai-evidence-log.json",
                    "Customer Insights.": "customer-insights.json",
                    "Opportunity analysis": "opportunity-analysis.json",
                    "Company Research": "company-research.json",
                    "Company Research Backup": "company-research-backup.json",
                }.get(name),
            })

        # Special counts for tabs with blank physical rows.
        for tab in workbook_tab_summary:
            if tab["name"] == "Golden dataset":
                tab["non_empty_records"] = golden_payload["non_empty_records"]
            if tab["name"] == "Raw Feedback":
                tab["non_empty_records"] = raw_feedback_out["non_empty_records"]

        generated["research-manifest.json"] = {
            "schema_version": SCHEMA_VERSION,
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "workflow_export_count": workflows_payload["workflow_count"],
            "workbook_tab_count": len(EXPECTED_SHEETS),
            "workbook_tabs": EXPECTED_SHEETS,
            "workbook_tab_summary": workbook_tab_summary,
            "generated_files": GENERATED_FILES,
            "raw_customer_comments_withheld": True,
            "feedback_ids_withheld": True,
            "raw_source_urls_withheld": True,
            "credentials_withheld": True,
            "private_evidence_withheld": True,
            "backup_separate": True,
            "not_verified_live_execution": True,
            "not_approved": True,
        }

        generated["research-source-registry.json"] = source_registry_payload(EXPECTED_SHEETS, workflows_payload["workflow_count"])

        for name, payload in generated.items():
            write_json(OUTPUT_DIR / name, payload)

    issues = validate_generated(OUTPUT_DIR, protected_before)

    print(f"Output directory: {OUTPUT_DIR}")
    print(f"Protected existing files checked: {', '.join(PROTECTED_EXISTING)}")
    print(f"Generated files: {len(GENERATED_FILES)}")
    for name in GENERATED_FILES:
        path = OUTPUT_DIR / name
        if path.exists():
            print(f"  {name}: {path.stat().st_size} bytes")

    if issues:
        print("VALIDATION FAILED", file=sys.stderr)
        for issue in issues:
            print(f"- {issue}", file=sys.stderr)
        return 1

    print("VALIDATION PASSED: JSON syntax, expected counts, source coverage, privacy scan, protected-file integrity.")
    return 0


def infer_workflow_purpose(nodes: list[dict[str, Any]]) -> str:
    names = " ".join(norm(n.get("name", "")).lower() for n in nodes)
    types = " ".join(norm(n.get("type", "")).lower() for n in nodes)
    parts = ["Intended purpose inferred only from exported node names/types; not verified live behaviour."]
    if "manualtrigger" in types: parts.append("Manual trigger node present.")
    if "scheduletrigger" in types: parts.append("Schedule trigger node present; schedule not verified live.")
    if "readwritedisk" in types or "readwritefile" in types: parts.append("Local file reading node present; source file not verified.")
    if "httprequest" in types: parts.append("HTTP Request node present; no private URLs shown.")
    if "extractfromfile" in types: parts.append("Extract from File node present.")
    if "html" in types: parts.append("HTML extraction node present.")
    if "splitout" in types or "splitinbatches" in types: parts.append("Split / batch node present.")
    if "filter" in types: parts.append("Filter node present.")
    if "removeduplicates" in types or "duplicate filter" in names: parts.append("Duplicate removal/filtering node present.")
    if "limit" in types: parts.append("Limit node present; not full-corpus proof.")
    if "wait" in types: parts.append("Wait node present.")
    if "code" in types: parts.append("Code node present.")
    if "langchain" in types: parts.append("LangChain-style AI node present.")
    if "groq" in names: parts.append("Groq Chat Model node present; model/provider not re-verified.")
    if "structured output parser" in names or "outputparserstructured" in types: parts.append("Structured Output Parser node present.")
    if "edit fields" in names or ".set" in types: parts.append("Edit Fields node present.")
    if "googlesheets" in types: parts.append("Google Sheets node present; output target not verified.")
    if "converttofile" in types: parts.append("Convert to File node present; final output destination not verified.")
    if "pdf chunk summary" in names: parts.append("PDF Chunk Summary node present; disabled status shown.")
    return " ".join(parts)


def infer_architecture(nodes: list[dict[str, Any]]) -> dict[str, str]:
    names = ", ".join(norm(n.get("name", "")) for n in nodes)
    types = " ".join(norm(n.get("type", "")) for n in nodes)
    lower_types = types.lower()
    lower_names = names.lower()

    triggers = " + ".join(filter(None, [
        "manual trigger" if "manualtrigger" in lower_types else None,
        "schedule trigger" if "scheduletrigger" in lower_types else None,
    ])) or "No trigger listed"
    inputs = " + ".join(filter(None, [
        "local file read" if ("readwritedisk" in lower_types or "readwritefile" in lower_types) else None,
        "HTTP Request" if "httprequest" in lower_types else None,
        "Google Sheets node" if "googlesheets" in lower_types else None,
        "Extract from File" if "extractfromfile" in lower_types else None,
        "HTML extraction" if "html" in lower_types else None,
    ])) or "No input node type inferred"
    processing = " + ".join(filter(None, [
        "Code" if "code" in lower_types else None,
        "Filter" if "filter" in lower_types else None,
        "duplicate removal" if ("removeduplicates" in lower_types or "duplicate filter" in lower_names) else None,
        "Limit" if "limit" in lower_types else None,
        "split/batch" if ("splitout" in lower_types or "splitinbatches" in lower_types) else None,
        "Wait" if "wait" in lower_types else None,
        "LangChain-style AI" if "langchain" in lower_types else None,
        "Groq Chat Model" if "groq" in lower_names else None,
        "Structured Output Parser" if "outputparserstructured" in lower_types else None,
        "Edit Fields" if (".set" in lower_types or "edit fields" in lower_names) else None,
    ])) or "No processing node inferred"
    outputs = " + ".join(filter(None, [
        "Google Sheets node; target not verified" if "googlesheets" in lower_types else None,
        "Convert to File; destination not verified" if "converttofile" in lower_types else None,
        "Edit Fields output" if "set" in lower_types else None,
        "HTTP Request node; output not verified" if "httprequest" in lower_types else None,
    ])) or "No final output verified"
    return {"triggers": triggers, "inputs": inputs, "processing": processing, "outputs": outputs}


if __name__ == "__main__":
    try:
        sys.exit(main())
    except DataError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
