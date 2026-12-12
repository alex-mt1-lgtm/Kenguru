import '../../browser.dart';
import 'dart:convert';
import 'dart:math' as math;



import '../../mail_redesign_probe/geo/probe_data.dart';
import '../../world.dart';

/// Fixed, answer-independent regional camera. CHN is deliberately clipped at
/// its northern edge; its stored polygons remain full original source shapes.
class RegionalBounds {
  const RegionalBounds(this.west, this.east, this.south, this.north);
  final double west, east, south, north;

  Offset project(Offset point, Size size) => Offset(
    (point.dx - west) / (east - west) * size.width,
    (north - point.dy) / (north - south) * size.height,
  );

  Offset unproject(Offset point, Size size) => Offset(
    west + point.dx / size.width * (east - west),
    north - point.dy / size.height * (north - south),
  );

  bool contains(Offset point) =>
      point.dx > west &&
      point.dx < east &&
      point.dy > south &&
      point.dy < north;
}

const southAsiaBounds = RegionalBounds(60, 135, 5, 43);
const regionalSourceVersion =
    'naturalearth:ne_10m_admin_0_countries@ca96624a56bd078437bca8184e78163e5039ad19';
const regionalCandidateIds = {'ind', 'pak', 'bgd', 'chn'};

enum _Location { outside, interior, boundary }

/// Immutable evidence snapshot. The old six country *show* rights are kept
/// separate from the four regionally validated *find* rights. No route state,
/// rewards, answer ID, storage, network, or guessed country centre enters here.
class RegionalGeo {
  RegionalGeo._(
    this.countries,
    this.land,
    this._legacy,
    this._legacyOutlines,
    this.geometryVersion,
    this.sourceRefs,
  );

  final Map<String, ProbeCountry> countries;
  final List<GeoPolygon> land; // 110m physical coastline, never political hits.
  final GeoProbeData _legacy;
  final Map<String, ProbeCountry> _legacyOutlines;
  final String geometryVersion;
  final List<String> sourceRefs;
  RegionalBounds get fixedRegionBounds => southAsiaBounds;

  /// Works on a device: all files are bundled; no dart:io File at runtime.
  static Future<RegionalGeo> load({AssetBundle? bundle}) async {
    final assets = bundle ?? rootBundle;
    final results = await Future.wait([
      assets.loadString('assets/traveler_mail_geo/south_asia_countries.json'),
      assets.loadString('assets/mail_redesign_probe/countries.geo.json'),
      assets.loadString('assets/mail_redesign_probe/country-capabilities.json'),
      assets.loadString('assets/traveler_mail/catalogue.json'),
      assets.loadString('assets/world.json'),
    ]);
    return parse(
      region: results[0],
      legacyShapes: results[1],
      legacyCapabilities: results[2],
      catalogue: results[3],
      physical: results[4],
    );
  }

  static RegionalGeo parse({
    required String region,
    required String legacyShapes,
    required String legacyCapabilities,
    required String catalogue,
    required String physical,
  }) {
    final old = GeoProbeData.parse(legacyShapes, legacyCapabilities, catalogue);
    final decoded = jsonDecode(region);
    if (decoded is! Map<String, dynamic> ||
        decoded['schemaVersion'] != 1 ||
        decoded['coordinateSystem'] != 'WGS84 lon/lat' ||
        decoded['sourceVersion'] != regionalSourceVersion ||
        decoded['countries'] is! List) {
      throw const FormatException('regional geometry schema/source mismatch');
    }
    final entries = <String, ProbeCountry>{};
    for (final item in decoded['countries'] as List) {
      if (item is! Map<String, dynamic> ||
          item['countryId'] is! String ||
          item['polygons'] is! List) {
        throw const FormatException('regional country');
      }
      final id = item['countryId'] as String;
      if (!regionalCandidateIds.contains(id) ||
          entries.containsKey(id) ||
          !old.catalogueNames.containsKey(id) ||
          old.countries.containsKey(id)) {
        throw const FormatException('unknown/duplicate regional ID');
      }
      final polygons = <GeoPolygon>[];
      for (final polygon in item['polygons'] as List) {
        if (polygon is! List || polygon.isEmpty) {
          throw const FormatException('empty polygon');
        }
        final rings = <GeoRing>[];
        for (final ring in polygon) {
          if (ring is! List || ring.length < 4) {
            throw const FormatException('short ring');
          }
          final points = <Offset>[];
          for (final raw in ring) {
            if (raw is! List ||
                raw.length != 2 ||
                raw[0] is! num ||
                raw[1] is! num) {
              throw const FormatException('invalid coordinate');
            }
            final lon = (raw[0] as num).toDouble(),
                lat = (raw[1] as num).toDouble();
            if (!lon.isFinite ||
                !lat.isFinite ||
                lon < -180 ||
                lon > 180 ||
                lat < -90 ||
                lat > 90) {
              throw const FormatException('invalid lon/lat');
            }
            points.add(Offset(lon, lat));
          }
          var twiceArea = 0.0;
          for (var i = 1; i < points.length; i++) {
            twiceArea +=
                points[i - 1].dx * points[i].dy -
                points[i].dx * points[i - 1].dy;
          }
          if (points.first != points.last || twiceArea.abs() < 1e-12) {
            throw const FormatException('open/degenerate ring');
          }
          rings.add(List.unmodifiable(points));
        }
        polygons.add(List.unmodifiable(rings));
      }
      if (polygons.isEmpty) throw const FormatException('empty country');
      entries[id] = ProbeCountry(id, List.unmodifiable(polygons), const []);
    }
    if (entries.length != regionalCandidateIds.length) {
      throw const FormatException('missing regional candidate');
    }
    // Source coastline stays ungraded: it cannot confer country rights.
    final coast = World.parse(physical);
    final land = List<GeoPolygon>.unmodifiable([
      for (final polygon in coast.land)
        List<GeoRing>.unmodifiable([
          for (final ring in polygon) List<Offset>.unmodifiable(ring),
        ]),
    ]);
    final legacyOutlines = Map<String, ProbeCountry>.unmodifiable({
      for (final entry in old.countries.entries)
        if (old.records[entry.key]!.geometry.verified)
          entry.key: ProbeCountry(
            entry.key,
            List<GeoPolygon>.unmodifiable([
              for (final polygon in entry.value.polygons)
                List<GeoRing>.unmodifiable([
                  for (final ring in polygon) List<Offset>.unmodifiable(ring),
                ]),
            ]),
            List<ProbePlace>.unmodifiable(entry.value.places),
          ),
    });
    return RegionalGeo._(
      Map.unmodifiable(entries),
      land,
      old,
      legacyOutlines,
      regionalSourceVersion,
      const [
        regionalSourceVersion,
        'naturalearth:110m-physical-land@assets/world.json',
      ],
    );
  }

