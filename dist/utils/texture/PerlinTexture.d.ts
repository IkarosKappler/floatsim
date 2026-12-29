import * as THREE from "three";
import { TextureData, IHeightMap, Size3Immutable } from "../../components/interfaces";
export declare class PerlinTexture implements TextureData {
    readonly material: THREE.Material;
    readonly imageData: ImageData;
    readonly imageDataArray: Uint8ClampedArray;
    readonly imageCanvas: HTMLCanvasElement;
    constructor(heightMap: IHeightMap, worldSize: Size3Immutable);
    /**
     * Generate the terrain texture (4x the height map resolution).
     *
     * Orientation: the texture is used as a (non flipped) DataTexture on a PlaneGeometry that
     * was rotated into the x-z plane. There, texture column c maps to grid x = c and texture
     * row r maps to grid z = (depthSegments - 1 - r). The pixels are written in exactly this
     * orientation, so the texture lines up with the geometry and with adjacent tiles.
     */
    static generateTexture(heightMap: IHeightMap): TextureData;
    /**
     * Create a sampler for height values at grid positions, also slightly outside the map.
     * Uses the height map's padded data (computed from the same noise field, so the values
     * match the adjacent tiles) if available. Otherwise the positions are clamped to the map.
     */
    private static makeHeightSampler;
    private static generateTexturePixelColor;
    private static addPixelNoise;
}
