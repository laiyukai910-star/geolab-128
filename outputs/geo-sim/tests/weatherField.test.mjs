import assert from "node:assert/strict";
import { buildModel, createDefaultParams } from "../src/geoEngine.js";
import { blendBearing, terrainAt, upstreamBarrier } from "../src/weatherField.js";

assert.equal(blendBearing(350, 10, 0.5), 0);
assert.equal(blendBearing(10, 350, 0.5), 0);
assert.equal(blendBearing(270, NaN, 1), 270);
const ridge = { n: 5, height: new Float32Array(25), cellSizeKm: 1 };
ridge.height[1] = 900;
assert.equal(terrainAt(ridge, 0.5, 0.5, 100), 300);
assert.equal(upstreamBarrier(ridge, 4, 0, 1, -3e-16, 0, 0, 2), 0);
assert.ok(upstreamBarrier(ridge, 4, 0, 1, -3e-16, 0, 0, 4) > 400);
assert.equal(upstreamBarrier(ridge, 4, 0, -1, 0, 0, 0, 4), 0);

const params = { ...createDefaultParams(), resolution: 33, mapSizeKm: 8, windSpeed: 0 };
const calm = buildModel(params);
assert.ok(calm.windSpeed.every(v => v === 0));
assert.ok(calm.rainShadow.every(v => v === 0));
assert.ok(calm.windUplift.every(v => v === 0));
const zero = { width: 8, height: 8, data: new Float32Array(64), bounds: [0, 0, 8, 8] };
const dry = buildModel({ ...params, externalDataWeight: 1, externalLayers: { precipitation: zero } });
assert.ok(dry.precipitation.every(v => v === 0));
assert.ok(dry.temperature.every(Number.isFinite));
