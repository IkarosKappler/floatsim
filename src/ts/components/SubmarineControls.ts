/**
 * A physics-inspired first person controller for a tiny submarine.
 *
 * Instead of moving the camera directly (like FirstPersonControls or
 * OrbitControls do), the inputs only apply *forces* and *torques* to a
 * simple rigid body model. Water drag, inertia, buoyancy and a few spring
 * dampers then produce the actual motion. This makes the navigation feel
 * heavy, floaty and "organic".
 *
 *  - Speed is set like a ship's telegraph: W/S step the set speed on a
 *    scale from 0 to 10 (negative values reverse). The throttle then
 *    regulates the motor to reach and hold that speed.
 *  - Thrust has inertia: the motor spools up and down, the boat glides on.
 *  - Water drag is anisotropic: the hull glides easily forward but resists
 *    sideways/vertical motion, so after a turn the velocity slowly realigns
 *    with the heading (the sub "carves" through curves).
 *  - Buoyancy is controlled by a ballast tank which fills/empties gradually
 *    and slowly auto-trims back to neutral. Small currents make the boat
 *    bob around even when idle.
 *  - Inclination: the hull banks into turns and when strafing, the nose
 *    lifts when accelerating and dips when braking, rising/sinking tilts
 *    the nose as well. All of these use under-damped springs so they
 *    overshoot slightly and settle.
 *  - The hull self-rights (pitch slowly returns to level when not steering).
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
 * @date    2026-12-22
 * @version 1.0.0
 */

import * as THREE from "three";

export interface SubmarineControlsParams {
  // Linear motion
  maxForwardAccel: number;
  maxReverseAccel: number;
  maxStrafeAccel: number;
  boostFactor: number;
  thrustSpoolRate: number; // How fast the motor reacts (1/s)
  // Set speed (telegraph)
  unitsPerSpeedStep: number; // World units per second for one speed step
  maxSetSpeed: number;
  minSetSpeed: number; // Negative = reverse
  speedStepRepeatDelay: number; // Seconds between steps while a key is held
  speedControlGain: number; // How aggressively the throttle corrects (1/s)
  // Drag (linear + quadratic) along the local axes
  forwardDragLinear: number;
  forwardDragQuadratic: number;
  lateralDragLinear: number;
  lateralDragQuadratic: number;
  verticalDragLinear: number;
  verticalDragQuadratic: number;
  // Buoyancy
  maxBuoyancyAccel: number;
  ballastRate: number; // How fast the ballast tanks fill/empty (1/s)
  ballastAutoTrimRate: number; // How fast the ballast returns to neutral (1/s)
  currentStrength: number; // Random underwater currents (accel)
  // Rotation
  maxYawAccel: number;
  yawDamping: number;
  minTurnEffectiveness: number; // Turning ability when standing still [0..1]
  maxPitchAccel: number;
  pitchDamping: number;
  pitchRestoring: number; // Self righting torque
  minPitch: number;
  maxPitch: number;
  mouseSensitivity: number;
  // Visual inclination
  rollFromYawRate: number;
  rollFromStrafe: number;
  tiltFromAccel: number;
  tiltFromVerticalSpeed: number;
  inclinationStiffness: number;
  inclinationDamping: number;
  idleWobble: number; // Amplitude of the idle rocking
  // Collision
  groundClearance: number;
  surfaceLevel: number;
}

/** Simple 1D spring-damper used for the visual inclination. */
class Spring {
  value: number = 0;
  velocity: number = 0;
  update(target: number, stiffness: number, damping: number, dt: number) {
    const accel = stiffness * (target - this.value) - damping * this.velocity;
    this.velocity += accel * dt;
    this.value += this.velocity * dt;
  }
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

export class SubmarineControls {
  readonly camera: THREE.Camera;
  readonly domElement: HTMLElement;
  readonly params: SubmarineControlsParams;

  /** When disabled, all inputs are ignored but the boat keeps drifting. */
  enabled: boolean = true;

  /** Optional: returns the ground height at (x,z) or -Infinity if unknown. */
  getGroundHeight: ((x: number, z: number) => number) | null = null;

