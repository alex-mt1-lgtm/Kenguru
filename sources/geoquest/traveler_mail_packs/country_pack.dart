import '../browser.dart';
import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:isolate';
import 'dart:math' as math;
import 'dart:typed_data';




import '../mail_redesign_probe/geo/probe_data.dart';
import '../traveler_mail/mail_catalogue.dart';
import '../world.dart';
import 'source_hash.dart';

const southAmericaPackIds = <String>[
  'arg',
  'bol',
  'chl',
  'col',
  'ecu',
  'guy',
  'per',
  'pry',
  'sur',
  'ury',
];
const queue02PackIds = <String>[
  'ind',
  'chn',
  'usa',
  'idn',
  'pak',
  'nga',
  'bra',
  'bgd',
  'rus',
  'eth',
];
const queue03PackIds = <String>[
  'mex',
  'jpn',
  'egy',
  'phl',
  'cod',
  'vnm',
  'irn',
  'tur',
  'deu',
  'tha',
];
const queue04PackIds = <String>[
  'tza',
  'gbr',
  'fra',
  'ita',
  'can',
  'gtm',
  'hti',
  'ven',
  'aus',
  'png',
];
const queue05PackIds = <String>[
  'nzl',
  'fji',
  'slb',
  'esp',
  'ukr',
  'pol',
  'rou',
  'nld',
  'bel',
  'cze',
];
const queue06PackIds = <String>[
  'prt',
  'swe',
  'grc',
  'hun',
  'aut',
  'blr',
  'che',
  'srb',
  'bgr',
  'dnk',
];
const queue07PackIds = <String>[
  'fin',
  'nor',
  'svk',
  'irl',
  'hrv',
  'bih',
  'ltu',
  'mda',
  'alb',
  'svn',
];
const queue08PackIds = <String>[
  'lva',
  'mkd',
  'est',
  'lux',
  'mne',
  'mlt',
  'isl',
  'and',
  'lie',
  'mco',
];
const queue09PackIds = <String>[
  'smr',
  'vat',
  'dom',
  'cub',
  'hnd',
  'nic',
  'slv',
  'cri',
  'pan',
  'jam',
];
const queue10PackIds = <String>[
  'tto',
  'blz',
  'bhs',
  'brb',
  'lca',
  'grd',
  'vct',
  'atg',
  'dma',
  'kna',
];
const queue11PackIds = <String>[
  'mmr',
  'kor',
  'irq',
  'afg',
  'yem',
  'uzb',
  'mys',
  'sau',
  'npl',
  'prk',
];
const queue12PackIds = <String>[
  'syr',
  'lka',
  'kaz',
  'khm',
  'jor',
  'are',
  'tjk',
  'aze',
  'isr',
  'lao',
];
const queue13PackIds = <String>[
  'tkm',
  'kgz',
  'sgp',
  'lbn',
  'pse',
  'omn',
  'kwt',
  'geo',
  'mng',
  'arm',
];
const queue14PackIds = <String>[
  'qat',
  'bhr',
  'tls',
  'cyp',
  'btn',
  'mdv',
  'brn',
  'zaf',
  'ken',
  'sdn',
];
const queue15PackIds = <String>[
  'uga',
  'dza',
  'mar',
  'ago',
  'moz',
  'gha',
  'mdg',
  'civ',
  'cmr',
  'ner',
];
const queue16PackIds = <String>[
  'mli',
  'bfa',
  'mwi',
  'zmb',
  'tcd',
  'som',
  'sen',
  'zwe',
  'gin',
  'ben',
];
const queue17PackIds = <String>[
  'rwa',
  'bdi',
  'tun',
  'ssd',
  'sle',
  'tgo',
  'lby',
  'cog',
  'lbr',
  'caf',
];
const queue18PackIds = <String>[
  'mrt',
  'eri',
  'nam',
  'gmb',
  'gab',
  'bwa',
  'lso',
  'gnb',
  'gnq',
  'mus',
];
const queue19PackIds = <String>[
  'swz',
  'dji',
  'com',
  'cpv',
  'stp',
  'syc',
  'vut',
  'wsm',
  'kir',
  'fsm',
];
const queue20PackIds = <String>['ton', 'mhl', 'plw', 'nru', 'tuv'];
// These FOUR previously reviewed NE records are wrong-answer choices in 09's
// Europe profile, never extra 09 postcards, catalogue members or target grants.
const queue09EuropePeers = <String>['fra', 'che', 'aut', 'svn'];

class _PackSpec {
  const _PackSpec(this.ids, this.geometrySchema, this.profile);
  final List<String> ids;
  final int geometrySchema;
  final PackMapProfile profile;
}

// Only these reviewed materials may be parsed. A candidate manifest row or
// an asset's presence does not register a new packet or grant map rights.
const _reviewedPacks = <String, _PackSpec>{
  'south_america_01': _PackSpec(
    southAmericaPackIds,
    1,
    PackMapProfile.southAmerica,
  ),
  'queue_02': _PackSpec(queue02PackIds, 2, PackMapProfile.worldTop20),
  'queue_03': _PackSpec(queue03PackIds, 3, PackMapProfile.worldTop20),
  'queue_04': _PackSpec(queue04PackIds, 2, PackMapProfile.worldTop20),
  'queue_05': _PackSpec(queue05PackIds, 3, PackMapProfile.worldTop20),
  'queue_06': _PackSpec(queue06PackIds, 3, PackMapProfile.europe),
  'queue_07': _PackSpec(queue07PackIds, 3, PackMapProfile.northernEurope),
  'queue_08': _PackSpec(queue08PackIds, 2, PackMapProfile.microEurope),
  'queue_09': _PackSpec(queue09PackIds, 2, PackMapProfile.queue09Europe),
  'queue_10': _PackSpec(queue10PackIds, 3, PackMapProfile.queue10Caribbean),
  'queue_11': _PackSpec(queue11PackIds, 3, PackMapProfile.queue11West),
  'queue_12': _PackSpec(queue12PackIds, 3, PackMapProfile.queue12West),
  'queue_13': _PackSpec(queue13PackIds, 3, PackMapProfile.queue13Asia),
  'queue_14': _PackSpec(queue14PackIds, 2, PackMapProfile.queue14Asia),
  'queue_15': _PackSpec(queue15PackIds, 3, PackMapProfile.africaWide),
  'queue_16': _PackSpec(queue16PackIds, 3, PackMapProfile.africaWide),
  'queue_17': _PackSpec(queue17PackIds, 3, PackMapProfile.africaWide),
  'queue_18': _PackSpec(queue18PackIds, 3, PackMapProfile.africaWide),
  'queue_19': _PackSpec(queue19PackIds, 3, PackMapProfile.africaWide),
  'queue_20': _PackSpec(queue20PackIds, 3, PackMapProfile.pacificWide),
};

/// Immutable registry for the app adapter. An asset or manifest entry cannot
/// register an unreviewed country; callers still load/validate each chosen pack.
List<String> get reviewedCountryPackIds =>
    List.unmodifiable(_reviewedPacks.keys);
final Map<String, String> reviewedCountryPackForId = Map.unmodifiable({
  for (final entry in _reviewedPacks.entries)
    for (final id in entry.value.ids) id: entry.key,
});
// Isolated, answer-independent regional pools; every question in a profile
// paints and grades exactly these verified owned outlines, never a sole target.
const _newProfilePools = <PackMapProfile, List<String>>{
  PackMapProfile.queue10Caribbean: queue10PackIds,
  PackMapProfile.queue11West: ['irq', 'afg', 'yem', 'uzb', 'sau', 'npl'],
  PackMapProfile.queue11East: ['mmr', 'kor', 'mys', 'prk'],
  PackMapProfile.queue12West: ['syr', 'jor', 'are', 'aze', 'isr'],
  PackMapProfile.queue12East: ['lka', 'kaz', 'khm', 'tjk', 'lao'],
  // Singapore has no four comparable packet-owned regional neighbours. This
  // one shared broad window admits all ten, not a Singapore-only camera.
  PackMapProfile.queue13Asia: queue13PackIds,
};
const _queue14AsiaIds = <String>[
  'qat',
  'bhr',
  'tls',
  'cyp',
  'btn',
  'mdv',
  'brn',
];
const _queue14AfricaIds = <String>['zaf', 'ken', 'sdn', 'eth'];
const _queue19AfricaIds = <String>['swz', 'dji', 'com', 'cpv', 'stp', 'syc'];
const _queue19PacificIds = <String>['vut', 'wsm', 'kir', 'fsm'];
const _southAsiaIds = <String>['ind', 'chn', 'pak', 'bgd'];
const _probeIds = <String>['usa', 'idn', 'bra'];
const _southAsiaAsset = 'assets/traveler_mail_geo/south_asia_countries.json';
const _probeAsset = 'assets/mail_redesign_probe/countries.geo.json';
const _capsAsset = 'assets/mail_redesign_probe/country-capabilities.json';
const _venAsset = 'assets/traveler_mail_packs/south_america_01_countries.json';
const _venAssetHash =
    'e0b713bd3da2a5b4d63fd58ad5a3987b4eda201ab3bd363fd1a1caf27ad84ec4';
