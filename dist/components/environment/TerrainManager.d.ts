/**
 * Manages an endless sea floor made of square PerlinTerrain tiles.
 *
 * Tile (0,0) is centered at the world origin; tile (i,j) is centered at
 * (i * width, j * depth). Each tile samples the same global Perlin noise field at
 * an offset of (segments - 1) grid cells per tile, so the edge vertices of adjacent
 * tiles are identical and there are no seams.
 *
 * Whenever the player enters a tile, all missing tiles of its 3x3 neighbourhood are
 * queued. Generating a tile is expensive (noise + texture), so at most one queued
 * tile is built per frame, nearest first.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
import * as THREE from "three";
import { PerlinTerrain } from "./PerlinTerrain";
import { Size3Immutable } from "../interfaces";
export interface TerrainManagerOptions {
    /** Number of vertices along each axis of one tile (e.g. 256). */
    segments: number;
    /** World size of one tile. */
    tileSize: Size3Immutable;
    /** The y position of all tile meshes. */
    meshY: number;
    perlinOptions: {
        iterations?: number;
        quality?: number;
    };
}
interface TileIndex {
    i: number;
    j: number;
}
export declare class TerrainManager {
    private readonly scene;
    private readonly options;
    private readonly tiles;
    private readonly queue;
    /** Called for each new tile after it was added to the scene. */
    private readonly onTileAdded;
    private currentTile;
    constructor(scene: THREE.Scene, options: TerrainManagerOptions, onTileAdded?: (terrain: PerlinTerrain) => void);
    private static key;
    /** Get the index of the tile that contains the given world position. */
    getTileIndexAt(x: number, z: number): TileIndex;
    /** Get the tile containing the given world position, if it was generated already. */
    getTerrainAt(x: number, z: number): PerlinTerrain | undefined;
    /**
     * Get (or synchronously generate) the tile with the given index.
     */
    getOrCreateTile(i: number, j: number): PerlinTerrain;
    /**
     * Call once per frame with the player position: queues missing neighbour tiles when
     * a new tile is entered and builds at most one queued tile.
     */
    update(position: THREE.Vector3): void;
    /** The number of tiles still waiting to be generated. */
    get pendingTileCount(): number;
    private enqueueNeighbourhood;
    private processQueue;
    /** Update the animated caustic materials of all tiles. */
    updateMaterials(elapsedTime: number, fogColor: THREE.Color): void;
}
export {};
