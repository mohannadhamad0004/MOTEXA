import { useState } from "react";

/**
 * For drafts tied to external inputs. React retries the render before children
 * see stale state. Pass stable values as for an effect. False on first render.
 */
export function useInputsChanged(...inputs: readonly unknown[]): boolean {
  const [previous, setPrevious] = useState(inputs);
  const changed = previous.length !== inputs.length || inputs.some((value, i) => !Object.is(value, previous[i]));
  if (changed) setPrevious(inputs);
  return changed;
}