  bool showCountry(String id) =>
      countries.containsKey(id) || _legacy.records[id]?.show == true;

  /// Album-only access to a sourced outline, not permission to grade a tap.
  ProbeCountry? countryOutline(String id) =>
      countries[id] ?? _legacyOutlines[id];

  /// Only comparable South Asia/adjacent China candidates have find rights;
  /// legacy contour presence or catalogue membership NEVER grants find rights.
  bool findCountry(String id) => countries.containsKey(id);

  /// New region has no verified capital points. Stage 1 verified place IDs
  /// remain available for an explicitly post-answer album, not a quiz overlay.
  bool showPlace(String id, String placeId) =>
      _legacy.canShowPoint(id, placeId);

  /// Explicitly sourced point/role for an old album entry. Never auto-insert
  /// into a question or create a country centre from it.
  ProbePlace? verifiedPlace(String id, String placeId) {
    if (!showPlace(id, placeId)) return null;
    for (final point in _legacy.countries[id]?.places ?? const <ProbePlace>[]) {
      if (point.id == placeId) return point;
    }
    return null;
  }

  // Uses identical lon/lat polygons and projection as the painter; strict rim
  // or *any* overlap returns null, including boundary of one inside another.
  String? hit(Offset point) {
    if (!point.dx.isFinite ||
        !point.dy.isFinite ||
        !southAsiaBounds.contains(point)) {
      return null;
    }
    String? candidate;
    for (final country in countries.values) {
      final position = _inCountry(country, point);
      if (position == _Location.boundary) return null;
      if (position == _Location.interior) {
        if (candidate != null) return null;
        candidate = country.id;
      }
    }
    return candidate;
  }

  static _Location _inCountry(ProbeCountry country, Offset point) {
    var inside = false;
    for (final polygon in country.polygons) {
      final outer = _inRing(polygon.first, point);
      if (outer == _Location.boundary) return _Location.boundary;
      if (outer == _Location.outside) continue;
      var hole = false;
      for (final ring in polygon.skip(1)) {
        final location = _inRing(ring, point);
        if (location == _Location.boundary) return _Location.boundary;
        if (location == _Location.interior) hole = true;
      }
      if (!hole) inside = true;
    }
    return inside ? _Location.interior : _Location.outside;
  }

  static _Location _inRing(GeoRing ring, Offset point) {
    final xs = <double>[ring.first.dx];
    for (final vertex in ring.skip(1)) {
      var x = vertex.dx;
      while (x - xs.last > 180) {
        x -= 360;
      }
      while (x - xs.last < -180) {
        x += 360;
      }
      xs.add(x);
    }
    var anyInside = false;
    for (final shift in [-360.0, 0.0, 360.0]) {
      final x = point.dx + shift;
      var inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        final dx = xs[j] - xs[i], dy = ring[j].dy - ring[i].dy;
        final px = x - xs[i], py = point.dy - ring[i].dy;
        const epsilon = 1e-10; // Arithmetic only, not a widened hit target.
        if (x >= math.min(xs[i], xs[j]) - epsilon &&
            x <= math.max(xs[i], xs[j]) + epsilon &&
            point.dy >= math.min(ring[i].dy, ring[j].dy) - epsilon &&
            point.dy <= math.max(ring[i].dy, ring[j].dy) + epsilon &&
            (dx * py - dy * px).abs() <=
                epsilon * math.sqrt(dx * dx + dy * dy)) {
          return _Location.boundary;
        }
        if ((ring[i].dy > point.dy) != (ring[j].dy > point.dy) &&
            x <
                (xs[j] - xs[i]) *
                        (point.dy - ring[i].dy) /
                        (ring[j].dy - ring[i].dy) +
                    xs[i]) {
          inside = !inside;
        }
      }
      if (inside) anyInside = true;
    }
    return anyInside ? _Location.interior : _Location.outside;
  }
}
