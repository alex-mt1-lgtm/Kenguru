import 'browser.dart';
import 'dart:convert';



/// The exploration bank is independent of the Equal Earth quiz geometry.
class BankMap {
  const BankMap({
    required this.id,
    required this.title,
    required this.region,
    required this.kind,
    required this.asset,
    required this.sourcePage,
    required this.sourceImage,
    required this.approval,
    required this.attribution,
    required this.reuseStatus,
    required this.notes,
    required this.width,
    required this.height,
  });

  final String id, title, region, kind, asset, sourcePage, sourceImage;
  final String approval, attribution, reuseStatus, notes;
  final int width, height;

  String get kindLabel => switch (kind) {
    'physical' => 'Физическая',
    'political' => 'Политическая',
    'regional' => 'Региональная',
    'thematic' => 'Тематическая',
    _ => throw StateError('Неизвестный тип карты: $kind'),
  };

  static BankMap fromJson(Object? value) {
    if (value is! Map<String, dynamic>) {
      throw const FormatException('Неверная запись карты');
    }
    String requiredString(String field) {
      final item = value[field];
      if (item is! String || item.trim().isEmpty) {
        throw FormatException('Нет поля карты: $field');
      }
      return item;
    }

    String string(String field) {
      final item = value[field];
      if (item is! String) throw FormatException('Нет поля карты: $field');
      return item;
    }

    final id = requiredString('id');
    final kind = requiredString('kind');
    final approval = requiredString('approval');
    final asset = requiredString('asset');
    if (!RegExp(r'^[a-z0-9_]+$').hasMatch(id) ||
        !const {
          'political',
          'physical',
          'regional',
          'thematic',
        }.contains(kind) ||
        !const {'approved', 'candidate'}.contains(approval) ||
        !RegExp(
          r'^assets/maps/[^/\\]+\.(jpg|jpeg|png|webp)$',
          caseSensitive: false,
        ).hasMatch(asset)) {
      throw FormatException('Неверные параметры карты: $id');
    }
    final width = value['width'], height = value['height'];
    if (width is! int || width <= 0 || height is! int || height <= 0) {
      throw FormatException('Неверный размер карты: $id');
    }
    return BankMap(
      id: id,
      title: requiredString('title'),
      region: requiredString('region'),
      kind: kind,
      asset: asset,
      sourcePage: requiredString('sourcePage'),
      sourceImage: requiredString('sourceImage'),
      approval: approval,
      attribution: requiredString('attribution'),
      reuseStatus: requiredString('reuseStatus'),
      notes: string('notes'),
      width: width,
      height: height,
    );
  }
}

class MapBank {
  MapBank._(this.approved);

  final List<BankMap> approved;

  static const worldGroup = 'Мир';
  static const continentsGroup = 'Материки и части света';
  static const russiaGroup = 'Россия и её регионы';

  /// Only approved maps are grouped; internal region codes never reach the UI.
  Map<String, List<BankMap>> get groups {
    final grouped = <String, List<BankMap>>{
      worldGroup: [],
      continentsGroup: [],
      russiaGroup: [],
    };
    for (final map in approved) {
      final group = map.id == 'world_political'
          ? worldGroup
          : switch (map.region) {
              'world' => worldGroup,
              'russia' ||
              'east_european_plain' ||
              'urals' ||
              'western_siberia' ||
              'eastern_siberia' ||
              'far_east' => russiaGroup,
              'eurasia' ||
              'africa' ||
              'north_america' ||
              'south_america' ||
              'australia' ||
              'antarctica' ||
              'europe' ||
              'asia' => continentsGroup,
              _ => 'Другие карты',
            };
      grouped.putIfAbsent(group, () => []).add(map);
    }
    grouped.removeWhere((_, maps) => maps.isEmpty);
    return grouped;
  }

  static Future<MapBank> load(AssetBundle bundle) async => MapBank.parse(
    await bundle.loadString('assets/maps/catalog.json'),
    // Production must never silently fall back to a political default.
    // Older injected test catalogs may still contain only world_political.
    requireWorldPhysical: identical(bundle, rootBundle),
  );

  factory MapBank.parse(String source, {bool requireWorldPhysical = false}) {
    final data = jsonDecode(source);
    if (data is! Map<String, dynamic> ||
        data['schemaVersion'] != 1 ||
        data['maps'] is! List) {
      throw const FormatException('Неподдерживаемый каталог карт');
    }
    final maps = (data['maps'] as List).map(BankMap.fromJson).toList();
    if (maps.map((map) => map.id).toSet().length != maps.length) {
      throw const FormatException('Повторяются идентификаторы карт');
    }
    final approved = maps.where((map) => map.approval == 'approved').toList();
    if (!approved.any(
      (map) => map.id == 'world_political' && map.kind == 'political',
    )) {
      throw const FormatException('Нет утверждённой политической карты мира');
    }
    final physical = approved.where(
      (map) =>
          map.id == 'world_physical' &&
          map.kind == 'physical' &&
          map.region == 'world',
    );
    if (requireWorldPhysical && physical.isEmpty ||
        maps.any((map) => map.id == 'world_physical') && physical.isEmpty) {
      throw const FormatException('Нет утверждённой физической карты мира');
    }
    return MapBank._(List.unmodifiable(approved));
  }

  BankMap get initial => approved.firstWhere(
    (map) => map.id == 'world_physical',
    orElse: () => approved.firstWhere((map) => map.id == 'world_political'),
  );
}
