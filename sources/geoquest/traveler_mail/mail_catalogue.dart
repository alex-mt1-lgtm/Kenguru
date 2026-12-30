import 'dart:convert';

// Only this shipped catalogue predates the final Oceania stage. A changed
// contentVersion is never allowed to omit countries from the queue.
const _legacySevenStageVersion = '2026-09-28.2';
const _legacyUnstagedIds = {
  'fsm',
  'kir',
  'mhl',
  'nru',
  'plw',
  'ton',
  'tuv',
  'vut',
  'wsm',
};

const mailStageIds = [
  'world_top20',
  'regional_top5',
  'europe',
  'north_america',
  'south_america',
  'asia',
  'africa',
  'oceania',
];
const mailDirections = [
  'countryToCapital',
  'capitalToCountry',
  'flagToCountry',
  'countryToFlag',
];

Map<String, dynamic> _map(Object? value) {
  if (value is! Map<String, dynamic>) {
    throw const FormatException('Объект каталога');
  }
  return value;
}

String _text(Object? value) {
  if (value is! String || value.trim().isEmpty) {
    throw const FormatException('Пустой текст');
  }
  return value;
}

List<String> _strings(Object? value) {
  if (value is! List || value.any((e) => e is! String || e.trim().isEmpty)) {
    throw const FormatException('Список строк');
  }
  return List.unmodifiable(value.cast<String>());
}

class MailCapital {
  MailCapital(Map<String, dynamic> data)
    : id = _text(data['id']),
      nameRu = _text(data['nameRu']),
      roleRu = _text(data['roleRu']),
      acceptedVariantsRu = _strings(data['acceptedVariantsRu']),
      evidenceUrls = _strings(data['evidenceUrls']) {
    if (evidenceUrls.isEmpty) {
      throw const FormatException('Нет источника столицы');
    }
  }
  final String id, nameRu, roleRu;
  final List<String> acceptedVariantsRu, evidenceUrls;
}

class MailFlag {
  MailFlag(Map<String, dynamic> data)
    : asset = _text(data['asset']),
      sourceUrl = _text(data['sourceUrl']),
      revision = _text(data['revision']),
      sha256 = _text(data['sha256']),
      license = _text(data['license']),
      aspectRatio = data['aspectRatio'] is num
          ? (data['aspectRatio'] as num).toDouble()
          : double.nan {
    if (!RegExp(r'^assets/traveler_mail/flags/[a-z0-9_-]+\.png$')
            .hasMatch(asset) ||
        !RegExp(r'^[a-fA-F0-9]{64}$').hasMatch(sha256) ||
        !aspectRatio.isFinite ||
        aspectRatio <= 0) {
      throw const FormatException('Неверные метаданные флага');
    }
  }
  final String asset, sourceUrl, revision, sha256, license;
  final double aspectRatio;
}

class MailCountry {
  MailCountry(Map<String, dynamic> data)
    : id = _text(data['id']),
      iso2 = _text(data['iso2']),
      nameRu = _text(data['nameRu']),
      region = _text(data['region']),
      population = data['population'] as int?,
      capitals = List.unmodifiable(
        (_mapList(data['capitals'])).map(MailCapital.new),
      ),
      flag = data['flag'] == null ? null : MailFlag(_map(data['flag'])),
      readiness = Map.unmodifiable(_map(data['readiness'])),
      enabledDirections = _strings(data['enabledDirections']),
      readyToShip = data['readyToShip'] == true,
      hintRu = data['hintRu'] == null ? null : _text(data['hintRu']),
      capitalContextRu = data['capitalContextRu'] == null
          ? null
          : _text(data['capitalContextRu']),
      flagScopeRu = !data.containsKey('flagScopeRu')
          ? null
          : _text(data['flagScopeRu']),
      flagContextRu = !data.containsKey('flagContextRu')
          ? null
          : _text(data['flagContextRu']),
      flagSimilarityGroup = data['flagSimilarityGroup'] == null
          ? null
          : _text(data['flagSimilarityGroup']) {
    if (!RegExp(r'^[a-z]{3}$').hasMatch(id) ||
        !RegExp(r'^[a-z]{2}$').hasMatch(iso2) ||
        !const {
          'europe',
          'north_america',
          'south_america',
          'asia',
          'africa',
          'oceania',
        }.contains(region) ||
        (population != null && population! < 0) ||
        capitals.map((e) => e.id).toSet().length != capitals.length ||
        enabledDirections.toSet().length != enabledDirections.length ||
        enabledDirections.any((d) => !mailDirections.contains(d)) ||
        ![
          'name',
          'population',
          'capital',
          'flag',
        ].every((k) => readiness[k] is bool) ||
        data['readyToShip'] is! bool ||
        (readiness['population'] == true && population == null) ||
        (readiness['capital'] == true && capitals.isEmpty) ||
        (readiness['flag'] == true && flag == null) ||
        ((flagScopeRu == null) != (flagContextRu == null)) ||
        (flagScopeRu != null &&
            (flag == null ||
                flagScopeRu!.toLowerCase().contains(nameRu.toLowerCase()))) ||
        (readyToShip &&
            (!['name', 'capital', 'flag'].every((k) => readiness[k] == true) ||
                !enabledDirections.toSet().containsAll(mailDirections)))) {
      throw FormatException('Не готова страна $id');
    }
  }
  final String id, iso2, nameRu, region;
  final int? population;
  final List<MailCapital> capitals;
  final MailFlag? flag;
  final Map<String, dynamic> readiness;
  final List<String> enabledDirections;
  final bool readyToShip;
  final String? hintRu, flagSimilarityGroup, capitalContextRu;

