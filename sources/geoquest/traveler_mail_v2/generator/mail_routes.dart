import 'dart:convert';
import 'dart:math';

import '../../traveler_mail/mail_catalogue.dart';
import '../../traveler_mail/mail_rounds.dart';

const basicDirections = <String>[
  'countryToCapital',
  'capitalToCountry',
  'flagToCountry',
  'countryToFlag',
];
const findCountryMode = 'findCountry';
const southAsiaMailProfile = 'southAsia';
const southAmerica01MailProfile = 'southAmerica01';
const japanStampProfile = 'stamp/japan';
const japanStampChoices = ['chn', 'mng', 'kor', 'jpn'];
// Persisted profile IDs are exact, reviewed material, not caller-supplied
// camera names. Existing two profile IDs retain their original bytes.
const reviewedMailPackProfiles = <String>{
  southAmerica01MailProfile,
  japanStampProfile,
  'queue_02/worldTop20',
  'queue_02/southAsia',
  'queue_03/worldTop20',
  'queue_04/worldTop20',
  'queue_05/worldTop20',
  'queue_06/europe',
  'queue_07/northernEurope',
  'queue_08/microEurope',
  'queue_09/queue09Europe',
  'queue_09/queue09Caribbean',
  'queue_10/queue10Caribbean',
  'queue_11/queue11West',
  'queue_11/queue11East',
  'queue_12/queue12West',
  'queue_12/queue12East',
  'queue_13/queue13Asia',
  'queue_14/queue14Asia',
  'queue_14/africaWide',
  'queue_15/africaWide',
  'queue_16/africaWide',
  'queue_17/africaWide',
  'queue_18/africaWide',
  'queue_19/africaWide',
  'queue_19/pacificWide',
  'queue_20/pacificWide',
};
const _anchorSlots = <int>[0, 3, 6, 9];
const mailRecentQuestionWindow = 12;
const mailPracticeLimit = 6;

/// Selection input only; never grants marks, rights, exposure or awards.
class MailAnsweredQuestion {
  const MailAnsweredQuestion(
    this.key,
    this.operation,
    this.correct,
    this.revealed,
  );
  final String key, operation;
  final bool correct, revealed;
  String get country => key.split(':').first;
  Map<String, Object> toJson() => {
    'key': key,
    'operation': operation,
    'correct': correct,
    'revealed': revealed,
  };
}

/// Empty is actionable, not a zero-round route to persist. No novel padding.
class MailPracticeSelection {
  const MailPracticeSelection(this.route, this.emptyReason);
  final MailRoute? route;
  final String? emptyReason;
  int get count => route?.tasks.length ?? 0;
}

/// A validated old route can be unavailable in the *current* editorial/geo
/// material. A damaged saved route must never be classified this way.
class MailEditorialUnavailable implements Exception {
  const MailEditorialUnavailable(this.reason);
  final String reason;
  @override
  String toString() => 'MailEditorialUnavailable: $reason';
}

class InsufficientMailBank implements Exception {
  const InsufficientMailBank(this.reason);
  final String reason;
  @override
  String toString() => 'InsufficientMailBank: $reason';
}

/// Caller supplies VERIFIED rights; absence never implies a map right.
class MailGeoAdmission {
  MailGeoAdmission({
    Set<String> show = const {},
    Set<String> find = const {},
    Map<String, Set<String>> findProfiles = const {},
    Map<String, Set<String>> choiceProfiles = const {},
    Map<String, Set<String>> places = const {},
    this.live,
    this.candidateProvider,
  }) : show = Set.unmodifiable(show),
       find = Set.unmodifiable(find),
       findProfiles = Map.unmodifiable(
         (findProfiles.isEmpty && find.isNotEmpty
                 ? {southAsiaMailProfile: find}
                 : findProfiles)
             .map((k, v) => MapEntry(k, Set<String>.unmodifiable(v))),
       ),
       choiceProfiles = Map.unmodifiable(
         choiceProfiles.map((k, v) => MapEntry(k, Set<String>.unmodifiable(v))),
       ),
       places = Map.unmodifiable(
         places.map((k, v) => MapEntry(k, Set<String>.unmodifiable(v))),
       ) {
    if (this.findProfiles.keys.any(
          (key) => !{
            southAsiaMailProfile,
            ...reviewedMailPackProfiles,
          }.contains(key),
        ) ||
        this.findProfiles.values
            .expand((ids) => ids)
            .any((id) => !this.find.contains(id))) {
      throw ArgumentError('Профиль геовыбора расширяет допуск');
    }
  }
  final Set<String> show, find;
  final Map<String, Set<String>> findProfiles, choiceProfiles;
  final Map<String, Set<String>> places;

  /// An owner can add a packet only after its exact offline assets validate.
  /// A live owner remains the same controller across reference/album detours.
  final MailGeoAdmission Function()? live;
  final List<String> Function(String profile, Set<String> introduced)?
  candidateProvider;
  bool canFind(String id) => live?.call().canFind(id) ?? find.contains(id);
  List<String> profilesFor(String id) =>
      live?.call().profilesFor(id) ??
      [
        for (final entry in findProfiles.entries)
          if (find.contains(id) && entry.value.contains(id)) entry.key,
      ];
  String? profileFor(String id) {
    final matched = profilesFor(id);
    return matched.isEmpty ? null : matched.first;
  }

