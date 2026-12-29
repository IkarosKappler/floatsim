import * as THREE from "three";
import { HudComponent } from "./HudComponent";
import { HUDData, ISceneContainer, RenderableComponent, TweakParams } from "../interfaces";
export declare class NavpointsFragment implements RenderableComponent {
    private hudComponent;
    private currentFragmentBounds;
    constructor(hudComponent: HudComponent);
    private readonly tmpVector;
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
    private toScreenPosition;
    private drawNavpoint;
    /**
     * Draw a small arrow head next to a border marker, pointing outwards (the direction to turn to).
     */
    private drawDirectionArrow;
    private drawMarkerAt;
    private drawLabelAt;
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
    updateSize(width: number, height: number): void;
}