  // Body state
  readonly velocity: THREE.Vector3 = new THREE.Vector3();
  yaw: number = 0;
  pitch: number = 0;
  private yawRate: number = 0;
  private pitchRate: number = 0;
  private thrust: number = 0; // [-1..1], smoothed
  /** The requested speed on the 0..10 scale (negative = reverse). */
  setSpeed: number = 0;
  private speedKeyHeld: number = 0; // -1, 0 or 1
  private speedRepeatTimer: number = 0;
  private strafe: number = 0; // [-1..1], smoothed
  /** Ballast state [-1..1]: positive means rising. */
  ballast: number = 0;

  // Visual state
  private roll: Spring = new Spring();
  private tilt: Spring = new Spring();
  private lastForwardSpeed: number = 0;
  private time: number = 0;
  private bobOffset: number = 0;

  // Input state
  private readonly actions: Record<string, boolean> = {};
  private mouseDown: boolean = false;
  private mouseDelta: THREE.Vector2 = new THREE.Vector2();
  private lastMouse: THREE.Vector2 = new THREE.Vector2();

  // Temporaries
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _accel = new THREE.Vector3();
  private readonly _euler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly _bodyQuat = new THREE.Quaternion();

  private readonly listeners: Array<[EventTarget, string, EventListener]> = [];

  constructor(camera: THREE.Camera, domElement: HTMLElement, params?: Partial<SubmarineControlsParams>) {
    this.camera = camera;
    this.domElement = domElement;
    this.params = {
      maxForwardAccel: 12.0,
      maxReverseAccel: 5.0,
      maxStrafeAccel: 5.0,
      boostFactor: 1.8,
      thrustSpoolRate: 1.2,
      unitsPerSpeedStep: 2.5,
      maxSetSpeed: 10,
      minSetSpeed: -3,
      speedStepRepeatDelay: 0.35,
      speedControlGain: 0.8,
      forwardDragLinear: 0.1,
      forwardDragQuadratic: 0.01,
      lateralDragLinear: 1.2,
      lateralDragQuadratic: 0.05,
      verticalDragLinear: 0.8,
      verticalDragQuadratic: 0.04,
      maxBuoyancyAccel: 5.0,
      ballastRate: 0.6,
      ballastAutoTrimRate: 0.25,
      currentStrength: 0.25,
      maxYawAccel: 1.4,
      yawDamping: 1.6,
      minTurnEffectiveness: 0.35,
      maxPitchAccel: 0.9,
      pitchDamping: 1.6,
      pitchRestoring: 0.35,
      minPitch: -Math.PI * 0.25,
      maxPitch: Math.PI * 0.25,
      mouseSensitivity: 0.004,
      rollFromYawRate: 0.6,
      rollFromStrafe: 0.2,
      tiltFromAccel: 0.006,
      tiltFromVerticalSpeed: 0.012,
      inclinationStiffness: 6.0,
      inclinationDamping: 2.6,
      idleWobble: 0.012,
      groundClearance: 3.0,
      surfaceLevel: -1.0,
      ...(params || {})
    };

    this.syncFromCamera();
    this.installListeners();
  }

  /** Take over the current camera orientation as the boat's heading. */
  syncFromCamera() {
    this._euler.setFromQuaternion(this.camera.quaternion, "YXZ");
    this.yaw = this._euler.y;
    this.pitch = THREE.MathUtils.clamp(this._euler.x, this.params.minPitch, this.params.maxPitch);
  }

  /** Current speed along the heading (units per second). */
  getForwardSpeed(): number {
    return this.lastForwardSpeed;
  }

  /** Current speed along the heading on the set speed scale (0..10, negative = reverse). */
  get currentSpeed(): number {
    return this.lastForwardSpeed / this.params.unitsPerSpeedStep;
  }

