"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerlinHeightMap = void 0;
var ImprovedNoise_1 = require("three/examples/jsm/math/ImprovedNoise");
var Helpers_1 = require("../Helpers");
var perlin_1 = require("./perlin");
/**
 * A wrapper class for holding terrain data (generated from Perlin noise).
 */
var PerlinHeightMap = /** @class */ (function () {
    /**
     * Create the raw perlin terrain data.
     *
     * @param widthSegments
     * @param depthSegments
     * @param options - `offset` is the position of this map in the global noise grid, in grid cells.
     *                  To make a seamless neighbour, offset by `widthSegments - 1` / `depthSegments - 1`
     *                  (the edge vertices are shared).
     * @returns PerlinHeightMap
     */
    function PerlinHeightMap(widthSegments, depthSegments, options) {
        var _a, _b, _c, _d, _e, _f, _g;
        this.widthSegments = widthSegments;
        this.depthSegments = depthSegments;
        var iterations = (_a = options === null || options === void 0 ? void 0 : options.iterations) !== null && _a !== void 0 ? _a : 5;
        var initialQuality = (_b = options === null || options === void 0 ? void 0 : options.quality) !== null && _b !== void 0 ? _b : 1.5;
        var offset = { x: (_d = (_c = options === null || options === void 0 ? void 0 : options.offset) === null || _c === void 0 ? void 0 : _c.x) !== null && _d !== void 0 ? _d : 0, y: (_f = (_e = options === null || options === void 0 ? void 0 : options.offset) === null || _e === void 0 ? void 0 : _e.y) !== null && _f !== void 0 ? _f : 0 };
        // An extra margin of grid cells around the map (from the same noise field).
        var padding = Math.max(0, Math.floor((_g = options === null || options === void 0 ? void 0 : options.padding) !== null && _g !== void 0 ? _g : 0));
        var paddedWidth = widthSegments + 2 * padding;
        var paddedDepth = depthSegments + 2 * padding;
        // console.log("iterations", iterations, "initialQuality", initialQuality);
        var useCustomNoise = true;
        var seed = Math.PI / 4;
        var size = paddedWidth * paddedDepth;
        // this.data = new Uint8Array(size);
        var paddedData = new Float32Array(size);
        // Todo: keep track of the height data and find min/max
        var minHeightValue = Number.MAX_VALUE;
        var maxHeightValue = Number.MIN_VALUE;
        var minPValueAbs = 0.0; // Number.MAX_VALUE;
        var maxPValueAbs = 1.0; // Number.MIN_VALUE;
        var minPValue = Number.MAX_VALUE;
        var maxPValue = Number.MIN_VALUE;
        var perlin = new ImprovedNoise_1.ImprovedNoise();
        var getHeight = function (x, y, z) {
            if (useCustomNoise) {
                return perlin_1.noise.perlin3(x, y, z);
            }
            else {
                return perlin.noise(x, y, z);
            }
        };
        var randomizer = new Helpers_1.CustomRandom(seed);
        // z in [0..1]
        var z = randomizer.next(); // customRandom(seed) * 100;
        var resolution = initialQuality; // 1.5;
        // const depthFactor = 0.15; // 0.15 for custom noise
        var depthFactor = 0.12; // 0.15 for custom noise
        var qualityFactor = 4.0;
        var computationalMax = 0.0;
        var computationalMin = 0.0;
        for (var j = 0; j < iterations; j++) {
            for (var i = 0; i < size; i++) {
                // The offset is measured in grid cells (not in noise space), so it is applied
                // before dividing by the resolution. This way all octaves are shifted consistently
                // and adjacent height maps (offset by `segments - 1`) share identical edge values.
                var gridX = (i % paddedWidth) - padding;
                var gridY = ~~(i / paddedWidth) - padding;
                var x = gridX + offset.x;
                var y = gridY + offset.y;
                // Map pValue from [-1...1] to [0...1] ?
                // const pValue = (1.0 + getHeight(x / resolution, y / resolution, z)) / 2.0;
                var pValue = getHeight(x / resolution, y / resolution, z);
                minPValue = Math.min(minPValue, pValue);
                maxPValue = Math.max(maxPValue, pValue);
                paddedData[i] += Math.abs(pValue * resolution * depthFactor);
                var isInside = gridX >= 0 && gridX < widthSegments && gridY >= 0 && gridY < depthSegments;
                if (j + 1 === iterations && isInside) {
                    minHeightValue = Math.min(minHeightValue, paddedData[i]);
                    maxHeightValue = Math.max(maxHeightValue, paddedData[i]);
                }
            }
            computationalMax += Math.abs(maxPValueAbs * resolution * depthFactor);
            computationalMin += Math.abs(minPValueAbs * resolution * depthFactor);
            resolution *= qualityFactor;
            // quality *= quality;
        }
        // Re-run the outer
        // resolution = initialQuality;
        // for (let j = 0; j < iterations; j++) {
        //   computationalMax += Math.abs(maxPValue * resolution * depthFactor);
        //   computationalMin += Math.abs(minPValue * resolution * depthFactor);
        //   resolution *= qualityFactor;
        // }
        console.log("minHeightValue", minHeightValue, "maxHeightvalue", maxHeightValue, "minPValueAbs", minPValueAbs, "maxPValueAbs", maxPValueAbs, "minPValue", minPValue, "maxPValue", maxPValue, "computationalMin", computationalMin, "computationalMax", computationalMax);
        // Extract the inner (unpadded) values.
        this.padding = padding;
        this.paddedData = paddedData;
        if (padding === 0) {
            this.data = paddedData;
        }
        else {
            this.data = new Float32Array(widthSegments * depthSegments);
            for (var row = 0; row < depthSegments; row++) {
                var start = (row + padding) * paddedWidth + padding;
                this.data.set(paddedData.subarray(start, start + widthSegments), row * widthSegments);
            }
        }
        this.minHeightValue = minHeightValue;
        this.maxHeightValue = maxHeightValue;
        this.computationalMax = computationalMax;
        this.computationalMin = computationalMin;
    } // END constructor
    /**
     * Convert a position on the heightmap's x-y-grid to an offset inside the
     * underlying data array.
     *
     * @param {number} x - The x position in 0 <= x < widthSegments.
     * @param {number} z - The z position in 0 <= z < depthSegments.
     * @returns {number} The array offset (index) of the grid value in the data array.
     */
    PerlinHeightMap.prototype.getOffset = function (x, z) {
        return Math.max(0, Math.min(z * this.depthSegments + x, this.data.length - 1));
    };
    PerlinHeightMap.prototype.getValueAt = function (x, z) {
        return this.data[this.getOffset(x, z)];
    };
    PerlinHeightMap.prototype.setValueAt = function (x, z, newValue) {
        var index = this.getOffset(x, z);
        this.data[index] = newValue;
    };
    PerlinHeightMap.prototype.bilinearSmoothstep = function (squareSize) {
        // const squareArea = squareSize * squareSize;
        for (var x = 0; x < this.widthSegments; x++) {
            for (var z = 0; z < this.depthSegments; z++) {
                this.setValueAt(x, z, this.aggregateNeightbourValues(x, z, squareSize));
            }
        }
        return this;
    };
    PerlinHeightMap.prototype.aggregateNeightbourValues = function (x, z, squareSize) {
        var value = 0;
        var count = 0;
        for (var i = 0; i < squareSize && x + i < this.widthSegments; i++) {
            for (var j = 0; j < squareSize && z + j < this.depthSegments; j++) {
                value += this.getValueAt(x + i, z + j);
                count++;
            }
        }
        return value / count;
    };
    return PerlinHeightMap;
}());
exports.PerlinHeightMap = PerlinHeightMap;
//# sourceMappingURL=PerlinHeightMap.js.map