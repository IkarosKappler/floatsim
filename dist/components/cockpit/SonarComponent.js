"use strict";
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
exports.SonarComponent = void 0;
var THREE = __importStar(require("three"));
var Helpers_1 = require("../../utils/Helpers");
var constants_1 = require("../constants");
/**
 * A sonar component for the cockpit.
 * This is not a HUD component.
 *
 * Two modes:
 *  - Sonar on (tweakParams.sonarEnabled): shows a miniature of the surrounding sea floor.
 *    A square grid of `sonarDensity x sonarDensity` points with half edge length `sonarRange`
 *    (world units) around the submarine is sampled from the terrain and scaled into the
 *    sonar box. The miniature is rotated with the ship's heading (forward = away from the
 *    viewer) and tilted, so it is seen from above at an angle. Points are colored by their
 *    height relative to the submarine; ground above the sub's level is shown in red.
 *    The sea floor is measured by a rotating beam: each frame only the points inside the
 *    sector the beam passed since the last frame are re-measured, one full sweep takes
 *    `sonarSweepTime` seconds (independent of the frame rate). Points
 *    light up when the beam passes and fade until the next pass. Each measured point keeps
 *    its world position, so it moves correctly with the sub between two sweeps.
 *  - Sonar off: the points are arranged on an idle sphere.
 *
 * @author   Ikaros Kappler
 * @date     2023-04-14
 * @modified 2026-12-29 Added the sea floor miniature (sonarRange, sonarDensity) and the on/off mode.
 * @modified 2026-12-29 Added the rotating scan beam (sonarScanFrames).
 * @modified 2026-12-29 The sweep is time-based now (sonarSweepTime in seconds).
 * @version  1.3.0
 */
