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
    maxForwardAccel: number;
    maxReverseAccel: number;
    maxStrafeAccel: number;
    boostFactor: number;
    thrustSpoolRate: number;
    unitsPerSpeedStep: number;
    maxSetSpeed: number;
    minSetSpeed: number;
    speedStepRepeatDelay: number;
    speedControlGain: number;
    forwardDragLinear: number;
    forwardDragQuadratic: number;
    lateralDragLinear: number;
    lateralDragQuadratic: number;
    verticalDragLinear: number;
    verticalDragQuadratic: number;
    maxBuoyancyAccel: number;
    ballastRate: number;
    ballastAutoTrimRate: number;
    currentStrength: number;
    maxYawAccel: number;
    yawDamping: number;
    minTurnEffectiveness: number;
    maxPitchAccel: number;
    pitchDamping: number;
    pitchRestoring: number;
    minPitch: number;
    maxPitch: number;
    mouseSensitivity: number;
    rollFromYawRate: number;
    rollFromStrafe: number;
    tiltFromAccel: number;
    tiltFromVerticalSpeed: number;
    inclinationStiffness: number;
    inclinationDamping: number;
    idleWobble: number;
    groundClearance: number;
    surfaceLevel: number;
}
export declare class SubmarineControls {
    readonly camera: THREE.Camera;
    readonly domElement: HTMLElement;
    readonly params: SubmarineControlsParams;
    /** When disabled, all inputs are ignored but the boat keeps drifting. */
    enabled: boolean;
    /** Optional: returns the ground height at (x,z) or -Infinity if unknown. */
    getGroundHeight: ((x: number, z: number) => number) | null;
    readonly velocity: THREE.Vector3;
    yaw: number;
    pitch: number;
    private yawRate;
    private pitchRate;
    private thrust;
    /** The requested speed on the 0..10 scale (negative = reverse). */
    setSpeed: number;
    private speedKeyHeld;
    private speedRepeatTimer;
    private strafe;
    /** Ballast state [-1..1]: positive means rising. */
    ballast: number;
    private roll;
    private tilt;
    private lastForwardSpeed;
    private time;
    private bobOffset;
    private readonly actions;
    private mouseDown;
    private mouseDelta;
    private lastMouse;
    private readonly _forward;
    private readonly _right;
    private readonly _up;
    private readonly _accel;
    private readonly _euler;
    private readonly _bodyQuat;
    private readonly listeners;
    constructor(camera: THREE.Camera, domElement: HTMLElement, params?: Partial<SubmarineControlsParams>);
    /** Take over the current camera orientation as the boat's heading. */
    syncFromCamera(): void;
    /** Current speed along the heading (units per second). */
    getForwardSpeed(): number;
    /** Current speed along the heading on the set speed scale (0..10, negative = reverse). */
    get currentSpeed(): number;
    /** Step the set speed up (+1) or down (-1), clamped to the allowed range. */
    changeSetSpeed(steps: number): void;
    /** Stepping on press plus auto-repeat while a key is held. */
    private updateSetSpeed;
    private installListeners;
    private isTypingTarget;
    private axis;
    update(deltaTime: number): void;
    dispose(): void;
}