const _southAsiaHash =
    'ae14d87fa2f069b6f2ca174570c4a7bff9a87743f6e184f291bd17722a9580c6';
const _probeHash =
    '451a49d7f87d9cdabb1c0e4466c199440533e34ea252164b86d91ca19e9ad8e0';
const _capsHash =
    '3a5904c9d5c3bc39daab7d1dc8daa128fe320887a2c213f641da5a13be159ad8';
const _sourceVersion =
    'naturalearth:ne_10m_admin_0_countries@ca96624a56bd078437bca8184e78163e5039ad19';
const _originalSourceHash =
    '239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255';
const _vatSource = 'osm:relation/36989@117';
const _queue14PeerAsset = 'assets/traveler_mail_packs/queue_02_countries.json';
const _queue14PeerHash =
    '2deb3057edd42d8c7120984ab338c03ac376aa7218d1eac23863d0a4afdae191';
const _zafSourceRef = 'naturalearth:ne_10m_admin_0_countries@ca96624';
const _queue09PeerAssets = <String>[
  'assets/traveler_mail_packs/queue_04_countries.json',
  'assets/traveler_mail_packs/queue_06_countries.json',
  'assets/traveler_mail_packs/queue_07_countries.json',
];
const _queue09PeerHashes = <String>[
  '13248768e61d845f3a1af86e71fe90ef30e4b4489bf901d049f1d48902455cd9',
  '1b9f7bbc464f8838866a0fa4a78d163505eba76d1709d76f18f868493e4f1426',
  '893bb406332b5dce6971b2993af4b09349e1bbf2b6bea0500d165942b52b1863',
];
const _queue09PeerIds = <List<String>>[
  ['fra'],
  ['che', 'aut'],
  ['svn'],
];

/// Coordinates in WGS84 lon/lat, not pixels. An answer-independent mainland
/// question window; complete islands remain in the stored album geometry.
class PackBounds {
  const PackBounds(
    this.west,
    this.east,
    this.south,
    this.north, {
    this.preserveAspectRatio = false,
  });
  final double west, east, south, north;
  final bool preserveAspectRatio;

  /// Equirectangular coordinates, fitted uniformly for the common world camera.
  /// Padding is answer-neutral and is not geography or selectable territory.
  /// Reviewed regional profiles retain their existing viewport policy.
  Rect viewport(Size size) {
    if (!preserveAspectRatio) return Offset.zero & size;
    final scale = math.min(
      size.width / (east - west),
      size.height / (north - south),
    );
    return Rect.fromCenter(
      center: size.center(Offset.zero),
      width: (east - west) * scale,
      height: (north - south) * scale,
    );
  }

  /// A fixed Pacific question window can exceed +180. Shift canonical points
  /// into that view; never wrap already-unwrapped painter path vertices.
  double longitudeInView(double lon) {
    if (east <= 180) return lon;
    while (lon < west) {
      lon += 360;
    }
    while (lon > east) {
      lon -= 360;
    }
    return lon;
  }

  bool contains(Offset p) =>
      longitudeInView(p.dx) > west &&
      longitudeInView(p.dx) < east &&
      p.dy > south &&
      p.dy < north;
  Offset project(Offset p, Size size) =>
      projectUnwrapped(Offset(longitudeInView(p.dx), p.dy), size);

  /// Painter only: its shortest-arc ring is *already* unwrapped. Rewrapping
  /// individual vertices here would produce a false Pacific-spanning chord.
  Offset projectUnwrapped(Offset p, Size size) {
    final view = viewport(size);
    return Offset(
      view.left + (p.dx - west) / (east - west) * view.width,
      view.top + (north - p.dy) / (north - south) * view.height,
    );
  }

  Offset unproject(Offset p, Size size) {
    final view = viewport(size);
    return Offset(
      west + (p.dx - view.left) / view.width * (east - west),
      north - (p.dy - view.top) / view.height * (north - south),
    );
  }
}

const southAmericaQuestionBounds = PackBounds(-82, -33, -57, 14);
// Full globe, including the original Antarctic pole closure. No target-derived
// crop or polar clamp; equirectangular polar-area distortion remains inherent.
const worldQuestionBounds = PackBounds(
  -180,
  180,
  -90,
  90,
  preserveAspectRatio: true,
);
const southAsiaQuestionBounds = PackBounds(60, 135, 5, 43);
// One fixed window for every 06 question, including the Azores and Greece's
// islands. Album outline keeps all original geometry regardless of the camera.
const europeQuestionBounds = PackBounds(-32, 34, 31, 72);
// Same fixed camera for all 07 targets: includes the pinned NOR Svalbard and
// Jan Mayen source polygons. Far-southern NOR offshore geometry is retained
// in the album, not silently clipped out of the stored source record.
const northernEuropeQuestionBounds = PackBounds(-25, 36, 35, 82);
// One fixed answer-independent camera for all 08 targets, including Iceland
// and Malta. Its distinct manual zoom limit does not change packet 06's camera.
const microEuropeQuestionBounds = PackBounds(-32, 34, 31, 72);
// Distinct fixed views for 09: never chosen from an answer's coordinates.
const queue09EuropeBounds = PackBounds(-6, 18, 40, 51);
const queue09CaribbeanBounds = PackBounds(-91, -67, 5, 25);
const queue10CaribbeanBounds = PackBounds(-91, -58, 9, 28);
const queue11WestBounds = PackBounds(32, 92, 8, 46);
const queue11EastBounds = PackBounds(94, 142, -3, 46);
const queue12WestBounds = PackBounds(30, 62, 12, 44);
const queue12EastBounds = PackBounds(60, 112, -2, 56);
const queue13AsiaBounds = PackBounds(30, 120, -2, 57);
const queue14AsiaBounds = PackBounds(30, 145, -12, 43);
const africaWideBounds = PackBounds(-25, 68, -37, 39);
const pacificWideBounds = PackBounds(125, 220, -25, 16);

/// One topology rule for paint and strict hits. Ordinary dateline edges follow
/// the shortest arc. An explicit ±180-to-∓180 edge *at the same pole* instead
/// closes the source's full-world polar cap: collapsing it would make the ring
/// end one revolution away and introduce a false horizontal closing chord.
/// Every original vertex (including duplicate closure vertices) is retained.
List<Offset> packUnwrappedRing(GeoRing ring) {
  final points = <Offset>[ring.first];
  for (var i = 1; i < ring.length; i++) {
    final p = ring[i], previous = ring[i - 1];
    var lon = p.dx;
    if (p.dy.abs() == 90 &&
        previous.dy == p.dy &&
        (p.dx - previous.dx).abs() == 360) {
      lon = points.last.dx + p.dx - previous.dx;
    } else {
      while (lon - points.last.dx > 180) {
        lon -= 360;
      }
      while (lon - points.last.dx < -180) {
        lon += 360;
      }
    }
    points.add(Offset(lon, p.dy));
  }
  return points;
}

enum PackMapProfile {
  southAmerica,
  worldTop20,
  southAsia,
  europe,
  northernEurope,
  microEurope,
  queue09Europe,
  queue09Caribbean,
  queue10Caribbean,
  queue11West,
  queue11East,
  queue12West,
  queue12East,
  queue13Asia,
  queue14Asia,
  africaWide,
  pacificWide,
}

class PostcardDesign {
  const PostcardDesign(this.countryId, this.illustrationTag, this.accent);
  final String countryId, illustrationTag;
  final Color accent;
}

/// Session/bundle-owned validated material, not global admission or exposure.
/// Failed futures are evicted; invalidation cannot reinsert an old completion.
class CountryPackMaterialCache {
  CountryPackMaterialCache({this.bundle, this.onTiming});
  final AssetBundle? bundle;

  /// Optional diagnostic observer; disabled in ordinary application sessions.
  /// Values are elapsed microseconds, never a fact/receipt or admission grant.
  final void Function(String stage, int microseconds)? onTiming;
  final _loads = <String, Future<CountryPack>>{};
  final _sourceHashes = <String, String>{};
  final _geometrySources = <String, _GeometrySource>{};
  int _generation = 0;
  _PackCommon? _common;
  String? _physicalBytes;
  List<GeoPolygon>? _land;
  _PackParser? _parser;
  Future<CountryPack> load(String packId) {
    return _loads.putIfAbsent(packId, () {
      final future = CountryPack.load(
        packId: packId,
        bundle: bundle,
        materialCache: this,
      );
      // Attach an error handler without making a second unhandled error future.
      future.then<void>(
        (_) {},
        onError: (Object error, StackTrace stack) {
          if (identical(_loads[packId], future)) _loads.remove(packId);
        },
      );
      return future;
    });
  }

