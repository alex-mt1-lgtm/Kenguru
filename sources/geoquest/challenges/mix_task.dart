import '../catalog.dart';

/// Persisted representations, not an unbounded catalogue of distractor draws.
enum MixSource { trial, legacy, mail }

class MaterializedMixTask {
  MaterializedMixTask({
    required this.source,
    required this.sourceId,
    required this.mode,
    required this.target,
    required List<String> options,
    required Set<String> facts,
    required this.seed,
    List<String> flagOrder = const [],
    List<String> capitalOrder = const [],
    this.profile,
  }) : options = List.unmodifiable(options),
       facts = Set.unmodifiable(facts),
       flagOrder = List.unmodifiable(flagOrder),
       capitalOrder = List.unmodifiable(capitalOrder);
  final MixSource source;
  final String sourceId, mode, target;
  final int seed;
  final List<String> options, flagOrder, capitalOrder;
  final Set<String> facts;
  final String? profile;
  bool get group => mode == 'match' || mode == 'triplet';
  bool get geo => mode == 'findCountry';
  Map<String, Object?> toJson() => {
    'source': source.name,
    'sourceId': sourceId,
    'mode': mode,
    'target': target,
    'options': options,
    'facts': facts.toList()..sort(),
    'seed': seed,
    'flagOrder': flagOrder,
    'capitalOrder': capitalOrder,
    'profile': profile,
  };

  static MaterializedMixTask parse(Object? value) {
    if (value is! Map<String, dynamic> ||
        value['seed'] is! int ||
        value['sourceId'] is! String ||
        value['mode'] is! String ||
        value['target'] is! String ||
        (value['profile'] != null && value['profile'] is! String)) {
      throw const FormatException('Повреждено задание Микса');
    }
    List<String> strings(String key, {bool empty = false}) {
      final list = value[key];
      if (list is! List ||
          (!empty && list.isEmpty) ||
          list.any((e) => e is! String || e.isEmpty) ||
          list.toSet().length != list.length) {
        throw FormatException('Повреждено поле $key');
      }
      return list.cast<String>();
    }

    final source = MixSource.values
        .where((s) => s.name == value['source'])
        .firstOrNull;
    if (source == null) {
      throw const FormatException('Неизвестный источник Микса');
    }
    final allowed = switch (source) {
      MixSource.trial => {'trial'},
      MixSource.legacy => {'map', 'choices'},
      MixSource.mail => {
        'countryToCapital',
        'capitalToCountry',
        'countryToFlag',
        'flagToCountry',
        'findCountry',
        'match',
        'triplet',
      },
    };
    if (!allowed.contains(value['mode'])) {
      throw const FormatException('Неизвестный формат Микса');
    }
    return MaterializedMixTask(
      source: source,
      sourceId: value['sourceId'],
      mode: value['mode'],
      target: value['target'],
      seed: value['seed'],
      options: strings('options'),
      facts: strings('facts').toSet(),
      flagOrder: strings('flagOrder', empty: true),
      capitalOrder: strings('capitalOrder', empty: true),
      profile: value['profile'],
    );
  }
}

/// A complete answer attempt. A highlighted cell is never an attempt.
class MixAttempt {
  const MixAttempt(this.choice, {this.flag, this.capital});
  final String choice;
  final String? flag, capital;
  Map<String, Object?> toJson() => {
    'choice': choice,
    'flag': flag,
    'capital': capital,
  };
  static MixAttempt parse(Object? value) {
    if (value is! Map ||
        value['choice'] is! String ||
        (value['flag'] != null && value['flag'] is! String) ||
        (value['capital'] != null && value['capital'] is! String)) {
      throw const FormatException('Поврежден ответ Микса');
    }
    return MixAttempt(
      value['choice'],
      flag: value['flag'],
      capital: value['capital'],
    );
  }
}

String countryFact(String id, String relation) => 'country:$id:$relation';
String legacyFact(String id) => 'worldPlace:$id:position';
Set<String> mailTaskFacts(
  String mode,
  String target,
  List<String> participants,
) => {
  if (mode == 'match' || mode == 'triplet')
    for (final id in participants) countryFact(id, 'capital')
  else
    countryFact(target, switch (mode) {
      'countryToCapital' || 'capitalToCountry' => 'capital',
      'findCountry' => 'position',
      _ => 'flag',
    }),
  if (mode == 'triplet')
    for (final id in participants) countryFact(id, 'flag'),
};

bool validLegacyTarget(String id) => places.any((p) => p.id == id);

bool admitsMixAttempt(
  MaterializedMixTask task,
  MixAttempt attempt,
  Set<String> matched,
) =>
    task.options.contains(attempt.choice) &&
    !matched.contains(attempt.choice) &&
    (task.group
        ? task.options.contains(attempt.capital) &&
              (task.mode != 'triplet' || task.options.contains(attempt.flag))
        : attempt.capital == null && attempt.flag == null);
bool correctMixAttempt(MaterializedMixTask task, MixAttempt attempt) =>
    task.group
    ? attempt.choice == attempt.capital &&
          (task.mode != 'triplet' || attempt.choice == attempt.flag)
    : attempt.choice == task.target;