  List<String> candidates(String profile, Set<String> introduced) =>
      live?.call().candidates(profile, introduced) ??
      candidateProvider?.call(profile, introduced) ??
      (choiceProfiles[profile] ?? findProfiles[profile])
          ?.where(introduced.contains)
          .toList() ??
      const [];
  bool admitsTask(
    String profile,
    String target,
    List<String> options, {
    Set<String>? introduced,
  }) =>
      live?.call().admitsTask(
        profile,
        target,
        options,
        introduced: introduced,
      ) ??
      profilesFor(target).contains(profile) &&
          options.length == 4 &&
          options.toSet().length == 4 &&
          options.contains(target) &&
          (introduced == null
              ? options.every(
                  (id) =>
                      (choiceProfiles[profile] ?? findProfiles[profile])
                          ?.contains(id) ==
                      true,
                )
              : candidates(profile, introduced).toSet().containsAll(options));
  bool canShow(String id) => live?.call().canShow(id) ?? show.contains(id);
  bool canShowPlace(String id, String placeId) =>
      live?.call().canShowPlace(id, placeId) ??
      (places[id]?.contains(placeId) ?? false);
}

class MailTask {
  MailTask(
    this.mode,
    this.target,
    List<String> choices, {
    this.contextual = false,
    this.fromError = false,
    this.geoProfile,
    Map<String, dynamic> opaque = const {},
  }) : choices = List.unmodifiable(choices),
       _opaque = jsonDecode(jsonEncode(opaque)) as Map<String, dynamic>;
  final String mode, target;
  final List<String> choices;
  final bool contextual, fromError;
  final String? geoProfile;
  final Map<String, dynamic> _opaque;
  bool get isGeo => mode == findCountryMode;
  String get key => '$target:$mode';
  Map<String, Object?> toJson() => {
    ..._opaque,
    if (geoProfile != null) 'regionProfile': geoProfile,
    'mode': mode,
    'target': target,
    'options': choices,
    'contextual': contextual,
    'fromError': fromError,
  };

  static MailTask parse(Object? value) {
    if (value is! Map<String, dynamic> ||
        value['mode'] is! String ||
        value['target'] is! String ||
        value['options'] is! List ||
        value['contextual'] is! bool ||
        value['fromError'] is! bool) {
      throw const FormatException('Повреждено задание v2');
    }
    final choices = value['options'] as List;
    if (!{...basicDirections, findCountryMode}.contains(value['mode']) ||
        !RegExp(r'^[a-z]{3}$').hasMatch(value['target'] as String) ||
        choices.length < 3 ||
        choices.length > 4 ||
        choices.any(
          (e) => e is! String || !RegExp(r'^[a-z]{3}$').hasMatch(e),
        ) ||
        choices.toSet().length != choices.length ||
        !choices.contains(value['target']) ||
        (value['regionProfile'] != null &&
            (value['regionProfile'] is! String ||
                !{
                  southAsiaMailProfile,
                  ...reviewedMailPackProfiles,
                }.contains(value['regionProfile']))) ||
        (value['mode'] != findCountryMode && value['regionProfile'] != null)) {
      throw const FormatException('Повреждены варианты v2');
    }
    return MailTask(
      value['mode'] as String,
      value['target'] as String,
      choices.cast<String>(),
      contextual: value['contextual'] as bool,
      fromError: value['fromError'] as bool,
      geoProfile: value['regionProfile'] as String?,
      opaque: value,
    );
  }
}

class MailRoute {
  MailRoute({
    required this.kind,
    required this.seed,
    required this.contentVersion,
    required this.serial,
    required List<MailTask> tasks,
    required Set<String> admitted,
    required Set<String> known,
    required List<String> previous,
    this.anchor,
    this.wish,
    this.position = 0,
    this.answer,
    this.correct,
    this.rewardEligible = true,
    ({Set<String> earned, Set<String> stamps})? awardBaseline,
    List<Map<String, dynamic>> answerHistory = const [],
    Map<String, dynamic> opaque = const {},
  }) : tasks = List.unmodifiable(tasks),
       awardBaseline = awardBaseline == null
           ? null
           : (
               earned: Set.unmodifiable(awardBaseline.earned),
               stamps: Set.unmodifiable(awardBaseline.stamps),
             ),
       admitted = Set.unmodifiable(admitted),
       known = Set.unmodifiable(known),
       previous = List.unmodifiable(previous),
       answerHistory = List.unmodifiable(
         answerHistory.map((entry) => Map<String, dynamic>.unmodifiable(entry)),
       ),
       _opaque = jsonDecode(jsonEncode(opaque)) as Map<String, dynamic>;
  final String kind, contentVersion;
  final int seed, serial, position;
  final String? anchor, wish, answer;
  final bool? correct;
  final bool rewardEligible;

  /// Null only for pre-baseline, unreleased v2 snapshots. Never infer awards
  /// for those routes from current permanent totals.
  final ({Set<String> earned, Set<String> stamps})? awardBaseline;
  final List<MailTask> tasks;
  final Set<String> admitted, known;
  final List<String> previous;
  final List<Map<String, dynamic>> answerHistory;
  final Map<String, dynamic> _opaque;
  bool get hasMaterializedProof => _opaque.containsKey('materializedProof');

