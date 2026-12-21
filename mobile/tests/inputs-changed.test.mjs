import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useInputsChanged } from "../src/core/hooks/useInputsChanged.ts";

// React retries render-phase updates synchronously. No effects run in this renderer.
function Draft({ inputs }) {
  const [step, setStep] = useState(0);
  const [value, setValue] = useState("saved");
  const [resets, setResets] = useState(0);
  if (useInputsChanged(...inputs[step])) {
    setResets(n => n + 1);
    setValue("saved");
  }
  if (step === 0) setValue("edited");
  if (step + 1 < inputs.length) setStep(step + 1);
  return value + "/" + resets;
}

const draft = (...inputs) => renderToStaticMarkup(createElement(Draft, { inputs }));

test("a draft survives unrelated renders and unchanged inputs", () => {
  const car = { id: 1 };
  assert.equal(draft([car, null], [car, null], [car, null]), "edited/0");
});

test("changing either input resets the draft exactly once per change", () => {
  assert.equal(draft(["car1", 1], ["car1", 2], ["car1", 2], ["car2", 2]), "saved/2");
});

test("returning to an earlier selection clears the previous selection's state", () => {
  assert.equal(draft([true], [false], [true], [true]), "saved/2");
});
