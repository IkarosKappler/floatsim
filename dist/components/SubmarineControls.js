"use strict";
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
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubmarineControls = void 0;
var THREE = __importStar(require("three"));
/** Simple 1D spring-damper used for the visual inclination. */
var Spring = /** @class */ (function () {
    function Spring() {
        this.value = 0;
        this.velocity = 0;
    }
    Spring.prototype.update = function (target, stiffness, damping, dt) {
        var accel = stiffness * (target - this.value) - damping * this.velocity;
        this.velocity += accel * dt;
        this.value += this.velocity * dt;
    };
    return Spring;
}());
var KEYMAP = {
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
var SubmarineControls = /** @class */ (function () {
    function SubmarineControls(camera, domElement, params) {
        /** When disabled, all inputs are ignored but the boat keeps drifting. */
        this.enabled = true;
        /** Optional: returns the ground height at (x,z) or -Infinity if unknown. */
        this.getGroundHeight = null;
        // Body state
        this.velocity = new THREE.Vector3();
        this.yaw = 0;
        this.pitch = 0;
        this.yawRate = 0;
        this.pitchRate = 0;
        this.thrust = 0; // [-1..1], smoothed
        /** The requested speed on the 0..10 scale (negative = reverse). */
        this.setSpeed = 0;
        this.speedKeyHeld = 0; // -1, 0 or 1
        this.speedRepeatTimer = 0;
        this.strafe = 0; // [-1..1], smoothed
        /** Ballast state [-1..1]: positive means rising. */
        this.ballast = 0;
        // Visual state
        this.roll = new Spring();
        this.tilt = new Spring();
        this.lastForwardSpeed = 0;
        this.time = 0;
        this.bobOffset = 0;
        // Input state
        this.actions = {};
        this.mouseDown = false;
        this.mouseDelta = new THREE.Vector2();
        this.lastMouse = new THREE.Vector2();
        // Temporaries
        this._forward = new THREE.Vector3();
        this._right = new THREE.Vector3();
        this._up = new THREE.Vector3();
        this._accel = new THREE.Vector3();
        this._euler = new THREE.Euler(0, 0, 0, "YXZ");
        this._bodyQuat = new THREE.Quaternion();
        this.listeners = [];
        this.camera = camera;
        this.domElement = domElement;
        this.params = __assign({ maxForwardAccel: 12.0, maxReverseAccel: 5.0, maxStrafeAccel: 5.0, boostFactor: 1.8, thrustSpoolRate: 1.2, unitsPerSpeedStep: 2.5, maxSetSpeed: 10, minSetSpeed: -3, speedStepRepeatDelay: 0.35, speedControlGain: 0.8, forwardDragLinear: 0.1, forwardDragQuadratic: 0.01, lateralDragLinear: 1.2, lateralDragQuadratic: 0.05, verticalDragLinear: 0.8, verticalDragQuadratic: 0.04, maxBuoyancyAccel: 5.0, ballastRate: 0.6, ballastAutoTrimRate: 0.25, currentStrength: 0.25, maxYawAccel: 1.4, yawDamping: 1.6, minTurnEffectiveness: 0.35, maxPitchAccel: 0.9, pitchDamping: 1.6, pitchRestoring: 0.35, minPitch: -Math.PI * 0.25, maxPitch: Math.PI * 0.25, mouseSensitivity: 0.004, rollFromYawRate: 0.6, rollFromStrafe: 0.2, tiltFromAccel: 0.006, tiltFromVerticalSpeed: 0.012, inclinationStiffness: 6.0, inclinationDamping: 2.6, idleWobble: 0.012, groundClearance: 3.0, surfaceLevel: -1.0 }, (params || {}));
        this.syncFromCamera();
        this.installListeners();
    }
    /** Take over the current camera orientation as the boat's heading. */
    SubmarineControls.prototype.syncFromCamera = function () {
        this._euler.setFromQuaternion(this.camera.quaternion, "YXZ");
        this.yaw = this._euler.y;
        this.pitch = THREE.MathUtils.clamp(this._euler.x, this.params.minPitch, this.params.maxPitch);
    };
    /** Current speed along the heading (units per second). */
    SubmarineControls.prototype.getForwardSpeed = function () {
        return this.lastForwardSpeed;
    };
    Object.defineProperty(SubmarineControls.prototype, "currentSpeed", {
        /** Current speed along the heading on the set speed scale (0..10, negative = reverse). */
        get: function () {
            return this.lastForwardSpeed / this.params.unitsPerSpeedStep;
        },
        enumerable: false,
        configurable: true
    });
    /** Step the set speed up (+1) or down (-1), clamped to the allowed range. */
    SubmarineControls.prototype.changeSetSpeed = function (steps) {
        this.setSpeed = THREE.MathUtils.clamp(Math.round(this.setSpeed + steps), this.params.minSetSpeed, this.params.maxSetSpeed);
    };
    /** Stepping on press plus auto-repeat while a key is held. */
    SubmarineControls.prototype.updateSetSpeed = function (dt) {
        var dir = this.axis("forward", "backward");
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
    };
    SubmarineControls.prototype.installListeners = function () {
        var _this = this;
        var on = function (target, type, fn) {
            target.addEventListener(type, fn);
            _this.listeners.push([target, type, fn]);
        };
        on(globalThis, "keydown", function (e) {
            if (_this.isTypingTarget(e.target))
                return;
            var action = KEYMAP[e.code];
            if (action) {
                _this.actions[action] = true;
                // Avoid page scrolling with arrows/space
                if (e.code.startsWith("Arrow") || e.code === "Space")
                    e.preventDefault();
            }
        });
        on(globalThis, "keyup", function (e) {
            var action = KEYMAP[e.code];
            if (action)
                _this.actions[action] = false;
        });
        // Release all keys when the window looses focus (otherwise keys get stuck)
        on(globalThis, "blur", function () {
            for (var key in _this.actions)
                _this.actions[key] = false;
            _this.mouseDown = false;
        });
        on(this.domElement, "pointerdown", function (e) {
            if (e.button !== 0)
                return;
            _this.mouseDown = true;
            _this.lastMouse.set(e.clientX, e.clientY);
        });
        on(globalThis, "pointermove", function (e) {
            if (!_this.mouseDown)
                return;
            _this.mouseDelta.x += e.clientX - _this.lastMouse.x;
            _this.mouseDelta.y += e.clientY - _this.lastMouse.y;
            _this.lastMouse.set(e.clientX, e.clientY);
        });
        on(globalThis, "pointerup", function () {
            _this.mouseDown = false;
        });
    };
    SubmarineControls.prototype.isTypingTarget = function (target) {
        var el = target;
        return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
    };
    SubmarineControls.prototype.axis = function (positive, negative) {
        if (!this.enabled)
            return 0;
        return (this.actions[positive] ? 1 : 0) - (this.actions[negative] ? 1 : 0);
    };
    SubmarineControls.prototype.update = function (deltaTime) {
        // Avoid huge jumps after tab switches or breakpoints
        var dt = Math.min(Math.max(deltaTime, 0), 0.1);
        if (dt === 0)
            return;
        var p = this.params;
        this.time += dt;
        // ---- Inputs ----
        this.updateSetSpeed(dt);
        var strafeInput = this.axis("strafeRight", "strafeLeft");
        var turnInput = this.axis("turnLeft", "turnRight");
        var pitchInput = this.axis("pitchUp", "pitchDown");
        var ballastInput = this.axis("rise", "sink");
        var boost = this.enabled && this.actions["boost"] ? p.boostFactor : 1.0;
        // Speed regulator: feed-forward the drag at the target speed plus a
        // proportional correction, expressed as a throttle value.
        var targetSpeed = this.setSpeed * p.unitsPerSpeedStep * boost;
        var holdAccel = p.forwardDragLinear * targetSpeed + p.forwardDragQuadratic * targetSpeed * Math.abs(targetSpeed);
        var wantedAccel = holdAccel + (targetSpeed - this.lastForwardSpeed) * p.speedControlGain;
        // Throttle 1.0 = full motor power; boost allows to exceed it.
        var maxAccel = wantedAccel >= 0 ? p.maxForwardAccel : p.maxReverseAccel;
        var thrustInput = THREE.MathUtils.clamp(wantedAccel / maxAccel, -boost, boost);
        // Motor spool-up/down: approach the requested throttle exponentially
        var spool = 1.0 - Math.exp(-p.thrustSpoolRate * dt);
        this.thrust += (thrustInput - this.thrust) * spool;
        this.strafe += (strafeInput - this.strafe) * spool;
        // Ballast tanks fill/empty gradually, then auto-trim towards neutral
        if (ballastInput !== 0) {
            this.ballast = THREE.MathUtils.clamp(this.ballast + ballastInput * p.ballastRate * dt, -1, 1);
        }
        else {
            this.ballast *= Math.exp(-p.ballastAutoTrimRate * dt);
        }
        // ---- Rotation (yaw/pitch with inertia) ----
        var speedRatio = Math.min(1.0, Math.abs(this.lastForwardSpeed) / 25.0);
        var turnEffectiveness = p.minTurnEffectiveness + (1.0 - p.minTurnEffectiveness) * speedRatio;
        var mouseYaw = 0;
        var mousePitch = 0;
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
        var restoring = pitchInput === 0 && mousePitch === 0 ? -this.pitch * p.pitchRestoring : 0;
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
        var accel = this._accel.set(0, 0, 0);
        var thrustAccel = this.thrust >= 0 ? this.thrust * p.maxForwardAccel : this.thrust * p.maxReverseAccel;
        accel.addScaledVector(this._forward, thrustAccel);
        accel.addScaledVector(this._right, this.strafe * p.maxStrafeAccel);
        // Buoyancy + slow, layered pseudo random currents
        var t = this.time;
        var current = p.currentStrength;
        accel.y += this.ballast * p.maxBuoyancyAccel;
        accel.y += current * (Math.sin(t * 0.37) + 0.5 * Math.sin(t * 0.91 + 1.3));
        accel.x += current * 0.6 * Math.sin(t * 0.23 + 2.1);
        accel.z += current * 0.6 * Math.sin(t * 0.29 + 0.7);
        // Anisotropic drag, evaluated in the body frame
        var vF = this.velocity.dot(this._forward);
        var vR = this.velocity.dot(this._right);
        var vU = this.velocity.dot(this._up);
        accel.addScaledVector(this._forward, -(p.forwardDragLinear * vF + p.forwardDragQuadratic * vF * Math.abs(vF)));
        accel.addScaledVector(this._right, -(p.lateralDragLinear * vR + p.lateralDragQuadratic * vR * Math.abs(vR)));
        accel.addScaledVector(this._up, -(p.verticalDragLinear * vU + p.verticalDragQuadratic * vU * Math.abs(vU)));
        this.velocity.addScaledVector(accel, dt);
        this.camera.position.addScaledVector(this.velocity, dt);
        // ---- Collision with ground and surface (soft) ----
        if (this.getGroundHeight) {
            var ground = this.getGroundHeight(this.camera.position.x, this.camera.position.z);
            var minY = ground + p.groundClearance;
            if (isFinite(minY) && this.camera.position.y < minY) {
                this.camera.position.y += (minY - this.camera.position.y) * Math.min(1.0, 10.0 * dt);
                if (this.velocity.y < 0)
                    this.velocity.y *= -0.3; // Bump off the ground
                this.velocity.x *= 1.0 - Math.min(1.0, 2.0 * dt); // Scraping friction
                this.velocity.z *= 1.0 - Math.min(1.0, 2.0 * dt);
            }
        }
        if (this.camera.position.y > p.surfaceLevel) {
            this.camera.position.y = p.surfaceLevel;
            if (this.velocity.y > 0)
                this.velocity.y = 0;
        }
        // ---- Visual inclination ----
        var forwardAccel = (vF - this.lastForwardSpeed) / dt;
        this.lastForwardSpeed = vF;
        // Bank into turns (more at speed) and lean into the strafe direction
        var rollTarget = this.yawRate * p.rollFromYawRate * (0.3 + 0.7 * speedRatio) - this.strafe * p.rollFromStrafe;
        // Nose up when accelerating, nose down when braking/reversing; rising lifts the nose
        var tiltTarget = THREE.MathUtils.clamp(forwardAccel * p.tiltFromAccel, -0.12, 0.12) + vU * p.tiltFromVerticalSpeed;
        this.roll.update(rollTarget, p.inclinationStiffness, p.inclinationDamping, dt);
        this.tilt.update(tiltTarget, p.inclinationStiffness, p.inclinationDamping, dt);
        // Gentle idle rocking (stronger when slow)
        var wobble = p.idleWobble * (1.0 - 0.6 * speedRatio);
        var wobbleRoll = wobble * (Math.sin(t * 0.7) + 0.4 * Math.sin(t * 1.9 + 0.5));
        var wobblePitch = wobble * 0.6 * (Math.sin(t * 0.53 + 1.1) + 0.3 * Math.sin(t * 1.7));
        // Tiny heave (visual only; removed again before the next physics step)
        this.camera.position.y -= this.bobOffset;
        this.bobOffset = 0.08 * Math.sin(t * 1.1) * (1.0 - 0.5 * speedRatio);
        this.camera.position.y += this.bobOffset;
        this._euler.set(this.pitch + this.tilt.value + wobblePitch, this.yaw, this.roll.value + wobbleRoll, "YXZ");
        this.camera.quaternion.setFromEuler(this._euler);
    };
    SubmarineControls.prototype.dispose = function () {
        for (var _i = 0, _a = this.listeners; _i < _a.length; _i++) {
            var _b = _a[_i], target = _b[0], type = _b[1], fn = _b[2];
            target.removeEventListener(type, fn);
        }
        this.listeners.length = 0;
    };
    return SubmarineControls;
}());
exports.SubmarineControls = SubmarineControls;
//# sourceMappingURL=SubmarineControls.js.map