  /// Redundant structural witness, NOT a signature or provenance guarantee.
  String get materializedProof => jsonEncode({
    'kind': kind,
    'seed': seed,
    'serial': serial,
    'contentVersion': contentVersion,
    'anchor': anchor,
    'wish': wish,
    'rewardEligible': rewardEligible,
    if (awardBaseline case final baseline?)
      'awardBaseline': {
        'earned': baseline.earned.toList()..sort(),
        'stamps': baseline.stamps.toList()..sort(),
      },
    'admittedCountryIds': admitted.toList()..sort(),
    'knownCountryIds': known.toList()..sort(),
    'previous': previous,
    'rounds': [
      for (final task in tasks)
        {
          'mode': task.mode,
          'target': task.target,
          'options': task.choices,
          'contextual': task.contextual,
          'fromError': task.fromError,
          if (task.geoProfile != null) 'regionProfile': task.geoProfile,
        },
    ],
  });
  MailTask? get current => position < tasks.length ? tasks[position] : null;
  MailRoute withAwardBaseline(Set<String> earned, Set<String> stamps) =>
      MailRoute(
        kind: kind,
        seed: seed,
        contentVersion: contentVersion,
        serial: serial,
        tasks: tasks,
        admitted: admitted,
        known: known,
        previous: previous,
        anchor: anchor,
        wish: wish,
        position: position,
        answer: answer,
        correct: correct,
        rewardEligible: rewardEligible,
        awardBaseline: (earned: earned, stamps: stamps),
        answerHistory: answerHistory,
        opaque: _opaque,
      );
  MailRoute step({
    int? position,
    String? answer,
    bool? correct,
    Map<String, dynamic>? receipt,
  }) => MailRoute(
    kind: kind,
    seed: seed,
    contentVersion: contentVersion,
    serial: serial,
    tasks: tasks,
    admitted: admitted,
    known: known,
    previous: previous,
    anchor: anchor,
    wish: wish,
    rewardEligible: rewardEligible,
    awardBaseline: awardBaseline,
    position: position ?? this.position,
    answer: answer,
    correct: correct,
    answerHistory: [...answerHistory, ?receipt],
    opaque: _opaque,
  );
  Map<String, Object?> toJson() => {
    ..._opaque,
    'materializedProof': materializedProof,
    'kind': kind,
    'seed': seed,
    'serial': serial,
    'contentVersion': contentVersion,
    'anchor': anchor,
    'wish': wish,
    'rewardEligible': rewardEligible,
    if (awardBaseline case final baseline?)
      'awardBaseline': {
        'earned': baseline.earned.toList()..sort(),
        'stamps': baseline.stamps.toList()..sort(),
      },
    'admittedCountryIds': admitted.toList()..sort(),
    'knownCountryIds': known.toList()..sort(),
    'previous': previous,
    'rounds': tasks.map((e) => e.toJson()).toList(),
    'position': position,
    'answer': answer,
    'correct': correct,
    'answerHistory': answerHistory,
  };

  static MailRoute parse(Object? raw) {
    if (raw is! Map<String, dynamic> ||
        raw['kind'] is! String ||
        raw['seed'] is! int ||
        raw['serial'] is! int ||
        raw['serial'] < 1 ||
        raw['contentVersion'] is! String ||
        (raw['contentVersion'] as String).isEmpty ||
        raw['rounds'] is! List ||
        raw['position'] is! int ||
        raw['admittedCountryIds'] is! List ||
        raw['knownCountryIds'] is! List ||
        raw['previous'] is! List ||
        raw['answerHistory'] is! List ||
        raw['rewardEligible'] is! bool ||
        (raw['anchor'] != null && raw['anchor'] is! String) ||
        (raw['wish'] != null && raw['wish'] is! String) ||
        (raw['answer'] != null && raw['answer'] is! String) ||
        (raw['correct'] != null && raw['correct'] is! bool)) {
      throw const FormatException('Повреждён маршрут v2');
    }
    Set<String> ids(List data) {
      if (data.any((e) => e is! String || !RegExp(r'^[a-z]{3}$').hasMatch(e)) ||
          data.toSet().length != data.length) {
        throw const FormatException('Повреждён допуск');
      }
      return data.cast<String>().toSet();
    }

    final baseline = raw['awardBaseline'];
    if (raw.containsKey('awardBaseline') &&
        (baseline is! Map<String, dynamic> ||
            baseline.length != 2 ||
            baseline['earned'] is! List ||
            baseline['stamps'] is! List)) {
      throw const FormatException('Повреждена исходная награда маршрута');
    }

    final previous = (raw['previous'] as List);
    if (previous.length > 2 ||
        previous.any(
          (e) => e is! String || !RegExp(r'^[a-z]{3}$').hasMatch(e),
        )) {
      throw const FormatException('Повреждён интервал');
    }
    final route = MailRoute(
      kind: raw['kind'] as String,
      seed: raw['seed'] as int,
      serial: raw['serial'] as int,
      contentVersion: raw['contentVersion'] as String,
      tasks: (raw['rounds'] as List).map(MailTask.parse).toList(),
      admitted: ids(raw['admittedCountryIds'] as List),
      known: ids(raw['knownCountryIds'] as List),
      previous: previous.cast<String>(),
      answerHistory: (raw['answerHistory'] as List).map((entry) {
        if (entry is! Map<String, dynamic>) {
          throw const FormatException('Повреждена история ответов');
        }
        return entry;
      }).toList(),
      anchor: raw['anchor'] as String?,
      wish: raw['wish'] as String?,
      rewardEligible: raw['rewardEligible'] as bool,
      awardBaseline: baseline == null
          ? null
          : (
              earned: ids(baseline['earned'] as List),
              stamps: ids(baseline['stamps'] as List),
            ),
      position: raw['position'] as int,
      answer: raw['answer'] as String?,
      correct: raw['correct'] as bool?,
      opaque: raw,
    );
    route.validate();
    if (raw.containsKey('materializedProof') &&
        (raw['materializedProof'] is! String ||
            raw['materializedProof'] != route.materializedProof)) {
      throw const FormatException('Материализованный маршрут изменён');
    }
    return route;
  }

