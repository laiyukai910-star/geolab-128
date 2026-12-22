//! Local central differences for the interactive grid, distinct from the Horn audit.
//! Rows run south. Preserve the renderer's existing aspect convention.
pub fn gradients(
    height: &[f32],
    n: usize,
    step_m: f64,
    slope: &mut [f32],
    aspect: &mut [f32],
) -> bool {
    if n < 2
        || n.checked_mul(n) != Some(height.len())
        || height.len() != slope.len()
        || height.len() != aspect.len()
        || !step_m.is_finite()
        || step_m <= 0.0
    {
        return false;
    }
    for y in 0..n {
        let north = y.saturating_sub(1);
        let south = (y + 1).min(n - 1);
        let dy = (south - north) as f64 * step_m;
        for x in 0..n {
            let west = x.saturating_sub(1);
            let east = (x + 1).min(n - 1);
            let gx = (height[y * n + east] as f64 - height[y * n + west] as f64)
                / ((east - west) as f64 * step_m);
            let gy = (height[south * n + x] as f64 - height[north * n + x] as f64) / dy;
            let i = y * n + x;
            slope[i] = (gx * gx + gy * gy).sqrt().atan().to_degrees() as f32;
            aspect[i] = ((gx.atan2(gy).to_degrees() + 360.0) % 360.0) as f32;
        }
    }
    true
}

#[test]
fn planar_edges_and_invalid_shape() {
    let mut slope = [0.0; 9];
    let mut aspect = [0.0; 9];
    let z = [0., 2., 4., 0., 2., 4., 0., 2., 4.];
    assert!(gradients(&z, 3, 2.0, &mut slope, &mut aspect));
    assert_eq!(slope, [45.; 9]);
    assert_eq!(aspect, [90.; 9]);
    assert!(!gradients(&z, 2, 2.0, &mut slope, &mut aspect));
}