  void invalidate() {
    _generation++;
    _parser?.retire();
    _parser = null;
    _loads.clear();
    _common = null;
    _physicalBytes = null;
    _land = null;
    _sourceHashes.clear();
    _geometrySources.clear();
  }

  CountryPack _adopt(_ParsedPack parsed, int generation) {
    if (generation != _generation) {
      return _withSharedMaterial(parsed.pack, parsed.common!, parsed.land!);
    }
    final common = parsed.common!;
    final previous = _common;
    if (previous == null ||
        previous.catalogueBytes != common.catalogueBytes ||
        previous.shapesBytes != common.shapesBytes ||
        previous.capabilitiesBytes != common.capabilitiesBytes) {
      _common = common;
    }
    if (_physicalBytes != parsed.physicalBytes || _land == null) {
      _physicalBytes = parsed.physicalBytes;
      _land = parsed.land;
    }
    for (final entry in parsed.hashes.entries) {
      if (_sourceHashes.length >= 16 && !_sourceHashes.containsKey(entry.key)) {
        _sourceHashes.remove(_sourceHashes.keys.first);
      }
      _sourceHashes[entry.key] = entry.value;
    }
    // Isolate input snapshots are copied. Rebind shared immutable material to
    // this owner's exact-byte originals rather than changing cache identities.
    return _withSharedMaterial(parsed.pack, _common!, _land!);
  }

  static CountryPack _withSharedMaterial(
    CountryPack pack,
    _PackCommon common,
    List<GeoPolygon> land,
  ) {
    final geo = pack.geo;
    return CountryPack._(
      pack.packId,
      common.catalogue,
      pack.designs,
      PackGeo._(
        geo.countries,
        geo.peerCountries,
        geo.contextCountries,
        land,
        geo._prefixes,
        geo.packId,
      ),
    );
  }

  Future<_ParsedPack> _parse(String id, List<String> data, int generation) {
    final input = _PackParseInput(
      id,
      data,
      _common,
      _physicalBytes,
      _land,
      Map.of(_sourceHashes),
      onTiming != null,
    );
    if (kIsWeb || generation != _generation) {
      return compute(_parsePackOffUi, input);
    }
    var parser = _parser;
    final starting = parser == null || parser.retired;
    if (starting) {
      parser = _PackParser(input);
      _parser = parser;
    }
    final future = parser.parse(id, data, onTiming != null);
    onTiming?.call('pack:$id:worker-${starting ? 'start' : 'reuse'}', 0);
    return future;
  }

  _PackCommon _commonInputs(
    String catalogue,
    String shapes,
    String capabilities,
  ) {
    final old = _common;
    if (old != null &&
        old.catalogueBytes == catalogue &&
        old.shapesBytes == shapes &&
        old.capabilitiesBytes == capabilities) {
      return old;
    }
    return _common = _PackCommon(catalogue, shapes, capabilities);
  }

  List<GeoPolygon> _landForBytes(String bytes) {
    if (_physicalBytes == bytes && _land != null) return _land!;
    final land = _frozenLand(bytes);
    _physicalBytes = bytes;
    _land = land;
    return land;
  }

  String _sourceHash(String bytes, String packId) {
    final watch = onTiming == null ? null : (Stopwatch()..start());
    final cached = _sourceHashes[bytes];
    if (cached != null) {
      if (watch != null) {
        onTiming?.call('pack:$packId:hash-hit', watch.elapsedMicroseconds);
      }
      return cached;
    }
    final digest = packetSha256(bytes);
    // Exact String equality, not file-name/source metadata or a short hash.
    // Bound even malformed/injected inputs; every caller still compares its
    // expected pinned digest and validates its own record/legal metadata.
    if (_sourceHashes.length >= 16) {
      _sourceHashes.remove(_sourceHashes.keys.first);
    }
    _sourceHashes[bytes] = digest;
    if (watch != null) {
      onTiming?.call('pack:$packId:hash', watch.elapsedMicroseconds);
    }
    return digest;
  }

  _GeometrySource _geometrySource(String bytes) {
    final old = _geometrySources[bytes];
    if (old != null) return old;
    if (_geometrySources.length >= 24) {
      _geometrySources.remove(_geometrySources.keys.first);
    }
    return _geometrySources[bytes] = _GeometrySource(bytes);
  }
}

// Owner-local exact-byte interning, not a schema/legal/hash certificate. Every
// referencing declaration and record envelope is checked before using a shape.
class _GeometrySource {
  _GeometrySource(String bytes) : root = _object(jsonDecode(bytes));
  final Map<String, dynamic> root;
  final shapes = <(String section, String id), ProbeCountry>{};
}

/// Lossless immutable runtime coordinates. Isolate messages copy a contiguous
/// double buffer rather than a graph of one Offset object per source vertex.
/// The List contract used by paint, projection and strict hits is unchanged.
class PacketGeoRing extends ListBase<Offset> {
  PacketGeoRing._(Float64List coordinates)
    : coordinates = coordinates.asUnmodifiableView();
  final Float64List coordinates;
  @override
  int get length => coordinates.length ~/ 2;
  @override
  set length(int value) => throw UnsupportedError('immutable source ring');
  @override
  Offset operator [](int index) {
    RangeError.checkValidIndex(index, this);
    return Offset(coordinates[index * 2], coordinates[index * 2 + 1]);
  }

  @override
  void operator []=(int index, Offset value) =>
      throw UnsupportedError('immutable source ring');
}

// Only immutable material crosses the isolate boundary: no bundle, session,
// futures, progress stores, callbacks, painter paths or exposure authority.
class _PackParseInput {
  const _PackParseInput(
    this.id,
    this.data,
    this.common,
    this.physicalBytes,
    this.land,
    this.hashes,
    this.trace,
  );
  final String id;
  final List<String> data;
  final _PackCommon? common;
  final String? physicalBytes;
  final List<GeoPolygon>? land;
  final Map<String, String> hashes;
  final bool trace;
}

class _ParsedPack {
  const _ParsedPack(
    this.pack,
    this.common,
    this.physicalBytes,
    this.land,
    this.hashes,
    this.timings,
  );
  final CountryPack pack;
  final _PackCommon? common;
  final String? physicalBytes;
  final List<GeoPolygon>? land;
  final Map<String, String> hashes;
  final List<(String, int)> timings;
}

/// A short-lived parsing lease, not a session/store actor. Only raw immutable
/// asset strings enter it. Shared validation stays here between packet reads;
/// common geometry/land are returned once, not copied in every round trip.
/// Idle leases close, and invalidation drains old callers without adopting them.
class _PackParser {
  _PackParser(_PackParseInput seed) : _common = seed.common, _land = seed.land {
    _responses.listen((message) {
      if (message is SendPort) {
        _port.complete(message);
      } else if (message case (int key, _ParsedPack parsed)) {
        _common = parsed.common ?? _common;
        _land = parsed.land ?? _land;
        _pending
            .remove(key)!
            .complete(
              _ParsedPack(
                parsed.pack,
                _common,
                parsed.physicalBytes,
                _land,
                parsed.hashes,
                parsed.timings,
              ),
            );
        _drain();
      } else if (message case (int key, Object error, StackTrace stack)) {
        _pending.remove(key)!.completeError(error, stack);
        _drain();
      } else {
        _fail(StateError('Packet parser exited: $message'));
      }
    });
    Isolate.spawn(
      _packParserMain,
      (_responses.sendPort, seed),
      onError: _responses.sendPort,
      onExit: _responses.sendPort,
      debugName: 'mail-pack-parser',
    ).then<void>((_) {}, onError: (Object e, StackTrace s) => _fail(e, s));
  }
  final _responses = ReceivePort();
  final _port = Completer<SendPort>();
  final _pending = <int, Completer<_ParsedPack>>{};
  _PackCommon? _common;
  List<GeoPolygon>? _land;
  Timer? _idle;
  int _sequence = 0;
  bool retired = false;
  bool _closed = false;

  Future<_ParsedPack> parse(String id, List<String> data, bool trace) {
    _idle?.cancel();
    final key = _sequence++;
    final result = Completer<_ParsedPack>();
    _pending[key] = result;
    // Register before startup/await: retiring a starting lease must drain it.
    _port.future.then<void>(
      (port) => port.send((key, id, data, trace)),
      onError: (Object error, StackTrace stack) {
        // _fail completes the registered caller, including startup failures.
      },
    );
    return result.future;
  }

  void retire() {
    retired = true;
    _idle?.cancel();
    _drain();
  }

  void _drain() {
    if (_pending.isNotEmpty || _closed) return;
    if (retired) {
      _closed = true;
      _port.future.then((port) => port.send(null));
      _responses.close();
    } else {
      // Injected caches also release their worker without a session dispose.
      _idle = Timer(const Duration(seconds: 2), retire);
    }
  }