  void validate({
    MailCatalogue? catalogue,
    MailGeoAdmission? geo,
    bool starting = false,
    Set<String> earned = const {},
  }) {
    final shortPractice = {'errorsReview', 'reinforcement'}.contains(kind);
    final destination = kind == 'postcard' || kind == 'stamp';
    final length = switch (kind) {
      'delivery' => 10,
      'postcard' => 4,
      'stamp' => 1,
      _ => 6,
    };
    if (!{
          'delivery',
          'review',
          'errorsReview',
          'reinforcement',
          'postcard',
          'stamp',
        }.contains(kind) ||
        (shortPractice
            ? tasks.isEmpty || tasks.length > mailPracticeLimit
            : tasks.length != length) ||
        (shortPractice &&
            (tasks.map((t) => t.key).toSet().length != tasks.length ||
                wish != null ||
                known.isNotEmpty ||
                tasks.any((t) => t.fromError != (kind == 'errorsReview')))) ||
        admitted.isEmpty ||
        known.length > 1 ||
        known.any((id) => id != wish) ||
        wish != null && !tasks.any((t) => t.target == wish) ||
        position < 0 ||
        position > tasks.length ||
        answerHistory.length != position + (answer == null ? 0 : 1) ||
        (answer == null) != (correct == null) ||
        position == tasks.length && answer != null ||
        (answer != null &&
            (current == null ||
                !current!.choices.contains(answer) ||
                correct != (answer == current!.target))) ||
        (starting && (position != 0 || answer != null)) ||
        (kind == 'delivery' &&
            (!rewardEligible ||
                anchor == null ||
                !admitted.contains(anchor) ||
                known.contains(anchor) ||
                starting && earned.contains(anchor))) ||
        (destination &&
            (anchor == null ||
                wish != null ||
                known.isNotEmpty ||
                rewardEligible != (kind == 'postcard') ||
                tasks.any((t) => t.target != anchor || t.contextual || t.fromError) ||
                (kind == 'postcard'
                    ? tasks.map((t) => t.mode).toSet().length != 4 ||
                        tasks.any((t) => !basicDirections.contains(t.mode))
                    : !tasks.single.isGeo))) ||
        (!destination && kind != 'delivery' && (anchor != null || rewardEligible))) {
      throw const FormatException('Неверный маршрут');
    }
    final allowed = {...admitted, ...known};
    for (var i = 0; i < tasks.length; i++) {
      final task = tasks[i];
      if (!allowed.contains(task.target) ||
          !allowed.containsAll(task.choices) ||
          (known.contains(wish) &&
              !admitted.contains(wish) &&
              (task.target == wish && task.mode != 'countryToCapital' ||
                  task.target != wish && task.choices.contains(wish))) ||
          task.contextual != known.contains(task.target) ||
          task.contextual &&
              {
                'capitalToCountry',
                'flagToCountry',
                findCountryMode,
              }.contains(task.mode) ||
          task.isGeo && task.choices.length != 4) {
        throw const FormatException('Неверный выбор или контекст');
      }
      final history = [...previous, ...tasks.take(i).map((t) => t.target)];
      if (!destination && history.reversed.take(2).contains(task.target)) {
        throw const FormatException('Нарушен интервал связей');
      }
      if (catalogue != null) {
        if (task.isGeo) {
          if (geo == null ||
              !geo.admitsTask(
                task.geoProfile ?? southAsiaMailProfile,
                task.target,
                task.choices,
                introduced: admitted,
              )) {
            if (!starting && hasMaterializedProof) {
              throw const MailEditorialUnavailable('Геоправо более недоступно');
            }
            throw const FormatException('Нет подтверждённого выбора на карте');
          }
        } else if (!MailRound.isUsable(
          MailRound(
            task.mode,
            task.target,
            task.choices,
            fromError: task.fromError,
          ),
          catalogue,
        )) {
          if (!starting &&
              hasMaterializedProof &&
              contentVersion != catalogue.contentVersion) {
            throw const MailEditorialUnavailable(
              'Редакционный материал изменился',
            );
          }
          throw const FormatException('Непригодная задача');
        }
      }
    }
    for (var i = 0; i < answerHistory.length; i++) {
      final receipt = answerHistory[i];
      if (receipt.length != 4 ||
          receipt['key'] is! String ||
          receipt['choice'] is! String ||
          receipt['revealed'] is! bool ||
          receipt['hint'] is! bool ||
          !tasks[i].choices.contains(receipt['choice']) ||
          i == position &&
              (answer != receipt['choice'] ||
                  correct != (receipt['choice'] == tasks[i].target))) {
        throw const FormatException('Повреждена история ответов');
      }
    }
    if (kind == 'delivery') {
      if (_anchorSlots.any((i) => tasks[i].target != anchor) ||
          tasks.where((t) => t.target == anchor).length != 4 ||
          _anchorSlots.map((i) => tasks[i].mode).toSet().length != 4 ||
          !_anchorSlots.every((i) => basicDirections.contains(tasks[i].mode)) ||
          tasks
                  .where((t) => t.target != anchor)
                  .map((t) => t.target)
                  .toSet()
                  .length !=
              6) {
        throw const FormatException('Нет четырёх связей якоря');
      }
    }
    if (catalogue != null) {
      var prefix = <String>{};
      var accepted = false;
      for (final stage in catalogue.stages) {
        prefix = {...prefix, ...stage.countryIds};
        if (prefix.length == admitted.length && prefix.containsAll(admitted)) {
          accepted = true;
        }
      }
      if (!accepted || known.any((id) => !catalogue.byId.containsKey(id))) {
        if (!starting &&
            hasMaterializedProof &&
            contentVersion != catalogue.contentVersion) {
          throw const MailEditorialUnavailable('Этап каталога изменился');
        }
        throw const FormatException('Недопустимый этап каталога');
      }
      if (starting && contentVersion != catalogue.contentVersion) {
        throw const FormatException('Неверная версия каталога при старте');
      }
    }
  }
}

