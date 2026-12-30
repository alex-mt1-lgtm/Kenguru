import '../browser.dart';
import 'dart:async';
import 'dart:math';



import '../catalog.dart';
import '../game.dart';
import '../traveler_mail/mail_catalogue.dart';
import '../traveler_mail/mail_rounds.dart';
import '../traveler_mail_packs/country_pack.dart';
import '../traveler_mail_v2/generator/mail_routes.dart';
import '../progress_reset/progress_reset.dart';
import 'challenge_bank.dart';
import 'mix_task.dart';

const unifiedMixBankVersion = 'unified-mix-1/complete-v2/packs-1';

/// Ocean identity from a described position is the same fact as the legacy
/// name/map lookup of that basin, not a new fact for each described shore.
const mixFactAliases = <String, String>{
  'ocean_between_americas_europe': 'worldPlace:atlantic:position',
  'africa_south_ocean': 'worldPlace:indian:position',
  'ocean_australia_south': 'worldPlace:indian:position',
};

class MixBank {
  MixBank(this.trials, this.mail, Map<String, PackSelection> materials)
    : materials = Map.unmodifiable(materials),
      _selection = _MixCatalogueView(mail) {
    if (mail.contentVersion != 'complete-v2' ||
        mail.ready.length != 195 ||
        trials.packs.length != 10 ||
        trials.packs.expand((p) => p.questionIds).toSet().length != 100 ||
        !this.materials.keys.toSet().containsAll(reviewedCountryPackIds)) {
      throw const FormatException('Полный банк Микса недоступен');
    }
    for (final entry in this.materials.entries) {
      if (entry.value.packId != entry.key) {
        throw const FormatException('Материалы не соответствуют каталогу');
      }
    }
    for (final c in mail.ready) {
      if (profilesFor(c.id).isEmpty) throw FormatException('Нет карты ${c.id}');
      for (final relation in ['capital', 'flag', 'position']) {
        inventory.add(countryFact(c.id, relation));
      }
    }
    inventory.addAll(places.map((p) => legacyFact(p.id)));
    inventory.addAll(
      trials.packs
          .expand((p) => p.questionIds)
          .map((id) => trialFact(trials.questions[id]!.dedupeKey)),
    );
  }
  final ChallengeBank trials;
  final MailCatalogue mail;
  final MailCatalogue _selection;
  final Map<String, PackSelection> materials;
  final Set<String> inventory = {};
  late final Set<String> admitted = Set.unmodifiable(
    mail.stages.expand((s) => s.countryIds).toSet(),
  );
  final Map<String, List<String>> _profiles = {};
  String trialFact(String key) => mixFactAliases[key] ?? 'trial:$key';
  static Future<MixBank> load(
    ChallengeBank trials,
    AssetBundle bundle, {
    void Function(String)? onStage,
    bool Function()? isCurrent,
  }) async {
    void stage(String value) {
      if (isCurrent?.call() == false) {
        throw StateError('Владелец загрузки Микса изменился');
      }
      onStage?.call(value);
    }

    stage('catalogue:read');
    final mail = MailCatalogue.parse(
      await bundle.loadString('assets/traveler_mail/catalogue.json'),
    );
    stage('catalogue:validated');
    final admitted = mail.stages.expand((stage) => stage.countryIds).toSet();
    if (admitted.length != reviewedCountryPackForId.length ||
        !admitted.containsAll(reviewedCountryPackForId.keys)) {
      throw const FormatException('Неполный каталог Микса');
    }
    // Only the complete catalogue is eligible in Mix. Mail still validates
    // each player's actual stage prefix separately.
    final materials = {
      for (final id in reviewedCountryPackIds) id: PackSelection(id, [admitted]),
    };
    stage('bank:validate');
    final bank = MixBank(trials, mail, materials);
    stage('bank:validated');
    return bank;
  }