  void _fail(Object error, [StackTrace? stack]) {
    retired = true;
    _closed = true;
    _idle?.cancel();
    if (!_port.isCompleted) _port.completeError(error, stack);
    for (final pending in _pending.values) {
      pending.completeError(error, stack);
    }
    _pending.clear();
    _responses.close();
  }
}

Future<void> _packParserMain((SendPort, _PackParseInput) bootstrap) async {
  final (reply, seed) = bootstrap;
  final requests = ReceivePort();
  final timings = <(String, int)>[];
  var trace = false;
  final cache =
      CountryPackMaterialCache(
          onTiming: (stage, us) {
            if (trace) timings.add((stage, us));
          },
        )
        .._common = seed.common
        .._physicalBytes = seed.physicalBytes
        .._land = seed.land
        .._sourceHashes.addAll(seed.hashes);
  var sentCommon = seed.common;
  var sentLand = seed.land;
  reply.send(requests.sendPort);
  await for (final message in requests) {
    if (message == null) {
      requests.close();
      break;
    }
    final (key, id, data, tracing) =
        message as (int, String, List<String>, bool);
    trace = tracing;
    timings.clear();
    try {
      final watch = Stopwatch()..start();
      final pack = CountryPack._parseLoaded(id, data, cache);
      if (trace) timings.add(('pack:$id:parse-cpu', watch.elapsedMicroseconds));
      final geo = pack.geo;
      final lean = CountryPack._(
        pack.packId,
        pack.catalogue,
        pack.designs,
        PackGeo._(
          geo.countries,
          geo.peerCountries,
          geo.contextCountries,
          const [],
          geo._prefixes,
          geo.packId,
        ),
      );
      reply.send((
        key,
        _ParsedPack(
          lean,
          identical(sentCommon, cache._common) ? null : cache._common,
          cache._physicalBytes,
          identical(sentLand, cache._land) ? null : cache._land,
          Map.of(cache._sourceHashes),
          List.of(timings),
        ),
      ));
      sentCommon = cache._common;
      sentLand = cache._land;
    } catch (error, stack) {
      reply.send((key, error, stack));
    }
  }
}

_ParsedPack _parsePackOffUi(_PackParseInput input) {
  final timings = <(String, int)>[];
  final cache =
      CountryPackMaterialCache(
          onTiming: input.trace
              ? (stage, us) => timings.add((stage, us))
              : null,
        )
        .._common = input.common
        .._physicalBytes = input.physicalBytes
        .._land = input.land
        .._sourceHashes.addAll(input.hashes);
  final watch = input.trace ? (Stopwatch()..start()) : null;
  final pack = CountryPack._parseLoaded(input.id, input.data, cache);
  if (watch != null) {
    timings.add(('pack:${input.id}:parse-cpu', watch.elapsedMicroseconds));
  }
  return _ParsedPack(
    pack,
    cache._common,
    cache._physicalBytes,
    cache._land,
    cache._sourceHashes,
    timings,
  );
}

class _PackCommon {
  _PackCommon(this.catalogueBytes, this.shapesBytes, this.capabilitiesBytes)
    : catalogue = MailCatalogue.parse(catalogueBytes),
      legacy = GeoProbeData.parse(
        shapesBytes,
        capabilitiesBytes,
        catalogueBytes,
      );
  final String catalogueBytes, shapesBytes, capabilitiesBytes;
  final MailCatalogue catalogue;
  final GeoProbeData legacy;
}

List<GeoPolygon> _frozenLand(String physicalJson) =>
    List<GeoPolygon>.unmodifiable([
      for (final polygon in World.parse(physicalJson).land)
        List<GeoRing>.unmodifiable([
          for (final ring in polygon) List<Offset>.unmodifiable(ring),
        ]),
    ]);

/// Explicit packet material. This does NOT own awards, learning stages, capital
/// points, route generation or the accepted stage-3 renderer.
class CountryPack {
  CountryPack._(this.packId, this.catalogue, this.designs, this.geo);
  final String packId;
  final MailCatalogue catalogue;
  final Map<String, PostcardDesign> designs;
  final PackGeo geo;

  static Future<CountryPack> loadForCountry({
    required String countryId,
    AssetBundle? bundle,
  }) async {
    final id = reviewedCountryPackForId[countryId];
    if (id == null) {
      throw const FormatException('unsupported packet country ID');
    }
    return load(packId: id, bundle: bundle);
  }

  static Future<CountryPack> load({
    AssetBundle? bundle,
    String packId = 'south_america_01',
    CountryPackMaterialCache? materialCache,
  }) async {
    if (!_reviewedPacks.containsKey(packId)) {
      throw const FormatException('unsupported packet ID');
    }
    final assets = bundle ?? rootBundle;
    final generation = materialCache?._generation;
    final watch = materialCache?.onTiming == null
        ? null
        : (Stopwatch()..start());
    final data = await Future.wait([
      assets.loadString('assets/traveler_mail/catalogue.json'),
      assets.loadString('assets/traveler_mail_packs/manifest.json'),
      assets.loadString('assets/traveler_mail_packs/$packId.json'),
      assets.loadString('assets/traveler_mail_packs/${packId}_countries.json'),
      assets.loadString('assets/mail_redesign_probe/countries.geo.json'),
      assets.loadString('assets/mail_redesign_probe/country-capabilities.json'),
      assets.loadString('assets/world.json'),
      if (packId == 'queue_02') assets.loadString(_southAsiaAsset),
      if (packId == 'queue_04') assets.loadString(_venAsset),
      if (packId == 'queue_09')
        for (final path in _queue09PeerAssets) assets.loadString(path),
      if (packId == 'queue_14') assets.loadString(_queue14PeerAsset),
    ]);
    if (watch != null) {
      materialCache?.onTiming?.call(
        'pack:$packId:io',
        watch.elapsedMicroseconds,
      );
      watch.reset();
    }
    final parsed = materialCache != null
        ? await materialCache._parse(packId, data, generation!)
        : await compute(
            _parsePackOffUi,
            _PackParseInput(
              packId,
              data,
              materialCache?._common,
              materialCache?._physicalBytes,
              materialCache?._land,
              Map.of(materialCache?._sourceHashes ?? const <String, String>{}),
              materialCache?.onTiming != null,
            ),
            debugLabel: 'mail-pack:$packId',
          );
    for (final (stage, us) in parsed.timings) {
      materialCache?.onTiming?.call(stage, us);
    }
    final adoption = materialCache?.onTiming == null
        ? null
        : (Stopwatch()..start());
    final result = materialCache?._adopt(parsed, generation!) ?? parsed.pack;
    if (adoption != null) {
      materialCache?.onTiming?.call(
        'pack:$packId:adopt',
        adoption.elapsedMicroseconds,
      );
    }
    if (watch != null) {
      // Elapsed dispatch/worker/transfer/adoption, not main-isolate CPU time.
      materialCache?.onTiming?.call(
        'pack:$packId:parse',
        watch.elapsedMicroseconds,
      );
    }
    return result;
  }

  static CountryPack _parseLoaded(
    String packId,
    List<String> data,
    CountryPackMaterialCache cache,
  ) => parse(
    packId: packId,
    catalogueJson: data[0],
    manifestJson: data[1],
    postcardsJson: data[2],
    geometryJson: data[3],
    legacyShapesJson: data[4],
    legacyCapabilitiesJson: data[5],
    physicalJson: data[6],
    regionalShapesJson: packId == 'queue_02' ? data[7] : null,
    previousContextJson: packId == 'queue_04' ? data[7] : null,
    queue09PeerJson: packId == 'queue_09' ? data.sublist(7) : null,
    queue14PeerJson: packId == 'queue_14' ? data[7] : null,
    materialCache: cache,
  );

