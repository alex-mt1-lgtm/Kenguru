import 'browser.dart';
import 'dart:math' as math;



/// Greenwich-centred Equal Earth, on the unwarped Commons 2060 x 1008 raster.
/// The visible geographic envelope runs x=6..2054 at the equator and
/// y=6..1002 at the poles; the 6px outer margin is NOT geographic space.
/// Scale both axes to this envelope, not to a 360° x 180° rectangle.
class EqualEarth {
  static const rasterSize = Size(2060, 1008);
  static const geographicPixels = Rect.fromLTRB(6, 6, 2054, 1002);
  static const _a1 = 1.340264;
  static const _a2 = -0.081106;
  static const _a3 = 0.000893;
  static const _a4 = 0.003796;
  static final double _poleTheta = math.asin(math.sqrt(3) / 2);
  static final double _maxY = _y(_poleTheta);
  static final double _maxX = 2 * math.sqrt(3) * math.pi / (3 * _a1);

  static double _y(double t) =>
      t * (_a1 + _a2 * t * t + _a3 * math.pow(t, 6) + _a4 * math.pow(t, 8));
  static double _dy(double t) =>
      _a1 +
      3 * _a2 * t * t +
      7 * _a3 * math.pow(t, 6) +
      9 * _a4 * math.pow(t, 8);

  /// Result in coordinates of the ORIGINAL image (before layout/zoom).
  static Offset project(double longitude, double latitude) {
    assert(longitude >= -180 && longitude <= 180);
    assert(latitude >= -90 && latitude <= 90);
    final t = math.asin(math.sqrt(3) / 2 * math.sin(latitude * math.pi / 180));
    final x =
        (2 * math.sqrt(3) * longitude * math.pi / 180 * math.cos(t)) /
        (3 * _dy(t));
    return Offset(
      rasterSize.width / 2 + x * geographicPixels.width / (2 * _maxX),
      rasterSize.height / 2 - _y(t) * geographicPixels.height / (2 * _maxY),
    );
  }

  /// null outside the curved globe, including the white image corners.
  static Offset? inverse(Offset pixel) {
    final y =
        (rasterSize.height / 2 - pixel.dy) *
        2 *
        _maxY /
        geographicPixels.height;
    if (y.abs() > _maxY + 1e-9) return null;
    var low = -_poleTheta, high = _poleTheta;
    for (var i = 0; i < 48; i++) {
      final mid = (low + high) / 2;
      if (_y(mid) < y) {
        low = mid;
      } else {
        high = mid;
      }
    }
    final t = y.abs() >= _maxY - 1e-9
        ? (y < 0 ? -_poleTheta : _poleTheta)
        : (low + high) / 2;
    final longitude =
        (pixel.dx - rasterSize.width / 2) *
        2 *
        _maxX /
        geographicPixels.width *
        3 *
        _dy(t) /
        (2 * math.sqrt(3) * math.cos(t)) *
        180 /
        math.pi;
    if (longitude.abs() > 180 + 1e-8) return null;
    final latitude =
        math.asin((2 / math.sqrt(3) * math.sin(t)).clamp(-1.0, 1.0)) *
        180 /
        math.pi;
    return Offset(longitude.clamp(-180.0, 180.0), latitude);
  }

  static Offset onScreen(double lon, double lat, Size size) {
    final pixel = project(lon, lat);
    return Offset(
      pixel.dx * size.width / rasterSize.width,
      pixel.dy * size.height / rasterSize.height,
    );
  }

  static Offset? fromScreen(Offset point, Size size) => inverse(
    Offset(
      point.dx * rasterSize.width / size.width,
      point.dy * rasterSize.height / size.height,
    ),
  );

}
