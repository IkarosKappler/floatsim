"use strict";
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
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
exports.TerrainManager = void 0;
var THREE = __importStar(require("three"));
var PerlinTerrain_1 = require("./PerlinTerrain");
var PerlinHeightMap_1 = require("../../utils/math/PerlinHeightMap");
var PerlinTexture_1 = require("../../utils/texture/PerlinTexture");
var TerrainManager = /** @class */ (function () {
    function TerrainManager(scene, options, onTileAdded) {
        this.tiles = new Map();
        this.queue = [];
        this.currentTile = null;
        this.scene = scene;
        this.options = options;
        this.onTileAdded = onTileAdded !== null && onTileAdded !== void 0 ? onTileAdded : (function () { });
    }
    TerrainManager.key = function (i, j) {
        return "".concat(i, ",").concat(j);
    };
    /** Get the index of the tile that contains the given world position. */
    TerrainManager.prototype.getTileIndexAt = function (x, z) {
        var _a = this.options.tileSize, width = _a.width, depth = _a.depth;
        return {
            i: Math.floor((x + width / 2) / width),
            j: Math.floor((z + depth / 2) / depth)
        };
    };
    /** Get the tile containing the given world position, if it was generated already. */
    TerrainManager.prototype.getTerrainAt = function (x, z) {
        var index = this.getTileIndexAt(x, z);
        return this.tiles.get(TerrainManager.key(index.i, index.j));
    };
    /**
     * Get (or synchronously generate) the tile with the given index.
     */
    TerrainManager.prototype.getOrCreateTile = function (i, j) {
        var existing = this.tiles.get(TerrainManager.key(i, j));
        if (existing) {
            return existing;
        }
        var _a = this.options, segments = _a.segments, tileSize = _a.tileSize, meshY = _a.meshY, perlinOptions = _a.perlinOptions;
        // Neighbouring tiles share their edge vertices: shift by (segments - 1) grid cells.
        var heightMap = new PerlinHeightMap_1.PerlinHeightMap(segments, segments, __assign(__assign({}, perlinOptions), { offset: { x: i * (segments - 1), y: j * (segments - 1) }, 
            // The texture shading needs heights 2 cells beyond the tile border to be seamless.
            padding: 2 }));
        var center = new THREE.Vector3(i * tileSize.width, 0, j * tileSize.depth);
        var bounds = new THREE.Box3(new THREE.Vector3(center.x - tileSize.width / 2, center.y - tileSize.height / 2, center.z - tileSize.depth / 2), new THREE.Vector3(center.x + tileSize.width / 2, center.y + tileSize.height / 2, center.z + tileSize.depth / 2));
        var texture = new PerlinTexture_1.PerlinTexture(heightMap, tileSize);
        var terrain = new PerlinTerrain_1.PerlinTerrain(heightMap, bounds, texture);
        terrain.mesh.position.set(center.x, meshY, center.z);
        this.scene.add(terrain.mesh);
        this.tiles.set(TerrainManager.key(i, j), terrain);
        this.onTileAdded(terrain);
        return terrain;
    };
    /**
     * Call once per frame with the player position: queues missing neighbour tiles when
     * a new tile is entered and builds at most one queued tile.
     */
    TerrainManager.prototype.update = function (position) {
        var index = this.getTileIndexAt(position.x, position.z);
        if (!this.currentTile || this.currentTile.i !== index.i || this.currentTile.j !== index.j) {
            this.currentTile = index;
            this.enqueueNeighbourhood(index);
        }
        this.processQueue();
    };
    Object.defineProperty(TerrainManager.prototype, "pendingTileCount", {
        /** The number of tiles still waiting to be generated. */
        get: function () {
            return this.queue.length;
        },
        enumerable: false,
        configurable: true
    });
    TerrainManager.prototype.enqueueNeighbourhood = function (center) {
        for (var dj = -1; dj <= 1; dj++) {
            var _loop_1 = function (di) {
                var i = center.i + di;
                var j = center.j + dj;
                var isKnown = this_1.tiles.has(TerrainManager.key(i, j)) || this_1.queue.some(function (entry) { return entry.i === i && entry.j === j; });
                if (!isKnown) {
                    this_1.queue.push({ i: i, j: j });
                }
            };
            var this_1 = this;
            for (var di = -1; di <= 1; di++) {
                _loop_1(di);
            }
        }
    };
    TerrainManager.prototype.processQueue = function () {
        var _a;
        if (this.queue.length === 0) {
            return;
        }
        // Build the tile closest to the player first (the player may have moved on since queueing).
        var current = (_a = this.currentTile) !== null && _a !== void 0 ? _a : { i: 0, j: 0 };
        var bestIndex = 0;
        var bestDist = Number.POSITIVE_INFINITY;
        this.queue.forEach(function (entry, idx) {
            var dist = Math.max(Math.abs(entry.i - current.i), Math.abs(entry.j - current.j));
            if (dist < bestDist) {
                bestDist = dist;
                bestIndex = idx;
            }
        });
        var next = this.queue.splice(bestIndex, 1)[0];
        this.getOrCreateTile(next.i, next.j);
    };
    /** Update the animated caustic materials of all tiles. */
    TerrainManager.prototype.updateMaterials = function (elapsedTime, fogColor) {
        this.tiles.forEach(function (terrain) { return terrain.causticShaderMaterial.update(elapsedTime, fogColor); });
    };
    return TerrainManager;
}());
exports.TerrainManager = TerrainManager;
//# sourceMappingURL=TerrainManager.js.map