  static CountryPack parse({
    String packId = 'south_america_01',
    required String catalogueJson,
    required String manifestJson,
    required String postcardsJson,
    required String geometryJson,
    required String legacyShapesJson,
    required String legacyCapabilitiesJson,
    required String physicalJson,
    String? regionalShapesJson,
    String? previousContextJson,
    List<String>? queue09PeerJson,
    String? queue14PeerJson,
    CountryPackMaterialCache? materialCache,
  }) {
    if (!_reviewedPacks.containsKey(packId)) {
      throw const FormatException('unsupported packet ID');
    }
    final packIds = _reviewedPacks[packId]!.ids;
    final common = materialCache?._commonInputs(
      catalogueJson,
      legacyShapesJson,
      legacyCapabilitiesJson,
    );
    final catalogue = common?.catalogue ?? MailCatalogue.parse(catalogueJson);
    if (catalogue.contentVersion != 'complete-v2' ||
        catalogue.countries.length != 195) {
      throw const FormatException('packet catalogue version/roster');
    }
    final manifest = _object(jsonDecode(manifestJson));
    final packets = _list(manifest['packets']);
    if (manifest['schemaVersion'] != 1 ||
        manifest['catalogueVersion'] != catalogue.contentVersion ||
        manifest['packetSize'] != 10 ||
        manifest['totalCountryIds'] != 195 ||
        packets.length != 20) {
      throw const FormatException('packet manifest schema');
    }
    final all = <String>[];
    List<String>? selectedIds;
    for (var i = 0; i < packets.length; i++) {
      final packet = _object(packets[i]);
      final ids = _strings(packet['countryIds']);
      final id = i == 0
          ? 'south_america_01'
          : 'queue_${(i + 1).toString().padLeft(2, '0')}';
      final status = packet['status'];
      if (packet['id'] != id ||
          ids.length != (i == packets.length - 1 ? 5 : 10) ||
          (i == 0 && status != 'candidate') ||
          !{'pending', 'candidate'}.contains(status) ||
          packet.keys.any(
            (key) => !{
              'id',
              'countryIds',
              'status',
              'postcardsAsset',
              'geometryAsset',
            }.contains(key),
          )) {
        throw const FormatException('packet queue/status');
      }
      if (status == 'pending') {
        if (packet.containsKey('postcardsAsset') ||
            packet.containsKey('geometryAsset')) {
          throw const FormatException('pending packet claims assets');
        }
      } else if (packet['postcardsAsset'] !=
              'assets/traveler_mail_packs/$id.json' ||
          packet['geometryAsset'] !=
              'assets/traveler_mail_packs/${id}_countries.json') {
        // Exact expected paths; no arbitrary lookup, traversal or implicit
        // rights for the as-yet-unread material in another packet.
        throw const FormatException('candidate packet asset paths');
      }
      if (i == 0 && !_sameIds(ids, southAmericaPackIds)) {
        throw const FormatException('first packet IDs');
      }
      if (id == packId) {
        if (status != 'candidate') {
          throw const FormatException('selected packet pending');
        }
        selectedIds = ids;
      }
      all.addAll(ids);
    }
    if (all.toSet().length != 195 ||
        !all.toSet().containsAll(catalogue.byId.keys)) {
      throw const FormatException('packet coverage/duplicate IDs');
    }
    final remaining = catalogue.stages
        .expand((s) => s.countryIds)
        .where((id) => !southAmericaPackIds.contains(id))
        .toList();
    if (all.skip(10).join(',') != remaining.join(',')) {
      throw const FormatException('packet queue differs from catalogue stages');
    }
    if (!_sameIds(selectedIds ?? const [], packIds)) {
      throw const FormatException('selected packet roster');
    }
    final raw = _object(jsonDecode(postcardsJson));
    if (raw['schemaVersion'] != 1 ||
        raw['packId'] != packId ||
        raw['catalogueVersion'] != catalogue.contentVersion ||
        raw['template'] != 'postage-v2-front-back' ||
        (reviewedCountryPackIds.indexOf(packId) >= 13 &&
            (raw.length != 5 ||
                raw.keys.toSet().difference({
                  'schemaVersion',
                  'packId',
                  'catalogueVersion',
                  'template',
                  'countries',
                }).isNotEmpty))) {
      throw const FormatException('postcard template version');
    }
    final designs = <String, PostcardDesign>{};
    for (final item in _list(raw['countries'])) {
      final record = _object(item);
      if (packId != 'south_america_01' &&
          packId != 'queue_02' &&
          (record.length != 3 ||
              record.keys.toSet().difference({
                'countryId',
                'illustrationTag',
                'accent',
              }).isNotEmpty)) {
        throw const FormatException('postcard record fields');
      }
      final id = record['countryId'];
      final tag = record['illustrationTag'];
      final color = record['accent'];
      if (id is! String ||
          !packIds.contains(id) ||
          designs.containsKey(id) ||
          tag is! String ||
          !{'horizon', 'ribbons', 'waves', 'sun'}.contains(tag) ||
          color is! String ||
          !RegExp(r'^#[0-9A-Fa-f]{6}$').hasMatch(color)) {
        throw const FormatException('postcard design');
      }
      final country = catalogue.byId[id]!;
      if (!country.readyToShip ||
          !country.enabledDirections.toSet().containsAll(mailDirections) ||
          !mailDirections.every(country.supports) ||
          country.flag == null ||
          country.capitals.isEmpty) {
        throw FormatException('basic links unavailable: $id');
      }
      designs[id] = PostcardDesign(
        id,
        tag,
        Color(0xff000000 | int.parse(color.substring(1), radix: 16)),
      );
    }
    if (!_sameIds(designs.keys.toList(), packIds)) {
      throw const FormatException('missing postcard');
    }
    final old =
        common?.legacy ??
        GeoProbeData.parse(
          legacyShapesJson,
          legacyCapabilitiesJson,
          catalogueJson,
        );
    if (old.records['bra']?.geometry.verified != true ||
        old.countries['bra'] == null) {
      throw const FormatException('BRA context outline unavailable');
    }
    final prefixes = <Set<String>>[];
    var prefix = <String>{};
    for (final stage in catalogue.stages) {
      prefix = {...prefix, ...stage.countryIds};
      prefixes.add(Set.unmodifiable(prefix));
    }
    final geo = PackGeo.parse(
      geometryJson,
      old.countries['bra']!,
      prefixes,
      physicalJson,
      packId: packId,
      regionalShapesJson: regionalShapesJson,
      previousContextJson: previousContextJson,
      queue09PeerJson: queue09PeerJson,
      queue14PeerJson: queue14PeerJson,
      legacyShapesJson: legacyShapesJson,
      legacyCapabilitiesJson: legacyCapabilitiesJson,
      reused: old,
      materialCache: materialCache,
    );
    return CountryPack._(packId, catalogue, Map.unmodifiable(designs), geo);
  }
}

Map<String, dynamic> _object(Object? value) {
  if (value is! Map<String, dynamic>) {
    throw const FormatException('packet object');
  }
  return value;
}

List _list(Object? value) {
  if (value is! List) throw const FormatException('packet array');
  return value;
}

List<String> _strings(Object? value) {
  final entries = _list(value);
  if (entries.any((e) => e is! String)) {
    throw const FormatException('packet IDs');
  }
  return entries.cast<String>();
}

bool _sameIds(List<String> actual, List<String> expected) =>
    actual.length == expected.length &&
    actual.toSet().length == expected.length &&
    actual.toSet().containsAll(expected);

enum _Position { outside, interior, boundary }

/// The rules for selecting a country depend on the reviewed catalogue,
/// not on polygon vertices. The browser can build a whole series from these
/// rules and fetch the real outlines only for the map currently on screen.
class PackSelection {
  PackSelection(this.packId, this._prefixes);
  final List<Set<String>> _prefixes;
  final String packId;
  PackMapProfile get defaultProfile => _reviewedPacks[packId]!.profile;
  bool supports(PackMapProfile profile) =>
      profile == defaultProfile ||
      (packId == 'queue_02' && profile == PackMapProfile.southAsia) ||
      (packId == 'queue_09' && profile == PackMapProfile.queue09Caribbean) ||
      (packId == 'queue_11' && profile == PackMapProfile.queue11East) ||
      (packId == 'queue_12' && profile == PackMapProfile.queue12East) ||
      (packId == 'queue_14' && profile == PackMapProfile.africaWide) ||
      (packId == 'queue_19' && profile == PackMapProfile.pacificWide);
  List<String> get packCountryIds => _reviewedPacks[packId]!.ids;

  /// Only full reviewed packet outlines in the caller's *actual* catalogue
  /// stage prefix. Packet 01's BRA show/VEN context are not quiz rights; 04's
  /// independently validated VEN reference is a separate candidate.
  List<String> candidates(Set<String> admitted, {PackMapProfile? profile}) {
    final selectedProfile = profile ?? defaultProfile;
    if (!supports(selectedProfile)) return const [];
    if (!_prefixes.any(
      (prefix) =>
          prefix.length == admitted.length && prefix.containsAll(admitted),
    )) {
      return const [];
    }
    final pool = packId == 'queue_14'
        ? selectedProfile == PackMapProfile.africaWide
              ? _queue14AfricaIds
              : _queue14AsiaIds
        : packId == 'queue_19'
        ? selectedProfile == PackMapProfile.pacificWide
              ? _queue19PacificIds
              : _queue19AfricaIds
        : packId == 'queue_09'
        ? selectedProfile == PackMapProfile.queue09Europe
              ? ['smr', 'vat', ...queue09EuropePeers]
              : queue09PackIds.skip(2).toList()
        : _newProfilePools.containsKey(selectedProfile)
        ? _newProfilePools[selectedProfile]!
        : selectedProfile == PackMapProfile.southAsia
        ? _southAsiaIds
        : packCountryIds;
    final ids = pool.where(admitted.contains).toList();
    return ids.length >= 4 ? List.unmodifiable(ids) : const [];
  }

  bool canFindFor(String id, Set<String> admitted, {PackMapProfile? profile}) =>
      packCountryIds.contains(id) &&
      candidates(admitted, profile: profile).contains(id);
}

