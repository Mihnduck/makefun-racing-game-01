// Keyboard input: arrows and WASD drive, P pauses, R restarts, Enter starts.
// One object holds the current keys; the main loop reads it every frame, so
// holding a key is a held throttle, not a single event. Touch is not part of
// this bounty (desktop keyboard and mouse), so there is no touch layer.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';

export function createInput(target) {
  const keys = new Set();
  const pressed = new Set();
  let attached = false;

  function keyOf(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  function onKeyDown(event) {
    const key = keyOf(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
  }

  function onKeyUp(event) {
    keys.delete(keyOf(event));
  }

  function attach() {
    if (attached) return;
    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    attached = true;
  }

  function detach() {
    if (!attached) return;
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    attached = false;
  }

  function down(...names) {
    return names.some((name) => keys.has(name));
  }

  function wasPressed(...names) {
    return names.some((name) => pressed.has(name));
  }

  /** Driving control for this frame: throttle -1..1, steer -1..1. */
  function drive() {
    const throttle = down('ArrowUp', 'w') ? 1 : down('ArrowDown', 's') ? -1 : 0;
    const steer = down('ArrowLeft', 'a') ? -1 : down('ArrowRight', 'd') ? 1 : 0;
    return { throttle, steer };
  }

  /** One-shot actions since the last frame; clears the pressed set. */
  function actions() {
    const found = {
      confirm: wasPressed('Enter'),
      pause: wasPressed('p', 'P', 'Escape'),
      restart: wasPressed('r', 'R'),
    };
    pressed.clear();
    return found;
  }

  return { attach, detach, drive, actions };
}