  List<String> profilesFor(String id) {
    if (_profiles[id] case final cached?) return [...cached];
    final pack = materials[reviewedCountryPackForId[id]];
    if (pack == null) return const [];
    final profiles = [
      for (final p in PackMapProfile.values)
        if (pack.supports(p) &&
            pack.canFindFor(id, admitted, profile: p))
          '${pack.packId}/${p.name}',
    ];
    _profiles[id] = profiles;
    return [...profiles];
  }

  (PackSelection, PackMapProfile) material(String profile) {
    final pieces = profile.split('/');
    final pack = pieces.length == 2 ? materials[pieces[0]] : null;
    final p = PackMapProfile.values
        .where((p) => p.name == pieces.last)
        .firstOrNull;
    if (pack == null || p == null || !pack.supports(p)) {
      throw const FormatException('Недопустимый профиль Микса');
    }
    return (pack, p);
  }

  /// The first visit introduces each type of question through the reviewed
  /// editorial examples. Every example reserves its real fact in the bank.
  List<MaterializedMixTask> _introduction(Random random) {
    MaterializedMixTask choice(String mode, String target, List<String> options) =>
        MaterializedMixTask(
          source: MixSource.mail,
          sourceId: 'mail:$mode:${options.join('_')}:$target',
          mode: mode,
          target: target,
          options: options,
          facts: mailTaskFacts(mode, target, options),
          seed: random.nextInt(0x7fffffff),
        );
    MaterializedMixTask? map(String target, List<String> desired) {
      final profiles = profilesFor(target);
      if (profiles.isEmpty) return null;
      final preferred = profiles.where((p) {
        final (packet, layout) = material(p);
        return packet.candidates(admitted, profile: layout).toSet().containsAll(desired);
      }).firstOrNull;
      final profile = preferred ?? profiles.first;
      final (packet, layout) = material(profile);
      final options = preferred != null ? desired : [
        target,
        ...packet.candidates(admitted, profile: layout)
            .where((id) => id != target).take(3),
      ];
      return MaterializedMixTask(
        source: MixSource.mail,
        sourceId: 'mail:position:$target',
        mode: findCountryMode,
        target: target,
        options: options,
        facts: {countryFact(target, 'position')},
        seed: random.nextInt(0x7fffffff),
        profile: profile,
      );
    }
    return [
      choice('flagToCountry', 'ury', ['ury', 'vct', 'cri', 'zmb']),
      choice('countryToFlag', 'alb', ['cod', 'vct', 'blz', 'alb']),
      choice('capitalToCountry', 'mne', ['gha', 'arm', 'smr', 'mne']),
      ?map('irl', ['fin', 'irl', 'svn', 'mda']),
      ?map('lca', ['dma', 'lca', 'grd', 'brb']),
      MaterializedMixTask(
        source: MixSource.legacy,
        sourceId: 'legacy:atlantic:map',
        mode: 'map',
        target: 'atlantic',
        options: ofKind(place('atlantic').kind).map((p) => p.id).toList(),
        facts: {legacyFact('atlantic')},
        seed: random.nextInt(0x7fffffff),
      ),
    ];
  }