class PackGeo extends PackSelection {
  PackGeo._(
    this.countries,
    this.peerCountries,
    this.contextCountries,
    this.land,
    List<Set<String>> prefixes,
    String packId,
  ) : super(packId, prefixes);
  PackBounds bounds(PackMapProfile profile) => switch (profile) {
    PackMapProfile.southAmerica => southAmericaQuestionBounds,
    PackMapProfile.southAsia => southAsiaQuestionBounds,
    PackMapProfile.worldTop20 => worldQuestionBounds,
    PackMapProfile.europe => europeQuestionBounds,
    PackMapProfile.northernEurope => northernEuropeQuestionBounds,
    PackMapProfile.microEurope => microEuropeQuestionBounds,
    PackMapProfile.queue09Europe => queue09EuropeBounds,
    PackMapProfile.queue09Caribbean => queue09CaribbeanBounds,
    PackMapProfile.queue10Caribbean => queue10CaribbeanBounds,
    PackMapProfile.queue11West => queue11WestBounds,
    PackMapProfile.queue11East => queue11EastBounds,
    PackMapProfile.queue12West => queue12WestBounds,
    PackMapProfile.queue12East => queue12EastBounds,
    PackMapProfile.queue13Asia => queue13AsiaBounds,
    PackMapProfile.queue14Asia => queue14AsiaBounds,
    PackMapProfile.africaWide => africaWideBounds,
    PackMapProfile.pacificWide => pacificWideBounds,
  };

  /// Manual limit is a profile policy, never chosen from the question's ID.
  double maxScale(PackMapProfile profile) =>
      // Broad world pools include narrow real island components (e.g. SLB).
      // Increase only the learner's manual range, equally for every candidate;
      // the fixed initial camera and strict source hit rings are unchanged.
      profile == PackMapProfile.worldTop20
      ? 64
      : packId == 'queue_08' && profile == PackMapProfile.microEurope
      ? 256
      : packId == 'queue_09' && profile == PackMapProfile.queue09Europe
      ? 1024
      : packId == 'queue_09' && profile == PackMapProfile.queue09Caribbean
      ? 64
      : packId == 'queue_10' && profile == PackMapProfile.queue10Caribbean
      ? 64
      : packId == 'queue_13' && profile == PackMapProfile.queue13Asia
      ? 1024
      : (packId == 'queue_11' || packId == 'queue_12') &&
            _newProfilePools.containsKey(profile)
      ? 256
      : profile == PackMapProfile.pacificWide &&
            (packId == 'queue_19' || packId == 'queue_20')
      ? 8192
      : (packId == 'queue_14' && profile == PackMapProfile.queue14Asia) ||
            (profile == PackMapProfile.africaWide &&
                const [
                  'queue_14',
                  'queue_15',
                  'queue_16',
                  'queue_17',
                  'queue_18',
                  'queue_19',
                ].contains(packId))
      ? 2048
      : 16;
  /// Full reviewed packet outlines; quiz rights still require a stage prefix.
  final Map<String, ProbeCountry> countries;

  /// Packet 09 Europe: strictly pinned prior outlines, wrong-answer options
  /// only. No postcard/album ownership, stage admission or target rights.
  final Map<String, ProbeCountry> peerCountries;
  ProbeCountry? optionOutline(String id) => countries[id] ?? peerCountries[id];

  /// Only packet 01: BRA (prior show) and VEN (context, never graded there).
  final Map<String, ProbeCountry> contextCountries;