class MailRouteFactory {
  MailRouteFactory(this.catalogue, {MailGeoAdmission? geo})
    : geo = geo ?? MailGeoAdmission();
  final MailCatalogue catalogue;
  final MailGeoAdmission geo;

  List<MailCountry> _eligible(Set<String> admitted) {
    final candidates = {
      for (final m in basicDirections)
        m: catalogue.candidates(m).map((c) => c.id).toSet(),
    };
    return catalogue.ready
        .where(
          (c) =>
              admitted.contains(c.id) &&
              basicDirections.every((m) => candidates[m]!.contains(c.id)),
        )
        .toList();
  }

  MailTask? _basic(
    String id,
    String mode,
    Set<String> allowed,
    Random random, {
    bool contextual = false,
    bool retry = false,
  }) {
    final round = MailRoundFactory(catalogue)
        .make(mode, id, random, introducedIds: allowed, fromError: retry);
    return round == null
        ? null
        : MailTask(
            mode,
            id,
            round.options,
            contextual: contextual,
            fromError: retry,
          );
  }

  MailTask? _geoTask(
    String id,
    Set<String> introduced,
    Random random, {
    bool retry = false,
  }) {
    for (final profile in geo.profilesFor(id)) {
      final eligible = geo.candidates(profile, introduced).toSet().toList()
        ..sort();
      if (!eligible.contains(id) || eligible.length < 4) continue;
      final others = [...eligible.where((candidate) => candidate != id)]
        ..shuffle(random);
      final options = [id, ...others.take(3)]..shuffle(random);
      if (!geo.admitsTask(profile, id, options, introduced: introduced)) {
        continue;
      }
      return MailTask(
        findCountryMode,
        id,
        options,
        geoProfile: profile,
        fromError: retry,
      );
    }
    return null;
  }

  /// Explicit destination selection uses the full reviewed bank. The
  /// country is already named before the player starts its four clues.
  MailRoute destination(int seed, int serial, String id, {required bool stamp, required List<String> previous}) {
    final admitted = catalogue.stages.expand((stage) => stage.countryIds).toSet();
    if (!_eligible(admitted).any((country) => country.id == id)) {
      throw const InsufficientMailBank('Для выбранной страны пока нет открытки');
    }
    final random = Random(seed);
    final tasks = <MailTask>[];
    if (stamp) {
      final japan = id == 'jpn' && geo.admitsTask(
        japanStampProfile, id, japanStampChoices, introduced: admitted,
      );
      final task = japan
          ? MailTask(findCountryMode, id, japanStampChoices, geoProfile: japanStampProfile)
          : _geoTask(id, admitted, random);
      if (task == null) {
        throw const InsufficientMailBank('Для выбранной страны пока нет карты');
      }
      tasks.add(task);
    } else {
      for (final mode in [
        'countryToCapital', 'countryToFlag', 'flagToCountry', 'capitalToCountry',
      ]) {
        final task = _basic(id, mode, admitted, random);
        if (task == null) {
          throw const InsufficientMailBank('Для выбранной страны пока нет задания');
        }
        tasks.add(task);
      }
    }
    return MailRoute(
      kind: stamp ? 'stamp' : 'postcard',
      seed: seed,
      serial: serial,
      contentVersion: catalogue.contentVersion,
      anchor: id,
      tasks: tasks,
      admitted: admitted,
      known: const {},
      previous: previous,
      rewardEligible: !stamp,
    );
  }