  List<MaterializedMixTask> create(int seed, {bool intro = false}) {
    final random = Random(seed), result = <MaterializedMixTask>[];
    MaterializedMixTask mailTask(MailRound r) => MaterializedMixTask(
      source: MixSource.mail,
      sourceId: 'mail:${r.mode}:${r.options.join('_')}:${r.target}',
      mode: r.mode,
      target: r.target,
      options: r.options,
      facts: mailTaskFacts(r.mode, r.target, r.options),
      seed: random.nextInt(0x7fffffff),
      flagOrder: r.mode == 'triplet'
          ? ([...r.options]..shuffle(random))
          : const [],
      capitalOrder: r.isGroup ? ([...r.options]..shuffle(random)) : const [],
    );
    final opening = intro ? _introduction(random) : <MaterializedMixTask>[];
    final reserved = opening.expand((task) => task.facts).toSet();
    final ids = trials.packs.expand((p) => p.questionIds).toSet().toList()
      ..shuffle(random);
    for (final id in ids) {
      final q = trials.questions[id]!;
      result.add(
        MaterializedMixTask(
          source: MixSource.trial,
          sourceId: id,
          mode: 'trial',
          target: q.answerId,
          options: q.options.map((o) => o.id).toList()..shuffle(random),
          facts: {trialFact(q.dedupeKey)},
          seed: random.nextInt(0x7fffffff),
        ),
      );
    }
    for (final p in places) {
      final mode = random.nextBool()
          ? ChallengeMode.map
          : ChallengeMode.choices;
      result.add(
        MaterializedMixTask(
          source: MixSource.legacy,
          sourceId: 'legacy:${p.id}:${mode.name}',
          mode: mode.name,
          target: p.id,
          options: mode == ChallengeMode.map
              ? ofKind(p.kind).map((p) => p.id).toList()
              : (Question(p, mode).options.map((p) => p.id).toList()
                  ..shuffle(random)),
          facts: {legacyFact(p.id)},
          seed: random.nextInt(0x7fffffff),
        ),
      );
    }
    result.shuffle(random);
    result.removeWhere((task) => !reserved.addAllUnique(task.facts));
    // Groups reserve ALL their participants. They replace singleton facts;
    // the randomized representation never repeats a reverse formulation.
    final factory = MailRoundFactory(_selection);
    for (var n = 0; n < 16; n++) {
      final mode = n.isEven ? 'match' : 'triplet';
      final allowed = mail.ready
          .map((c) => c.id)
          .where(
            (id) =>
                !reserved.contains(countryFact(id, 'capital')) &&
                (mode != 'triplet' ||
                    !reserved.contains(countryFact(id, 'flag'))),
          )
          .toSet();
      final targets = allowed.toList()..shuffle(random);
      for (final target in targets) {
        final round = factory.make(
          mode,
          target,
          random,
          introducedIds: allowed,
        );
        if (round == null) continue;
        final task = mailTask(round);
        result.add(task);
        reserved.addAll(task.facts);
        break;
      }
    }
    final countries = mail.ready.toList()..shuffle(random);
    var capitals = random.nextInt(2), flags = random.nextInt(2);
    for (final c in countries) {
      for (final relation in ['capital', 'flag']) {
        final fact = countryFact(c.id, relation);
        if (reserved.contains(fact)) continue;
        final modes = relation == 'capital'
            ? ['countryToCapital', 'capitalToCountry']
            : ['countryToFlag', 'flagToCountry'];
        final preferred = relation == 'capital' ? capitals++ % 2 : flags++ % 2;
        MailRound? round;
        for (final mode in [modes[preferred], modes[1 - preferred]]) {
          round = factory.make(mode, c.id, random, introducedIds: admitted);
          if (round != null) break;
        }
        if (round == null) {
          throw FormatException('Нет вариантов ${c.id}:$relation');
        }
        result.add(mailTask(round));
        reserved.add(fact);
      }
      final position = countryFact(c.id, 'position');
      if (reserved.contains(position)) continue;
      final profiles = profilesFor(c.id)..shuffle(random);
      final profile = profiles.first, geo = material(profiles.first);
      final peers =
          geo.$1
              .candidates(admitted, profile: geo.$2)
              .where((id) => id != c.id)
              .toList()
            ..shuffle(random);
      result.add(
        MaterializedMixTask(
          source: MixSource.mail,
          sourceId: 'mail:position:${c.id}',
          mode: findCountryMode,
          target: c.id,
          options: [c.id, ...peers.take(3)]..shuffle(random),
          facts: {countryFact(c.id, 'position')},
          seed: random.nextInt(0x7fffffff),
          profile: profile,
        ),
      );
      reserved.add(position);
    }
    result.shuffle(random);
    final series = [...opening, ...result];
    validateSeries(series);
    return List.unmodifiable(series);
  }

