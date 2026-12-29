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
exports.NavpointsFragment = void 0;
var THREE = __importStar(require("three"));
var Helpers_1 = require("../../utils/Helpers");
var NavpointsFragment = /** @class */ (function () {
    function NavpointsFragment(hudComponent) {
        // Reused temp vector (avoid allocations each frame)
        this.tmpVector = new THREE.Vector3();
        this.hudComponent = hudComponent;
        this.updateSize(this.hudComponent.hudCanvas.width, this.hudComponent.hudCanvas.height);
    }
    /**
     * Compute the HUD position of a navpoint.
     *
     * The position is transformed into camera space first (camera looks along -z there),
     * so points behind the camera can be detected reliably. (A plain `Vector3.project` mirrors
     * points behind the camera through the screen center, which made them appear in front.)
     *
     *  - In front of the camera and inside the HUD fragment bounds: the projected screen position.
     *  - Otherwise: the point where the ray from the screen center towards the object hits the
     *    border of the HUD fragment bounds; it shows the direction to turn to.
     */
    NavpointsFragment.prototype.toScreenPosition = function (_sceneContainer, navPointPosition, camera) {
        // Use the HUD canvas size (the markers are drawn there, in canvas pixels)
        var widthHalf = 0.5 * this.hudComponent.hudCanvas.width;
        var heightHalf = 0.5 * this.hudComponent.hudCanvas.height;
        var bounds = this.currentFragmentBounds;
        var center = bounds.getCenter();
        // Into camera space: x = right, y = up, -z = forward
        camera.updateMatrixWorld();
        var p = this.tmpVector.set(navPointPosition.x, navPointPosition.y, navPointPosition.z);
        p.applyMatrix4(camera.matrixWorldInverse);
        // Perspective scale factors of the projection matrix (x: 1/(aspect*tan(fov/2)), y: 1/tan(fov/2))
        var projX = camera.projectionMatrix.elements[0];
        var projY = camera.projectionMatrix.elements[5];
        // Direction from the screen center towards the object, in screen pixels (canvas y points down).
        // For points in front this is the direction to the projected position (scaled by 1/depth);
        // for points behind it is NOT mirrored, so it still points the way we have to turn.
        var dirX = p.x * projX * widthHalf;
        var dirY = -p.y * projY * heightHalf;
        var depth = -p.z; // > 0 means in front of the camera
        if (depth > camera.near) {
            var screenX_1 = center.x + dirX / depth;
            var screenY_1 = center.y + dirY / depth;
            if (screenX_1 >= bounds.min.x && screenX_1 <= bounds.max.x && screenY_1 >= bounds.min.y && screenY_1 <= bounds.max.y) {
                return { x: screenX_1, y: screenY_1, isVisible: true, direction: { x: dirX, y: dirY } };
            }
        }
        // Outside the view (or behind): project onto the border of the fragment bounds.
        var length = Math.hypot(dirX, dirY);
        if (length < 1e-6) {
            // Exactly behind us: no preferred side, show it at the bottom border.
            dirX = 0;
            dirY = 1;
        }
        else {
            dirX /= length;
            dirY /= length;
        }
        var halfW = bounds.width / 2;
        var halfH = bounds.height / 2;
        var t = Math.min(Math.abs(dirX) > 1e-9 ? halfW / Math.abs(dirX) : Number.POSITIVE_INFINITY, Math.abs(dirY) > 1e-9 ? halfH / Math.abs(dirY) : Number.POSITIVE_INFINITY);
        return { x: center.x + dirX * t, y: center.y + dirY * t, isVisible: false, direction: { x: dirX, y: dirY } };
    };
    NavpointsFragment.prototype.drawNavpoint = function (sceneContainer, navpoint) {
        if (navpoint.isDisabled) {
            return;
        }
        var camera = sceneContainer.camera;
        var distance = Math.sqrt(Math.pow((navpoint.position.x - camera.position.x), 2) +
            Math.pow((navpoint.position.y - camera.position.y), 2) +
            Math.pow((navpoint.position.z - camera.position.z), 2));
        var difference = navpoint.position.y - camera.position.y;
        var screenPos = this.toScreenPosition(sceneContainer, navpoint.position, camera);
        var label = "".concat(navpoint.label, " (").concat(distance.toFixed(1), "m)");
        var heightLabel = " (".concat(difference < 0 ? "﹀" : "︿", " ").concat(difference.toFixed(1), "m)");
        if (screenPos.isVisible) {
            // Navpoint is in visible area: mark the object itself
            this.drawMarkerAt(screenPos, (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 1.0), navpoint.type);
            this.drawLabelAt(screenPos.x, screenPos.y, label);
            this.drawLabelAt(screenPos.x, screenPos.y + 12, heightLabel);
        }
        else {
            // Navpoint is outside the view: mark the screen border in the direction to turn to
            var color = "red";
            this.drawMarkerAt(screenPos, color, navpoint.type);
            this.drawDirectionArrow(screenPos, screenPos.direction, color);
            // Keep the labels inside the fragment (text is drawn to the right of the marker)
            var labelWidth = this.hudComponent.hudBitmap.measureText(label).width + 20;
            var labelX = Math.min(screenPos.x, this.currentFragmentBounds.max.x - labelWidth);
            var labelY = Math.min(Math.max(screenPos.y, this.currentFragmentBounds.min.y + 16), this.currentFragmentBounds.max.y - 12);
            this.drawLabelAt(labelX, labelY, label);
            this.drawLabelAt(labelX, labelY + 12, heightLabel);
        }
    };
    /**
     * Draw a small arrow head next to a border marker, pointing outwards (the direction to turn to).
     */
    NavpointsFragment.prototype.drawDirectionArrow = function (position, direction, color) {
        var ctx = this.hudComponent.hudBitmap;
        var tipDist = 18;
        var baseDist = 10;
        var halfBase = 5;
        var tipX = position.x + direction.x * tipDist;
        var tipY = position.y + direction.y * tipDist;
        var baseX = position.x + direction.x * baseDist;
        var baseY = position.y + direction.y * baseDist;
        // Perpendicular to the direction
        var perpX = -direction.y;
        var perpY = direction.x;
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(baseX + perpX * halfBase, baseY + perpY * halfBase);
        ctx.lineTo(baseX - perpX * halfBase, baseY - perpY * halfBase);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    };
    NavpointsFragment.prototype.drawMarkerAt = function (center, color, navPointType) {
        this.hudComponent.hudBitmap.strokeStyle = color;
        this.hudComponent.hudBitmap.beginPath();
        if (navPointType === "nav") {
            this.hudComponent.hudBitmap.moveTo(center.x + 5, center.y - 5);
            this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y - 5);
            this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y + 5);
            this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y + 5);
            this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y - 5);
        }
        else {
            this.hudComponent.hudBitmap.moveTo(center.x - 5, center.y - 5);
            this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y + 5);
            this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y - 5);
            this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y + 5);
            this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y - 5);
        }
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
    };
    NavpointsFragment.prototype.drawLabelAt = function (x, y, label) {
        this.hudComponent.hudBitmap.beginPath();
        this.hudComponent.hudBitmap.fillText(label, x + 10, y - 8);
        // this.hudComponent.hudBitmap.fill();
        this.hudComponent.hudBitmap.closePath();
    };
    /**
     * @implement RenderableComponent.befoRerender
     */
    NavpointsFragment.prototype.beforeRender = function (sceneContainer, _data, tweakParams) {
        // console.log("[NavpointsFragment] beforeRender");
        this.hudComponent.hudBitmap.save();
        if (tweakParams.highlightHudFragments) {
            var colorStyleBg = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 0.25);
            this.hudComponent.hudBitmap.fillStyle = colorStyleBg;
            this.hudComponent.hudBitmap.fillRect(this.currentFragmentBounds.min.x, this.currentFragmentBounds.min.y, this.currentFragmentBounds.width, this.currentFragmentBounds.height);
        }
        // TODO: buffer color style string in class variable (is rarely changed)
        var colorStrokeStyle = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 1.0);
        this.hudComponent.hudBitmap.strokeStyle = colorStrokeStyle;
        var colorFillStyle = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 0.5);
        this.hudComponent.hudBitmap.fillStyle = colorFillStyle;
        var center = this.currentFragmentBounds.getCenter();
        this.drawMarkerAt(center, colorStrokeStyle, "default");
        for (var i = 0; i < sceneContainer.navpoints.length; i++) {
            this.drawNavpoint(sceneContainer, sceneContainer.navpoints[i]);
        }
        this.hudComponent.hudBitmap.restore();
    };
    /**
     * @implement RenderableComponent.renderFragment
     */
    NavpointsFragment.prototype.renderFragment = function (_renderer) {
        // NOOP
    };
    /**
     * @implement RenderableComponent.updateSize
     */
    NavpointsFragment.prototype.updateSize = function (width, height) {
        // TODO: use params here
        console.log("[NavpointsFragment] Resized", this.hudComponent.hudCanvas.width);
        // When the viewport sizes changes then then the HUD fragment bounds
        // need to be re-calculated as well.
        // Use 10% safe area from the frame borders
        var safeAreaPct = 0.1;
        this.currentFragmentBounds = new Helpers_1.Bounds2Immutable(width * safeAreaPct, height * safeAreaPct, width * (1.0 - 2 * safeAreaPct), height * (1.0 - 2 * safeAreaPct));
    };
    return NavpointsFragment;
}());
exports.NavpointsFragment = NavpointsFragment;
//# sourceMappingURL=NavpointsFragment.js.map