var SonarComponent = /** @class */ (function () {
    function SonarComponent(cockpitScene, width, height) {
        /** Number of points the current geometry can hold. */
        this.capacity = 0;
        // Measured samples, one slot per grid cell (world coordinates; scan time -1 = not measured yet)
        this.slotDensity = 0;
        this.slotWorldX = new Float32Array(0);
        this.slotWorldZ = new Float32Array(0);
        this.slotGroundY = new Float32Array(0);
        this.slotScanTime = new Float64Array(0);
        /** Current beam angle (radians, in the world x-z plane, measured from +x towards +z). */
        this.sweepAngle = 0;
        /** Elapsed time (seconds) of the last scan, null before the first scan. */
        this.lastScanTime = null;
        // Temp objects (avoid allocations per frame)
        this.tmpDirection = new THREE.Vector3();
        this.tmpQuatYaw = new THREE.Quaternion();
        this.tmpQuatTilt = new THREE.Quaternion();
        this.tmpMatrix = new THREE.Matrix4();
        this.cockpitScene = cockpitScene;
        this.sphereDimension = { vertical: 16, horizontal: 16 };
        var boxSize = 92.0;
        this.containingBox = new THREE.Box3(new THREE.Vector3(-boxSize / 2.0, -boxSize / 2.0, -boxSize / 2.0), new THREE.Vector3(boxSize / 2.0, boxSize / 2.0, boxSize / 2.0));
        this.containingBoxSize = (0, Helpers_1.bounds2size)(this.containingBox);
        this.pointsMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            vertexColors: true,
            transparent: true,
            // Points without a measure have alpha 0: discard them, so they do not write depth and hide others.
            // (Do not disable depthWrite: the cockpit plane is drawn after the points and would cover them.)
            alphaTest: 0.01,
            side: THREE.DoubleSide,
            size: 2.0
        });
        this.pointsGeometry = new THREE.BufferGeometry();
        this.points = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
        // The point positions change every frame, but three.js computes the bounding sphere only once
        // (and it was computed before any sample was measured). Never cull the sonar points.
        this.points.frustumCulled = false;
        // The cockpit plane is a transparent object attached to the camera, so three.js sorts it as the
        // nearest one and draws it last. Draw the sonar after it.
        this.points.renderOrder = 1;
        this.ensureCapacity(this.sphereDimension.vertical * this.sphereDimension.horizontal);
        this.subMarker = SonarComponent.makeSubMarker();
        this.sweepLine = SonarComponent.makeSweepLine();
        this.sonarGroup = new THREE.Group();
        this.contentGroup = new THREE.Group();
        this.contentGroup.add(this.points);
        this.contentGroup.add(this.subMarker);
        this.contentGroup.add(this.sweepLine);
        this.sonarGroup.add(this.contentGroup);
        this.initVisualBox();
        this.cockpitScene.cockpitScene.add(this.sonarGroup);
        this.updatePositionsToSphere();
        this.updateSize(width, height);
    }
    /** A small triangle at the center of the miniature, pointing forward (-z). */
    SonarComponent.makeSubMarker = function () {
        var geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -4, 2.5, 0, 3, -2.5, 0, 3], 3));
        return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: 0x00ff88 }));
    };
    /** The beam: a line from the center to the border of the miniature (updated each frame). */
    SonarComponent.makeSweepLine = function () {
        var geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
        return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.6 }));
    };
    SonarComponent.prototype.initVisualBox = function () {
        var visualBoxGeometry = new THREE.BoxGeometry(this.containingBoxSize.width, this.containingBoxSize.height, this.containingBoxSize.depth);
        var visualBox = new THREE.Mesh(visualBoxGeometry);
        var boxHelper = new THREE.BoxHelper(visualBox, 0x888888);
        // The box is part of the rotated content, so it shows the orientation of the miniature.
        this.contentGroup.add(boxHelper);
    };
    /**
     * Make sure the points geometry can hold `count` points and draws exactly `count` points.
     * A new geometry is created if the capacity is too small (GPU buffers cannot grow).
     */
    SonarComponent.prototype.ensureCapacity = function (count) {
        if (count > this.capacity) {
            var oldGeometry = this.pointsGeometry;
            this.pointsGeometry = new THREE.BufferGeometry();
            this.pointsGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
            this.pointsGeometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
            this.points.geometry = this.pointsGeometry;
            oldGeometry.dispose();
            this.capacity = count;
        }
        this.pointsGeometry.setDrawRange(0, count);
    };
    /** (Re-)allocate the sample slots if the density changed. */
    SonarComponent.prototype.ensureSlots = function (density) {
        if (density === this.slotDensity) {
            return;
        }
        var count = density * density;
        this.slotWorldX = new Float32Array(count);
        this.slotWorldZ = new Float32Array(count);
        this.slotGroundY = new Float32Array(count);
        this.slotScanTime = new Float64Array(count).fill(-1);
        this.slotDensity = density;
    };
    /**
     * Advance the scan beam, re-measure the sea floor inside the beam's sector and write
     * the miniature of all measured samples into the points geometry.
     */
    SonarComponent.prototype.scanMap = function (sceneContainer, sonarRange, sonarDensity, sonarSweepTime) {
        var density = Math.max(2, Math.round(sonarDensity));
        var range = Math.max(1.0, sonarRange);
        var sweepTime = Math.max(0.0, sonarSweepTime);
        // Read the clock's time without calling getDelta()/getElapsedTime(): those would
        // reset the clock and steal time from the main render loop.
        var now = sceneContainer.clock.elapsedTime;
        var deltaTime = this.lastScanTime === null ? 0.0 : Math.max(0.0, now - this.lastScanTime);
        this.lastScanTime = now;
        var count = density * density;
        this.ensureCapacity(count);
        this.ensureSlots(density);
        var positions = this.pointsGeometry.attributes.position.array;
        var colors = this.pointsGeometry.attributes.color.array;
        var subPosition = sceneContainer.camera.position;
        var halfBox = this.containingBoxSize.width / 2.0;
        var halfBoxHeight = this.containingBoxSize.height / 2.0;
        // World units -> sonar box units
        var scale = halfBox / range;
        // Grid step in world units. The grid is snapped to world positions (not to the sub),
        // so the points stay fixed on the ground and scroll smoothly while the sub moves.
        var step = (2.0 * range) / (density - 1);
        var startX = Math.floor((subPosition.x - range) / step) * step;
        var startZ = Math.floor((subPosition.z - range) / step) * step;
        var color = new THREE.Color();
        // The beam sector of this frame (the angle the beam passed since the last frame):
        // [sweepStart, sweepStart + sweepDelta). A full circle (or more) re-scans everything.
        var isFullScan = sweepTime <= 0.0 || deltaTime >= sweepTime;
        var sweepDelta = isFullScan ? constants_1.TAU : (deltaTime / sweepTime) * constants_1.TAU;
        var sweepStart = this.sweepAngle;
        for (var row = 0; row < density; row++) {
            for (var col = 0; col < density; col++) {
                var index = row * density + col;
                // --- Measure: only the grid cells inside the beam sector ---
                var gridX = startX + col * step;
                var gridZ = startZ + row * step;
                var isInSector = isFullScan;
                if (!isInSector) {
                    var angle = Math.atan2(gridZ - subPosition.z, gridX - subPosition.x) - sweepStart;
                    angle = ((angle % constants_1.TAU) + constants_1.TAU) % constants_1.TAU; // Normalize to [0, TAU)
                    isInSector = angle < sweepDelta;
                }
                if (isInSector) {
                    this.slotWorldX[index] = gridX;
                    this.slotWorldZ[index] = gridZ;
                    this.slotGroundY[index] = sceneContainer.getGroundDepthAt(gridX, gridZ);
                    this.slotScanTime[index] = now;
                }
                // --- Display: every measured sample, relative to the current sub position ---
                var scanTime = this.slotScanTime[index];
                var groundY = this.slotGroundY[index];
                var relX = this.slotWorldX[index] - subPosition.x;
                var relZ = this.slotWorldZ[index] - subPosition.z;
                var isInRange = Math.abs(relX) <= range && Math.abs(relZ) <= range;
                var hasMeasure = scanTime >= 0 && isInRange && isFinite(groundY);
                var relY = hasMeasure ? groundY - subPosition.y : -range;
                positions[index * 3] = relX * scale;
                positions[index * 3 + 1] = THREE.MathUtils.clamp(relY * scale, -halfBoxHeight, halfBoxHeight);
                positions[index * 3 + 2] = relZ * scale;
                if (relY > 0) {
                    color.copy(SonarComponent.COLOR_ABOVE);
                }
                else {
                    // 0 at the sub's level, 1 at (range/2) below
                    var t = THREE.MathUtils.clamp(-relY / (range * 0.5), 0.0, 1.0);
                    color.copy(SonarComponent.COLOR_NEAR).lerp(SonarComponent.COLOR_FAR, t);
                }
                // Afterglow: bright when the beam just passed, fading until the next pass
                var age = sweepTime <= 0.0 ? 0.0 : Math.min(1.0, (now - scanTime) / sweepTime);
                var glow = 1.0 - 0.65 * age;
                // Fade out towards the border of the range a little
                var edge = Math.max(Math.abs(relX), Math.abs(relZ)) / range;
                colors[index * 4] = color.r;
                colors[index * 4 + 1] = color.g;
                colors[index * 4 + 2] = color.b;
                colors[index * 4 + 3] = hasMeasure ? glow * (1.0 - 0.5 * THREE.MathUtils.smoothstep(edge, 0.7, 1.0)) : 0.0;
            }
        }
        this.pointsGeometry.attributes.position.needsUpdate = true;
        this.pointsGeometry.attributes.color.needsUpdate = true;
        // Advance the beam and draw it at its leading edge
        this.sweepAngle = (sweepStart + sweepDelta) % constants_1.TAU;
        var sweepPositions = this.sweepLine.geometry.attributes.position;
        sweepPositions.setXYZ(1, Math.cos(this.sweepAngle) * halfBox, 0, Math.sin(this.sweepAngle) * halfBox);
        sweepPositions.needsUpdate = true;
        this.sweepLine.visible = sweepTime > 0.0;
    };
    /**
     * Idle mode (sonar off): arrange the points on a sphere.
     */
    SonarComponent.prototype.updatePositionsToSphere = function () {
        var count = this.sphereDimension.vertical * this.sphereDimension.horizontal;
        this.ensureCapacity(count);
        var boxCenter = this.containingBox.getCenter(new THREE.Vector3());
        var boxSize = (0, Helpers_1.bounds2size)(this.containingBox);
        var positions = this.pointsGeometry.attributes.position.array;
        var colors = this.pointsGeometry.attributes.color.array;
        var position = new THREE.Vector3();
        // Polar south at -PI/2, polar north at +PI/2
        for (var v = 0; v < this.sphereDimension.vertical; v++) {
            var polar = -Math.PI / 2.0 + Math.PI * (v / this.sphereDimension.vertical);
            for (var h = 0; h < this.sphereDimension.horizontal; h++) {
                var phi = (constants_1.TAU / this.sphereDimension.horizontal) * h;
                var index = v * this.sphereDimension.horizontal + h;
                position.set(boxCenter.x + boxSize.width / 2.0, boxCenter.y, boxCenter.z);
                (0, Helpers_1.rotateVertZ)(position, polar, boxCenter);
                (0, Helpers_1.rotateVertY)(position, phi, boxCenter);
                positions[index * 3] = position.x;
                positions[index * 3 + 1] = position.y;
                positions[index * 3 + 2] = position.z;
                colors[index * 4] = SonarComponent.COLOR_IDLE.r;
                colors[index * 4 + 1] = SonarComponent.COLOR_IDLE.g;
                colors[index * 4 + 2] = SonarComponent.COLOR_IDLE.b;
                colors[index * 4 + 3] = 1.0;
            }
        }
        this.pointsGeometry.attributes.position.needsUpdate = true;
        this.pointsGeometry.attributes.color.needsUpdate = true;
    };
    /**
     * @implement RenderableComponent.befoRerender
     */
    SonarComponent.prototype.beforeRender = function (sceneContainer, _data, tweakParams) {
        // Apply tweak params
        this.sonarGroup.position.x = SonarComponent.DEFAULT_OFFSET.x + tweakParams.sonarX;
        this.sonarGroup.position.y = SonarComponent.DEFAULT_OFFSET.y + tweakParams.sonarY;
        this.sonarGroup.position.z = SonarComponent.DEFAULT_OFFSET.z + tweakParams.sonarZ;
        if (tweakParams.sonarEnabled) {
            // Rotate by the heading only (forward = -z, away from the viewer), then tilt so
            // the miniature is seen from above at an angle.
            sceneContainer.camera.getWorldDirection(this.tmpDirection);
            var yaw = Math.atan2(-this.tmpDirection.x, -this.tmpDirection.z);
            this.tmpQuatYaw.setFromAxisAngle(SonarComponent.AXIS_Y, -yaw);
            this.tmpQuatTilt.setFromAxisAngle(SonarComponent.AXIS_X, SonarComponent.VIEW_TILT);
            this.contentGroup.quaternion.copy(this.tmpQuatTilt).multiply(this.tmpQuatYaw);
            this.subMarker.visible = true;
            // The sub marker always points forward: undo the heading rotation for it.
            this.subMarker.quaternion.setFromAxisAngle(SonarComponent.AXIS_Y, yaw);
            this.scanMap(sceneContainer, tweakParams.sonarRange, tweakParams.sonarDensity, tweakParams.sonarSweepTime);
        }
        else {
            // Idle sphere: rotate like a compass with the full inverse camera rotation
            this.tmpMatrix.copy(sceneContainer.camera.matrixWorld).invert();
            this.contentGroup.setRotationFromMatrix(this.tmpMatrix);
            this.subMarker.visible = false;
            this.sweepLine.visible = false;
            this.updatePositionsToSphere();
        }
    };
    /**
     * @implement RenderableComponent.renderFragment
     */
    SonarComponent.prototype.renderFragment = function (_renderer) {
        // NOOP (nothing to render here)
        // The sonar just updates its point matrix
    };
    /**
     * @implement RenderableComponent.updateSize
     */
    SonarComponent.prototype.updateSize = function (_width, height) {
        // Default place sonar 50 pixels from lower border
        SonarComponent.DEFAULT_OFFSET.y = -height / 4.0 - 50;
    };
    SonarComponent.DEFAULT_OFFSET = { x: 0, y: 0.0, z: -25.0 };
    /** Tilt of the miniature (radians): 0 = seen from the side, PI/2 = seen from straight above. */
    SonarComponent.VIEW_TILT = Math.PI * 0.22;
    SonarComponent.AXIS_X = new THREE.Vector3(1, 0, 0);
    SonarComponent.AXIS_Y = new THREE.Vector3(0, 1, 0);
    // Colors for the height coding
    SonarComponent.COLOR_NEAR = new THREE.Color(1.0, 0.85, 0.35); // Ground near the sub's level
    SonarComponent.COLOR_FAR = new THREE.Color(0.0, 0.45, 0.55); // Ground far below
    SonarComponent.COLOR_ABOVE = new THREE.Color(1.0, 0.25, 0.15); // Ground above the sub's level (obstacle!)
    SonarComponent.COLOR_IDLE = new THREE.Color(0.75, 0.75, 0.75);
    return SonarComponent;
}());
exports.SonarComponent = SonarComponent;
//# sourceMappingURL=SonarComponent.js.map