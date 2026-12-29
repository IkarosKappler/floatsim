/**
 * @author  Ikaros Kappler
 * @date    2023-03-26
 * @version 1.0.0
 */
import * as THREE from "three";
import { HudComponent } from "./HudComponent";
import { HUDData, ISceneContainer, RenderableComponent, TweakParams } from "../interfaces";
export declare class VariometerFragment implements RenderableComponent {
    private hudComponent;
    private loopCounter;
    /** The full bounds of this fragment (speed scale + pitch scale). */
    private outerHudBounds;
    /** The left half: speed scale. */
    private speedHudBounds;
    /** The right half: pitch (variometer) scale. */
    private currentHudBounds;
    constructor(hudComponent: HudComponent);
    /**
     * @implement RenderableComponent.befoRerender
     */
    beforeRender(_sceneContainer: ISceneContainer, hudData: HUDData, tweakParams: TweakParams): void;
    /**
     * Draw a fixed vertical speed scale [min, 0, max] in the left half of the fragment.
     * Max is at the top, min at the bottom. A bar is filled from 0 to the current speed,
     * a triangle points at the current speed and a small bracket marks the set speed.
     */
    private drawSpeedScale;
    private drawRulerSteps;
    private drawZeroAt;
    private drawScale;
    /**
     * @implement RenderableComponent.renderFragment
     */
    renderFragment(_renderer: THREE.WebGLRenderer): void;
    /**
     * @implement RenderableComponent.updateSize
     */
    updateSize(viewportWidth: number, viewportHeight: number): void;
}
