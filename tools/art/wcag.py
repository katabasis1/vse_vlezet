"""WCAG 2.1 contrast for the Python art tools (the TypeScript twin is tools/art/contrast.ts)."""
import numpy as np

NON_TEXT = 3.0  # WCAG 2.1 SC 1.4.11 Non-text Contrast: parts needed to see a control, against what is next to them


def hexrgb(v):
    """0xRRGGBB → 0..255 float RGB."""
    return np.array([(v >> 16) & 255, (v >> 8) & 255, v & 255], dtype=np.float64)


def luminance(rgb):
    """WCAG relative luminance of 0..255 sRGB."""
    c = np.asarray(rgb, dtype=np.float64) / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return float(lin @ np.array([0.2126, 0.7152, 0.0722]))


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)))
    return (lb + 0.05) / (la + 0.05)
