import '../../browser.dart';
import 'dart:convert';
import 'dart:math' as math;



typedef GeoRing = List<Offset>;
typedef GeoPolygon = List<GeoRing>; // Outer ring, followed by holes.

enum _RingPosition { outside, inside, boundary }

class ProbePlace {
  const ProbePlace(this.id, this.role, this.name, this.coordinate);
  final String id, role, name;
  final Offset coordinate; // WGS84 longitude, latitude, NOT a capital fallback.
}

class ProbeCountry {
  const ProbeCountry(this.id, this.polygons, this.places);
  final String id;
  final List<GeoPolygon> polygons;
  final List<ProbePlace> places;
}

class ProbeCapability {
  const ProbeCapability(this.status, this.sourceRefs, this.limitations);
  final String status;
  final List<String> sourceRefs, limitations;
  bool get verified => status == 'verified';

  factory ProbeCapability.parse(Object? value) {
    if (value is! Map<String, dynamic> ||
        !{'verified', 'missing', 'unverified'}.contains(value['status']) ||
        value['sourceRefs'] is! List || value['limitations'] is! List) {
      throw const FormatException('invalid capability');
    }
    List<String> strings(Object? raw) {
      final list = raw as List;
      if (list.any((x) => x is! String || x.isEmpty)) {
        throw const FormatException('invalid capability strings');
      }
      return List<String>.unmodifiable(list.cast<String>());
    }
    final source = strings(value['sourceRefs']);
    final limits = strings(value['limitations']);
    if (value['status'] == 'verified' && source.isEmpty) {
      throw const FormatException('verified without source');
    }
    return ProbeCapability(value['status'] as String, source, limits);
  }
}

class ProbeRecord {
  const ProbeRecord(this.id, this.location, this.geometry, this.selection, this.points);
  final String id;
  final ProbeCapability location, geometry, selection;
  final Map<String, ProbeCapability> points;
  bool get show => location.verified || geometry.verified;
  bool get selectable => geometry.verified && selection.verified;
}

/// Only the six explicit records can become map-ready. All other catalog IDs
/// default to missing; catalogue text is not evidence of geometry readiness.
class GeoProbeData {
  GeoProbeData._(this.countries, this.records, this.catalogueNames, this.catalogueDetails);
  final Map<String, ProbeCountry> countries;
  final Map<String, ProbeRecord> records;
  final Map<String, String> catalogueNames;
  final Map<String, String> catalogueDetails;

  static GeoProbeData parse(String shapes, String capabilities, String catalogue) {
    final raw = jsonDecode(shapes);
    final caps = jsonDecode(capabilities);
    final facts = jsonDecode(catalogue);
    if (raw is! Map<String, dynamic> || raw['schemaVersion'] != 1 ||
        raw['coordinateSystem'] != 'WGS84 lon/lat' || raw['countries'] is! List ||
        caps is! Map<String, dynamic> || caps['schemaVersion'] != 1 || caps['records'] is! List ||
        facts is! Map<String, dynamic> || facts['countries'] is! List) {
      throw const FormatException('probe schema');
    }
    final names = <String, String>{};
    final details = <String, String>{};
    final factPlaces = <String, Map<String, String>>{};
    final factPlaceNames = <String, Map<String, String>>{};
    for (final item in facts['countries'] as List) {
      if (item is! Map<String, dynamic> || item['id'] is! String || item['nameRu'] is! String || item['capitals'] is! List) {
        throw const FormatException('catalogue record');
      }
      final id = item['id'] as String;
      if (names.containsKey(id)) throw const FormatException('duplicate catalogue ID');
      names[id] = item['nameRu'] as String;
      final population = item['population'];
      final capitals = (item['capitals'] as List).map((p) {
        final place = p as Map;
        return '${place['nameRu']} (${place['roleRu']})';
      }).join('; ');
      details[id] = 'Население: ${population ?? 'нет данных'} · $capitals';
      factPlaces[id] = {
        for (final p in item['capitals'] as List) (p as Map)['id'] as String: p['roleRu'] as String,
      };
      factPlaceNames[id] = {
        for (final p in item['capitals'] as List) (p as Map)['id'] as String: p['nameRu'] as String,
      };
    }
    final records = <String, ProbeRecord>{};
    for (final obj in caps['records'] as List) {
      if (obj is! Map<String, dynamic> || obj['countryId'] is! String || obj['places'] is! List) {
        throw const FormatException('record');
      }
      final id = obj['countryId'] as String;
      if (!RegExp(r'^[a-z]{3}$').hasMatch(id) || !names.containsKey(id) || records.containsKey(id)) {
        throw const FormatException('mismatched or duplicate country ID');
      }
      final points = <String, ProbeCapability>{};
      for (final entry in obj['places'] as List) {
        if (entry is! Map<String, dynamic> || entry['placeId'] is! String ||
            entry['roleRu'] != factPlaces[id]![entry['placeId']] || points.containsKey(entry['placeId'])) {
          throw const FormatException('mismatched or duplicate place ID/role');
        }
        points[entry['placeId'] as String] = ProbeCapability.parse(entry['point']);
      }
      records[id] = ProbeRecord(id, ProbeCapability.parse(obj['location']),
          ProbeCapability.parse(obj['geometry']), ProbeCapability.parse(obj['selection']), Map.unmodifiable(points));
    }
    final countries = <String, ProbeCountry>{};
    Offset point(Object? v) {
      if (v is! List || v.length != 2 || v[0] is! num || v[1] is! num) {
        throw const FormatException('invalid lon/lat pair');
      }
      final lon = (v[0] as num).toDouble(), lat = (v[1] as num).toDouble();
      if (!lon.isFinite || !lat.isFinite || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        throw const FormatException('out-of-range lon/lat');
      }
      return Offset(lon, lat);
    }
    for (final obj in raw['countries'] as List) {
      if (obj is! Map<String, dynamic> || obj['countryId'] is! String || obj['polygons'] is! List || obj['places'] is! List) {
        throw const FormatException('shape record');
      }
      final id = obj['countryId'] as String;
      if (!records.containsKey(id) || countries.containsKey(id)) throw const FormatException('shape ID mismatch');
      final polygons = <GeoPolygon>[];
      for (final poly in obj['polygons'] as List) {
        if (poly is! List || poly.isEmpty) throw const FormatException('empty polygon');
        final rings = <GeoRing>[];
        for (final ring in poly) {
          if (ring is! List || ring.length < 4) throw const FormatException('short ring');
          final vertices = ring.map(point).toList(growable: false);
          if (vertices.first != vertices.last || _signedArea(vertices).abs() < 1e-12) {
            throw const FormatException('open or degenerate ring');
          }
          rings.add(vertices);
        }
        polygons.add(rings);
      }
      final places = <ProbePlace>[];
      for (final item in obj['places'] as List) {
        if (item is! Map<String, dynamic> || item['placeId'] is! String ||
            item['roleRu'] != factPlaces[id]![item['placeId']] ||
            !records[id]!.points.containsKey(item['placeId']) ||
            places.any((p) => p.id == item['placeId'])) {
          throw const FormatException('shape place mismatch');
        }
        places.add(ProbePlace(item['placeId'] as String, item['roleRu'] as String,
            factPlaceNames[id]![item['placeId']]!, point(item['lonLat'])));
      }
      if (places.length != records[id]!.points.length) throw const FormatException('missing shape place');
      countries[id] = ProbeCountry(id, polygons, places);
    }
    if (countries.length != records.length || records.isEmpty) throw const FormatException('missing shape country');
    return GeoProbeData._(Map.unmodifiable(countries), Map.unmodifiable(records),
        Map.unmodifiable(names), Map.unmodifiable(details));
  }

