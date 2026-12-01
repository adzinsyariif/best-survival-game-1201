// Keyboard and mouse, gathered into one plain input object the game steps with.
// The screenshot autopilot builds the same shape by hand, so staged frames play
// by exactly the rules a person does.

export function makeInput() {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    swing: false, // held this frame
    swingPressed: false, // went down this frame
    interact: false, // E: cook, sleep
    eat: false, // Q
    buildMenu: false, // B toggles
    buildPick: null, // '1'..'4' while placing
    cancel: false, // Esc / right click
    restart: false, // R on the game-over screen
    start: false, // Enter / click on the title screen
  };
}

/** Attach listeners to the canvas and window; returns a detach function. */
export function attachInput(canvas, input, toWorld) {
  const keys = new Set();
  let mouseDown = false;

  function refreshMove() {
    input.moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  }

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    refreshMove();
    if (key === ' ') input.swingPressed = true;
    if (key === 'e') input.interact = true;
    if (key === 'q') input.eat = true;
    if (key === 'b') input.buildMenu = true;
    if (key === 'escape') input.cancel = true;
    if (key === 'r') input.restart = true;
    if (key === 'enter') input.start = true;
    if (['1', '2', '3', '4'].includes(key)) input.buildPick = key;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
    refreshMove();
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    const world = toWorld((event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height));
    input.aimX = world.x;
    input.aimY = world.y;
  }

  function onMouseDown(event) {
    if (event.button === 0) {
      mouseDown = true;
      input.swingPressed = true;
      input.start = true;
      onMouseMove(event);
    }
    if (event.button === 2) input.cancel = true;
  }

  function onMouseUp(event) {
    if (event.button === 0) mouseDown = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    /** Call once per frame after the game has read the input: clears one-shot flags. */
    endFrame() {
      input.swing = mouseDown || keys.has(' ');
      input.swingPressed = false;
      input.interact = false;
      input.eat = false;
      input.buildMenu = false;
      input.buildPick = null;
      input.cancel = false;
      input.restart = false;
      input.start = false;
    },
    detach() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