  /** Step the set speed up (+1) or down (-1), clamped to the allowed range. */
  changeSetSpeed(steps: number) {
    this.setSpeed = THREE.MathUtils.clamp(Math.round(this.setSpeed + steps), this.params.minSetSpeed, this.params.maxSetSpeed);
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
      this.changeSetSpeed(dir);
      return;
    }
    this.speedRepeatTimer -= dt;
    if (this.speedRepeatTimer <= 0) {
      this.speedRepeatTimer += this.params.speedStepRepeatDelay;
      this.changeSetSpeed(dir);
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

  update(deltaTime: number) {
    // Avoid huge jumps after tab switches or breakpoints
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);
    if (dt === 0) return;
    const p = this.params;
    this.time += dt;

    // ---- Inputs ----
    this.updateSetSpeed(dt);
    const strafeInput = this.axis("strafeRight", "strafeLeft");
    const turnInput = this.axis("turnLeft", "turnRight");
    const pitchInput = this.axis("pitchUp", "pitchDown");
    const ballastInput = this.axis("rise", "sink");
    const boost = this.enabled && this.actions["boost"] ? p.boostFactor : 1.0;

    // Speed regulator: feed-forward the drag at the target speed plus a
    // proportional correction, expressed as a throttle value.
    const targetSpeed = this.setSpeed * p.unitsPerSpeedStep * boost;
    const holdAccel = p.forwardDragLinear * targetSpeed + p.forwardDragQuadratic * targetSpeed * Math.abs(targetSpeed);
    const wantedAccel = holdAccel + (targetSpeed - this.lastForwardSpeed) * p.speedControlGain;
    // Throttle 1.0 = full motor power; boost allows to exceed it.
    const maxAccel = wantedAccel >= 0 ? p.maxForwardAccel : p.maxReverseAccel;
    const thrustInput = THREE.MathUtils.clamp(wantedAccel / maxAccel, -boost, boost);

    // Motor spool-up/down: approach the requested throttle exponentially
    const spool = 1.0 - Math.exp(-p.thrustSpoolRate * dt);
    this.thrust += (thrustInput - this.thrust) * spool;
    this.strafe += (strafeInput - this.strafe) * spool;

    // Ballast tanks fill/empty gradually, then auto-trim towards neutral
    if (ballastInput !== 0) {
      this.ballast = THREE.MathUtils.clamp(this.ballast + ballastInput * p.ballastRate * dt, -1, 1);
    } else {
      this.ballast *= Math.exp(-p.ballastAutoTrimRate * dt);
    }

    // ---- Rotation (yaw/pitch with inertia) ----
    const speedRatio = Math.min(1.0, Math.abs(this.lastForwardSpeed) / 25.0);
    const turnEffectiveness = p.minTurnEffectiveness + (1.0 - p.minTurnEffectiveness) * speedRatio;
    let mouseYaw = 0;
    let mousePitch = 0;
    if (this.enabled) {
      mouseYaw = -this.mouseDelta.x * p.mouseSensitivity;
      mousePitch = -this.mouseDelta.y * p.mouseSensitivity;
    }
    this.mouseDelta.set(0, 0);

    this.yawRate += (turnInput * p.maxYawAccel * turnEffectiveness - this.yawRate * p.yawDamping) * dt;
    // Mouse acts as an impulse; after damping the total rotation equals the mouse delta
    this.yawRate += mouseYaw * turnEffectiveness * p.yawDamping;
    this.yaw += this.yawRate * dt;

    // Self righting: the center of buoyancy is above the center of mass
    const restoring = pitchInput === 0 && mousePitch === 0 ? -this.pitch * p.pitchRestoring : 0;
    this.pitchRate += (pitchInput * p.maxPitchAccel + restoring - this.pitchRate * p.pitchDamping) * dt;
    this.pitchRate += mousePitch * p.pitchDamping;
    this.pitch += this.pitchRate * dt;
    if (this.pitch < p.minPitch || this.pitch > p.maxPitch) {
      this.pitch = THREE.MathUtils.clamp(this.pitch, p.minPitch, p.maxPitch);
      this.pitchRate *= -0.2; // Soft bounce at the limit
    }

    // Body frame (without the purely visual roll/tilt)
    this._euler.set(this.pitch, this.yaw, 0, "YXZ");
    this._bodyQuat.setFromEuler(this._euler);
    this._forward.set(0, 0, -1).applyQuaternion(this._bodyQuat);
    this._right.set(1, 0, 0).applyQuaternion(this._bodyQuat);
    this._up.set(0, 1, 0).applyQuaternion(this._bodyQuat);

    // ---- Forces ----
    const accel = this._accel.set(0, 0, 0);
    const thrustAccel = this.thrust >= 0 ? this.thrust * p.maxForwardAccel : this.thrust * p.maxReverseAccel;
    accel.addScaledVector(this._forward, thrustAccel);
    accel.addScaledVector(this._right, this.strafe * p.maxStrafeAccel);

    // Buoyancy + slow, layered pseudo random currents
    const t = this.time;
    const current = p.currentStrength;
    accel.y += this.ballast * p.maxBuoyancyAccel;
    accel.y += current * (Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.91 + 1.3));
    accel.x += current * 0.6 * Math.sin(t * 0.23 + 2.1);
    accel.z += current * 0.6 * Math.sin(t * 0.29 + 0.7);

