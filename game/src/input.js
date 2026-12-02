// Keyboard and mouse input, read every frame. Arrow keys or WASD drive, Space is the
// handbrake, P pauses, R restarts, Enter/Space confirms on menus. Clicks land on the
// canvas and are reported as a point, so menus can offer buttons too.
import { STEP } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  /** The last click point in canvas CSS pixels, or null. */
  let click = null;
  let clickTaken = false;

  function isDriveKey(code) {
    return (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'Space'
    );
  }

  window.addEventListener('keydown', (event) => {
    if (isDriveKey(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    clickTaken = false;
  });

  /** This frame's drive inputs: throttle -1..1, steer -1..1, handbrake. */
  function drive() {
    const up = keys.has('ArrowUp') || keys.has('KeyW');
    const down = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift: keys.has('Space'),
    };
  }

  /** One-shot actions since the last call (confirm, pause, restart). */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** The latest click, once; later calls return null until the next click. */
  function takeClick() {
    if (click === null || clickTaken) return null;
    clickTaken = true;
    return click;
  }

  return { drive, takeActions, takeClick };
}
