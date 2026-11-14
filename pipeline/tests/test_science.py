import numpy as np

from lunar_pipeline.terrain.science import block_mean


def test_block_mean_averages_source_pixels_into_cells():
    # 160 m grid, 2 x 2 cells centred at (0, 0), (160, 0), (0, 160), (160, 160).
    px = np.array([-50.0, 50.0, 150.0, 200.0, 10.0, 300.0])
    py = np.array([0.0, 10.0, 0.0, 0.0, 170.0, 500.0])  # last point is outside the grid
    vals = np.array([0.0, 1.0, 0.5, np.nan, 1.0, 9.0])
    out = block_mean(vals, px, py, 0.0, 0.0, 160.0, 2, 2)
    assert out.shape == (2, 2)
    assert out[0, 0] == 0.5  # mean of 0 and 1
    assert out[0, 1] == 0.5  # NaN source ignored
    assert out[1, 0] == 1.0  # row grows with +y
    assert np.isnan(out[1, 1])  # no source pixel
