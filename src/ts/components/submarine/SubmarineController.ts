/**
 * The player's input for a SubmarineBody: turns keyboard and mouse input into
 * SubmarineCommands and operates the boat's speed telegraph.
 *
 * Default key bindings (physical key positions, layout independent):
 *    W / ArrowUp     increase the set speed (one step per press, repeats when held)
 *    S / ArrowDown   decrease the set speed (below 0 the boat reverses)
 *    A / ArrowLeft   turn left (yaw)
 *    D / ArrowRight  turn right (yaw)
 *    Q / E           strafe left / right (side thrusters)
 *    R / Space       flood less: rise (blow ballast)
 *    F / C           flood more: sink (fill ballast)
 *    T / G           pitch nose up / down
 *    Shift           boost
 *    Mouse drag      steer (yaw and pitch)
 *
 * @author  Ikaros Kappler
 * @date    2026-12-30
 * @version 1.0.0
 */

import * as THREE from "three";
import { SubmarineBody, SubmarineCommands, makeIdleCommands } from "./SubmarineBody";

export interface SubmarineControllerParams {
  speedStepRepeatDelay: number; // Seconds between set speed steps while a key is held
  mouseSensitivity: number; // Radians per pixel of mouse drag
}

const KEYMAP: Record<string, string> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "backward",
  ArrowDown: "backward",
  KeyA: "turnLeft",
  ArrowLeft: "turnLeft",
  KeyD: "turnRight",
  ArrowRight: "turnRight",
  KeyQ: "strafeLeft",
  KeyE: "strafeRight",
  KeyR: "rise",
  Space: "rise",
  KeyF: "sink",
  KeyC: "sink",
  KeyT: "pitchUp",
  KeyG: "pitchDown",
  ShiftLeft: "boost",
  ShiftRight: "boost"
};

export class SubmarineController {
  readonly body: SubmarineBody;
  readonly domElement: HTMLElement;
  readonly params: SubmarineControllerParams;

  /** When disabled, all inputs are ignored but the boat keeps drifting at its set speed. */
  enabled: boolean = true;

  /** The commands of the current step (reused each frame). */
  private readonly commands: SubmarineCommands = makeIdleCommands();

  // Telegraph key repeat
  private speedKeyHeld: number = 0; // -1, 0 or 1
  private speedRepeatTimer: number = 0;

  // Input state
  private readonly actions: Record<string, boolean> = {};
  private mouseDown: boolean = false;
  private readonly mouseDelta: THREE.Vector2 = new THREE.Vector2();
  private readonly lastMouse: THREE.Vector2 = new THREE.Vector2();

  private readonly listeners: Array<[EventTarget, string, EventListener]> = [];

  constructor(body: SubmarineBody, domElement: HTMLElement, params?: Partial<SubmarineControllerParams>) {
    this.body = body;
    this.domElement = domElement;
    this.params = {
      speedStepRepeatDelay: 0.35,
      mouseSensitivity: 0.004,
      ...(params || {})
    };
    this.installListeners();
  }

  /**
   * Read the inputs of this step: operates the telegraph and returns the commands for the body.
   * The returned object is reused; don't keep it.
   */
  update(deltaTime: number): SubmarineCommands {
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);
    const c = this.commands;
    this.updateSetSpeed(dt);
    c.strafe = this.axis("strafeRight", "strafeLeft");
    c.turn = this.axis("turnLeft", "turnRight");
    c.pitch = this.axis("pitchUp", "pitchDown");
    c.ballast = this.axis("rise", "sink");
    c.boost = this.enabled && !!this.actions["boost"];
    c.yawImpulse = this.enabled ? -this.mouseDelta.x * this.params.mouseSensitivity : 0;
    c.pitchImpulse = this.enabled ? -this.mouseDelta.y * this.params.mouseSensitivity : 0;
    this.mouseDelta.set(0, 0);
    return c;
  }

  /** Stepping on press plus auto-repeat while a key is held. */
  private updateSetSpeed(dt: number) {
    const dir = this.axis("forward", "backward");
    if (dir === 0) {
      this.speedKeyHeld = 0;
      return;
    }
    if (dir !== this.speedKeyHeld) {
      // Fresh press (or direction change): step immediately
      this.speedKeyHeld = dir;
      this.speedRepeatTimer = this.params.speedStepRepeatDelay;
      this.body.changeSetSpeed(dir);
      return;
    }
    this.speedRepeatTimer -= dt;
    if (this.speedRepeatTimer <= 0) {
      this.speedRepeatTimer += this.params.speedStepRepeatDelay;
      this.body.changeSetSpeed(dir);
    }
  }

  private installListeners() {
    const on = (target: EventTarget, type: string, fn: (e: any) => void) => {
      target.addEventListener(type, fn as EventListener);
      this.listeners.push([target, type, fn as EventListener]);
    };

    on(globalThis, "keydown", (e: KeyboardEvent) => {
      if (this.isTypingTarget(e.target)) return;
      const action = KEYMAP[e.code];
      if (action) {
        this.actions[action] = true;
        // Avoid page scrolling with arrows/space
        if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      }
    });
    on(globalThis, "keyup", (e: KeyboardEvent) => {
      const action = KEYMAP[e.code];
      if (action) this.actions[action] = false;
    });
    // Release all keys when the window looses focus (otherwise keys get stuck)
    on(globalThis, "blur", () => {
      for (const key in this.actions) this.actions[key] = false;
      this.mouseDown = false;
    });

    on(this.domElement, "pointerdown", (e: PointerEvent) => {
      if (e.button !== 0) return;
      this.mouseDown = true;
      this.lastMouse.set(e.clientX, e.clientY);
    });
    on(globalThis, "pointermove", (e: PointerEvent) => {
      if (!this.mouseDown) return;
      this.mouseDelta.x += e.clientX - this.lastMouse.x;
      this.mouseDelta.y += e.clientY - this.lastMouse.y;
      this.lastMouse.set(e.clientX, e.clientY);
    });
    on(globalThis, "pointerup", () => {
      this.mouseDown = false;
    });
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement;
    return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
  }

  private axis(positive: string, negative: string): number {
    if (!this.enabled) return 0;
    return (this.actions[positive] ? 1 : 0) - (this.actions[negative] ? 1 : 0);
  }

  dispose() {
    for (const [target, type, fn] of this.listeners) {
      target.removeEventListener(type, fn);
    }
    this.listeners.length = 0;
  }
}
