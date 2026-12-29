/**
 * Creates the HUD data and updates it from the submarine's state once per frame.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
import * as THREE from "three";
import { HUDData } from "../interfaces";
import { Params } from "../../utils/Params";
import { SubmarineControls } from "../SubmarineControls";
export declare class HudDataProvider {
    readonly hudData: HUDData;
    private readonly camera;
    private readonly controls;
    private readonly getGroundDepthAt;
    private readonly tmpDirection;
    private readonly tmpHorizontal;
    private readonly tmpRight;
    constructor(params: Params, camera: THREE.Camera, controls: SubmarineControls, getGroundDepthAt: (x: number, z: number) => number);
    /** Update all values that are derived from the submarine's state. */
    update(): void;
    /**
     * Get the up/down inclination (pitch) of the ship in radians. Positive means nose up.
     */
    getShipVerticalInclination(): number;
    /**
     * Get the left/right inclination (bank) of the ship in radians.
     * Measured as the angle between the camera's local right axis and the horizontal plane.
     * Positive means the right side is up.
     */
    getShipRollInclination(): number;
}
