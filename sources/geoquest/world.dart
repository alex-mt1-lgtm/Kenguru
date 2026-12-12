import 'browser.dart';
import 'dart:convert';



import 'catalog.dart';

typedef Ring = List<Offset>; // longitude, latitude
typedef Polygon = List<Ring>; // outer ring followed by holes

class World {
  World(this.land, this.continents, this._oceanRows);
  final List<dynamic> _oceanRows;
  static const _basins = [
    null,
    'pacific',
    'atlantic',
    'indian',
    'arctic',
    'southern',
  ];
  final List<Polygon> land;
  final Map<String, List<Polygon>> continents;

  static Future<World> load() async =>
      World.parse(await rootBundle.loadString('assets/world.json'));

  factory World.parse(String source) {
    final data = jsonDecode(source) as Map<String, dynamic>;
    List<Polygon> read(dynamic value) => [
      for (final poly in value as List)
        [
          for (final ring in poly as List)
            [
              for (final pair in ring as List)
                Offset(
                  (pair[0] as num).toDouble(),
                  (pair[1] as num).toDouble(),
                ),
            ],
        ],
    ];
    return World(
      read(data['land']),
      (data['continents'] as Map<String, dynamic>).map(
        (key, value) => MapEntry(key, read(value)),
      ),
      data['oceanRows'] as List<dynamic>? ?? const [],
    );
  }

  // Unwrap each ring before ray casting; test all three longitude copies.
  // Holes (large inland lakes) remain water rather than continent answers.
  static bool inRing(Ring ring, double longitude, double latitude) {
    if (ring.length < 3) return false;
    final xs = <double>[ring.first.dx];
    for (final point in ring.skip(1)) {
      var x = point.dx;
      while (x - xs.last > 180) {
        x -= 360;
      }
      while (x - xs.last < -180) {
        x += 360;
      }
      xs.add(x);
    }
    for (final shift in [-360.0, 0.0, 360.0]) {
      final x = longitude + shift;
      var inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        final yi = ring[i].dy, yj = ring[j].dy;
        if ((yi > latitude) != (yj > latitude) &&
            x < (xs[j] - xs[i]) * (latitude - yi) / (yj - yi) + xs[i]) {
          inside = !inside;
        }
      }
      if (inside) return true;
    }
    return false;
  }

  static bool inPolygons(List<Polygon> polygons, double lon, double lat) {
    for (final rings in polygons) {
      if (rings.isNotEmpty &&
          inRing(rings.first, lon, lat) &&
          !rings.skip(1).any((hole) => inRing(hole, lon, lat))) {
        return true;
      }
    }
    return false;
  }

  String? at(double lon, double lat, Kind layer) {
    if (lat.abs() > 90 || lon.abs() > 180) return null;
    if (layer == Kind.continent) {
      for (final entry in continents.entries) {
        if (inPolygons(entry.value, lon, lat)) return entry.key;
      }
      return null;
    }
    // Natural Earth water mask. Longitude is cyclic at the antimeridian.
    // Each run packs its exclusive end column and a 3-bit ocean id.
    if (_oceanRows.isEmpty) return null;
    final scale = _oceanRows.length ~/ 180;
    final y = ((lat + 90) * scale).floor().clamp(0, _oceanRows.length - 1);
    final x = ((lon + 180) * scale).floor() % (360 * scale);
    final row = _oceanRows[y] as List<dynamic>;
    for (final entry in row) {
      final run = entry as int;
      if (x < (run >> 3)) return _basins[run & 7];
    }
    return null;
  }
}