    // Anisotropic drag, evaluated in the body frame
    const vF = this.velocity.dot(this._forward);
    const vR = this.velocity.dot(this._right);
    const vU = this.velocity.dot(this._up);
    accel.addScaledVector(this._forward, -(p.forwardDragLinear * vF + p.forwardDragQuadratic * vF * Math.abs(vF)));
    accel.addScaledVector(this._right, -(p.lateralDragLinear * vR + p.lateralDragQuadratic * vR * Math.abs(vR)));
    accel.addScaledVector(this._up, -(p.verticalDragLinear * vU + p.verticalDragQuadratic * vU * Math.abs(vU)));

    this.velocity.addScaledVector(accel, dt);
    this.camera.position.addScaledVector(this.velocity, dt);

    // ---- Collision with ground and surface (soft) ----
    if (this.getGroundHeight) {
      const ground = this.getGroundHeight(this.camera.position.x, this.camera.position.z);
      const minY = ground + p.groundClearance;
      if (isFinite(minY) && this.camera.position.y < minY) {
        this.camera.position.y += (minY - this.camera.position.y) * Math.min(1.0, 10.0 * dt);
        if (this.velocity.y < 0) this.velocity.y *= -0.3; // Bump off the ground
        this.velocity.x *= 1.0 - Math.min(1.0, 2.0 * dt); // Scraping friction
        this.velocity.z *= 1.0 - Math.min(1.0, 2.0 * dt);
      }
    }
    if (this.camera.position.y > p.surfaceLevel) {
      this.camera.position.y = p.surfaceLevel;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    // ---- Visual inclination ----
    const forwardAccel = (vF - this.lastForwardSpeed) / dt;
    this.lastForwardSpeed = vF;

    // Bank into turns (more at speed) and lean into the strafe direction
    const rollTarget = this.yawRate * p.rollFromYawRate * (0.3 + 0.7 * speedRatio) - this.strafe * p.rollFromStrafe;
    // Nose up when accelerating, nose down when braking/reversing; rising lifts the nose
    const tiltTarget = THREE.MathUtils.clamp(forwardAccel * p.tiltFromAccel, -0.12, 0.12) + vU * p.tiltFromVerticalSpeed;
    this.roll.update(rollTarget, p.inclinationStiffness, p.inclinationDamping, dt);
    this.tilt.update(tiltTarget, p.inclinationStiffness, p.inclinationDamping, dt);

    // Gentle idle rocking (stronger when slow)
    const wobble = p.idleWobble * (1.0 - 0.6 * speedRatio);
    const wobbleRoll = wobble * (Math.sin(t * 0.7) + 0.4 * Math.sin(t * 1.9 + 0.5));
    const wobblePitch = wobble * 0.6 * (Math.sin(t * 0.53 + 1.1) + 0.3 * Math.sin(t * 1.7));

    // Tiny heave (visual only; removed again before the next physics step)
    this.camera.position.y -= this.bobOffset;
    this.bobOffset = 0.08 * Math.sin(t * 1.1) * (1.0 - 0.5 * speedRatio);
    this.camera.position.y += this.bobOffset;

    this._euler.set(this.pitch + this.tilt.value + wobblePitch, this.yaw, this.roll.value + wobbleRoll, "YXZ");
    this.camera.quaternion.setFromEuler(this._euler);
  }

  dispose() {
    for (const [target, type, fn] of this.listeners) {
      target.removeEventListener(type, fn);
    }
    this.listeners.length = 0;
  }
}
