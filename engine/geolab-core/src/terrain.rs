//! Metric, north-up point grids. Row indices increase southwards.
use crate::{MAX_CORE_CELLS, ModelError};
use serde::{Deserialize, Serialize};
use std::f64::consts::FRAC_1_SQRT_2;

pub const METHOD: &str = "horn-3x3-metric-v1";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TerrainInput {
    pub width: usize,
    pub height: usize,
    pub spacing_x_m: f64,
    pub spacing_y_m: f64,
    pub elevation_m: Vec<Option<f64>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerrainReport {
    pub method: &'static str,
    pub width: usize,
    pub height: usize,
    pub spacing_x_m: f64,
    pub spacing_y_m: f64,
    pub valid_nodes: usize,
    pub flat_nodes: usize,
    pub slope_deg: Vec<Option<f64>>,
    pub aspect_deg: Vec<Option<f64>>,
    pub hillshade: Vec<Option<f64>>,
}

#[derive(Clone, Copy)]
pub(crate) struct Grid {
    pub width: usize,
    pub height: usize,
    pub dx: f64,
    pub dy: f64,
}

impl Grid {
    // Horn weights across the derivative, actual one-sided span at the perimeter.
    #[inline]
    pub fn gradient(self, i: usize, z: impl Fn(usize) -> f64) -> (f64, f64) {
        let x = i % self.width;
        let y = i / self.width;
        let w = x.saturating_sub(1);
        let e = (x + 1).min(self.width - 1);
        let n = y.saturating_sub(1) * self.width;
        let s = (y + 1).min(self.height - 1) * self.width;
        let row = i - x;
        let gx = ((z(n + e) - z(n + w)) + 2.0 * (z(row + e) - z(row + w)) + (z(s + e) - z(s + w)))
            / (4.0 * (e - w) as f64 * self.dx);
        let gy = ((z(s + w) - z(n + w)) + 2.0 * (z(s + x) - z(n + x)) + (z(s + e) - z(n + e)))
            / (4.0 * ((s - n) / self.width) as f64 * self.dy);
        (gx, gy)
    }
}

pub(crate) fn bands(gx: f64, gy: f64) -> (f64, f64, f64) {
    let mag2 = gx * gx + gy * gy;
    let aspect = if mag2 == 0.0 {
        0.0
    } else {
        (-gx).atan2(gy).to_degrees().rem_euclid(360.0) % 360.0
    };
    // Lambertian relief: NW key and W/N fills, all at 45 degrees elevation.
    let light = |dot: f64| (1.0 + dot).max(0.0);
    let shade = (2.0 * light((gx + gy) * FRAC_1_SQRT_2) + light(gx) + light(gy))
        * (0.25 * FRAC_1_SQRT_2)
        / (1.0 + mag2).sqrt();
    (mag2.sqrt().atan().to_degrees(), aspect, shade)
}

pub fn analyze(input: &TerrainInput) -> Result<TerrainReport, ModelError> {
    let TerrainInput {
        width,
        height,
        spacing_x_m: dx,
        spacing_y_m: dy,
        ref elevation_m,
    } = *input;
    let len = width.saturating_mul(height);
    if width < 2 || height < 2 || len > MAX_CORE_CELLS || len != elevation_m.len() {
        return Err(ModelError::new(
            "grid",
            "Expected a rectangular grid of at least 2x2 within the core limit",
        ));
    }
    for (name, v) in [("spacingXM", dx), ("spacingYM", dy)] {
        if !(1e-6..=1e8).contains(&v) {
            return Err(ModelError::new(
                name,
                "Spacing must be in [1e-6, 1e8] metres",
            ));
        }
    }
    if elevation_m
        .iter()
        .flatten()
        .any(|v| !v.is_finite() || v.abs() > 1e7)
    {
        return Err(ModelError::new(
            "elevationM",
            "Expected finite metres within +/- 1e7 or null",
        ));
    }
    let grid = Grid {
        width,
        height,
        dx,
        dy,
    };
    let mut out = TerrainReport {
        method: METHOD,
        width,
        height,
        spacing_x_m: dx,
        spacing_y_m: dy,
        valid_nodes: 0,
        flat_nodes: 0,
        slope_deg: vec![None; len],
        aspect_deg: vec![None; len],
        hillshade: vec![None; len],
    };
    for i in 0..len {
        if elevation_m[i].is_none() {
            continue;
        }
        let (gx, gy) = grid.gradient(i, |j| elevation_m[j].unwrap_or(f64::NAN));
        if !gx.is_finite() || !gy.is_finite() {
            continue;
        }
        let (slope, aspect, shade) = bands(gx, gy);
        out.valid_nodes += 1;
        out.slope_deg[i] = Some(slope);
        out.hillshade[i] = Some(shade);
        if slope == 0.0 {
            out.flat_nodes += 1;
        } else {
            out.aspect_deg[i] = Some(aspect);
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rectangular_planes_and_masks() {
        let mut dem = TerrainInput {
            width: 4,
            height: 3,
            spacing_x_m: 2.,
            spacing_y_m: 3.,
            elevation_m: vec![Some(0.); 12],
        };
        for (x, y, az) in [
            (1., 0., 270.),
            (-1., 0., 90.),
            (0., 1., 0.),
            (0., -1., 180.),
        ] {
            for i in 0..12 {
                dem.elevation_m[i] = Some(10. + (i % 4) as f64 * 2. * x + (i / 4) as f64 * 3. * y);
            }
            let report = analyze(&dem).unwrap();
            assert_eq!(report.aspect_deg, vec![Some(az); 12]);
            assert!(
                report
                    .slope_deg
                    .iter()
                    .all(|v| (v.unwrap() - 45.).abs() < 1e-10)
            );
        }
        dem.elevation_m.fill(Some(2.));
        dem.elevation_m[5] = None;
        let report = analyze(&dem).unwrap();
        assert_eq!((report.valid_nodes, report.flat_nodes), (3, 3));
        assert!(report.aspect_deg.iter().all(Option::is_none));
        assert!(report.hillshade[5].is_none());
        assert_eq!(report.hillshade[3], Some(FRAC_1_SQRT_2));
        dem.spacing_y_m = 0.;
        assert!(analyze(&dem).is_err());
    }
}
