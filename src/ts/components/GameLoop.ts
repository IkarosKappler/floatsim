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

import * as THREE from "three";

export interface FrameInfo {
  /** Seconds since the last frame. */
  readonly deltaTime: number;
  /** Seconds since the clock was started. */
  readonly elapsedTime: number;
}

export type FrameCallback = (frame: FrameInfo) => void;

export class GameLoop {
  private readonly clock: THREE.Clock;
  private readonly isActive: () => boolean;
  private readonly systems: Array<{ name: string; update: FrameCallback }> = [];
  private isStarted: boolean = false;

  /**
   * @param {THREE.Clock} clock - The shared clock.
   * @param {() => boolean} isActive - Frames are skipped while this returns false (the loop keeps running).
   */
  constructor(clock: THREE.Clock, isActive: () => boolean) {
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
  add(name: string, update: FrameCallback): GameLoop {
    this.systems.push({ name, update });
    return this;
  }

  /** Start the loop (only the first call has an effect). */
  start() {
    if (this.isStarted) {
      return;
    }
    this.isStarted = true;
    // Do not count the time before the start as the first frame's time step.
    this.clock.getDelta();
    const frame = () => {
      if (this.isActive()) {
        const deltaTime = this.clock.getDelta();
        const info: FrameInfo = { deltaTime, elapsedTime: this.clock.elapsedTime };
        for (let i = 0; i < this.systems.length; i++) {
          this.systems[i].update(info);
        }
      } else {
        // Discard the inactive time: otherwise the first frame after resuming would
        // get the whole pause as its time step.
        this.clock.getDelta();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