  /// Neutral physical coastline only; never yields a country hit.
  final List<GeoPolygon> land;
  bool showCountry(String id) => countries.containsKey(id);
  ProbeCountry? outline(String id) => countries[id];
  static PackGeo parse(
    String source,
    ProbeCountry bra,
    List<Set<String>> prefixes,
    String physicalJson, {
    String packId = 'south_america_01',
    String? regionalShapesJson,
    String? previousContextJson,
    List<String>? queue09PeerJson,
    String? queue14PeerJson,
    String? legacyShapesJson,
    String? legacyCapabilitiesJson,
    GeoProbeData? reused,
    CountryPackMaterialCache? materialCache,
  }) {
    _GeometrySource decoded(String bytes) =>
        materialCache?._geometrySource(bytes) ?? _GeometrySource(bytes);
    final ownSource = decoded(source);
    final root = ownSource.root;
    String hash(String bytes) =>
        materialCache?._sourceHash(bytes, packId) ?? packetSha256(bytes);
    final queue02 = packId == 'queue_02';
    final queue04 = packId == 'queue_04';
    final queue08 = packId == 'queue_08';
    final queue09 = packId == 'queue_09';
    final queue14 = packId == 'queue_14';
    final spec = _reviewedPacks[packId];
    if (spec == null ||
        root['schemaVersion'] != spec.geometrySchema ||
        root['coordinateSystem'] != 'WGS84 lon/lat' ||
        root['sourceVersion'] != _sourceVersion ||
        (spec.geometrySchema == 1 &&
            !_sameIds(_strings(root['contextExistingIds']), const ['bra'])) ||
        bra.id != 'bra') {
      throw const FormatException('geometry origin/schema');
    }
    if (spec.geometrySchema == 3 &&
        (root.length != 5 ||
            root.keys.toSet().difference({
              'schemaVersion',
              'coordinateSystem',
              'sourceVersion',
              'sourceSha256',
              'countries',
            }).isNotEmpty ||
            root['sourceSha256'] != _originalSourceHash)) {
      throw const FormatException('schema-3 source metadata/schema');
    }
    if (queue02 || queue04 || queue08 || queue09 || queue14) {
      if (root.keys.toSet().difference({
            'schemaVersion',
            'coordinateSystem',
            'sourceVersion',
            'countries',
            'references',
            if (queue09) 'peerReferences',
          }).isNotEmpty ||
          root.length != (queue09 ? 6 : 5)) {
        throw const FormatException('queue geometry extra fields');
      }
    }
    if (queue04) {
      if (previousContextJson == null ||
          hash(previousContextJson) != _venAssetHash) {
        throw const FormatException('VEN reference byte mismatch');
      }
      final references = _list(root['references']);
      if (references.length != 1) {
        throw const FormatException('VEN reference count');
      }
      final ref = _object(references.single);
      if (ref.length != 5 ||
          ref['asset'] != _venAsset ||
          ref['sha256'] != _venAssetHash ||
          ref['sourceVersion'] != _sourceVersion ||
          ref['section'] != 'contextCountries' ||
          _strings(ref['countryIds']).join(',') != 'ven') {
        throw const FormatException('VEN reference path/source/ID');
      }
    }
    if (queue02) {
      if (regionalShapesJson == null ||
          legacyShapesJson == null ||
          legacyCapabilitiesJson == null ||
          reused == null ||
          hash(regionalShapesJson) != _southAsiaHash ||
          hash(legacyShapesJson) != _probeHash ||
          hash(legacyCapabilitiesJson) != _capsHash) {
        throw const FormatException(
          'missing/mismatched geometry reference bytes',
        );
      }
      final references = _list(root['references']);
      if (references.length != 2) {
        throw const FormatException('geometry references');
      }
      final asia = _object(references[0]), probe = _object(references[1]);
      if (asia.length != 4 ||
          asia['asset'] != _southAsiaAsset ||
          asia['sha256'] != _southAsiaHash ||
          asia['sourceVersion'] != _sourceVersion ||
          !_sameIds(_strings(asia['countryIds']), _southAsiaIds) ||
          probe.length != 6 ||
          probe['asset'] != _probeAsset ||
          probe['sha256'] != _probeHash ||
          probe['capabilitiesAsset'] != _capsAsset ||
          probe['capabilitiesSha256'] != _capsHash ||
          probe['sourceVersion'] != _sourceVersion ||
          !_sameIds(_strings(probe['countryIds']), _probeIds)) {
        throw const FormatException('geometry reference path/source/hash/IDs');
      }
    }
    if (queue08) {
      if (legacyShapesJson == null ||
          legacyCapabilitiesJson == null ||
          reused == null ||
          hash(legacyShapesJson) != _probeHash ||
          hash(legacyCapabilitiesJson) != _capsHash) {
        throw const FormatException('ISL reference byte mismatch');
      }
      final references = _list(root['references']);
      if (references.length != 1) {
        throw const FormatException('ISL reference count');
      }
      final ref = _object(references.single);
      if (ref.length != 6 ||
          ref['asset'] != _probeAsset ||
          ref['sha256'] != _probeHash ||
          ref['sourceVersion'] != _sourceVersion ||
          _strings(ref['countryIds']).join(',') != 'isl' ||
          ref['capabilitiesAsset'] != _capsAsset ||
          ref['capabilitiesSha256'] != _capsHash ||
          reused.records['isl']?.geometry.verified != true ||
          reused.records['isl']?.selection.verified != true ||
          reused.countries['isl'] == null) {
        throw const FormatException('ISL reference metadata/rights');
      }
    }
    if (queue09) {
      if (legacyShapesJson == null ||
          legacyCapabilitiesJson == null ||
          reused == null ||
          hash(legacyShapesJson) != _probeHash ||
          hash(legacyCapabilitiesJson) != _capsHash ||
          queue09PeerJson == null ||
          queue09PeerJson.length != 3) {
        throw const FormatException(
          '09 reference actual bytes missing/mismatched',
        );
      }
      final refs = _list(root['references']);
      if (refs.length != 1) {
        throw const FormatException('09 VAT reference count');
      }
      final vat = _object(refs.single);
      if (vat.length != 10 ||
          vat['asset'] != _probeAsset ||
          vat['sha256'] != _probeHash ||
          vat['capabilitiesAsset'] != _capsAsset ||
          vat['capabilitiesSha256'] != _capsHash ||
          vat['sourceVersion'] != _vatSource ||
          vat['sourceUrl'] != 'https://www.openstreetmap.org/relation/36989' ||
          vat['license'] != 'ODbL-1.0' ||
          vat['attribution'] != '© OpenStreetMap contributors' ||
          vat['section'] != 'countries' ||
          _strings(vat['countryIds']).join(',') != 'vat' ||
          reused.records['vat']?.geometry.verified != true ||
          reused.records['vat']?.selection.verified != true ||
          !_sameIds(reused.records['vat']!.geometry.sourceRefs, [_vatSource]) ||
          !_sameIds(reused.records['vat']!.selection.sourceRefs, [
            _vatSource,
          ]) ||
          reused.countries['vat'] == null) {
        throw const FormatException('09 VAT ODbL metadata/rights');
      }
      final refsPeers = _list(root['peerReferences']);
      if (refsPeers.length != 3) {
        throw const FormatException('09 peer reference count');
      }
      for (var i = 0; i < 3; i++) {
        final ref = _object(refsPeers[i]);
        if (ref.length != 5 ||
            ref['asset'] != _queue09PeerAssets[i] ||
            ref['sha256'] != _queue09PeerHashes[i] ||
            ref['sourceVersion'] != _sourceVersion ||
            ref['section'] != 'countries' ||
            !_sameIds(_strings(ref['countryIds']), _queue09PeerIds[i]) ||
            hash(queue09PeerJson[i]) != _queue09PeerHashes[i]) {
          throw const FormatException('09 peer source/ID/byte hash');
        }
      }
    }
    if (queue14) {
      if (legacyShapesJson == null ||
          legacyCapabilitiesJson == null ||
          reused == null ||
          queue14PeerJson == null ||
          hash(legacyShapesJson) != _probeHash ||
          hash(legacyCapabilitiesJson) != _capsHash ||
          hash(queue14PeerJson) != _queue14PeerHash ||
          reused.records['zaf']?.geometry.verified != true ||
          reused.records['zaf']?.selection.verified != true ||
          !_sameIds(reused.records['zaf']!.geometry.sourceRefs, [
            _zafSourceRef,
          ]) ||
          !_sameIds(reused.records['zaf']!.selection.sourceRefs, [
            _zafSourceRef,
          ]) ||
          reused.countries['zaf'] == null) {
        throw const FormatException('14 reference bytes/capabilities missing');
      }
      final refs = _list(root['references']);
      if (refs.length != 1) throw const FormatException('14 reference count');
      final zaf = _object(refs.single);
      if (zaf.length != 6 ||
          zaf['asset'] != _probeAsset ||
          zaf['sha256'] != _probeHash ||
          zaf['sourceVersion'] != _sourceVersion ||
          _strings(zaf['countryIds']).join(',') != 'zaf' ||
          zaf['capabilitiesAsset'] != _capsAsset ||
          zaf['capabilitiesSha256'] != _capsHash) {
        throw const FormatException('14 ZAF reference path/source/hash/ID');
      }
      final peer = decoded(queue14PeerJson).root;
      if (peer['schemaVersion'] != 2 ||
          peer['coordinateSystem'] != 'WGS84 lon/lat' ||
          peer['sourceVersion'] != _sourceVersion ||
          !_sameIds(
            _list(peer['countries'])
                .map((r) => _object(r)['countryId'] as String)
                .toList(),
            const ['nga', 'rus', 'eth'],
          )) {
        throw const FormatException('14 pinned ETH peer source');
      }
    }
    Map<String, ProbeCountry> shapes(
      _GeometrySource origin,
      String section,
      Object? entries,
      Set<String> allowed,
    ) {
      final results = <String, ProbeCountry>{};
      for (final entry in _list(entries)) {
        final item = _object(entry);
        if ((spec.geometrySchema == 3 ||
                queue04 ||
                queue08 ||
                queue09 ||
                queue14) &&
            (item.length != 2 ||
                item.keys.toSet().difference({
                  'countryId',
                  'polygons',
                }).isNotEmpty)) {
          throw const FormatException('geometry record fields');
        }
        final id = item['countryId'];
        if (id is! String || !allowed.contains(id) || results.containsKey(id)) {
          throw const FormatException('geometry country ID');
        }
        final cached = origin.shapes[(section, id)];
        if (cached != null) {
          results[id] = cached;
          continue;
        }
        final polygons = <GeoPolygon>[];
        for (final rawPolygon in _list(item['polygons'])) {
          final rings = <GeoRing>[];
          for (final rawRing in _list(rawPolygon)) {
            final rawPoints = _list(rawRing);
            final coordinates = Float64List(rawPoints.length * 2);
            for (var i = 0; i < rawPoints.length; i++) {
              final rawPoint = rawPoints[i];
              if (rawPoint is! List ||
                  rawPoint.length != 2 ||
                  rawPoint[0] is! num ||
                  rawPoint[1] is! num) {
                throw const FormatException('lon/lat pair');
              }
              final lon = (rawPoint[0] as num).toDouble(),
                  lat = (rawPoint[1] as num).toDouble();
              if (!lon.isFinite ||
                  !lat.isFinite ||
                  lon < -180 ||
                  lon > 180 ||
                  lat < -90 ||
                  lat > 90) {
                throw const FormatException('lon/lat range');
              }
              coordinates[i * 2] = lon;
              coordinates[i * 2 + 1] = lat;
            }
            if (rawPoints.length < 4 ||
                coordinates[0] != coordinates[coordinates.length - 2] ||
                coordinates[1] != coordinates[coordinates.length - 1]) {
              throw const FormatException('open/short ring');
            }
            var area = 0.0;
            for (var i = 2; i < coordinates.length; i += 2) {
              area +=
                  coordinates[i - 2] * coordinates[i + 1] -
                  coordinates[i] * coordinates[i - 1];
            }
            if (area.abs() < 1e-12) {
              throw const FormatException('degenerate ring');
            }
            rings.add(PacketGeoRing._(coordinates));
          }
          if (rings.isEmpty) {
            throw const FormatException('polygon without outer ring');
          }
          polygons.add(List.unmodifiable(rings));
        }
        if (polygons.isEmpty) throw const FormatException('empty country');
        results[id] = origin.shapes[(section, id)] = ProbeCountry(
          id,
          List.unmodifiable(polygons),
          const [],
        );
        // All coordinates are now validated and retained losslessly above. Keep
        // the envelope for stricter future referring schemas, not duplicate JSON
        // point lists. This private decoded record is never returned to callers.
        item['polygons'] = null;
      }
      if (!_sameIds(results.keys.toList(), allowed.toList())) {
        throw const FormatException('missing polygon country');
      }
      return Map.unmodifiable(results);
    }

    final countries = <String, ProbeCountry>{
      ...shapes(
        ownSource,
        'countries',
        root['countries'],
        switch (spec.geometrySchema) {
          2 =>
            queue02
                ? {'nga', 'rus', 'eth'}
                : queue08
                ? queue08PackIds.where((id) => id != 'isl').toSet()
                : queue09
                ? queue09PackIds.where((id) => id != 'vat').toSet()
                : queue14
                ? queue14PackIds.where((id) => id != 'zaf').toSet()
                : queue04PackIds.where((id) => id != 'ven').toSet(),
          3 => spec.ids.toSet(),
          _ => southAmericaPackIds.toSet(),
        },
      ),
    };
    final ven = spec.geometrySchema == 1
        ? shapes(ownSource, 'contextCountries', root['contextCountries'], {
            'ven',
          })
        : <String, ProbeCountry>{};
    if (queue02) {
      final regionSource = decoded(regionalShapesJson!);
      final region = regionSource.root;
      if (region['schemaVersion'] != 1 ||
          region['coordinateSystem'] != 'WGS84 lon/lat' ||
          region['sourceVersion'] != _sourceVersion) {
        throw const FormatException('South Asia reference schema');
      }
      countries.addAll(
        shapes(
          regionSource,
          'countries',
          region['countries'],
          _southAsiaIds.toSet(),
        ),
      );
      for (final id in _probeIds) {
        if (reused!.records[id]?.geometry.verified != true ||
            reused.records[id]?.selection.verified != true ||
            reused.countries[id] == null ||
            countries.containsKey(id)) {
          throw FormatException('probe reference rights: $id');
        }
        final shape = reused.countries[id]!;
        countries[id] = ProbeCountry(
          id,
          List.unmodifiable([
            for (final polygon in shape.polygons)
              List<GeoRing>.unmodifiable([
                for (final ring in polygon) List<Offset>.unmodifiable(ring),
              ]),
          ]),
          const [],
        );
      }
      if (!_sameIds(countries.keys.toList(), queue02PackIds)) {
        throw const FormatException('packet geometry coverage');
      }
    }
    if (queue04) {
      final priorSource = decoded(previousContextJson!);
      final prior = priorSource.root;
      if (prior['schemaVersion'] != 1 ||
          prior['coordinateSystem'] != 'WGS84 lon/lat' ||
          prior['sourceVersion'] != _sourceVersion ||
          _strings(prior['contextExistingIds']).join(',') != 'bra' ||
          !_sameIds(
            _list(prior['countries'])
                .map((entry) => _object(entry)['countryId'] as String)
                .toList(),
            southAmericaPackIds,
          )) {
        throw const FormatException('VEN reference source/packet schema');
      }
      final refVen = shapes(
        priorSource,
        'contextCountries',
        prior['contextCountries'],
        {'ven'},
      );
      if (countries.containsKey('ven')) {
        throw const FormatException('VEN duplicate country shape');
      }
      countries.addAll(refVen);
      // VEN is inserted after the nine new records; order of outlines need
      // not match postcard order, but the exact ID set must match.
      if (!_sameIds(countries.keys.toList(), queue04PackIds)) {
        throw const FormatException('queue 04 geometry coverage');
      }
    }
    if (queue08) {
      if (countries.containsKey('isl')) {
        throw const FormatException('ISL duplicate new geometry');
      }
      final shape = reused!.countries['isl']!;
      countries['isl'] = ProbeCountry(
        'isl',
        List.unmodifiable([
          for (final polygon in shape.polygons)
            List<GeoRing>.unmodifiable([
              for (final ring in polygon) List<Offset>.unmodifiable(ring),
            ]),
        ]),
        const [], // Probe place points never enter 08 political geometry.
      );
      if (!_sameIds(countries.keys.toList(), queue08PackIds)) {
        throw const FormatException('queue 08 geometry coverage');
      }
    }
    if (queue14) {
      if (countries.containsKey('zaf')) {
        throw const FormatException('14 duplicate ZAF');
      }
      final shape = reused!.countries['zaf']!;
      countries['zaf'] = ProbeCountry(
        'zaf',
        List.unmodifiable([
          for (final polygon in shape.polygons)
            List<GeoRing>.unmodifiable([
              for (final ring in polygon) List<Offset>.unmodifiable(ring),
            ]),
        ]),
        const [],
      ); // No probe place pins.
      if (!_sameIds(countries.keys.toList(), queue14PackIds)) {
        throw const FormatException('14 owned geometry coverage');
      }
    }
    final peerCountries = <String, ProbeCountry>{};
    if (queue14) {
      final peerSource = decoded(queue14PeerJson!);
      final peer = peerSource.root;
      peerCountries.addAll(
        shapes(
          peerSource,
          'countries',
          _list(peer['countries'])
              .where((r) => _object(r)['countryId'] == 'eth')
              .toList(),
          {'eth'},
        ),
      );
    }
    if (queue09) {
      if (countries.containsKey('vat')) {
        throw const FormatException('09 VAT duplicate NE geometry');
      }
      final vat = reused!.countries['vat']!;
      countries['vat'] = ProbeCountry(
        'vat',
        List.unmodifiable([
          for (final polygon in vat.polygons)
            List<GeoRing>.unmodifiable([
              for (final ring in polygon) List<Offset>.unmodifiable(ring),
            ]),
        ]),
        const [],
      );
      if (!_sameIds(countries.keys.toList(), queue09PackIds)) {
        throw const FormatException('09 owned geometry coverage');
      }
      for (var i = 0; i < 3; i++) {
        final peerSource = decoded(queue09PeerJson![i]);
        final source = peerSource.root;
        if (source['schemaVersion'] != (i == 0 ? 2 : 3) ||
            source['coordinateSystem'] != 'WGS84 lon/lat' ||
            source['sourceVersion'] != _sourceVersion ||
            (i != 0 && source['sourceSha256'] != _originalSourceHash)) {
          throw const FormatException('09 pinned peer asset schema/source');
        }
        final selected = _list(source['countries'])
            .where(
              (row) => _queue09PeerIds[i].contains(_object(row)['countryId']),
            )
            .toList();
        peerCountries.addAll(
          shapes(peerSource, 'countries', selected, _queue09PeerIds[i].toSet()),
        );
      }
      if (!_sameIds(peerCountries.keys.toList(), queue09EuropePeers) ||
          peerCountries.keys.any(countries.containsKey)) {
        throw const FormatException('09 peer coverage/duplicate');
      }
    }
    final land =
        materialCache?._landForBytes(physicalJson) ?? _frozenLand(physicalJson);
    if (land.isEmpty) throw const FormatException('missing physical context');
    final frozenBra = ProbeCountry(
      'bra',
      List.unmodifiable([
        for (final polygon in bra.polygons)
          List<GeoRing>.unmodifiable([
            for (final ring in polygon) List<Offset>.unmodifiable(ring),
          ]),
      ]),
      const [],
    );
    return PackGeo._(
      Map.unmodifiable(countries),
      Map.unmodifiable(peerCountries),
      spec.geometrySchema == 1
          ? Map.unmodifiable({'bra': frozenBra, ...ven})
          : const {},
      land,
      List.unmodifiable(
        prefixes.map((prefix) => Set<String>.unmodifiable(prefix)),
      ),
      packId,
    );
  }

