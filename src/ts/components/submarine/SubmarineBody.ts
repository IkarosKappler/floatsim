/**
 * The physical model of a tiny submarine: a simple rigid body moved by thrust,
 * water drag, inertia and buoyancy.
 *
 * The body knows nothing about keyboards, mice or cameras. It is driven by a
 * `SubmarineCommands` object each step (from the player's SubmarineController, or
 * later from an AI controller for other submarines). Water drag, inertia, buoyancy
 * and a few spring dampers then produce the actual motion. This makes the navigation
 * feel heavy, floaty and "organic".
 *
 *  - Speed is set like a ship's telegraph: the set speed is a scale from 0 to 10
 *    (negative values reverse). The throttle then regulates the motor to reach and
 *    hold that speed.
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
 *  - Collisions are delegated to a SubmarineCollision (Rapier, see PhysicsWorld): the
 *    movement stops at obstacles and slides along them; the velocity then bounces off
 *    a little and scrapes. Without one the boat moves freely. The water surface is a
 *    simple height limit.
 *
 * Two poses are kept:
 *  - `position`, `yaw`, `pitch`: the physical state (used for the simulation).
 *  - `hull`: the visible pose, i.e. the physical pose plus the purely visual
 *    banking, tilt, rocking and heave. Attach a mesh to it, or let a
 *    SubmarineCameraRig follow it.
 *
 * @author   Ikaros Kappler
 * @date     2026-12-22
 * @modified 2026-12-30 Split SubmarineControls into SubmarineBody, SubmarineController and SubmarineCameraRig.
 * @modified 2026-12-30 Collisions via SubmarineCollision (Rapier) instead of a ground height lookup.
 * @version  2.1.0
 */

import * as THREE from "three";

export interface SubmarineParams {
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
  // Visual inclination
  rollFromYawRate: number;
  rollFromStrafe: number;
  tiltFromAccel: number;
  tiltFromVerticalSpeed: number;
  inclinationStiffness: number;
  inclinationDamping: number;
  idleWobble: number; // Amplitude of the idle rocking
  // Collision
  collisionRadius: number; // Radius of the collision ball (keeps this distance to obstacles)
  collisionRestitution: number; // Bounce off obstacles [0..1]
  collisionFriction: number; // Scraping friction along obstacles (1/s)
  surfaceLevel: number;
}

/**
 * Moves the submarine's collision shape through the world (implemented by PhysicsWorld's KinematicMover).
 */
export interface SubmarineCollision {
  /**
   * Compute how far the boat can move from `from` by `desired`; writes the reached position to `target`.
   * @returns true if an obstacle was hit.
   */
  move(from: THREE.Vector3, desired: THREE.Vector3, target: THREE.Vector3): boolean;
}

/**
 * What a controller (player input or AI) asks the submarine to do in one step.
 * The set speed is not part of it: it is a setting of the boat (see SubmarineBody.setSpeed).
 */
export interface SubmarineCommands {
  /** Side thrusters [-1..1], positive = right. */
  strafe: number;
  /** Rudder [-1..1], positive = left. */
  turn: number;
  /** Diving planes [-1..1], positive = nose up. */
  pitch: number;
  /** Ballast [-1..1], positive = rise (blow ballast), negative = sink (flood). */
  ballast: number;
  /** Boost the motor (allows to exceed full power). */
  boost: boolean;
  /** One-off yaw rotation in radians (e.g. from a mouse drag), positive = left. */
  yawImpulse: number;
  /** One-off pitch rotation in radians (e.g. from a mouse drag), positive = nose up. */
  pitchImpulse: number;
}

/** Commands that do nothing; the boat keeps drifting at its set speed. */
export const makeIdleCommands = (): SubmarineCommands => ({
  strafe: 0,
  turn: 0,
  pitch: 0,
  ballast: 0,
  boost: false,
  yawImpulse: 0,
  pitchImpulse: 0
});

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

export class SubmarineBody {
  readonly params: SubmarineParams;

  /** Optional: the collision handling. Without it the boat moves freely (except for the water surface). */
  collision: SubmarineCollision | null = null;

  /** The visible pose (physical pose plus visual inclination and heave). */
  readonly hull: THREE.Object3D = new THREE.Object3D();

  // Physical state
  readonly position: THREE.Vector3 = new THREE.Vector3();
  readonly velocity: THREE.Vector3 = new THREE.Vector3();
  yaw: number = 0;
  pitch: number = 0;
  private yawRate: number = 0;
  private pitchRate: number = 0;
  private thrust: number = 0; // [-1..1], smoothed
  /** The requested speed on the 0..10 scale (negative = reverse). */
  setSpeed: number = 0;
  private strafe: number = 0; // [-1..1], smoothed
  /** Ballast state [-1..1]: positive means rising. */
  ballast: number = 0;

  // Visual state
  private roll: Spring = new Spring();
  private tilt: Spring = new Spring();
  private lastForwardSpeed: number = 0;
  private time: number = 0;

  // Temporaries
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _accel = new THREE.Vector3();
  private readonly _desired = new THREE.Vector3();
  private readonly _reached = new THREE.Vector3();
  private readonly _normal = new THREE.Vector3();
  private readonly _euler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly _bodyQuat = new THREE.Quaternion();
  private readonly _matrix = new THREE.Matrix4();

