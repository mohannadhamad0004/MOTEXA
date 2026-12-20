"""Train an experimental image-to-registration matcher for marked academic cards."""

import argparse
from collections import Counter
from copy import deepcopy
from datetime import date
from difflib import SequenceMatcher
import json
from pathlib import Path
import re

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

from verify import AS_OF, Classifier, classify, normalize, recognize, verify


FIELDS = (("id",), ("name", "name_ar"), ("specialty", "specialty_ar"))
LABELS = ("match", "mismatch", "review")
ALTERNATE_SPECIALTIES = (
    ("Petrol Engines", "محركات البنزين"),
    ("Diesel Engines", "محركات الديزل"),
    ("Brakes", "المكابح"),
    ("Tires", "الإطارات"),
)


def scenarios(card):
    document = card["document"]
    expected = {key: document[key] for group in FIELDS for key in group}
    if not expected["id"].startswith("AX-"):
        yield "mismatch", "document_id", card["registration"]
        return

    yield "match", "exact", expected
    yield "match", "normalized", {**expected, "id": expected["id"].replace("-", " "),
                                   "name": expected["name"].upper(), "name_ar": " " + expected["name_ar"] + " "}
    last = expected["id"][-1]
    yield "mismatch", "one_id_digit", {**expected, "id": expected["id"][:-1] + str((int(last) + 1) % 10)}

    name_error = deepcopy(expected)
    for key in ("name", "name_ar"):
        name_error[key] = expected[key] + ("n" if key == "name" else "ن")
    yield "mismatch", "one_name_letter", name_error
    en, ar = next(pair for pair in ALTERNATE_SPECIALTIES if pair[0] != expected["specialty"])
    yield "mismatch", "wrong_specialty", {**expected, "specialty": en, "specialty_ar": ar}


def features(ocr, expected):
    vector = []
    for group in FIELDS:
        candidates = []
        for key in group:
            if key not in expected:
                continue
            actual = normalize(ocr[key]["text"]).replace(" ", "")
            values = [expected[key]] if isinstance(expected[key], str) else expected[key]
            targets = [normalize(value).replace(" ", "") for value in values]
            confidence = min(100, max(0, float(ocr[key]["confidence"]))) / 100
            similarity = max((SequenceMatcher(None, actual, target, autojunk=False).ratio()
                              for target in targets if actual and target), default=0)
            candidates.append((similarity, confidence))
        reliable = [similarity for similarity, confidence in candidates if confidence >= .55]
        vector.extend((
            float(any(similarity == 1 for similarity in reliable)),
            max(reliable, default=0),
            min(reliable, default=0),
            max((confidence for _, confidence in candidates), default=0),
        ))
    return vector


def registration_variants(row):
    for label, scenario, expected in scenarios(row):
        yield label, scenario, "bilingual", expected
        for language, omitted in (("en", "name_ar"), ("ar", "name")):
            yield label, scenario, language, {key: value for key, value in expected.items() if key != omitted}


def image_variants(row, dataset, output):
    original = dataset / row["file"]
    yield "original", original
    with Image.open(original) as image:
        rgb = image.convert("RGB")
        variants = {
            "lower_contrast": ImageEnhance.Contrast(rgb).enhance(.78),
            "soft_focus": rgb.filter(ImageFilter.GaussianBlur(.6)),
        }
        for name, variant in variants.items():
            target = output / f"{row['sample']}-{name}.png"
            variant.save(target)
            yield name, target


def marked_specimen(ocr):
    marker = ocr["synthetic_marker"]
    return bool("synthetic training specimen" in normalize(marker["text"]) and marker["confidence"] >= 65)


def examples(rows, args, output, classifier):
    images = [(row, variant, file) for row in rows for variant, file in image_variants(row, args.dataset, output)]
    paths = [file for _, _, file in images]
    legible = classify(classifier, args.quality_head, paths)
    results = []
    for (row, variant, _), readable, ocr in zip(images, legible, recognize(paths, args.deps, True), strict=True):
        marked = marked_specimen(ocr)
        for label, scenario, language, registration in registration_variants(row):
            _, evidence, policy = verify(ocr, registration, readable and marked, AS_OF)
            results.append({
                "card": row["sample"], "variant": variant, "scenario": scenario, "registration_language": language,
                "expected": "review" if row["case"] == "unclear" else label,
                "eligible_for_prediction": bool(readable and marked),
                "baseline": "review" if not readable or not marked else
                    "mismatch" if "mismatch" in (evidence[key] for key in ("id", "name", "specialty")) else
                    "match" if all(evidence[key] == "match" for key in ("id", "name", "specialty")) else "review",
                "current_decision_with_expiry": policy, "case": row["case"],
                "features": features(ocr, registration),
            })
    return results


def sigmoid(value):
    return 1 / (1 + np.exp(-np.clip(value, -30, 30)))


