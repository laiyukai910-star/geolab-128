// Generated from src-ts/wireLayers.ts. Run npm run browser:build to regenerate.
function wireCell(values, index) {
  const value = values[index];
  if (value === void 0) {
    throw new Error(`Wire layer is shorter than the grid at cell ${index}`);
  }
  return value;
}
function wireCellNamed(values, index, name) {
  const value = values[index];
  if (value === void 0) {
    throw new Error(`${name} is shorter than the grid at cell ${index}`);
  }
  return value;
}
export {
  wireCell,
  wireCellNamed
};
