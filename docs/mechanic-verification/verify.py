"""Train and evaluate the offline MOTEXA academic verification simulation."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
from collections import Counter
from datetime import date, datetime
from pathlib import Path

import cv2
import numpy as np

from template import REGIONS, SIZE

HERE = Path(__file__).resolve().parent
AS_OF = date(2026, 12, 8)
WEIGHTS = {"id": 50, "name": 30, "specialty": 20}
MODEL_SHA = "1eeff551a67ae8d565ca33b572fc4b66e3ef357b0eb2863bb9ff47a918cc4088"
DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
CLASSES = ("approve", "reject", "manual_review")


class TemplateImageError(ValueError):
    pass


class Classifier:
    def __init__(self, model_path):
        if hashlib.sha256(model_path.read_bytes()).hexdigest() != MODEL_SHA:
            raise ValueError("Unexpected SqueezeNet model checksum")
        self.net = cv2.dnn.readNetFromONNX(str(model_path))

    def features(self, paths):
        vectors = []
        for path in paths:
            data = np.fromfile(path, dtype=np.uint8)
            try:
                image = cv2.imdecode(data, cv2.IMREAD_COLOR) if len(data) else None
            except cv2.error as error:
                raise TemplateImageError("Image could not be decoded safely") from error
            if image is None or image.shape[:2] != SIZE[::-1]:
                raise TemplateImageError("Image must use the academic card template dimensions")
            # Focus on the field body. Exclude the header and simulation label.
            rgb = cv2.resize(image[165:533, 143:890], (224, 224))[:, :, ::-1]
            rgb = (rgb.astype("float32") / 255 - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
            self.net.setInput(rgb.transpose(2, 0, 1)[None].astype("float32"))
            vector = self.net.forward("onnx_node!squeezenet0_concat7").mean(axis=(2, 3))[0]
            vectors.append(vector / max(np.linalg.norm(vector), 1e-8))
        return np.asarray(vectors)


def fit_head(features, labels):
    # Ridge training on frozen pretrained embeddings with an unpenalized intercept.
    center = features.mean(axis=0)
    x = features - center
    y = np.asarray(labels, dtype=float)
    bias = y.mean()
    weights = x.T @ np.linalg.solve(x @ x.T + 0.001 * np.eye(len(y)), y - bias)
    return center, weights, bias


def normalize(value):
    text = unicodedata.normalize("NFKC", value).casefold().translate(DIGITS)
    text = re.sub("[إأآٱ]", "ا", text).replace("ى", "ي").replace("ـ", "")
    return " ".join("".join(
        char if char.isalnum() else " " for char in text
        if unicodedata.category(char) not in ("Mn", "Cf")
    ).split())


def compare(field, observed, expected):
    text = observed["text"]
    if observed["confidence"] < 55 or not normalize(text):
        return "unclear"
    if field == "id" and not re.fullmatch(r"[AB]X[ -]?[0-9]{4}", text.upper().translate(DIGITS)):
        return "unclear"
    if field == "id":
        return ("match" if normalize(text).replace(" ", "") == normalize(expected).replace(" ", "")
                else "mismatch" if observed["confidence"] >= 85 else "unclear")
    values = [expected] if isinstance(expected, str) else expected
    if any(normalize(text) == normalize(value) for value in values):
        return "match"
    return "mismatch" if observed["confidence"] >= 85 else "unclear"


def read_expiry(reading):
    raw_date = reading["text"].translate(DIGITS)
    if reading["confidence"] >= 70 and re.fullmatch(r"\d{2}/\d{2}/\d{4}", raw_date):
        try:
            return datetime.strptime(raw_date, "%d/%m/%Y").date()
        except ValueError:
            pass
    return None


def verify(readings, registration, readable, as_of):
    evidence = {field: compare(field, readings[field], registration[field]) if field in registration
                else "unclear" for field in WEIGHTS}
    for field in ("name", "specialty"):
        arabic = field + "_ar"
        if arabic in registration:
            alternate = compare(field, readings[arabic], registration[arabic])
            if {evidence[field], alternate} == {"match", "mismatch"}:
                evidence[field] = "unclear"
            elif evidence[field] == "unclear":
                evidence[field] = alternate
    score = sum(weight for field, weight in WEIGHTS.items() if evidence[field] == "match")
    expiry = read_expiry(readings["expiry"])
    evidence["expiry"] = "unclear" if expiry is None else "expired" if expiry < as_of else "valid"
    if not readable:
        document_result = "manual_review"
    elif "mismatch" in evidence.values() or evidence["expiry"] == "expired":
        document_result = "reject"
    elif score == 100 and evidence["expiry"] == "valid":
        document_result = "approve"
    else:
        document_result = "manual_review"
    return score, evidence, document_result


def simulated_decision(document_result, application):
    """Use in-memory academic fixtures and require the current professional test."""
    if application["status"] != "PENDING":
        return "manual_review"
    if document_result != "approve":
        return document_result
    test = application.get("test") or {}
    if (application["profile_complete"] and application["documents_complete"]
            and application["required_documents_reviewed"] and application["interview_recorded"]
            and application["interview_result"] == "PASSED"
            and test.get("submission_version") == application["submission_version"]
            and test.get("submitted") and test.get("reviewed") and test.get("result") == "PASSED"):
        return "approve"
    return "manual_review"


BASE_APPLICATION = {
    "status": "PENDING", "submission_version": 2, "profile_complete": True,
    "documents_complete": True, "required_documents_reviewed": True,
    "interview_recorded": True, "interview_result": "PASSED",
    "test": {"submission_version": 2, "submitted": True, "reviewed": True, "result": "PASSED"},
}


def run_gate_checks():
    cases = {
        "passed current exam": ({}, "approve"),
        "failed exam": ({"test": {**BASE_APPLICATION["test"], "result": "NOT_READY"}}, "manual_review"),
        "unsubmitted exam": ({"test": {**BASE_APPLICATION["test"], "submitted": False}}, "manual_review"),
        "unreviewed exam": ({"test": {**BASE_APPLICATION["test"], "reviewed": False}}, "manual_review"),
        "missing exam": ({"test": None}, "manual_review"),
        "stale exam": ({"submission_version": 3}, "manual_review"),
        "missing mandatory document": ({"documents_complete": False}, "manual_review"),
        "missing manual document review": ({"required_documents_reviewed": False}, "manual_review"),
        "incomplete profile": ({"profile_complete": False}, "manual_review"),
        "unrecorded interview": ({"interview_recorded": False}, "manual_review"),
        "failed interview": ({"interview_result": "NOT_READY"}, "manual_review"),
        "closed application": ({"status": "VERIFIED"}, "manual_review"),
    }
    for name, (overrides, expected) in cases.items():
        assert simulated_decision("approve", BASE_APPLICATION | overrides) == expected, name
    assert simulated_decision("reject", BASE_APPLICATION) == "reject"
    assert simulated_decision("reject", BASE_APPLICATION | {"status": "VERIFIED"}) == "manual_review"
    assert simulated_decision("manual_review", BASE_APPLICATION) == "manual_review"
    return len(cases) + 3


def recognize(paths, deps):
    requests = [json.dumps({"file": str(path.resolve()), "regions": REGIONS}) for path in paths]
    worker = subprocess.run(["node", str(HERE / "ocr.cjs"), str(deps.resolve())],
                            input="\n".join(requests) + "\n", capture_output=True,
                            encoding="utf-8", timeout=120)
    if worker.returncode:
        raise RuntimeError(worker.stderr.strip())
    return [json.loads(line) for line in worker.stdout.splitlines()]


def classify(net, head, paths):
    with np.load(head, allow_pickle=False) as saved:
        features = net.features(paths)
        return (features - saved["center"]) @ saved["weights"] + saved["bias"] >= 0.5


def evaluate(args):
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((args.dataset / "manifest.json").read_text(encoding="utf-8"))
    train = [item for item in manifest if item["split"] == "train"]
    test = [item for item in manifest if item["split"] == "test"]
    assert len(train) == 12 and len(test) == 8
    for field in ("id", "name"):
        assert {r["registration"][field] for r in train}.isdisjoint(
            r["registration"][field] for r in test
        )
    net = Classifier(args.deps / "squeezenet.onnx")
    head = args.head
    if head is None:
        center, weights, bias = fit_head(
            net.features([args.dataset / row["file"] for row in train]),
            [row["case"] != "unclear" for row in train],
        )
        head = output / "classifier.npz"
        np.savez_compressed(head, center=center, weights=weights, bias=bias)
    paths = [args.dataset / row["file"] for row in test]
    predictions = classify(net, head, paths)
    readings = recognize(paths, args.deps)
    metrics = Counter(classifierCorrect=0, ocrCorrect=0, ocrTotal=0, decisionCorrect=0)
    by_language = {}
    results = []
    confusion = {expected: dict.fromkeys(CLASSES, 0) for expected in CLASSES}
    for row, readable, ocr in zip(test, predictions, readings, strict=True):
        score, evidence, document_result = verify(ocr, row["registration"], readable, AS_OF)
        decision = simulated_decision(document_result, BASE_APPLICATION)
        expected = {"matching": "approve", "mismatching": "reject",
                    "expired": "reject", "unclear": "manual_review"}[row["case"]]
        metrics["classifierCorrect"] += bool(readable) == (row["case"] != "unclear")
        if row["case"] != "unclear":
            for field, reading in ocr.items():
                correct = normalize(reading["text"]) == normalize(row["document"][field])
                metrics["ocrCorrect"] += correct
                metrics["ocrTotal"] += 1
                lang = "ara" if field.endswith("_ar") else "eng"
                counts = by_language.setdefault(lang, {"correct": 0, "total": 0})
                counts["correct"] += correct
                counts["total"] += 1
        confusion[expected][decision] += 1
        metrics["decisionCorrect"] += decision == expected
        results.append({"sample": row["sample"], "case": row["case"], "expected": expected,
                        "decision": decision, "readable": bool(readable), "score": score,
                        "evidence": evidence})

    report = {"asOf": AS_OF.isoformat(), "trainCount": len(train), "testCount": len(test),
              **metrics, "ocrByLanguage": by_language, "confusion": confusion,
              "gateChecksPassed": run_gate_checks(), "results": results}
    (output / "results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    if args.dashboard_report:
        args.dashboard_report.write_bytes((output / "results.json").read_bytes())
    print(f"Classifier: {report['classifierCorrect']}/{len(test)}")
    print(f"OCR fields on readable test documents: {report['ocrCorrect']}/{report['ocrTotal']}")
    print(f"Decisions: {report['decisionCorrect']}/{len(test)}")
    print(f"Simulation gate checks: {report['gateChecksPassed']} passed")


def check(args):
    registration = (json.loads(sys.stdin.buffer.read()) if args.registration == Path("-")
                    else json.loads(args.registration.read_text(encoding="utf-8-sig")))
    if not re.fullmatch(r"AX-\d{4}", registration["id"]):
        raise ValueError("A fictional AX-prefixed registration ID is required")
    net = Classifier(args.deps / "squeezenet.onnx")
    try:
        readable, = classify(net, args.head, [args.image])
    except TemplateImageError:
        print(json.dumps({"readable": False, "score": None, "evidence": None,
                          "documentResult": "manual_review", "validThrough": None}))
        return
    readings, = recognize([args.image], args.deps)
    score, evidence, result = verify(readings, registration, readable, args.as_of)
    expiry = read_expiry(readings["expiry"])
    print(json.dumps({"readable": bool(readable), "score": score, "evidence": evidence,
                      "documentResult": result, "validThrough": expiry.isoformat() if expiry else None}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    training = commands.add_parser("evaluate")
    training.add_argument("--dataset", type=Path, required=True)
    training.add_argument("--deps", type=Path, required=True)
    training.add_argument("--output", type=Path, required=True)
    training.add_argument("--dashboard-report", type=Path)
    training.add_argument("--head", type=Path, help="Evaluate an existing classifier without training")
    training.set_defaults(run=evaluate)
    single = commands.add_parser("check")
    single.add_argument("--image", type=Path, required=True)
    single.add_argument("--registration", type=Path, required=True)
    single.add_argument("--deps", type=Path, required=True)
    single.add_argument("--head", type=Path, required=True)
    single.add_argument("--as-of", type=date.fromisoformat, default=AS_OF)
    single.set_defaults(run=check)
    args = parser.parse_args()
    args.run(args)