  MailRoute delivery(
    int seed,
    int serial,
    Set<String> introduced,
    Set<String> earned, {
    String? wish,
    bool knownWish = false,
    List<String> previous = const [],
    bool introduction = false,
    Map<String, int> marks = const {},
    List<String> errors = const [],
    Set<String> stamps = const {},
    List<MailAnsweredQuestion> history = const [],
  }) {
    final random = Random(seed);
    final eligible = _eligible(introduced);
    final anchors = eligible
        .where((c) => !earned.contains(c.id) && !(knownWish && c.id == wish))
        .map((c) => c.id)
        .toList();
    final intro =
        introduction &&
        serial == 1 &&
        earned.isEmpty &&
        marks.isEmpty &&
        errors.isEmpty &&
        history.isEmpty &&
        previous.isEmpty &&
        wish == null &&
        anchors.contains('bra');
    final orderedAnchors = _weightedOrder(
      anchors,
      random,
      (id) => 1 / (1 + history.where((q) => q.country == id).length),
    );
    anchors
      ..clear()
      ..addAll(orderedAnchors);
    if (intro) {
      anchors.remove('bra');
      anchors.insert(0, 'bra');
    }
    final allowed = {...introduced, if (wish != null && knownWish) wish};
    if (wish != null && !allowed.contains(wish)) {
      throw const InsufficientMailBank('Пожелание вне допуска');
    }
    final eligibleIds = eligible.map((c) => c.id).toSet();
    if (wish != null && !eligibleIds.contains(wish)) {
      final c = catalogue.byId[wish];
      if (!knownWish ||
          c == null ||
          !c.readyToShip ||
          !catalogue.candidates('countryToCapital').contains(c)) {
        throw const InsufficientMailBank('Пожелание не проверено');
      }
    }
    // One seeded materialization per country/tier, reused across anchor trials.
    // An anchor or explicit contextual wish is the only recency exception.
    final freshFillers = <String, MailTask?>{};
    final recentFillers = <String, MailTask?>{};
    MailTask? fillerTask(String id, {bool recentOnly = false}) {
      final cache = recentOnly ? recentFillers : freshFillers;
      if (!cache.containsKey(id)) {
        cache[id] = knownWish && id == wish
            ? _basic(
                id,
                'countryToCapital',
                allowed,
                random,
                contextual: true,
                retry: errors.contains('$id:countryToCapital'),
              )
            : _selectTask(
                id,
                introduced,
                random,
                marks,
                errors,
                stamps,
                history,
                recentOnly: recentOnly,
              );
      }
      return cache[id];
    }

    // Exhaust fresh full-safe routes for ALL eligible anchors before relaxing
    // recency. A weighted country draw must not force its local recent pair.
    for (final allowRecent in intro ? [false] : [false, true]) {
      for (final anchor in anchors) {
        if (previous.reversed.take(2).contains(anchor)) continue;
        final fillers = <String>[
          if (wish != null && wish != anchor) wish,
          if (intro) ...['bgd', 'usa', 'chn', 'pak', 'ind', 'idn'],
          ..._weightedOrder(
            eligible.map((c) => c.id).toList(),
            random,
            (id) => _countryWeight(id, marks, errors, stamps, history),
          ),
        ].where((id) => id != anchor && allowed.contains(id)).toSet().toList();
        if (fillers.length < 6) continue;
        final selectedFillers = <String, MailTask>{};
        if (!intro) {
          if (wish != null && wish != anchor) {
            final task =
                fillerTask(wish) ??
                (allowRecent ? fillerTask(wish, recentOnly: true) : null);
            if (task == null) continue;
            selectedFillers[wish] = task;
          }
          for (final id in fillers) {
            if (selectedFillers.length == 6) break;
            if (selectedFillers.containsKey(id)) continue;
            final task = fillerTask(id);
            if (task != null) selectedFillers[id] = task;
          }
          if (selectedFillers.length < 6 && allowRecent) {
            final stale =
                <MailTask>[
                  for (final id in fillers)
                    if (!selectedFillers.containsKey(id))
                      ?fillerTask(id, recentOnly: true),
                ]..sort(
                  (a, b) => history
                      .lastIndexWhere((q) => q.key == a.key)
                      .compareTo(history.lastIndexWhere((q) => q.key == b.key)),
                );
            for (final task in stale.take(6 - selectedFillers.length)) {
              selectedFillers[task.target] = task;
            }
          }
          if (selectedFillers.length < 6) continue;
          fillers
            ..clear()
            ..addAll(selectedFillers.keys);
        }
        if (previous.isNotEmpty && fillers.first == previous.last) {
          final alternative = fillers.indexWhere((id) => id != previous.last);
          if (alternative < 0) continue;
          final swapped = fillers.removeAt(alternative);
          fillers.insert(0, swapped);
        }
        final chosen = fillers.take(6).toList();
        final slots = [
          anchor,
          chosen[0],
          chosen[1],
          anchor,
          chosen[2],
          chosen[3],
          anchor,
          chosen[4],
          chosen[5],
          anchor,
        ];
        if (previous.reversed.take(2).contains(anchor) ||
            previous.isNotEmpty && previous.last == slots[1]) {
          continue;
        }
        final modes = intro
            ? [
                'countryToCapital',
                'capitalToCountry',
                'countryToFlag',
                'flagToCountry',
              ]
            : ([...basicDirections]..shuffle(random));
        final tasks = <MailTask>[];
        var failed = false;
        for (var i = 0; i < 10; i++) {
          final id = slots[i];
          final anchorIndex = _anchorSlots.indexOf(i);
          final contextual = knownWish && id == wish;
          const bgdOptions = ['ind', 'pak', 'bgd', 'chn'];
          final bgdProfile =
              geo.admitsTask(
                southAsiaMailProfile,
                'bgd',
                bgdOptions,
                introduced: introduced,
              )
              ? southAsiaMailProfile
              : geo.admitsTask(
                  'queue_02/southAsia',
                  'bgd',
                  bgdOptions,
                  introduced: introduced,
                )
              ? 'queue_02/southAsia'
              : null;
          if (anchorIndex < 0 &&
              id == 'bgd' &&
              intro &&
              i == 1 &&
              !contextual &&
              bgdProfile != null) {
            tasks.add(
              MailTask(
                findCountryMode,
                'bgd',
                bgdOptions,
                contextual: contextual,
                geoProfile: bgdProfile,
              ),
            );
            continue;
          }
          final mode = anchorIndex >= 0
              ? modes[anchorIndex]
              : contextual
              ? 'countryToCapital'
              : intro
              ? {
                      2: 'flagToCountry',
                      4: 'countryToFlag',
                      5: 'capitalToCountry',
                      7: 'countryToCapital',
                      8: 'flagToCountry',
                    }[i] ??
                    'countryToCapital'
              : basicDirections[random.nextInt(4)];
          final task = !intro && anchorIndex < 0
              ? selectedFillers[id]
              : _basic(
                  id,
                  mode,
                  id == wish ? allowed : introduced,
                  random,
                  contextual: contextual,
                  retry: errors.contains('$id:$mode'),
                );
          if (task == null) {
            failed = true;
            break;
          }
          tasks.add(task);
        }
        if (failed) continue;
        final route = MailRoute(
          kind: 'delivery',
          seed: seed,
          serial: serial,
          contentVersion: catalogue.contentVersion,
          anchor: anchor,
          wish: wish,
          tasks: tasks,
          admitted: introduced,
          known: {if (knownWish && wish != null) wish},
          previous: previous,
        );
        try {
          route.validate(
            catalogue: catalogue,
            geo: geo,
            starting: true,
            earned: earned,
          );
          return route;
        } on FormatException {
          /* Try another eligible anchor. */
        }
      }
    }
    throw const InsufficientMailBank(
      'Нет проверенного маршрута для новой открытки',
    );
  }

