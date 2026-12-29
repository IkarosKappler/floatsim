"use strict";
/**
 * Creates the HUD data and updates it from the submarine's state once per frame.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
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
exports.HudDataProvider = void 0;
var THREE = __importStar(require("three"));
var HudDataProvider = /** @class */ (function () {
    function HudDataProvider(params, camera, controls, getGroundDepthAt) {
        // Temp objects (avoid allocations per frame)
        this.tmpDirection = new THREE.Vector3();
        this.tmpHorizontal = new THREE.Vector3();
        this.tmpRight = new THREE.Vector3();
        this.camera = camera;
        this.controls = controls;
        this.getGroundDepthAt = getGroundDepthAt;
        this.hudData = {
            depth: camera.position.y,
            groundDepth: 0.0,
            shipRotation: { upAngle: 0.0, rollAngle: 0.0 },
            speed: {
                current: 0.0,
                set: 0.0,
                min: controls.params.minSetSpeed,
                max: controls.params.maxSetSpeed
            },
            pressure: 0.0,
            temperature: 0.0,
            isThermometerDamaged: false,
            batteryCharge: params.getNumber("batteryCharge", 0.75),
            isBatteryDamaged: params.getBoolean("isBatteryDamaged", false),
            isDockingPossible: false,
            isRadiationDanger: params.getBoolean("isRadiationDanger", false),
            isCorrosionDanger: params.getBoolean("isCorrosionDanger", false)
        };
    }
    /** Update all values that are derived from the submarine's state. */
    HudDataProvider.prototype.update = function () {
        var data = this.hudData;
        var position = this.camera.position;
        data.shipRotation.upAngle = this.getShipVerticalInclination();
        data.shipRotation.rollAngle = this.getShipRollInclination();
        data.speed.current = this.controls.currentSpeed;
        data.speed.set = this.controls.setSpeed;
        data.depth = position.y;
        data.groundDepth = this.getGroundDepthAt(position.x, position.z) - data.depth;
        data.pressure = data.depth < 0 ? 1.0 + -0.0981 * data.depth : 0.9998; // Fake some nice overair pressure
        data.temperature = data.depth < 0 ? 4.0 - Math.exp(data.depth / 1000) : 32.0; // Degrees
    };
    /**
     * Get the up/down inclination (pitch) of the ship in radians. Positive means nose up.
     */
    HudDataProvider.prototype.getShipVerticalInclination = function () {
        this.camera.getWorldDirection(this.tmpDirection);
        this.tmpHorizontal.set(this.tmpDirection.x, 0, this.tmpDirection.z);
        var angle = this.tmpDirection.angleTo(this.tmpHorizontal);
        return this.tmpDirection.y < 0 ? -angle : angle;
    };
    /**
     * Get the left/right inclination (bank) of the ship in radians.
     * Measured as the angle between the camera's local right axis and the horizontal plane.
     * Positive means the right side is up.
     */
    HudDataProvider.prototype.getShipRollInclination = function () {
        this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        return Math.asin(THREE.MathUtils.clamp(this.tmpRight.y, -1.0, 1.0));
    };
    return HudDataProvider;
}());
exports.HudDataProvider = HudDataProvider;
//# sourceMappingURL=HudDataProvider.js.map