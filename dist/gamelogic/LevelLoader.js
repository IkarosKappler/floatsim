"use strict";
/**
 * Loads and places the content of the level: models, nav buoys, nav points, the geometer
 * and the story chapter.
 *
 * @author  Ikaros Kappler
 * @date    2026-12-29
 * @version 1.0.0
 */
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
exports.LevelLoader = void 0;
var THREE = __importStar(require("three"));
var Helpers_1 = require("../utils/Helpers");
var ObjFileHandler_1 = require("../io/ObjFileHandler");
var ColladaFileHandler_1 = require("../io/ColladaFileHandler");
var FbxFileHandler_1 = require("../io/FbxFileHandler");
var MediaStorage_1 = require("../io/MediaStorage");
var Chatper00_1 = require("./chapters/Chatper00");
var LevelLoader = /** @class */ (function () {
    function LevelLoader(sceneContainer, world) {
        this.sceneContainer = sceneContainer;
        this.world = world;
        this.terrain = world.centerTerrain;
        this.targetPositionA = new THREE.Vector3(this.terrain.worldSize.width / 2.0 - 160.0, 0.0, this.terrain.worldSize.depth / 2.0 - 20.0);
        this.targetPositionA.y = this.groundAt(this.targetPositionA.x, this.targetPositionA.z) + 25.0;
    }
    LevelLoader.prototype.groundAt = function (x, z) {
        return this.world.getGroundDepthAt(x, z, this.terrain);
    };
    /**
     * Load all level content. Requires the game logic manager (nav points are registered there).
     *
     * @returns {Promise<void>} Resolves when the nav points are placed and the chapter was started.
     */
    LevelLoader.prototype.load = function (params) {
        var _this = this;
        this.loadModels();
        if (params.getBoolean("addGroundBuoys", false)) {
            this.addGroundBuoys();
        }
        this.addGeometer();
        return this.addNavpoints().finally(function () {
            new Chatper00_1.Chapter00(_this.sceneContainer, _this.terrain);
        });
    };
    LevelLoader.prototype.loadModels = function () {
        // OBJ: concrete ring
        var ring = this.placement("gameasset-concretering", "OBJ Object", { width: 40.0, depth: 40.0, height: 12.0 }, -130.0, -135.0, 0.0);
        new ObjFileHandler_1.ObjFileHandler().loadObjFile("resources/meshes/wavefront/concrete-ring/", "newscene.obj", { targetBounds: ring.targetBounds, targetPosition: ring.targetPosition }, this.makeModelCallback(ring));
        // Collada: concrete walls
        var walls = this.placement("gameasset-concretewalls-dae", "Collada Object", { width: 20.0, depth: 20.0, height: 40.0 }, -130.0, -135.0, 5.0);
        new ColladaFileHandler_1.ColladaFileHandler(this.sceneContainer).loadColladaFile("resources/meshes/collada/concrete-walls/", "concrete-walls-a-1-png2.dae", { targetBounds: walls.targetBounds, targetPosition: walls.targetPosition }, this.makeModelCallback(walls));
        // FBX: concrete walls
        var fbx = this.placement("gameasset-concretewalls-fbx", "FBX Object", { width: 20.0, depth: 20.0, height: 40.0 }, -110.0, -115.0, 0.0);
        new FbxFileHandler_1.FbxFileHandler(this.sceneContainer).loadFbxFile("resources/meshes/fbx/concrete-walls/", "concrete-walls-a.fbx", { targetBounds: fbx.targetBounds, targetPosition: fbx.targetPosition }, this.makeModelCallback(fbx));
    };
    /** A model placement on the ground (plus a height offset) at the given x-z position. */
    LevelLoader.prototype.placement = function (navpointId, label, targetBounds, x, z, heightOffset) {
        return { navpointId: navpointId, label: label, targetBounds: targetBounds, targetPosition: { x: x, y: this.groundAt(x, z) + heightOffset, z: z } };
    };
    /** After loading: make the model collidable and add a (non-route) nav point for it. */
    LevelLoader.prototype.makeModelCallback = function (placement) {
        var _this = this;
        return function (loadedObject) {
            _this.world.addVisibleBoundingBox(loadedObject);
            _this.world.collidableMeshes.push(loadedObject);
            _this.sceneContainer.addNavpoint({
                id: placement.navpointId,
                position: loadedObject.position,
                label: placement.label,
                detectionDistance: 0.0,
                isDisabled: false,
                type: "default",
                userData: { isCurrentlyInRange: false },
                object3D: loadedObject
            });
        };
    };
    /** Debug: a grid of small red spheres on the center terrain tile (URL param `addGroundBuoys=true`). */
    LevelLoader.prototype.addGroundBuoys = function () {
        var terrain = this.terrain;
        var countPerAxis = 25;
        var stepSizeX = terrain.worldSize.width / countPerAxis;
        var stepSizeZ = terrain.worldSize.depth / countPerAxis;
        var buoyMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        for (var x = 0; x < terrain.worldSize.width; x += stepSizeX) {
            for (var z = 0; z < terrain.worldSize.depth; z += stepSizeZ) {
                var heightValue = terrain.getHeightAtRelativePosition(x, z);
                var buoy = new THREE.Mesh(new THREE.SphereGeometry(1.5), buoyMaterial);
                buoy.position.set(terrain.bounds.min.x + x, terrain.bounds.min.y + heightValue, terrain.bounds.min.z + z);
                buoy.position.add(terrain.mesh.position);
                buoy.position.y += 46.0; // Lift them so the ground buoys are definitely visible (above ground)
                this.world.scene.add(buoy);
            }
        }
    };
    /** Place the nav buoys and add them as route nav points (Nav A, Nav B, ...). */
    LevelLoader.prototype.addNavpoints = function () {
        var _this = this;
        var targetPositionB = new THREE.Vector3(this.terrain.worldSize.width / 2.0 - 20.0, 0.0, this.terrain.worldSize.depth / 2.0 - 160.0);
        targetPositionB.y = this.groundAt(targetPositionB.x, targetPositionB.z) + 25.0;
        return this.addBuoysAt([this.targetPositionA, targetPositionB])
            .then(function (buoys) {
            buoys.forEach(function (buoy, i) {
                var nameCharacter = (0, Helpers_1.numToChar)(i);
                var navpoint = {
                    id: "navpoint-" + nameCharacter,
                    position: buoy.position,
                    label: "Nav " + nameCharacter.toUpperCase(),
                    detectionDistance: 25.0,
                    isDisabled: i != 0,
                    type: "nav",
                    userData: { isCurrentlyInRange: false },
                    object3D: buoy
                };
                _this.sceneContainer.addNavpoint(navpoint, true);
            });
        })
            .catch(function (error) {
            console.error("[LevelLoader] Failed to add buoys.", error);
            throw error;
        });
    };
    /** Load the nav buoy mesh (cached) and add one copy at each of the given positions. */
    LevelLoader.prototype.addBuoysAt = function (targetPositions) {
        var _this = this;
        return MediaStorage_1.MediaStorage.getObjMesh(LevelLoader.BUOY_BASE_PATH, LevelLoader.BUOY_FILE_NAME, LevelLoader.BUOY_BOUNDS).then(function (loadedObject) {
            return targetPositions.map(function (targetPosition) {
                var buoyCopy = loadedObject.clone();
                buoyCopy.position.set(targetPosition.x, targetPosition.y, targetPosition.z);
                _this.world.scene.add(buoyCopy);
                return buoyCopy;
            });
        });
    };
    /** Load the nav buoy mesh (cached) and add one copy at the given position. */
    LevelLoader.prototype.addBuoyAt = function (targetPosition) {
        return this.addBuoysAt([targetPosition]).then(function (buoys) { return buoys[0]; });
    };
    LevelLoader.prototype.addGeometer = function () {
        var geometerCoords = { x: -80.0, z: -40.0 };
        var heightValue = this.terrain.getHeightAtRelativePosition(geometerCoords.x, geometerCoords.z);
        var geometerTexture = new THREE.TextureLoader().load("resources/img/geometer-128x1024.png");
        var geometerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, map: geometerTexture });
        var geometerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), geometerMaterial);
        geometerMesh.position.set(geometerCoords.x, heightValue, geometerCoords.z);
        this.world.scene.add(geometerMesh);
    };
    LevelLoader.BUOY_BASE_PATH = "resources/meshes/wavefront/buoy-blender/";
    LevelLoader.BUOY_FILE_NAME = "buoy-blender-v1.obj";
    LevelLoader.BUOY_BOUNDS = { width: 1.2, depth: 1.2, height: 1.5 };
    return LevelLoader;
}());
exports.LevelLoader = LevelLoader;
//# sourceMappingURL=LevelLoader.js.map