"""Independent numerical check. Run with Python, NumPy and SciPy."""
import json
import sys
from urllib.request import Request, urlopen

import numpy as np
from scipy.ndimage import sobel


def terrain(base, z, dx, dy):
    data = dict(width=z.shape[1], height=z.shape[0], spacingXM=dx, spacingYM=dy,
                elevationM=z.ravel().tolist())
    request = Request(base.rstrip("/") + "/v1/terrain", json.dumps(data).encode(),
                      {"Content-Type": "application/json"})
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def check(base):
    dx, dy = 13., 29.
    y, x = np.indices((97, 151))
    z = 420 + .004*x*y + 63*np.sin(.12*x) + 29*np.cos(.31*y)
    report = terrain(base, z, dx, dy)
    assert report["validNodes"] == z.size
    gx = sobel(z, axis=1, mode="nearest") / (8*dx)
    gy = sobel(z, axis=0, mode="nearest") / (8*dy)
    gx[:, [0, -1]] *= 2
    gy[[0, -1], :] *= 2
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    # Independent angular formulation of oblique illumination.
    shade = np.zeros_like(z)
    for bearing, weight in [(270, .25), (315, .5), (0, .25)]:
        incident = np.cos(slope) + np.sin(slope)*np.cos(aspect-np.radians(bearing))
        shade += weight * np.maximum(0, incident) / np.sqrt(2)
    for field, expected in [("slopeDeg", np.degrees(slope)),
                            ("aspectDeg", np.degrees(aspect)), ("hillshade", shade)]:
        delta = np.array(report[field]).reshape(z.shape) - expected
        if field == "aspectDeg":
            delta = (delta + 180) % 360 - 180
        error = np.max(np.abs(delta))
        print(f"{field}: max absolute error {error:.3g} on {z.size} nodes")
        if not error < 1e-8:
            raise AssertionError(field)


if __name__ == "__main__":
    check(sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:48129")
