import { ImprovedNoise } from "three/examples/jsm/math/ImprovedNoise.js";
import { IHeightMap, Tuple } from "../../components/interfaces";
import { CustomRandom } from "../Helpers";
import { noise } from "./perlin";

/**
 * A wrapper class for holding terrain data (generated from Perlin noise).
 */
export class PerlinHeightMap implements IHeightMap {
  readonly widthSegments: number;
  readonly depthSegments: number;
  readonly minHeightValue: number;
  readonly maxHeightValue: number;
  readonly computationalMin: number;
  readonly computationalMax: number;
  readonly data: Float32Array; //  Uint8Array;
  readonly padding: number;
  readonly paddedData: Float32Array;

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
  constructor(
    widthSegments: number,
    depthSegments: number,
    options?: { iterations?: number; quality?: number; offset?: Tuple<number>; padding?: number }
  ) {
    this.widthSegments = widthSegments;
    this.depthSegments = depthSegments;

    const iterations: number = options?.iterations ?? 5;
    const initialQuality: number = options?.quality ?? 1.5;
    const offset = { x: options?.offset?.x ?? 0, y: options?.offset?.y ?? 0 };
    // An extra margin of grid cells around the map (from the same noise field).
    const padding: number = Math.max(0, Math.floor(options?.padding ?? 0));
    const paddedWidth: number = widthSegments + 2 * padding;
    const paddedDepth: number = depthSegments + 2 * padding;

    // console.log("iterations", iterations, "initialQuality", initialQuality);
    const useCustomNoise: boolean = true;
    const seed: number = Math.PI / 4;
    const size: number = paddedWidth * paddedDepth;

    // this.data = new Uint8Array(size);
    const paddedData = new Float32Array(size);

    // Todo: keep track of the height data and find min/max
    let minHeightValue = Number.MAX_VALUE;
    let maxHeightValue = Number.MIN_VALUE;
    let minPValueAbs = 0.0; // Number.MAX_VALUE;
    let maxPValueAbs = 1.0; // Number.MIN_VALUE;
    let minPValue = Number.MAX_VALUE;
    let maxPValue = Number.MIN_VALUE;

    const perlin = new ImprovedNoise();
    const getHeight = (x: number, y: number, z: number): number => {
      if (useCustomNoise) {
        return noise.perlin3(x, y, z);
      } else {
        return perlin.noise(x, y, z);
      }
    };

    const randomizer = new CustomRandom(seed);
    // z in [0..1]
    const z: number = randomizer.next(); // customRandom(seed) * 100;

    let resolution = initialQuality; // 1.5;
    // const depthFactor = 0.15; // 0.15 for custom noise
    const depthFactor = 0.12; // 0.15 for custom noise
    const qualityFactor = 4.0;
    let computationalMax: number = 0.0;
    let computationalMin: number = 0.0;

    for (let j = 0; j < iterations; j++) {
      for (let i = 0; i < size; i++) {
        // The offset is measured in grid cells (not in noise space), so it is applied
        // before dividing by the resolution. This way all octaves are shifted consistently
        // and adjacent height maps (offset by `segments - 1`) share identical edge values.
        const gridX = (i % paddedWidth) - padding;
        const gridY = ~~(i / paddedWidth) - padding;
        const x = gridX + offset.x;
        const y = gridY + offset.y;
        // Map pValue from [-1...1] to [0...1] ?
        // const pValue = (1.0 + getHeight(x / resolution, y / resolution, z)) / 2.0;
        const pValue = getHeight(x / resolution, y / resolution, z);
        minPValue = Math.min(minPValue, pValue);
        maxPValue = Math.max(maxPValue, pValue);
        paddedData[i] += Math.abs(pValue * resolution * depthFactor);
        const isInside = gridX >= 0 && gridX < widthSegments && gridY >= 0 && gridY < depthSegments;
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
    console.log(
      "minHeightValue",
      minHeightValue,
      "maxHeightvalue",
      maxHeightValue,
      "minPValueAbs",
      minPValueAbs,
      "maxPValueAbs",
      maxPValueAbs,
      "minPValue",
      minPValue,
      "maxPValue",
      maxPValue,
      "computationalMin",
      computationalMin,
      "computationalMax",
      computationalMax
    );

    // Extract the inner (unpadded) values.
    this.padding = padding;
    this.paddedData = paddedData;
    if (padding === 0) {
      this.data = paddedData;
    } else {
      this.data = new Float32Array(widthSegments * depthSegments);
      for (let row = 0; row < depthSegments; row++) {
        const start = (row + padding) * paddedWidth + padding;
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
  getOffset(x: number, z: number): number {
    return Math.max(0, Math.min(z * this.depthSegments + x, this.data.length - 1));
  }

  getValueAt(x: number, z: number): number {
    return this.data[this.getOffset(x, z)];
  }

  setValueAt(x: number, z: number, newValue: number) {
    const index = this.getOffset(x, z);
    this.data[index] = newValue;
  }

  bilinearSmoothstep(squareSize: number): PerlinHeightMap {
    // const squareArea = squareSize * squareSize;
    for (var x = 0; x < this.widthSegments; x++) {
      for (var z = 0; z < this.depthSegments; z++) {
        this.setValueAt(x, z, this.aggregateNeightbourValues(x, z, squareSize));
      }
    }
    return this;
  }

  private aggregateNeightbourValues(x: number, z: number, squareSize: number): number {
    let value = 0;
    let count = 0;
    for (var i = 0; i < squareSize && x + i < this.widthSegments; i++) {
      for (var j = 0; j < squareSize && z + j < this.depthSegments; j++) {
        value += this.getValueAt(x + i, z + j);
        count++;
      }
    }
    return value / count;
  }
}
