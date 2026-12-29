"use strict";
/**
 * The main loop: reads the clock exactly once per frame and passes the same time step
 * to all registered systems, in the order they were added.
 *
 * Systems must never call `clock.getDelta()` or `clock.getElapsedTime()` themselves:
 * both reset the shared clock and would shorten the time step of everybody else.
 * Use the `FrameInfo` passed to the callbacks (or `clock.elapsedTime`) instead.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameLoop = void 0;
var GameLoop = /** @class */ (function () {
    /**
     * @param {THREE.Clock} clock - The shared clock.
     * @param {() => boolean} isActive - Frames are skipped while this returns false (the loop keeps running).
     */
    function GameLoop(clock, isActive) {
        this.systems = [];
        this.isStarted = false;
        this.clock = clock;
        this.isActive = isActive;
    }
    /**
     * Register a system. Systems are updated in the order they were added.
     *
     * @param {string} name - A name for debugging.
     * @param {FrameCallback} update - Called once per frame.
     * @returns {GameLoop} this, for chaining.
     */
    GameLoop.prototype.add = function (name, update) {
        this.systems.push({ name: name, update: update });
        return this;
    };
    /** Start the loop (only the first call has an effect). */
    GameLoop.prototype.start = function () {
        var _this = this;
        if (this.isStarted) {
            return;
        }
        this.isStarted = true;
        // Do not count the time before the start as the first frame's time step.
        this.clock.getDelta();
        var frame = function () {
            if (_this.isActive()) {
                var deltaTime = _this.clock.getDelta();
                var info = { deltaTime: deltaTime, elapsedTime: _this.clock.elapsedTime };
                for (var i = 0; i < _this.systems.length; i++) {
                    _this.systems[i].update(info);
                }
            }
            else {
                // Discard the inactive time: otherwise the first frame after resuming would
                // get the whole pause as its time step.
                _this.clock.getDelta();
            }
            requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
    };
    return GameLoop;
}());
exports.GameLoop = GameLoop;
//# sourceMappingURL=GameLoop.js.map