  /// Neutral pre-answer scope, and the full editorial context shown only in
  /// the reference and after an answer. Both must be present together.
  final String? flagScopeRu, flagContextRu;
  late final String comparisonName = nameRu.toLowerCase();
  late final String comparisonCapital = primaryCapital.nameRu.toLowerCase();
  MailCapital get primaryCapital => capitals.first;
  bool supports(String direction) =>
      readyToShip &&
      enabledDirections.contains(direction) &&
      readiness['name'] == true &&
      (direction.contains('Capital') || direction == 'capitalToCountry'
          ? readiness['capital'] == true
          : readiness['flag'] == true);
}

List<Map<String, dynamic>> _mapList(Object? value) {
  if (value is! List) throw const FormatException('Список каталога');
  return List.unmodifiable(value.map(_map));
}

class MailStage {
  MailStage(Map<String, dynamic> data)
    : id = _text(data['id']),
      countryIds = _strings(data['countryIds']);
  final String id;
  final List<String> countryIds;
}

/// Editorial data is immutable and never changed by the learner's save.
class MailCatalogue {
  MailCatalogue._(
    this.contentVersion,
    this.populationSnapshot,
    this.stages,
    this.countries,
  );
  final String contentVersion;
  final Map<String, dynamic> populationSnapshot;
  final List<MailStage> stages;
  final List<MailCountry> countries;
  late final Map<String, MailCountry> byId = Map.unmodifiable({
    for (final c in countries) c.id: c,
  });
  Iterable<MailCountry> get ready => countries.where((c) => c.readyToShip);

  factory MailCatalogue.parse(String json) {
    final root = _map(jsonDecode(json));
    if (root['schemaVersion'] != 1 ||
        root['boundaryPolicy'] != 'un193-plus-observers2') {
      throw const FormatException('Версия или границы каталога');
    }
    final version = _text(root['contentVersion']);
    final metadata = Map<String, dynamic>.unmodifiable(
      _map(root['populationSnapshot']),
    );
    final countries = List<MailCountry>.unmodifiable(
      _mapList(root['countries']).map(MailCountry.new),
    );
    final stages = List<MailStage>.unmodifiable(
      _mapList(root['stages']).map(MailStage.new),
    );
    final ids = countries.map((c) => c.id).toSet();
    final stageIds = <String>[];
    final legacy = version == _legacySevenStageVersion;
    if (ids.length != countries.length ||
        countries.map((c) => c.iso2).toSet().length != countries.length ||
        countries.map((c) => c.nameRu.toLowerCase()).toSet().length !=
            countries.length ||
        stages.length != mailStageIds.length - (legacy ? 1 : 0)) {
      throw const FormatException('Дубли или пропущены этапы');
    }
    for (var index = 0; index < stages.length; index++) {
      final stage = stages[index];
      if (stage.id != mailStageIds[index] ||
          stage.countryIds.any(
            (id) => !ids.contains(id) || stageIds.contains(id),
          )) {
        throw const FormatException(
          'Порядок этапов, дубли или неизвестная страна',
        );
      }
      stageIds.addAll(stage.countryIds);
    }
    final unstaged = ids.difference(stageIds.toSet());
    if (stageIds.length != stageIds.toSet().length ||
        (legacy
            ? countries.length != 195 ||
                  stageIds.length != 186 ||
                  unstaged.length != _legacyUnstagedIds.length ||
                  !unstaged.containsAll(_legacyUnstagedIds) ||
                  countries.any(
                    (c) =>
                        _legacyUnstagedIds.contains(c.id) &&
                        c.region != 'oceania',
                  )
            : unstaged.isNotEmpty)) {
      throw const FormatException('Повтор или пропуск страны в этапах');
    }
    return MailCatalogue._(version, metadata, stages, countries);
  }

  final _candidates = <String, List<MailCountry>>{};
  final _candidateIds = <String, Set<String>>{};
  Set<String> candidateIds(String direction) => _candidateIds.putIfAbsent(
    direction, () => Set.unmodifiable(candidates(direction).map((c) => c.id)),
  );

  /// No unsupported or ambiguous options. Capital-to-country only uses capitals
  /// whose displayed name is unique across the shipped catalogue.
  List<MailCountry> candidates(String direction) => _candidates.putIfAbsent(
    direction,
    () => List.unmodifiable(ready.where((country) =>
        country.supports(direction) &&
        (direction != 'capitalToCountry' ||
            _capitalUses[country.primaryCapital.nameRu.toLowerCase()] == 1))),
  );

  // Count countries, not spellings within a country with several capitals.
  late final _capitalUses = () {
    final counts = <String, int>{};
    for (final country in ready) {
      for (final name in country.capitals.map((p) => p.nameRu.toLowerCase()).toSet()) {
        counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    return counts;
  }();

  List<MailCountry> search(String query) {
    final normalized = query.trim().toLowerCase().replaceAll('ё', 'е');
    return countries
        .where(
          (c) =>
              normalized.isEmpty ||
              c.nameRu
                  .toLowerCase()
                  .replaceAll('ё', 'е')
                  .contains(normalized) ||
              (c.readiness['capital'] == true &&
                  c.capitals.any(
                    (cap) => cap.nameRu
                        .toLowerCase()
                        .replaceAll('ё', 'е')
                        .contains(normalized),
                  )),
        )
        .toList(growable: false);
  }
}
