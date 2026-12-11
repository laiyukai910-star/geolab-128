// Preserve unresolved procedural relief as highlight width, rather than sparkling pixels.
// Three already filters geometric normals; only the added material normal is measured here.
export const MATERIAL_FILTERING_GLSL = /* glsl */`
float materialFilteredRoughness(float roughness, vec3 baseNormal, vec3 detailNormal) {
  vec3 detail = detailNormal - baseNormal;
  vec3 dx = dFdx(detail), dy = dFdy(detail);
  float variance = min(0.18, 0.5 * (dot(dx, dx) + dot(dy, dy)));
  float alpha = roughness * roughness;
  return clamp(pow(alpha * alpha + variance, 0.25), 0.02, 1.0);
}
`;