  void validateSeries(List<MaterializedMixTask> tasks) {
    final union = <String>{};
    for (final task in tasks) {
      validate(task);
      if (task.facts.any(union.contains)) {
        throw const FormatException('Повтор факта');
      }
      union.addAll(task.facts);
    }
    if (union.length != inventory.length || !union.containsAll(inventory)) {
      throw const FormatException('Неполный банк серии');
    }
  }

  void validate(MaterializedMixTask task) {
    if (!task.geo && task.profile != null ||
        !task.group &&
            (task.flagOrder.isNotEmpty || task.capitalOrder.isNotEmpty)) {
      throw const FormatException('Лишние поля задания');
    }
    Set<String> expected;
    switch (task.source) {
      case MixSource.trial:
        final q = trials.questions[task.sourceId];
        if (q == null ||
            task.mode != 'trial' ||
            task.target != q.answerId ||
            task.options.length != 4 ||
            !task.options.toSet().containsAll(q.options.map((o) => o.id))) {
          throw const FormatException('Неизвестный вопрос испытаний');
        }
        expected = {trialFact(q.dedupeKey)};
      case MixSource.legacy:
        if (!validLegacyTarget(task.target) ||
            !{'map', 'choices'}.contains(task.mode)) {
          throw const FormatException('Неизвестное legacy задание');
        }
        final target = place(task.target);
        final expectedOptions = task.mode == 'map'
            ? ofKind(target.kind)
            : Question(target, ChallengeMode.choices).options;
        if (task.sourceId != 'legacy:${task.target}:${task.mode}' ||
            task.options.length != expectedOptions.length ||
            !task.options.toSet().containsAll(
              expectedOptions.map((p) => p.id),
            )) {
          throw const FormatException('Неверные legacy варианты');
        }
        expected = {legacyFact(task.target)};
      case MixSource.mail:
        if (task.options.length < 3 ||
            task.options.length > 4 ||
            !task.options.contains(task.target) ||
            task.sourceId !=
                (task.geo
                    ? 'mail:position:${task.target}'
                    : 'mail:${task.mode}:${task.options.join('_')}:${task.target}')) {
          throw const FormatException('Повреждены варианты или источник Почты');
        }
        if (task.geo) {
          if (task.profile == null ||
              !profilesFor(task.target).contains(task.profile)) {
            throw const FormatException('Недопустимая карта');
          }
          final geo = material(task.profile!);
          if (task.options.length != 4 ||
              !task.options.contains(task.target) ||
              !geo.$1
                  .candidates(admitted, profile: geo.$2)
                  .toSet()
                  .containsAll(task.options)) {
            throw const FormatException('Недопустимые геоварианты');
          }
        } else {
          final round = MailRound(task.mode, task.target, task.options);
          if (!{...basicDirections, 'match', 'triplet'}.contains(task.mode) ||
              !MailRound.isUsable(round, _selection)) {
            throw const FormatException('Недопустимый формат Почты');
          }
          if (task.group &&
              (task.capitalOrder.length != 3 ||
                  !task.capitalOrder.toSet().containsAll(task.options) ||
                  task.mode == 'triplet' &&
                      (task.flagOrder.length != 3 ||
                          !task.flagOrder.toSet().containsAll(task.options)))) {
            throw const FormatException('Повреждены колонки');
          }
        }
        expected = mailTaskFacts(task.mode, task.target, task.options);
    }
    if (expected.length != task.facts.length ||
        !expected.containsAll(task.facts)) {
      throw const FormatException('Подмена факта');
    }
  }

  bool admitsAttempt(
    MaterializedMixTask task,
    MixAttempt attempt,
    Set<String> matched,
  ) => admitsMixAttempt(task, attempt, matched);
  bool correct(MaterializedMixTask task, MixAttempt attempt) =>
      correctMixAttempt(task, attempt);
}

typedef MixBankLoader = Future<MixBank> Function(
  ChallengeBank catalogue,
  AssetBundle bundle,
);

