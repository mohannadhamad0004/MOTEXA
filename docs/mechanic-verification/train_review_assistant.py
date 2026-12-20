"""Train and evaluate document review suggestions on independent marked MOTEXA cards."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess

import numpy as np

from train_license_matcher import classify_pair, features, train
from template import REGIONS
from verify import AS_OF, Classifier, HERE, classify, read_expiry, verify


def marker_readings(paths, deps):
    fields = ("id", "name", "name_ar", "specialty", "specialty_ar", "issue", "expiry", "qualification")
    regions = {key: REGIONS[key] for key in fields} | {"synthetic_marker": (40, 23, 585, 60)}
    # Offline batches keep OCR workers warm. The request-time timeout is separate.
    for start in range(0, len(paths), 18):
        batch = paths[start:start + 18]
        request = "".join(json.dumps({"file": str(path.resolve()), "regions": regions}) + "\n" for path in batch)
        result = subprocess.run(["node", str(HERE / "ocr.cjs"), str(deps.resolve())], input=request,
                                encoding="utf-8", capture_output=True, timeout=180, check=True)
        yield from (json.loads(line) for line in result.stdout.splitlines())


def marked(readings):
    marker = readings.get("synthetic_marker")
    return bool(marker and marker["confidence"] >= 70 and
                "SYNTHETICTRAININGSPECIMEN" in re.sub(r"[^A-Z]", "", marker["text"].upper()))


def advisory(readings, registration, readable, model, as_of):
    """Return a suggestion using only marked academic documents and OCR metadata."""
    if not marked(readings):
        return None
    if not readable:
        return "RETAKE_IMAGE"
    expiry = read_expiry(readings["expiry"])
    if expiry is not None and expiry < as_of:
        return "CHECK_EXPIRY"
    _, evidence, rule = verify(readings, registration, readable, as_of)
    if "mismatch" in [evidence[field] for field in ("id", "name", "specialty")]:
        return "CHECK_REGISTRATION"
    row = {"eligible_for_prediction": True, "features": features(readings, registration)}
    hint = classify_pair(row, model["weights"], float(model["bias"]),
                         float(model["mismatch_threshold"]), float(model["match_threshold"]))
    if hint == "mismatch":
        return "CHECK_REGISTRATION"
    if hint == "match" and rule == "approve":
        return "CONSISTENT_FIELDS"
    return "REVIEW_FIELDS"


def training_examples(row, ocr, readable):
    registration = row["registration"]
    if row["case"] == "unclear" or not readable or not marked(ocr):
        return
    document = {k: row["document"][k] for k in registration}
    match = row["case"] in ("matching", "expired")
    last_digit = str((int(document["id"][-1]) + 5) % 10)
    alternatives = [
        (registration, match), (document, True),
        ({**document,"id":document["id"][:-1] + last_digit}, False),
        ({**document,"name":document["name"] + "r","name_ar":document["name_ar"] + "ر"}, False),
        ({**document,"specialty":"Unrelated trade","specialty_ar":"عمل آخر"}, False),
    ]
    for expected, same in alternatives:
        for name_key in ("name", "name_ar", None):
            registration_variant = {key:value for key,value in expected.items() if key != name_key}
            yield {"eligible_for_prediction": True, "expected": "match" if same else "mismatch",
                   "features": features(ocr, registration_variant)}


def run(args):
    rows=json.loads((args.dataset / "manifest.json").read_text(encoding="utf-8"))
    for key in ("id", "name", "name_ar"):
        train_values={row["registration"][key] for row in rows if row["split"]=="train"}
        test_values={row["registration"][key] for row in rows if row["split"]=="test"}
        if not train_values.isdisjoint(test_values):
            raise ValueError(f"Training/test crossover in {key}")
    paths=[args.dataset / row["file"] for row in rows]
    legible=classify(Classifier(args.deps / "squeezenet.onnx"), args.quality_head, paths)
    cases=list(zip(rows,marker_readings(paths,args.deps),legible,strict=True))
    train_rows=[example for row,ocr,readable in cases if row["split"]=="train"
                for example in training_examples(row,ocr,readable)]
    weights,bias,fitted=train(train_rows)
    model=dict(weights=weights,bias=bias,match_threshold=.90,mismatch_threshold=.10)
    mapping={"matching":"CONSISTENT_FIELDS","wrong_id":"CHECK_REGISTRATION","wrong_name":"CHECK_REGISTRATION",
             "wrong_specialty":"CHECK_REGISTRATION","expired":"CHECK_EXPIRY","unclear":"RETAKE_IMAGE"}
    test=[]
    for row,ocr,readable in cases:
        if row["split"]!="test":
            continue
        registration=row["registration"]
        suggestion=advisory(ocr,registration,readable,model,AS_OF)
        _,_,rule=verify(ocr,registration,readable,AS_OF)
        test.append(dict(sample=row["sample"],case=row["case"],expected=mapping[row["case"]],suggestion=suggestion,rule=rule))
    args.output.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(args.output / "review-assistant.npz",**model)
    metrics=dict(train_cards=sum(row["split"]=="train" for row in rows),test_cards=len(test),training_pairs=fitted,
                 exact_suggestions=sum(item["suggestion"]==item["expected"] for item in test),
                 false_consistent=sum(item["suggestion"]=="CONSISTENT_FIELDS" and item["case"]!="matching" for item in test),
                 suggestions=dict(Counter(item["suggestion"] for item in test)), cases=test)
    (args.output / "review-assistant-results.json").write_text(json.dumps(metrics,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({key:value for key,value in metrics.items() if key!="cases"}))


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ("dataset","deps","quality-head","output"):
        parser.add_argument("--"+name,type=Path,required=True)
    run(parser.parse_args())