  // Exponential race: equal eligible weights are uniform, not catalogue order.
  // Sorted inputs and seeded tie-breaks give reproducible fallback evidence.
  List<String> _weightedOrder(
    List<String> input,
    Random random,
    double Function(String) weight,
  ) {
    final ids = input.toSet().toList()..sort();
    final ranks = <String, double>{
      for (final id in ids)
        id: -log(max(random.nextDouble(), 1e-12)) / weight(id),
    };
    return ids..sort((a, b) => ranks[a]!.compareTo(ranks[b]!));
  }

  double _pairWeight(
    String key,
    Map<String, int> marks,
    List<String> errors,
    Set<String> stamps,
    List<MailAnsweredQuestion> history,
  ) {
    final mastered = key.endsWith(':$findCountryMode')
        ? stamps.contains(key.split(':').first)
        : (marks[key] ?? 0) > 0;
    return (errors.contains(key)
            ? 4.0
            : mastered
            ? 0.5
            : 2.0) /
        (1 + history.where((q) => q.key == key).length);
  }

  double _countryWeight(
    String id,
    Map<String, int> marks,
    List<String> errors,
    Set<String> stamps,
    List<MailAnsweredQuestion> history,
  ) =>
      [...basicDirections, if (geo.canFind(id)) findCountryMode]
          .map((m) => _pairWeight('$id:$m', marks, errors, stamps, history))
          .reduce(max) /
      (1 + history.where((q) => q.country == id).length);

  List<String> _orderedPairs(
    List<String> pairs,
    Random random,
    Map<String, int> marks,
    List<String> errors,
    Set<String> stamps,
    List<MailAnsweredQuestion> history,
  ) {
    final recent = history.reversed
        .take(mailRecentQuestionWindow)
        .map((q) => q.key)
        .toSet();
    final ordered = _weightedOrder(
      pairs,
      random,
      (key) => _pairWeight(key, marks, errors, stamps, history),
    );
    final stale = ordered.where(recent.contains).toList();
    // If fresh pairs cannot fill a route, oldest last-answer first. The seeded
    // race above breaks ties; hard country spacing/eligibility never relaxes.
    stale.sort(
      (a, b) => history
          .lastIndexWhere((q) => q.key == a)
          .compareTo(history.lastIndexWhere((q) => q.key == b)),
    );
    return [...ordered.where((key) => !recent.contains(key)), ...stale];
  }

  MailTask? _pairTask(
    String pair,
    Set<String> introduced,
    Random random, {
    bool retry = false,
  }) {
    final parts = pair.split(':');
    if (parts.length != 2 || !introduced.contains(parts[0])) return null;
    return parts[1] == findCountryMode
        ? _geoTask(parts[0], introduced, random, retry: retry)
        : _basic(parts[0], parts[1], introduced, random, retry: retry);
  }

  MailTask? _selectTask(
    String id,
    Set<String> introduced,
    Random random,
    Map<String, int> marks,
    List<String> errors,
    Set<String> stamps,
    List<MailAnsweredQuestion> history, {
    bool recentOnly = false,
  }) {
    final recent = history.reversed
        .take(mailRecentQuestionWindow)
        .map((q) => q.key)
        .toSet();
    final pairs = [
      for (final mode in basicDirections) '$id:$mode',
      if (geo.canFind(id)) '$id:$findCountryMode',
    ].where((key) => recent.contains(key) == recentOnly).toList();
    for (final pair in _orderedPairs(
      pairs,
      random,
      marks,
      errors,
      stamps,
      history,
    )) {
      final task = _pairTask(
        pair,
        introduced,
        random,
        retry: errors.contains(pair),
      );
      if (task != null) return task;
    }
    return null;
  }

  MailPracticeSelection errorsReview(
    int seed,
    int serial,
    Set<String> introduced,
    List<String> errors, {
    List<String> previous = const [],
    List<MailAnsweredQuestion> history = const [],
  }) => _practice(
    'errorsReview',
    seed,
    serial,
    introduced,
    errors,
    const {},
    errors,
    const {},
    previous,
    history,
  );

  MailPracticeSelection reinforcement(
    int seed,
    int serial,
    Set<String> introduced,
    Map<String, int> marks, {
    Set<String> stamps = const {},
    List<String> errors = const [],
    List<String> previous = const [],
    List<MailAnsweredQuestion> history = const [],
  }) => _practice(
    'reinforcement',
    seed,
    serial,
    introduced,
    [
      for (final id in introduced)
        for (final mode in basicDirections)
          if ((marks['$id:$mode'] ?? 0) > 0 && !errors.contains('$id:$mode'))
            '$id:$mode',
      for (final id in stamps)
        if (introduced.contains(id) && !errors.contains('$id:$findCountryMode'))
          '$id:$findCountryMode',
    ],
    marks,
    const [],
    stamps,
    previous,
    history,
  );