/// One Home-owned material provider, independent of Mail/persistence. A bundle
/// identity belongs to this owner; catalogue identities have separate flights.
/// No static cache, automatic start, failed-future poison or partial fallback.
class MixBankProvider {
  MixBankProvider({
    required this.bundle,
    this.loader,
    this.bank,
    this.onStage,
  });
  final AssetBundle bundle;
  final MixBank? bank;
  final MixBankLoader? loader;
  final void Function(String)? onStage;
  final int _epoch = ProgressResetBarrier.instance.epoch;

  /// Material reads keep the owner's execution context across route detours.
  final Zone _zone = Zone.current;
  final Map<ChallengeBank, Future<MixBank>> _flights = Map.identity();
  final Map<ChallengeBank, MixBank> _ready = Map.identity();
  bool _disposed = false;
  Future<MixBank>? _current;
  String? lastStage;
  Future<MixBank>? get current => _current;
  MixBank? readyFor(ChallengeBank? catalogue) =>
      _active ? _ready[catalogue] : null;
  bool get _active =>
      !_disposed &&
      !ProgressResetBarrier.instance.paused &&
      _epoch == ProgressResetBarrier.instance.epoch;
  void _stage(String value) {
    if (!_active) return;
    lastStage = value;
    onStage?.call(value);
  }

  Future<MixBank> load(ChallengeBank catalogue) {
    if (!_active) {
      return Future.error(StateError('Владелец Микса больше не активен'));
    }
    final existing = _flights[catalogue];
    if (existing != null) {
      _current = existing;
      return existing;
    }
    late final Future<MixBank> future;
    _stage('loader:start');
    future = _zone.run(
      () =>
          Future<MixBank>.sync(() {
                if (bank != null) {
                  return identical(bank!.trials, catalogue)
                      ? bank!
                      : MixBank(catalogue, bank!.mail, bank!.materials);
                }
                    return loader?.call(catalogue, bundle) ??
                    MixBank.load(
                      catalogue,
                      bundle,
                      onStage: _stage,
                      isCurrent: () => _active,
                    );
              })
              .then((loaded) {
                if (!_active) {
                  throw StateError(
                    'Владелец Микса изменился во время загрузки',
                  );
                }
                if (!identical(loaded.trials, catalogue)) {
                  throw StateError('Загрузчик вернул другой каталог');
                }
                _stage('loader:complete');
                _ready[catalogue] = loaded;
                return loaded;
              })
              .onError((Object error, StackTrace stack) {
                if (identical(_flights[catalogue], future)) {
                  _flights.remove(catalogue);
                }
                _stage('loader:failed');
                Error.throwWithStackTrace(error, stack);
              }),
    );
    _flights[catalogue] = future;
    _current = future;
    return future;
  }

  void dispose() {
    _disposed = true;
    _flights.clear();
    _ready.clear();
  }
}

/// Selection is immutable. Cache the ACTUAL catalogue validator results once;
/// do not reimplement uniqueness/editorial rules or expose additional rights.
class _MixCatalogueView implements MailCatalogue {
  _MixCatalogueView(this.source)
    : _candidates = {
        for (final mode in basicDirections)
          mode: List.unmodifiable(source.candidates(mode)),
      };
  final MailCatalogue source;
  final Map<String, List<MailCountry>> _candidates;
  @override
  String get contentVersion => source.contentVersion;
  @override
  Map<String, dynamic> get populationSnapshot => source.populationSnapshot;
  @override
  List<MailStage> get stages => source.stages;
  @override
  List<MailCountry> get countries => source.countries;
  @override
  Map<String, MailCountry> get byId => source.byId;
  @override
  Iterable<MailCountry> get ready => source.ready;
  @override
  List<MailCountry> candidates(String direction) =>
      _candidates[direction] ?? source.candidates(direction);
  @override
  List<MailCountry> search(String query) => source.search(query);
}

extension on Set<String> {
  bool addAllUnique(Set<String> values) {
    if (values.any(contains)) return false;
    addAll(values);
    return true;
  }
}
