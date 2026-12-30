// Turns mouse and touch input on the stage into things the bot can react to:
// taps on each part, double taps, repeated poking, petting the head, long presses, dragging and flinging.
// Works the same with a mouse, a finger or a pen, because it uses pointer events.

const TAP_MOVE = 9;          // pixels a pointer may wander and still count as a tap
const DOUBLE_TAP = 320;      // ms
const LONG_PRESS = 650;      // ms
const POKE_WINDOW = 2600;    // ms in which repeated taps add up

export function attachInteractions(bot, element, emit) {
  let down = null;           // the press in progress
  let lastTap = 0;
  let tapTimer = null;
  let pokes = [];
  let longTimer = null;

  const now = () => performance.now();

  element.addEventListener('pointermove', (e) => {
    bot.pointerLook(e.clientX, e.clientY);
    if (!down || e.pointerId !== down.id) return;

    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (!down.mode && moved > TAP_MOVE) {
      clearTimeout(longTimer);
      // Rubbing the top of the head is petting. Grabbing anywhere else picks the bot up.
      if (down.hit && down.hit.part === 'head' && down.hit.local.y > 0.07) {
        down.mode = 'pet';
        emit('petstart');
      } else if (down.hit) {
        down.mode = 'drag';
        bot.startDrag(down.x, down.y);
        emit('dragstart');
      } else {
        down.mode = 'none';
      }
    }

    if (down.mode === 'drag') {
      bot.dragTo(e.clientX, e.clientY);
    } else if (down.mode === 'pet') {
      down.petDistance += Math.hypot(e.clientX - down.lastX, e.clientY - down.lastY);
      if (down.petDistance > 70) {
        down.petDistance = 0;
        emit('pet');
      }
    }
    down.lastX = e.clientX;
    down.lastY = e.clientY;
  });

  element.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    element.setPointerCapture?.(e.pointerId);
    bot.pointerLook(e.clientX, e.clientY);
    const hit = bot.pick(e.clientX, e.clientY);
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, time: now(), hit, mode: null, petDistance: 0 };
    emit('touch', { onBot: !!hit });

    clearTimeout(longTimer);
    if (hit) {
      longTimer = setTimeout(() => {
        if (down && !down.mode) {
          down.mode = 'long';
          emit('longpress', { part: hit.part });
        }
      }, LONG_PRESS);
    }
  });

  const release = (e) => {
    if (!down || e.pointerId !== down.id) return;
    clearTimeout(longTimer);
    const press = down;
    down = null;

    if (press.mode === 'drag') {
      emit('dragend', { speed: bot.endDrag() });
      return;
    }
    if (press.mode === 'pet') {
      emit('petend');
      return;
    }
    if (press.mode || !press.hit) return;

    // A tap. Count it towards poking, and hold it briefly in case a second tap makes it a double tap.
    const t = now();
    pokes = pokes.filter((p) => t - p < POKE_WINDOW);
    pokes.push(t);
    if (pokes.length >= 5) {
      pokes = [];
      clearTimeout(tapTimer);
      lastTap = 0;
      emit('poked');
      return;
    }

    if (t - lastTap < DOUBLE_TAP) {
      clearTimeout(tapTimer);
      lastTap = 0;
      emit('doubletap', { part: press.hit.part });
      return;
    }
    lastTap = t;
    clearTimeout(tapTimer);
    const part = press.hit.part;
    const side = press.hit.local.x;
    tapTimer = setTimeout(() => emit('tap', { part, side, count: pokes.length }), DOUBLE_TAP - 60);
  };

  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);
}
