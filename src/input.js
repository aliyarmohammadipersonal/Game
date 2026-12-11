/** Unified input: keyboard + touch joystick + camera drag. */
export class Input {
  constructor({ joystickEl, stickEl, canvas, buttons }) {
    this.move = { x: 0, y: 0 };
    this.lookDelta = { x: 0, y: 0 };
    this.jumpQueued = false;
    this.keys = new Set();
    this.joyActive = false;
    this.joyCenter = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.stickEl = stickEl;
    this.joystickEl = joystickEl;
    this.buttons = buttons || {};
    this.canvas = canvas;
    this.dragging = false;
    this.dragPointerId = null;
    this.lastDrag = { x: 0, y: 0 };
    this.touchMode = false;

    this._bindKeyboard();
    this._bindJoystick();
    this._bindCameraDrag();
    this._bindButtons();
    this._bindWheel();
  }

  _bindKeyboard() {
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      this.keys.add(k === ' ' ? 'space' : k);
      if (k === ' ') this.jumpQueued = true;
      if (k === 'shift') this.sprint = true;
    });
    addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k === ' ' ? 'space' : k);
      if (k === 'shift') this.sprint = false;
    });
  }

  _bindJoystick() {
    const joy = this.joystickEl;
    if (!joy) return;
    const setFromEvent = (e) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.42;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      this.stickEl.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / maxR;
      const ny = dy / maxR;
      this.move.x = nx;
      this.move.y = -ny;
    };
    const reset = () => {
      this.joyActive = false;
      this.joyPointerId = null;
      this.move.x = 0;
      this.move.y = 0;
      this.stickEl.style.transform = 'translate(0px, 0px)';
    };
    joy.addEventListener(
      'pointerdown',
      (e) => {
        this.touchMode = true;
        e.preventDefault();
        this.joyActive = true;
        this.joyPointerId = e.pointerId;
        joy.setPointerCapture(e.pointerId);
        setFromEvent(e);
      },
      { passive: false }
    );
    joy.addEventListener(
      'pointermove',
      (e) => {
        if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        setFromEvent(e);
      },
      { passive: false }
    );
    const up = (e) => {
      if (e.pointerId === this.joyPointerId) reset();
    };
    joy.addEventListener('pointerup', up);
    joy.addEventListener('pointercancel', up);
    joy.addEventListener('pointerleave', up);
  }

  _bindCameraDrag() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest && e.target.closest('.ui-block')) return;
      this.dragging = true;
      this.dragPointerId = e.pointerId;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      this.dragStartTime = performance.now();
      this.dragMoved = 0;
    });
    addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.dragPointerId) return;
      const dx = e.clientX - this.lastDrag.x;
      const dy = e.clientY - this.lastDrag.y;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      this.dragMoved += Math.abs(dx) + Math.abs(dy);
      this.lookDelta.x += dx;
      this.lookDelta.y += dy;
    });
    addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.dragPointerId) return;
      const held = performance.now() - this.dragStartTime;
      // tap detection handled by main via consumeTap
      if (this.dragMoved < 10 && held < 350) {
        this.tap = { x: e.clientX, y: e.clientY };
      }
      this.dragging = false;
      this.dragPointerId = null;
    });
  }

  _bindWheel() {
    addEventListener(
      'wheel',
      (e) => {
        this.zoomDelta = (this.zoomDelta || 0) + Math.sign(e.deltaY) * 0.8;
      },
      { passive: true }
    );
  }

  _bindButtons() {
    const { jump, sprint, interact, camera } = this.buttons;
    const hold = (el, on, off) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.touchMode = true;
        on();
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        off();
      });
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    if (jump) {
      jump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.jumpQueued = true;
      });
    }
    hold(
      sprint,
      () => (this.sprint = true),
      () => (this.sprint = false)
    );
    if (interact) {
      interact.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.interactQueued = true;
      });
    }
    if (camera) {
      camera.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.cameraToggle = true;
      });
    }
  }

  /** Combines keyboard + joystick into a normalized vector. */
  readMove() {
    let x = this.move.x;
    let y = this.move.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) y += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, mag: Math.min(len, 1) };
  }

  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }
  consumeInteract() {
    const i = this.interactQueued;
    this.interactQueued = false;
    return i;
  }
  consumeLook() {
    const d = { x: this.lookDelta.x, y: this.lookDelta.y };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    return d;
  }
  consumeZoom() {
    const z = this.zoomDelta || 0;
    this.zoomDelta = 0;
    return z;
  }
  consumeTap() {
    const t = this.tap;
    this.tap = null;
    return t;
  }
}
