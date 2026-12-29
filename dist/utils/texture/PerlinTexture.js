"use strict";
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
exports.PerlinTexture = void 0;
var THREE = __importStar(require("three"));
var PerlinTexture = /** @class */ (function () {
    function PerlinTexture(heightMap, worldSize) {
        var textureData = PerlinTexture.generateTexture(heightMap);
        this.imageCanvas = textureData.imageCanvas;
        this.imageData = textureData.imageData;
        this.imageDataArray = textureData.imageDataArray;
        var texture = new THREE.CanvasTexture(textureData.imageCanvas);
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        this.material = new THREE.MeshBasicMaterial({ map: texture });
    }
    /**
     * Generate the terrain texture (4x the height map resolution).
     *
     * Orientation: the texture is used as a (non flipped) DataTexture on a PlaneGeometry that
     * was rotated into the x-z plane. There, texture column c maps to grid x = c and texture
     * row r maps to grid z = (depthSegments - 1 - r). The pixels are written in exactly this
     * orientation, so the texture lines up with the geometry and with adjacent tiles.
     */
    PerlinTexture.generateTexture = function (heightMap) {
        var width = heightMap.widthSegments;
        var depth = heightMap.depthSegments;
        var canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = depth;
        var context = canvas.getContext("2d");
        var imageData = context.createImageData(width, depth);
        var imageDataArray = imageData.data;
        // Generate first level pixel data from terrain data
        PerlinTexture.generateTexturePixelColor(heightMap, imageDataArray);
        context.putImageData(imageData, 0, 0);
        // Scaled 4x
        var scale = 4;
        var canvasScaled = document.createElement("canvas");
        canvasScaled.width = width * scale;
        canvasScaled.height = depth * scale;
        context = canvasScaled.getContext("2d");
        context.imageSmoothingEnabled = true;
        context.drawImage(canvas, 0, 0, canvasScaled.width, canvasScaled.height);
        imageData = context.getImageData(0, 0, canvasScaled.width, canvasScaled.height);
        imageDataArray = imageData.data;
        // Add a little bit of pixel noise
        PerlinTexture.addPixelNoise(imageDataArray);
        context.putImageData(imageData, 0, 0);
        return { imageData: imageData, imageDataArray: imageDataArray, imageCanvas: canvasScaled };
    };
    /**
     * Create a sampler for height values at grid positions, also slightly outside the map.
     * Uses the height map's padded data (computed from the same noise field, so the values
     * match the adjacent tiles) if available. Otherwise the positions are clamped to the map.
     */
    PerlinTexture.makeHeightSampler = function (heightMap) {
        var _a, _b;
        var width = heightMap.widthSegments;
        var depth = heightMap.depthSegments;
        var padding = heightMap.paddedData ? (_a = heightMap.padding) !== null && _a !== void 0 ? _a : 0 : 0;
        var paddedWidth = width + 2 * padding;
        var source = (_b = heightMap.paddedData) !== null && _b !== void 0 ? _b : heightMap.data;
        return function (x, z) {
            var px = Math.max(-padding, Math.min(width - 1 + padding, x)) + padding;
            var pz = Math.max(-padding, Math.min(depth - 1 + padding, z)) + padding;
            return source[pz * paddedWidth + px];
        };
    };
    PerlinTexture.generateTexturePixelColor = function (heightMap, imageDataArray) {
        var width = heightMap.widthSegments;
        var depth = heightMap.depthSegments;
        var heightAt = PerlinTexture.makeHeightSampler(heightMap);
        var sun = new THREE.Vector3(1, 1, 1);
        sun.normalize();
        var vector3 = new THREE.Vector3(0, 0, 0);
        var shade;
        var baseColor = [96, 32, 0];
        // const baseColor = [82, 82, 132];
        for (var row = 0; row < depth; row++) {
            // Texture row -> grid z (see orientation note in generateTexture)
            var z = depth - 1 - row;
            for (var x = 0; x < width; x++) {
                var i = (row * width + x) * 4;
                var h = heightAt(x, z);
                vector3.x = heightAt(x - 2, z) - heightAt(x + 2, z);
                vector3.y = 2;
                vector3.z = heightAt(x, z - 2) - heightAt(x, z + 2);
                vector3.normalize();
                shade = vector3.dot(sun);
                imageDataArray[i] = (baseColor[0] + shade * 64) * (0.5 + h * 0.007);
                imageDataArray[i + 1] = (baseColor[1] + shade * 96) * (0.5 + h * 0.007);
                imageDataArray[i + 2] = (baseColor[2] + shade * 124) * (0.5 + h * 0.007);
                imageDataArray[i + 3] = 255;
            }
        }
    };
    // private static lerpColorByDepth(
    //   data: Float32Array | Uint8Array,
    //   imageDataArray: Uint8ClampedArray,
    //   width: number,
    //   depth: number,
    //   minHeightValue: number,
    //   worldHeight: number
    // ) {
    //   // const sun = new THREE.Vector3(1, 1, 1);
    //   // sun.normalize();
    //   const vector3: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    //   let heightValue: number;
    //   let shade: number;
    //   let minShade = Number.MAX_VALUE;
    //   let maxShade = Number.MIN_VALUE;
    //   for (let i = 0, j = 0, l = imageDataArray.length; i < l; i += 4, j++) {
    //     // vector3.x = data[j - 2] - data[j + 2];
    //     // vector3.y = 2;
    //     // vector3.z = data[j - width * 2] - data[j + width * 2];
    //     // vector3.normalize();
    //     heightValue = data[data.length - 1 - j];
    //     // heightValue = data[Math.floor(j * width) + (j % width)] - minHeightValue;
    //     // shade = vector3.dot(sun);
    //     shade = heightValue / worldHeight;
    //     if (i < 20 || (i > 100 && i < 200)) {
    //       console.log("i", i, "worldHeight", worldHeight, "heightValue", heightValue, "shade", shade);
    //     }
    //     if (Number.isNaN(shade)) {
    //       console.log("SHADE IS NOT A NUMBER i", i, "worldHeight", worldHeight, "heightValue", heightValue, "shade", shade);
    //     } else {
    //       minShade = Math.min(minShade, shade);
    //       maxShade = Math.max(maxShade, shade);
    //     }
    //     // imageDataArray[i] = (96 + shade * 128) * (0.5 + data[j] * 0.007);
    //     // imageDataArray[i + 1] = (32 + shade * 96) * (0.5 + data[j] * 0.007);
    //     // imageDataArray[i + 2] = shade * 96 * (0.5 + data[j] * 0.007);
    //     // imageDataArray[i + 3] = 255;
    //     // imageDataArray[i] = imageDataArray[i] * shade;
    //     // imageDataArray[i + 1] = imageDataArray[i + 1] * shade;
    //     // imageDataArray[i + 2] = imageDataArray[i + 2] * shade;
    //     imageDataArray[i] = 255 * shade;
    //     imageDataArray[i + 1] = 255 * shade;
    //     imageDataArray[i + 2] = 255 * shade;
    //     // imageDataArray[i + 3] = 255;
    //   }
    //   console.log("minShade", minShade, "maxShade", maxShade);
    // }
    PerlinTexture.addPixelNoise = function (imageDataArray) {
        // Add a little bit of pixel noise
        for (var i = 0, l = imageDataArray.length; i < l; i += 4) {
            var v = ~~(Math.random() * 5);
            imageDataArray[i] += v;
            imageDataArray[i + 1] += v;
            imageDataArray[i + 2] += v;
        }
    };
    return PerlinTexture;
}());
exports.PerlinTexture = PerlinTexture;
//# sourceMappingURL=PerlinTexture.js.map