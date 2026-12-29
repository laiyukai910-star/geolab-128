//! Dense float32 adapter for interactive terrain.
pub fn gradients(
    height: &[f32],
    n: usize,
    step_m: f64,
    slope: &mut [f32],
    aspect: &mut [f32],
    mut shade: Option<&mut [f32]>,
) -> bool {
    if n < 2
        || n.checked_mul(n) != Some(height.len())
        || height.len() != slope.len()
        || height.len() != aspect.len()
        || shade.as_ref().is_some_and(|s| s.len() != height.len())
        || !height.iter().all(|v| v.is_finite())
        || !step_m.is_finite()
        || step_m <= 0.0
    {
        return false;
    }
    let grid = crate::terrain::Grid {
        width: n,
        height: n,
        dx: step_m,
        dy: step_m,
    };
    for i in 0..height.len() {
        let (gx, gy) = grid.gradient(i, |j| height[j] as f64);
        let (s, a, h) = crate::terrain::bands(gx, gy);
        slope[i] = s as f32;
        aspect[i] = (a as f32) % 360.;
        if let Some(out) = shade.as_deref_mut() {
            out[i] = h as f32;
        }
    }
    true
}

#[test]
fn planar_edges_and_invalid_shape() {
    let mut slope = [0.0; 9];
    let mut aspect = [0.0; 9];
    let z = [0., 2., 4., 0., 2., 4., 0., 2., 4.];
    assert!(gradients(&z, 3, 2.0, &mut slope, &mut aspect, None));
    assert_eq!(slope, [45.; 9]);
    assert_eq!(aspect, [270.; 9]);
    assert!(!gradients(&z, 2, 2.0, &mut slope, &mut aspect, None));
}
