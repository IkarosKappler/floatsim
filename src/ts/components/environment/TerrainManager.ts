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
import { PerlinHeightMap } from "../../utils/math/PerlinHeightMap";
import { PerlinTexture } from "../../utils/texture/PerlinTexture";
import { IHeightMap, Size3Immutable } from "../interfaces";

export interface TerrainManagerOptions {
  /** Number of vertices along each axis of one tile (e.g. 256). */
  segments: number;
  /** World size of one tile. */
  tileSize: Size3Immutable;
  /** The y position of all tile meshes. */
  meshY: number;
  perlinOptions: { iterations?: number; quality?: number };
}

interface TileIndex {
  i: number;
  j: number;
}

export class TerrainManager {
  private readonly scene: THREE.Scene;
  private readonly options: TerrainManagerOptions;
  private readonly tiles: Map<string, PerlinTerrain> = new Map();
  private readonly queue: Array<TileIndex> = [];
  /** Called for each new tile after it was added to the scene. */
  private readonly onTileAdded: (terrain: PerlinTerrain) => void;
  private currentTile: TileIndex | null = null;

  constructor(scene: THREE.Scene, options: TerrainManagerOptions, onTileAdded?: (terrain: PerlinTerrain) => void) {
    this.scene = scene;
    this.options = options;
    this.onTileAdded = onTileAdded ?? (() => {});
  }

  private static key(i: number, j: number): string {
    return `${i},${j}`;
  }

  /** Get the index of the tile that contains the given world position. */
  getTileIndexAt(x: number, z: number): TileIndex {
    const { width, depth } = this.options.tileSize;
    return {
      i: Math.floor((x + width / 2) / width),
      j: Math.floor((z + depth / 2) / depth)
    };
  }

  /** Get the tile containing the given world position, if it was generated already. */
  getTerrainAt(x: number, z: number): PerlinTerrain | undefined {
    const index = this.getTileIndexAt(x, z);
    return this.tiles.get(TerrainManager.key(index.i, index.j));
  }

  /**
   * Get (or synchronously generate) the tile with the given index.
   */
  getOrCreateTile(i: number, j: number): PerlinTerrain {
    const existing = this.tiles.get(TerrainManager.key(i, j));
    if (existing) {
      return existing;
    }
    const { segments, tileSize, meshY, perlinOptions } = this.options;

    // Neighbouring tiles share their edge vertices: shift by (segments - 1) grid cells.
    const heightMap: IHeightMap = new PerlinHeightMap(segments, segments, {
      ...perlinOptions,
      offset: { x: i * (segments - 1), y: j * (segments - 1) },
      // The texture shading needs heights 2 cells beyond the tile border to be seamless.
      padding: 2
    });

    const center = new THREE.Vector3(i * tileSize.width, 0, j * tileSize.depth);
    const bounds = new THREE.Box3(
      new THREE.Vector3(center.x - tileSize.width / 2, center.y - tileSize.height / 2, center.z - tileSize.depth / 2),
      new THREE.Vector3(center.x + tileSize.width / 2, center.y + tileSize.height / 2, center.z + tileSize.depth / 2)
    );
    const texture = new PerlinTexture(heightMap, tileSize);
    const terrain = new PerlinTerrain(heightMap, bounds, texture);
    terrain.mesh.position.set(center.x, meshY, center.z);
    this.scene.add(terrain.mesh);

    this.tiles.set(TerrainManager.key(i, j), terrain);
    this.onTileAdded(terrain);
    return terrain;
  }

  /**
   * Call once per frame with the player position: queues missing neighbour tiles when
   * a new tile is entered and builds at most one queued tile.
   */
  update(position: THREE.Vector3) {
    const index = this.getTileIndexAt(position.x, position.z);
    if (!this.currentTile || this.currentTile.i !== index.i || this.currentTile.j !== index.j) {
      this.currentTile = index;
      this.enqueueNeighbourhood(index);
    }
    this.processQueue();
  }

  /** The number of tiles still waiting to be generated. */
  get pendingTileCount(): number {
    return this.queue.length;
  }

  private enqueueNeighbourhood(center: TileIndex) {
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const i = center.i + di;
        const j = center.j + dj;
        const isKnown =
          this.tiles.has(TerrainManager.key(i, j)) || this.queue.some(entry => entry.i === i && entry.j === j);
        if (!isKnown) {
          this.queue.push({ i, j });
        }
      }
    }
  }

  private processQueue() {
    if (this.queue.length === 0) {
      return;
    }
    // Build the tile closest to the player first (the player may have moved on since queueing).
    const current = this.currentTile ?? { i: 0, j: 0 };
    let bestIndex = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    this.queue.forEach((entry, idx) => {
      const dist = Math.max(Math.abs(entry.i - current.i), Math.abs(entry.j - current.j));
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = idx;
      }
    });
    const next = this.queue.splice(bestIndex, 1)[0];
    this.getOrCreateTile(next.i, next.j);
  }

  /** Update the animated caustic materials of all tiles. */
  updateMaterials(elapsedTime: number, fogColor: THREE.Color) {
    this.tiles.forEach(terrain => terrain.causticShaderMaterial.update(elapsedTime, fogColor));
  }
}
