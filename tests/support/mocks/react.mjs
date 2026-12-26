// A very small stand-in for React's hooks, so a provider's logic can run under plain Node.
// Each call to render() runs the component once with its hook state kept between renders,
// then runs any effects whose dependencies changed.
let slots = [];
let cursor = 0;
let pending = [];

const changed = (prev, deps) =>
  !prev || !deps || deps.length !== prev.length || deps.some((d, i) => !Object.is(d, prev[i]));

export function useState(initial) {
  const i = cursor++;
  if (!(i in slots)) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
  const slot = slots[i];
  slot.set ??= (v) => {
    slot.value = typeof v === 'function' ? v(slot.value) : v;
  };
  return [slot.value, slot.set];
}

export function useRef(initial) {
  const i = cursor++;
  if (!(i in slots)) slots[i] = { current: initial };
  return slots[i];
}

export function useMemo(factory, deps) {
  const i = cursor++;
  const prev = slots[i];
  if (prev && !changed(prev.deps, deps)) return prev.value;
  slots[i] = { value: factory(), deps };
  return slots[i].value;
}

export const useCallback = (fn, deps) => useMemo(() => fn, deps);

export function useEffect(effect, deps) {
  const i = cursor++;
  const prev = slots[i];
  if (prev && !changed(prev.deps, deps)) return;
  slots[i] = { deps, cleanup: prev?.cleanup };
  pending.push(() => {
    slots[i].cleanup?.();
    const cleanup = effect();
    slots[i].cleanup = typeof cleanup === 'function' ? cleanup : undefined;
  });
}

export const useContext = (ctx) => ctx.current;
export const createContext = (value) => ({ current: value, Provider: 'Provider' });

/** Test helper: render a component function, keeping hook state across calls. */
export function render(component, props) {
  cursor = 0;
  pending = [];
  const out = component(props);
  for (const run of pending) run();
  return out;
}

/** Test helper: forget all hook state (a fresh mount). */
export function reset() {
  slots = [];
}

export default { useState, useRef, useMemo, useCallback, useEffect, useContext, createContext };