def train(rows):
    known = [row for row in rows if row["eligible_for_prediction"] and row["expected"] != "review"]
    matrix = np.asarray([row["features"] for row in known], dtype=float)
    labels = np.asarray([row["expected"] == "match" for row in known], dtype=float)
    assert len(set(labels)) == 2
    class_weights = np.where(labels == 1, .5 / labels.mean(), .5 / (1 - labels.mean()))
    weights = np.zeros(matrix.shape[1])
    bias = 0.
    for _ in range(3000):
        error = (sigmoid(matrix @ weights + bias) - labels) * class_weights
        weights -= .25 * ((matrix.T @ error) / len(known) + .001 * weights)
        bias -= .25 * error.mean()
    return weights, bias, len(known)


def classify_pair(row, weights, bias, lower=.10, upper=.90):
    if not row["eligible_for_prediction"]:
        return "review"
    score = sigmoid(np.asarray(row["features"]) @ weights + bias)
    if score >= upper:
        return "match"
    if score <= lower:
        return "mismatch"
    return "review"


def metrics(rows, key):
    confusion = {actual: dict.fromkeys(LABELS, 0) for actual in LABELS}
    for row in rows:
        confusion[row["expected"]][row[key]] += 1
    return {
        "pairs": len(rows),
        "correct": sum(confusion[label][label] for label in LABELS),
        "false_matches": confusion["mismatch"]["match"] + confusion["review"]["match"],
        "false_mismatches": confusion["match"]["mismatch"] + confusion["review"]["mismatch"],
        "review": sum(group["review"] for group in confusion.values()),
        "confusion": confusion,
    }


def evaluate(args):
    manifest = json.loads((args.dataset / "manifest.json").read_text(encoding="utf-8"))
    train_cards = [row for row in manifest if row["split"] == "train"]
    test_cards = [row for row in manifest if row["split"] == "test"]
    for key in ("id", "name", "name_ar"):
        assert {row["registration"][key] for row in train_cards}.isdisjoint(
            row["registration"][key] for row in test_cards
        )
    images = args.output / "synthetic-variants"
    images.mkdir(parents=True, exist_ok=True)
    vision = Classifier(args.deps / "squeezenet.onnx")
    training = examples(train_cards, args, images, vision)
    weights, bias, training_count = train(training)
    test = examples(test_cards, args, images, vision)
    for row in test:
        row["candidate"] = classify_pair(row, weights, bias)
        row.pop("features")
    np.savez_compressed(args.output / "license-matcher.npz", weights=weights, bias=bias,
                        match_threshold=.90, mismatch_threshold=.10)
    report = {
        "training_cards": len(train_cards), "test_cards": len(test_cards),
        "training_pairs": len(training), "pairs_used_for_fitting": training_count,
        "scenarios": dict(Counter(row["scenario"] for row in test)),
        "baseline": metrics(test, "baseline"), "candidate": metrics(test, "candidate"),
        "original_photos": {key: metrics([row for row in test if row["variant"] == "original"], key)
                            for key in ("baseline", "candidate")},
        "by_registration_language": {language: {key: metrics(
            [row for row in test if row["registration_language"] == language], key)
            for key in ("baseline", "candidate")} for language in ("ar", "en", "bilingual")},
        "rows": test,
    }
    (args.output / "license-matcher-results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "rows"}, indent=2))


def check(args):
    registration = json.loads(args.registration.read_text(encoding="utf-8-sig"))
    if not re.fullmatch(r"AX-\d{4}", registration.get("id", "")):
        raise ValueError("The registration must use a fictional AX-number.")
    if not (registration.get("name") or registration.get("name_ar")):
        raise ValueError("Include the registered name in Arabic or English.")
    if not (registration.get("specialty") or registration.get("specialty_ar")):
        raise ValueError("Include the registered specialty in Arabic or English.")
    vision = Classifier(args.deps / "squeezenet.onnx")
    readable, = classify(vision, args.quality_head, [args.image])
    ocr, = recognize([args.image], args.deps, True)
    marked = marked_specimen(ocr)
    if not marked:
        print(json.dumps({"model_result": "review", "reason": "academic_marker_unconfirmed"}))
        return
    _, evidence, rule_result = verify(ocr, registration, readable, args.as_of)
    row = {"eligible_for_prediction": bool(readable), "features": features(ocr, registration)}
    with np.load(args.model, allow_pickle=False) as model:
        result = classify_pair(row, model["weights"], model["bias"],
                               float(model["mismatch_threshold"]), float(model["match_threshold"]))
    print(json.dumps({"model_result": result, "rule_result_with_expiry": rule_result,
                      "rule_evidence": evidence, "readable": bool(readable)}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(required=True)
    training = modes.add_parser("train")
    training.add_argument("--dataset", type=Path, required=True)
    training.add_argument("--output", type=Path, required=True)
    training.set_defaults(run=evaluate)
    inference = modes.add_parser("check")
    inference.add_argument("--image", type=Path, required=True)
    inference.add_argument("--registration", type=Path, required=True)
    inference.add_argument("--model", type=Path, required=True)
    inference.add_argument("--as-of", type=date.fromisoformat, default=AS_OF)
    inference.set_defaults(run=check)
    for mode in (training, inference):
        mode.add_argument("--deps", type=Path, required=True)
        mode.add_argument("--quality-head", type=Path, required=True)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