  constructor(params?: Partial<SubmarineParams>) {
    this.params = {
      maxForwardAccel: 12.0,
      maxReverseAccel: 5.0,
      maxStrafeAccel: 5.0,
      boostFactor: 1.8,
      thrustSpoolRate: 1.2,
      unitsPerSpeedStep: 2.5,
      maxSetSpeed: 10,
      minSetSpeed: -3,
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
      rollFromYawRate: 0.6,
      rollFromStrafe: 0.2,
      tiltFromAccel: 0.006,
      tiltFromVerticalSpeed: 0.012,
      inclinationStiffness: 6.0,
      inclinationDamping: 2.6,
      idleWobble: 0.012,
      collisionRadius: 3.0,
      collisionRestitution: 0.3,
      collisionFriction: 2.0,
      surfaceLevel: -1.0,
      ...(params || {})
    };
  }

  /**
   * Place the boat at `position`, heading towards `lookAt` (pitch is clamped to the allowed range).
   * The motion state (velocity, rates) is reset.
   */
  setPose(position: THREE.Vector3, lookAt: THREE.Vector3) {
    this.position.copy(position);
    // Object3D.lookAt semantics for non-cameras point +Z at the target; build the matrix like a camera (-Z forward).
    this._matrix.lookAt(position, lookAt, THREE.Object3D.DEFAULT_UP);
    this._euler.setFromRotationMatrix(this._matrix, "YXZ");
    this.yaw = this._euler.y;
    this.pitch = THREE.MathUtils.clamp(this._euler.x, this.params.minPitch, this.params.maxPitch);
    this.velocity.set(0, 0, 0);
    this.yawRate = 0;
    this.pitchRate = 0;
    this.updateHull(0, 0, 0);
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

  update(deltaTime: number, commands: SubmarineCommands) {
    // Avoid huge jumps after tab switches or breakpoints
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);
    if (dt === 0) return;
    const p = this.params;
    this.time += dt;

    const boost = commands.boost ? p.boostFactor : 1.0;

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
    this.strafe += (commands.strafe - this.strafe) * spool;

    // Ballast tanks fill/empty gradually, then auto-trim towards neutral
    if (commands.ballast !== 0) {
      this.ballast = THREE.MathUtils.clamp(this.ballast + commands.ballast * p.ballastRate * dt, -1, 1);
    } else {
      this.ballast *= Math.exp(-p.ballastAutoTrimRate * dt);
    }

    // ---- Rotation (yaw/pitch with inertia) ----
    const speedRatio = Math.min(1.0, Math.abs(this.lastForwardSpeed) / 25.0);
    const turnEffectiveness = p.minTurnEffectiveness + (1.0 - p.minTurnEffectiveness) * speedRatio;

    this.yawRate += (commands.turn * p.maxYawAccel * turnEffectiveness - this.yawRate * p.yawDamping) * dt;
    // Impulses: after damping the total rotation equals the impulse
    this.yawRate += commands.yawImpulse * turnEffectiveness * p.yawDamping;
    this.yaw += this.yawRate * dt;

    // Self righting: the center of buoyancy is above the center of mass
    const restoring = commands.pitch === 0 && commands.pitchImpulse === 0 ? -this.pitch * p.pitchRestoring : 0;
    this.pitchRate += (commands.pitch * p.maxPitchAccel + restoring - this.pitchRate * p.pitchDamping) * dt;
    this.pitchRate += commands.pitchImpulse * p.pitchDamping;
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
    this.moveAndCollide(dt);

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
    // Tiny heave (visual only, not part of the physical position)
    const heave = 0.08 * Math.sin(t * 1.1) * (1.0 - 0.5 * speedRatio);

    this.updateHull(wobblePitch, wobbleRoll, heave);
  }

  /**
   * Move by velocity * dt. If the collision handling stops (part of) the movement, the
   * velocity into the obstacle bounces off a little and the rest scrapes along it.
   */
  private moveAndCollide(dt: number) {
    const p = this.params;
    const desired = this._desired.copy(this.velocity).multiplyScalar(dt);
    // The water surface is a plain height limit (no collider).
    desired.y = Math.min(desired.y, p.surfaceLevel - this.position.y);

    if (!this.collision) {
      this.position.add(desired);
    } else {
      const reached = this._reached;
      const hit = this.collision.move(this.position, desired, reached);
      if (hit) {
        // The blocked part of the movement points into the obstacle: use it as the contact normal.
        const normal = this._normal.subVectors(desired, reached).add(this.position);
        if (normal.lengthSq() > 1e-12) {
          normal.normalize().negate();
          const intoObstacle = this.velocity.dot(normal);
          if (intoObstacle < 0) {
            this.velocity.addScaledVector(normal, -(1.0 + p.collisionRestitution) * intoObstacle);
          }
          // Scraping friction on the velocity along the obstacle
          const along = this.velocity.dot(normal);
          const friction = Math.min(1.0, p.collisionFriction * dt);
          this.velocity.multiplyScalar(1.0 - friction).addScaledVector(normal, along * friction);
        }
      }
      this.position.copy(reached);
    }

    if (this.position.y >= p.surfaceLevel - 1e-6 && this.velocity.y > 0) {
      this.velocity.y = 0;
    }
  }

  /** Visible pose = physical pose + visual inclination (springs + rocking) + heave. */
  private updateHull(wobblePitch: number, wobbleRoll: number, heave: number) {
    this.hull.position.copy(this.position);
    this.hull.position.y += heave;
    this._euler.set(this.pitch + this.tilt.value + wobblePitch, this.yaw, this.roll.value + wobbleRoll, "YXZ");
    this.hull.quaternion.setFromEuler(this._euler);
    this.hull.updateMatrixWorld();
  }
}