  /// A verified peer can be selected as a wrong answer, but can NEVER become
  /// an 09 target or earn an 09 postcard merely by appearing in this pool.
  bool canSelectFor(
    String id,
    Set<String> admitted, {
    PackMapProfile? profile,
  }) => candidates(admitted, profile: profile).contains(id);

  /// Geometry and paint read the SAME rings. Shared borders, holes, ambiguous
  /// overlaps, context claims, water and anything outside the fixed camera fail.
  String? hit(Offset lonLat, Set<String> admitted, {PackMapProfile? profile}) {
    final selectedProfile = profile ?? defaultProfile;
    if (!lonLat.dx.isFinite ||
        !lonLat.dy.isFinite ||
        !supports(selectedProfile) ||
        !bounds(selectedProfile).contains(lonLat)) {
      return null;
    }
    final eligible = candidates(admitted, profile: selectedProfile);
    if (eligible.isEmpty) return null;
    String? selected;
    for (final id in eligible) {
      final position = _inCountry(optionOutline(id)!, lonLat);
      if (position == _Position.boundary) return null;
      if (position == _Position.interior) {
        if (selected != null) return null;
        selected = id;
      }
    }
    // Source context may overlap a disputed area: do not assign that area to
    // the one admitted outline or silently resolve a sovereignty claim.
    if (selected != null) {
      for (final country in contextCountries.values) {
        if (_inCountry(country, lonLat) != _Position.outside) return null;
      }
    }
    return selected;
  }

  static _Position _inCountry(ProbeCountry country, Offset point) {
    var inside = false;
    for (final polygon in country.polygons) {
      final outer = _inRing(polygon.first, point);
      if (outer == _Position.boundary) return _Position.boundary;
      if (outer == _Position.outside) continue;
      var hole = false;
      for (final ring in polygon.skip(1)) {
        final result = _inRing(ring, point);
        if (result == _Position.boundary) return _Position.boundary;
        if (result == _Position.interior) hole = true;
      }
      if (!hole) inside = true;
    }
    return inside ? _Position.interior : _Position.outside;
  }

  static _Position _inRing(GeoRing ring, Offset point) {
    final xs = packUnwrappedRing(ring).map((p) => p.dx).toList();
    var anyInside = false;
    for (final shift in [-360.0, 0.0, 360.0]) {
      final x = point.dx + shift;
      var inside = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        final dx = xs[j] - xs[i], dy = ring[j].dy - ring[i].dy;
        final px = x - xs[i], py = point.dy - ring[i].dy;
        const epsilon = 1e-10;
        if (x >= math.min(xs[i], xs[j]) - epsilon &&
            x <= math.max(xs[i], xs[j]) + epsilon &&
            point.dy >= math.min(ring[i].dy, ring[j].dy) - epsilon &&
            point.dy <= math.max(ring[i].dy, ring[j].dy) + epsilon &&
            (dx * py - dy * px).abs() <=
                epsilon * math.sqrt(dx * dx + dy * dy)) {
          return _Position.boundary;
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
    return anyInside ? _Position.interior : _Position.outside;
  }
}