  static double _signedArea(GeoRing ring) {
    var sum = 0.0;
    for (var i = 1; i < ring.length; i++) {
      sum += ring[i - 1].dx * ring[i].dy - ring[i].dx * ring[i - 1].dy;
    }
    return sum / 2;
  }

  static _RingPosition _inRing(GeoRing ring, Offset p) {
    // Unwrap at the dateline, then test all three longitude copies. Exact
    // boundaries are neither country: no accidental shared-border answer.
    final xs = <double>[ring.first.dx];
    for (final vertex in ring.skip(1)) {
      var x = vertex.dx;
      while (x - xs.last > 180) { x -= 360; }
      while (x - xs.last < -180) { x += 360; }
      xs.add(x);
    }
    var anyInside = false;
    for (final shift in [-360.0, 0.0, 360.0]) {
      final x = p.dx + shift;
      var inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        final dx = xs[j] - xs[i], dy = ring[j].dy - ring[i].dy;
        final px = x - xs[i], py = p.dy - ring[i].dy;
        // Geographic-degree tolerance only for floating point arithmetic, not
        // a widened hit area (1e-10 degree is much smaller than map pixels).
        const tolerance = 1e-10;
        if (x >= math.min(xs[i], xs[j]) - tolerance &&
            x <= math.max(xs[i], xs[j]) + tolerance &&
            p.dy >= math.min(ring[i].dy, ring[j].dy) - tolerance &&
            p.dy <= math.max(ring[i].dy, ring[j].dy) + tolerance &&
            (dx * py - dy * px).abs() <= tolerance * math.sqrt(dx * dx + dy * dy)) {
          return _RingPosition.boundary;
        }
        if ((ring[i].dy > p.dy) != (ring[j].dy > p.dy) &&
            x < (xs[j] - xs[i]) * (p.dy - ring[i].dy) / (ring[j].dy - ring[i].dy) + xs[i]) {
          inside = !inside;
        }
      }
      if (inside) anyInside = true;
    }
    return anyInside ? _RingPosition.inside : _RingPosition.outside;
  }

  static bool contains(ProbeCountry country, Offset coordinate) {
    var inside = false;
    for (final poly in country.polygons) {
      final outer = _inRing(poly.first, coordinate);
      if (outer == _RingPosition.boundary) return false;
      if (outer != _RingPosition.inside) continue;
      final holes = poly.skip(1).map((ring) => _inRing(ring, coordinate)).toList();
      if (holes.contains(_RingPosition.boundary)) return false;
      if (holes.every((position) => position == _RingPosition.outside)) inside = true;
    }
    return inside;
  }

  /// Never enlarge a tiny polygon into a fictitious country. Unknown regions
  /// and exact boundary/overlap ambiguities remain unselectable.
  String? hit(Offset coordinate) {
    if (!coordinate.dx.isFinite || !coordinate.dy.isFinite ||
        coordinate.dx.abs() > 180 || coordinate.dy.abs() > 90) {
      return null;
    }
    final matches = countries.values.where((c) => records[c.id]!.selectable && contains(c, coordinate)).toList();
    return matches.length == 1 ? matches.single.id : null;
  }

  bool canShowPoint(String id, String placeId) =>
      records[id]?.points[placeId]?.verified == true;

  int get readableCountries => catalogueNames.length;
}
