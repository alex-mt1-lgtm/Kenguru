import 'browser.dart';




/// Coordinates refer to the full, original raster; never to a crop or screen.
sealed class MapHint {
  const MapHint(this.mapId);
  final String mapId;

  /// Also validate hand-authored Dart metadata before exposing a marker.
  bool validFor(String id) {
    if (mapId != id) return false;
    return switch (this) {
      PointMapHint(:final x, :final y) => _unit(x) && _unit(y),
      AreaMapHint(:final bounds) =>
        _unit(bounds.left) &&
            _unit(bounds.top) &&
            _unit(bounds.right) &&
            _unit(bounds.bottom) &&
            bounds.left < bounds.right &&
            bounds.top < bounds.bottom,
    };
  }

  static MapHint? parse(Object? value, String? materialMapId) {
    if (value is! Map<String, dynamic> ||
        materialMapId == null ||
        value['mapId'] != materialMapId) {
      return null;
    }
    if (value['type'] == 'point' &&
        value.keys.toSet().containsAll({'type', 'mapId', 'x', 'y'}) &&
        value.length == 4 &&
        _unit(value['x']) &&
        _unit(value['y'])) {
      return PointMapHint(
        materialMapId,
        (value['x'] as num).toDouble(),
        (value['y'] as num).toDouble(),
      );
    }
    final bounds = value['bounds'];
    if (value['type'] == 'area' &&
        value.length == 3 &&
        value.keys.toSet().containsAll({'type', 'mapId', 'bounds'}) &&
        bounds is List &&
        bounds.length == 4 &&
        bounds.every(_unit) &&
        (bounds[0] as num) < (bounds[2] as num) &&
        (bounds[1] as num) < (bounds[3] as num)) {
      return AreaMapHint(
        materialMapId,
        Rect.fromLTRB(
          (bounds[0] as num).toDouble(),
          (bounds[1] as num).toDouble(),
          (bounds[2] as num).toDouble(),
          (bounds[3] as num).toDouble(),
        ),
      );
    }
    return null;
  }

  static bool _unit(Object? n) => n is num && n.isFinite && n >= 0 && n <= 1;
}

final class PointMapHint extends MapHint {
  const PointMapHint(super.mapId, this.x, this.y);
  final double x, y;
}

final class AreaMapHint extends MapHint {
  const AreaMapHint(super.mapId, this.bounds);
  final Rect bounds;
}

