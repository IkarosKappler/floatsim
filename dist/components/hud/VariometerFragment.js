"use strict";
/**
 * @author  Ikaros Kappler
 * @date    2023-03-26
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
exports.VariometerFragment = void 0;
var THREE = __importStar(require("three"));
var Helpers_1 = require("../../utils/Helpers");
var VariometerFragment = /** @class */ (function () {
    function VariometerFragment(hudComponent) {
        this.loopCounter = 0;
        this.hudComponent = hudComponent;
        // Initialize the current bounds
        this.updateSize(this.hudComponent.hudCanvas.width, this.hudComponent.hudCanvas.height);
    }
    /**
     * @implement RenderableComponent.befoRerender
     */
    VariometerFragment.prototype.beforeRender = function (_sceneContainer, hudData, tweakParams) {
        // Calculate the current view angle
        var angle = hudData.shipRotation.upAngle;
        // Define the upper and the lower bounds for the displayed value
        var MAX_ANGLE = Math.PI / 2.0;
        var MIN_ANGLE = -Math.PI / 2.0;
        // Determine the percentage of the current value in the valid range
        var anglePct = (angle / (MAX_ANGLE - MIN_ANGLE)) * 2.0;
        // Calculate the (relative) vertical offset to draw the value at inside the HUD fragment
        var zeroOffsetV = this.currentHudBounds.height * (0.5 + anglePct);
        // TODO: as global?
        var triangleSize = {
            height: this.currentHudBounds.height / 20.0,
            width: this.currentHudBounds.height / 40.0
        };
        // if (this.loopCounter++ < 20) {
        //   console.log("angle", angle * RAD2DEG, "anglePct", anglePct, "zeroOffsetV", zeroOffsetV);
        // }
        if (tweakParams.highlightHudFragments) {
            var colorStyleBg = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 0.25);
            this.hudComponent.hudBitmap.fillStyle = colorStyleBg;
            this.hudComponent.hudBitmap.fillRect(this.outerHudBounds.min.x, this.outerHudBounds.min.y, this.outerHudBounds.width, this.outerHudBounds.height);
        }
        // Left half: speed scale
        this.drawSpeedScale(hudData, triangleSize, tweakParams.lineHeight);
        // Right half: pitch scale
        this.hudComponent.hudBitmap.save();
        // TODO: buffer color style string in class variable (is rarely changed)
        // Apply a clipping rect!
        this.hudComponent.hudBitmap.rect(this.currentHudBounds.min.x, this.currentHudBounds.min.y, this.currentHudBounds.width, this.currentHudBounds.height);
        this.hudComponent.hudBitmap.clip();
        var colorStyle = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 1.0);
        this.hudComponent.hudBitmap.strokeStyle = colorStyle;
        this.hudComponent.hudBitmap.beginPath();
        this.drawScale(triangleSize);
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
        // Draw Zero
        if (zeroOffsetV < 0) {
            this.drawZeroAt(0, triangleSize);
        }
        else if (zeroOffsetV >= this.currentHudBounds.height) {
            this.drawZeroAt(this.currentHudBounds.max.y, triangleSize);
        }
        else {
            this.drawZeroAt(zeroOffsetV, triangleSize);
        }
        // Draw upper
        var stepValue = 15.0;
        var mainStep = this.currentHudBounds.height / 6;
        this.hudComponent.hudBitmap.strokeStyle = colorStyle;
        this.hudComponent.hudBitmap.fillStyle = colorStyle;
        this.drawRulerSteps(-mainStep, stepValue, zeroOffsetV, triangleSize, tweakParams.lineHeight);
        var colorWarningStyle = (0, Helpers_1.getColorStyle)(this.hudComponent.warningColor, 1.0);
        this.hudComponent.hudBitmap.strokeStyle = colorWarningStyle;
        this.hudComponent.hudBitmap.fillStyle = colorWarningStyle;
        this.drawRulerSteps(mainStep, -stepValue, zeroOffsetV, triangleSize, tweakParams.lineHeight);
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
        this.hudComponent.hudBitmap.restore();
    };
    /**
     * Draw a fixed vertical speed scale [min, 0, max] in the left half of the fragment.
     * Max is at the top, min at the bottom. A bar is filled from 0 to the current speed,
     * a triangle points at the current speed and a small bracket marks the set speed.
     */
    VariometerFragment.prototype.drawSpeedScale = function (hudData, triangleSize, lineHeight) {
        var ctx = this.hudComponent.hudBitmap;
        var bounds = this.speedHudBounds;
        var _a = hudData.speed, min = _a.min, max = _a.max;
        if (max <= min) {
            return;
        }
        // Leave some vertical padding so the labels at min/max are not cut off.
        var padV = Math.max(lineHeight, bounds.height * 0.05);
        var top = bounds.min.y + padV;
        var bottom = bounds.max.y - padV;
        var valueToY = function (value) {
            var v = THREE.MathUtils.clamp(value, min, max);
            return bottom - ((v - min) / (max - min)) * (bottom - top);
        };
        // The scale line sits at the right side of the left half; ticks and labels go to the left.
        var lineX = bounds.max.x - triangleSize.width - 6;
        var zeroY = valueToY(0);
        var primaryColor = (0, Helpers_1.getColorStyle)(this.hudComponent.primaryColor, 1.0);
        var warningColor = (0, Helpers_1.getColorStyle)(this.hudComponent.warningColor, 1.0);
        ctx.save();
        ctx.lineWidth = 1;
        // Vertical scale line
        ctx.strokeStyle = primaryColor;
        ctx.beginPath();
        ctx.moveTo(lineX, valueToY(max));
        ctx.lineTo(lineX, valueToY(min));
        ctx.stroke();
        // Ticks on every integer step; long ticks + labels at min, 0, max and every 5th step.
        ctx.fillStyle = primaryColor;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (var v = Math.ceil(min); v <= Math.floor(max); v++) {
            var y = valueToY(v);
            var isMajor = v === 0 || v === Math.ceil(min) || v === Math.floor(max) || v % 5 === 0;
            var tickLength = isMajor ? 12 : 6;
            ctx.strokeStyle = v < 0 ? warningColor : primaryColor;
            ctx.beginPath();
            ctx.moveTo(lineX, y);
            ctx.lineTo(lineX - tickLength, y);
            ctx.stroke();
            if (isMajor) {
                ctx.fillStyle = v < 0 ? warningColor : primaryColor;
                ctx.fillText("".concat(v), lineX - tickLength - 3, y);
            }
        }
        // Emphasize the zero line
        ctx.strokeStyle = "rgb(255,255,255)";
        ctx.beginPath();
        ctx.moveTo(lineX - 14, zeroY);
        ctx.lineTo(lineX + 4, zeroY);
        ctx.stroke();
        // Bar from 0 to the current speed (right of the scale line)
        var currentY = valueToY(hudData.speed.current);
        var barWidth = 4;
        ctx.fillStyle = (0, Helpers_1.getColorStyle)(hudData.speed.current < 0 ? this.hudComponent.warningColor : this.hudComponent.primaryColor, 0.5);
        ctx.fillRect(lineX + 1, Math.min(zeroY, currentY), barWidth, Math.abs(zeroY - currentY));
        // Set speed marker: a small bracket on the right of the bar
        var setY = valueToY(hudData.speed.set);
        ctx.strokeStyle = hudData.speed.set < 0 ? warningColor : primaryColor;
        ctx.beginPath();
        ctx.moveTo(lineX + 1, setY);
        ctx.lineTo(lineX + barWidth + 4, setY);
        ctx.lineTo(lineX + barWidth + 4, setY - 3);
        ctx.moveTo(lineX + barWidth + 4, setY);
        ctx.lineTo(lineX + barWidth + 4, setY + 3);
        ctx.stroke();
        // Current speed pointer: a triangle pointing left at the scale line
        ctx.fillStyle = hudData.speed.current < 0 ? warningColor : primaryColor;
        ctx.beginPath();
        ctx.moveTo(lineX + 1, currentY);
        ctx.lineTo(lineX + 1 + triangleSize.width, currentY - triangleSize.height / 2);
        ctx.lineTo(lineX + 1 + triangleSize.width, currentY + triangleSize.height / 2);
        ctx.closePath();
        ctx.fill();
        // Numeric readout of the current speed below the scale
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(hudData.speed.current.toFixed(1), lineX, bounds.max.y - padV + 4);
        ctx.restore();
    };
    VariometerFragment.prototype.drawRulerSteps = function (mainStepPixels, stepValue, zeroOffsetV, triangleSize, lineHeight) {
        // var mainStep = this.currentHudBounds.height / 8.0;
        this.hudComponent.hudBitmap.beginPath();
        var offsetV = zeroOffsetV;
        while (offsetV >= 0 && offsetV < this.currentHudBounds.height) {
            offsetV += mainStepPixels;
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + offsetV);
            // second step (A)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.3333);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.3333);
            // second step (B)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.6666);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.6666);
            // Third step (first)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.1667);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 8, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.1667);
            // Third step (second)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.5);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 8, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.5);
            // Third step (third)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.6667);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 8, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.6667);
            // Third step (fourth)
            this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.8333);
            this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 8, this.currentHudBounds.min.y + offsetV - mainStepPixels * 0.8333);
        } // END while
        this.hudComponent.hudBitmap.closePath();
        this.hudComponent.hudBitmap.stroke();
        var i = 0;
        offsetV = zeroOffsetV;
        while (offsetV >= 0 && offsetV < this.currentHudBounds.height) {
            offsetV += mainStepPixels;
            i++;
            this.hudComponent.hudBitmap.fillText("".concat(i * stepValue, "\u00B0"), this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + offsetV + lineHeight / 2);
        }
    };
    VariometerFragment.prototype.drawZeroAt = function (zeroOffsetV, triangleSize) {
        // const colorStyle = getColorStyle(this.hudComponent.primaryColor, 1.0);
        var colorStyle = "rgb(255,255,255)";
        this.hudComponent.hudBitmap.strokeStyle = colorStyle;
        this.hudComponent.hudBitmap.beginPath();
        this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y + zeroOffsetV);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 22, this.currentHudBounds.min.y + zeroOffsetV);
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
        // const colorStyleSecondary = getColorStyle(this.hudComponent.warningColor, 1.0);
        // this.hudComponent.hudBitmap.strokeStyle = colorStyleSecondary;
        this.hudComponent.hudBitmap.beginPath();
        // Diagonal
        this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + zeroOffsetV - 6);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16 + 12, this.currentHudBounds.min.y + zeroOffsetV + 6);
        // Diagonal
        this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16 + 12, this.currentHudBounds.min.y + zeroOffsetV - 6);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1 + 16, this.currentHudBounds.min.y + zeroOffsetV + 6);
        this.hudComponent.hudBitmap.stroke();
        this.hudComponent.hudBitmap.closePath();
    };
    VariometerFragment.prototype.drawScale = function (triangleSize) {
        // Draw vertical left line
        this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.min.y);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width + 1, this.currentHudBounds.max.y);
        // Draw center indicator
        this.hudComponent.hudBitmap.moveTo(this.currentHudBounds.min.x + triangleSize.width, this.currentHudBounds.min.y + this.currentHudBounds.height / 2.0);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x, this.currentHudBounds.min.y + this.currentHudBounds.height / 2.0 + triangleSize.height / 2);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x, this.currentHudBounds.min.y + this.currentHudBounds.height / 2.0 - triangleSize.height / 2);
        this.hudComponent.hudBitmap.lineTo(this.currentHudBounds.min.x + triangleSize.width, this.currentHudBounds.min.y + this.currentHudBounds.height / 2.0);
    };
    /**
     * @implement RenderableComponent.renderFragment
     */
    VariometerFragment.prototype.renderFragment = function (_renderer) {
        // NOOP
    };
    /**
     * @implement RenderableComponent.updateSize
     */
    VariometerFragment.prototype.updateSize = function (viewportWidth, viewportHeight) {
        console.log("[VariometerFragment] Resized", viewportWidth);
        // When the viewport sizes changes then then the HUD fragment bounds
        // need to be re-calculated as well.
        // Use one third of the total viewport height for this HUD fragment.
        var hudHeight = viewportHeight / 3.0;
        // Width of one half (speed scale on the left, pitch scale on the right)
        var halfWidth = hudHeight / 4.0;
        // Place at least 30 pixel from right border (the right edge stays where it was;
        // the fragment grows to the left).
        var pitchX = Math.min(viewportWidth - halfWidth - 30, viewportWidth - halfWidth - viewportWidth / 100);
        var y = (viewportHeight - hudHeight) / 2.0;
        this.currentHudBounds = new Helpers_1.Bounds2Immutable({ x: pitchX, y: y, width: halfWidth, height: hudHeight });
        this.speedHudBounds = new Helpers_1.Bounds2Immutable({ x: pitchX - halfWidth, y: y, width: halfWidth, height: hudHeight });
        this.outerHudBounds = new Helpers_1.Bounds2Immutable({ x: pitchX - halfWidth, y: y, width: 2 * halfWidth, height: hudHeight });
    };
    return VariometerFragment;
}());
exports.VariometerFragment = VariometerFragment;
//# sourceMappingURL=VariometerFragment.js.map