import * as THREE from "three";
import { HUDData, ISceneContainer, TweakParams } from "../interfaces";
import { CockpitScene } from "./CockpitScene";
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
 *    The sea floor is re-measured progressively, depending on `sonarMode`:
 *     - "sweep": a rotating beam; each frame only the points inside the sector the beam
 *       passed since the last frame are re-measured. One full turn takes `sonarSweepTime` seconds.
 *     - "ping": a ring expanding from the sub to the corners of the range; each frame only the
 *       points the ring passed since the last frame are re-measured. One ping takes
 *       `sonarPingTime` seconds, then the next ping starts at the center.
 *    Both are time-based (independent of the frame rate). Points light up when they are
 *    measured and fade until the next pass. Each measured point keeps its world position,
 *    so it moves correctly with the sub between two passes.
 *  - Sonar off: the points are arranged on an idle sphere.
 *
 * @author   Ikaros Kappler
 * @date     2023-04-14
 * @modified 2026-12-29 Added the sea floor miniature (sonarRange, sonarDensity) and the on/off mode.
 * @modified 2026-12-29 Added the rotating scan beam (sonarScanFrames).
 * @modified 2026-12-29 The sweep is time-based now (sonarSweepTime in seconds).
 * @modified 2026-12-29 Added the "ping" mode (sonarMode, sonarPingTime).
 * @version  1.4.0
 */
export declare class SonarComponent {
    private readonly cockpitScene;
    private readonly sonarGroup;
    /** Holds the points and the sub marker; rotated by the heading in sonar mode. */
    private readonly contentGroup;
    private readonly containingBox;
    private readonly containingBoxSize;
    private readonly pointsMaterial;
    private readonly points;
    private readonly subMarker;
    private readonly sweepLine;
    private readonly pingRing;
    private pointsGeometry;
    /** Number of points the current geometry can hold. */
    private capacity;
    private slotDensity;
    private slotWorldX;
    private slotWorldZ;
    private slotGroundY;
    private slotScanTime;
    /** Current beam angle (radians, in the world x-z plane, measured from +x towards +z). */
    private sweepAngle;
    /** Current radius of the ping ring (world units). */
    private pingRadius;
    private static readonly PING_RING_SEGMENTS;
    /** Elapsed time (seconds) of the last scan, null before the first scan. */
    private lastScanTime;
    private static readonly DEFAULT_OFFSET;
    /** Tilt of the miniature (radians): 0 = seen from the side, PI/2 = seen from straight above. */
    private static readonly VIEW_TILT;
    /** Dimension of the idle sphere (sonar off). */
    private readonly sphereDimension;
    private readonly tmpDirection;
    private readonly tmpQuatYaw;
    private readonly tmpQuatTilt;
    private readonly tmpMatrix;
    private static readonly AXIS_X;
    private static readonly AXIS_Y;
    private static readonly COLOR_NEAR;
    private static readonly COLOR_FAR;
    private static readonly COLOR_ABOVE;
    private static readonly COLOR_IDLE;
    constructor(cockpitScene: CockpitScene, width: number, height: number);
    /** A small triangle at the center of the miniature, pointing forward (-z). */
    private static makeSubMarker;
    /** The beam: a line from the center to the border of the miniature (updated each frame). */
    private static makeSweepLine;
    /** The ping: a ring around the sub (vertices updated each frame). */
    private static makePingRing;
    /**
     * Update the ping ring to the given radius (sonar box units). Parts outside the sonar box are
     * clamped to its border, so the ring turns into a rounded square near the corners.
     */
    private updatePingRing;
    private initVisualBox;
    /**
     * Make sure the points geometry can hold `count` points and draws exactly `count` points.
     * A new geometry is created if the capacity is too small (GPU buffers cannot grow).
     */
    private ensureCapacity;
    /** (Re-)allocate the sample slots if the density changed. */
    private ensureSlots;
    /**
     * Advance the scan (beam or ping ring), re-measure the sea floor in the area it passed since
     * the last frame and write the miniature of all measured samples into the points geometry.
     */
    private scanMap;
    /**
     * Idle mode (sonar off): arrange the points on a sphere.
     */
    private updatePositionsToSphere;
    /**
     * @implement RenderableComponent.befoRerender
     */
    beforeRender(sceneContainer: ISceneContainer, _data: HUDData, tweakParams: TweakParams): void;
    /**
     * @implement RenderableComponent.renderFragment
     */
    renderFragment(_renderer: THREE.WebGLRenderer): void;
    /**
     * @implement RenderableComponent.updateSize
     */
    updateSize(_width: number, height: number): void;
}