  MailPracticeSelection _practice(
    String kind,
    int seed,
    int serial,
    Set<String> introduced,
    List<String> pairs,
    Map<String, int> marks,
    List<String> errors,
    Set<String> stamps,
    List<String> previous,
    List<MailAnsweredQuestion> history,
  ) {
    var prefix = <String>{};
    var accepted = false;
    for (final stage in catalogue.stages) {
      prefix = {...prefix, ...stage.countryIds};
      if (prefix.length == introduced.length &&
          prefix.containsAll(introduced)) {
        accepted = true;
      }
    }
    if (!accepted) {
      throw const InsufficientMailBank('Недопустимый этап каталога');
    }
    final random = Random(seed);
    final remaining = _orderedPairs(
      pairs.where((key) {
        final parts = key.split(':');
        return parts.length == 2 &&
            introduced.contains(parts[0]) &&
            {...basicDirections, findCountryMode}.contains(parts[1]);
      }).toList(),
      random,
      marks,
      errors,
      stamps,
      history,
    );
    final tasks = <MailTask>[];
    while (tasks.length < mailPracticeLimit) {
      final at = remaining.indexWhere(
        (key) => ![
          ...previous,
          ...tasks.map((t) => t.target),
        ].reversed.take(2).contains(key.split(':').first),
      );
      if (at < 0) break;
      final task = _pairTask(
        remaining.removeAt(at),
        introduced,
        random,
        retry: kind == 'errorsReview',
      );
      if (task != null) tasks.add(task);
    }
    if (tasks.isEmpty) {
      return MailPracticeSelection(
        null,
        pairs.isEmpty
            ? (kind == 'errorsReview' ? 'noErrors' : 'noMasteredQuestions')
            : 'unavailableOrSpacing',
      );
    }
    final route = MailRoute(
      kind: kind,
      seed: seed,
      serial: serial,
      contentVersion: catalogue.contentVersion,
      tasks: tasks,
      admitted: introduced,
      known: {},
      previous: previous,
      rewardEligible: false,
    );
    route.validate(catalogue: catalogue, geo: geo, starting: true);
    return MailPracticeSelection(route, null);
  }

  MailRoute review(
    int seed,
    int serial,
    Set<String> introduced,
    Map<String, int> marks,
    List<String> errors, {
    Set<String> stamps = const {},
    String? wish,
    bool knownWish = false,
    List<String> previous = const [],
  }) {
    final random = Random(seed);
    final admitted = _eligible(introduced).map((e) => e.id).toSet();
    final allowed = {...introduced, if (wish != null && knownWish) wish};
    final pairs = <String>[
      ...errors,
      ...[
        for (final id in <String>[
          if (admitted.contains('bgd')) 'bgd',
          ...admitted.where((countryId) => countryId != 'bgd'),
        ])
          if (!stamps.contains(id) && geo.canFind(id)) '$id:$findCountryMode',
      ].take(1),
      for (final id in admitted)
        for (final mode in basicDirections)
          if ((marks['$id:$mode'] ?? 0) == 0) '$id:$mode',
      for (final id in admitted)
        for (final mode in basicDirections) '$id:$mode',
    ];
    if (wish != null) {
      pairs.insert(errors.length, '$wish:countryToCapital');
    }
    final tasks = <MailTask>[];
    final seen = <String>{};
    for (final pair in pairs) {
      if (tasks.length == 6) break;
      final parts = pair.split(':');
      if (parts.length != 2 ||
          !allowed.contains(parts[0]) ||
          !{...basicDirections, findCountryMode}.contains(parts[1]) ||
          !seen.add(pair)) {
        continue;
      }
      final id = parts[0];
      if ([
        ...previous,
        ...tasks.map((t) => t.target),
      ].reversed.take(2).contains(id)) {
        continue;
      }
      final contextual = knownWish && id == wish;
      if (parts[1] == findCountryMode) {
        if (contextual || !geo.canFind(id)) continue;
        final geoTask = _geoTask(
          id,
          introduced,
          random,
          retry: errors.contains(pair),
        );
        if (geoTask != null) tasks.add(geoTask);
        continue;
      }
      if (contextual &&
          {'capitalToCountry', 'flagToCountry'}.contains(parts[1])) {
        continue;
      }
      final task = _basic(
        id,
        parts[1],
        id == wish ? allowed : introduced,
        random,
        contextual: contextual,
        retry: errors.contains(pair),
      );
      if (task != null) tasks.add(task);
    }
    // A missing stamp can be included without manufacturing a basic link.
    if (tasks.length < 6) {
      for (final id in admitted) {
        if (tasks.length == 6) break;
        if (stamps.contains(id) ||
            !geo.canFind(id) ||
            [
              ...previous,
              ...tasks.map((t) => t.target),
            ].reversed.take(2).contains(id)) {
          continue;
        }
        final geoTask = _geoTask(id, introduced, random);
        if (geoTask != null) tasks.add(geoTask);
      }
    }
    if (tasks.length != 6 ||
        wish != null && !tasks.any((t) => t.target == wish)) {
      throw const InsufficientMailBank(
        'Недостаточно независимых заданий для повтора',
      );
    }
    final route = MailRoute(
      kind: 'review',
      seed: seed,
      serial: serial,
      contentVersion: catalogue.contentVersion,
      rewardEligible: false,
      wish: wish,
      tasks: tasks,
      admitted: introduced,
      known: {if (knownWish && wish != null) wish},
      previous: previous,
    );
    route.validate(catalogue: catalogue, geo: geo, starting: true);
    return route;
  }
}
