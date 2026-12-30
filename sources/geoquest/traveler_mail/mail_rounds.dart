import 'dart:math';

import 'mail_catalogue.dart';

const _modes = [
  'countryToCapital', 'flagToCountry', 'capitalToCountry', 'countryToFlag',
  'match', 'triplet',
];

/// Structurally valid saved round whose reviewed options changed with content.
class MailRoundUnavailable implements Exception {}

class MailRound {
  MailRound(this.mode, this.target, List<String> options,
      {this.fromError = false}) : options = List.unmodifiable(options);
  final String mode, target;
  final List<String> options;
  final bool fromError;
  String get key => '$target:$mode';
  bool get isGroup => mode == 'match' || mode == 'triplet';
  Map<String, Object> toJson() => {
    'mode': mode, 'target': target, 'options': options, 'fromError': fromError,
  };

  static MailRound parse(Object? input, MailCatalogue catalogue,
      {bool requireUsable = true}) {
    if (input is! Map || input['mode'] is! String || input['target'] is! String ||
        input['options'] is! List || input['fromError'] is! bool) {
      throw const FormatException('Повреждён раунд');
    }
    final mode = input['mode'] as String;
    final target = input['target'] as String;
    final options = input['options'] as List;
    if (!_modes.contains(mode) || target.isEmpty || options.length < 3 || options.length > 4 ||
        options.any((o) => o is! String || o.isEmpty) ||
        options.toSet().length != options.length || !options.contains(target)) {
      throw const FormatException('Повреждены варианты');
    }
    final round = MailRound(mode, target, options.cast<String>(),
        fromError: input['fromError'] as bool);
    if (requireUsable && !isUsable(round, catalogue)) throw MailRoundUnavailable();
    return round;
  }

  static bool isUsable(MailRound round, MailCatalogue catalogue) {
    final direction = round.mode == 'triplet' || round.mode == 'match'
        ? 'flagToCountry' : round.mode;
    final valid = catalogue.candidateIds(direction);
    if (!valid.containsAll(round.options) || !valid.contains(round.target)) return false;
    if (round.isGroup && round.options.length != 3) return false;
    final countries = round.options.map((id) => catalogue.byId[id]!).toList();
    // The text presented as an option must be unique; all group columns also
    // need distinct names, including capitals.
    if (countries.map((c) => c.nameRu.toLowerCase()).toSet().length != countries.length ||
        (round.mode == 'countryToCapital' || round.isGroup) &&
        countries.map((c) => c.primaryCapital.nameRu.toLowerCase()).toSet().length != countries.length) {
      return false;
    }
    if (round.mode == 'countryToFlag' || round.mode == 'flagToCountry' || round.isGroup) {
      final groups = countries.map((c) => c.flagSimilarityGroup).whereType<String>().toList();
      if (groups.toSet().length != groups.length) return false;
    }
    return round.mode != 'triplet' || countries.every((c) => c.capitals.isNotEmpty);
  }
}

class MailRoundFactory {
  const MailRoundFactory(this.catalogue);
  final MailCatalogue catalogue;

  /// Deterministic from seed + confirmed mastery/errors; full round and option
  /// order are persisted, never regenerated on resume.
  /// Only the selected stage and earlier stages have been introduced. If they
  /// do not supply three valid choices, no later stage is opened as a shortcut.
  Set<String> _introducedThrough(int stageIndex) => {
    for (final stage in catalogue.stages.take(stageIndex + 1))
      ...stage.countryIds.where((id) => catalogue.byId[id]?.readyToShip == true),
  };

  int? retryIndex(List<MailRound> rounds, String key, {required int start}) {
    // At capacity, an inserted retry displaces only the final unissued round.
    final lastIndex = rounds.length == 10 ? rounds.length - 1 : rounds.length;
    for (var at = max(2, start); at <= lastIndex; at++) {
      if (!rounds.skip(at - 2).take(2).any((r) => r.key == key) &&
          !rounds.skip(at).take(2).any((r) => r.key == key)) {
        return at;
      }
    }
    return null; // Error stays queued for a later short session.
  }

  List<MailRound> create(int seed, Map<String, int> learned,
      List<String> errors, {int count = 10}) {
    final random = Random(seed);
    final stage = catalogue.stages.firstWhere(
      (s) => s.countryIds.any((id) => catalogue.byId[id]?.readyToShip == true &&
          !mailDirections.every((d) => learned.containsKey('$id:$d'))),
      orElse: () => catalogue.stages.lastWhere(
          (s) => s.countryIds.any((id) => catalogue.byId[id]?.readyToShip == true),
          orElse: () => catalogue.stages.first),
    );
    final introduced = _introducedThrough(catalogue.stages.indexOf(stage));
    final stageCountries = stage.countryIds.where((id) => catalogue.byId[id]?.readyToShip == true).toList();
    final pool = stageCountries;
    final output = <MailRound>[];
    final shuffled = [...pool]..shuffle(random);
    final order = [...shuffled.where((id) => !mailDirections.every((d) => learned.containsKey('$id:$d'))),
      ...shuffled.where((id) => mailDirections.every((d) => learned.containsKey('$id:$d')))];
    for (var i = 0; i < count && order.isNotEmpty; i++) {
      final id = order[i % order.length];
      final preferred = _modes[(i + seed.abs() % _modes.length) % _modes.length];
      final learnedReady = learned.keys.where((key) =>
          catalogue.byId[key.split(':').first]?.readyToShip == true).length;
      final modes = [preferred, ..._modes.where((m) => m != preferred)]
          .where((m) => m != 'triplet' || learnedReady >= 3);
      for (final mode in modes) {
        final candidate = make(mode, id, random, introducedIds: introduced);
        if (candidate != null && (!output.any((r) => r.key == candidate.key) ||
            output.length >= 2 && !output.reversed.take(2).any((r) => r.key == candidate.key))) {
          output.add(candidate);
          break;
        }
      }
    }
    // Previously missed questions return only after two other tasks.
    for (final error in errors) {
      if (output.length < 2) break;
      final bits = error.split(':');
      if (bits.length != 2) continue;
      final retry = make(bits[1], bits[0], random,
          fromError: true, introducedIds: introduced);
      if (retry == null) continue;
      final index = retryIndex(output, error, start: 2);
      if (index != null) {
        output.insert(index, retry);
        if (output.length > 10) output.removeLast();
      }
    }
    return List.unmodifiable(output);
  }

  MailRound? make(String mode, String target, Random random,
      {bool fromError = false, Set<String>? introducedIds, bool sample = false}) {
    if (!_modes.contains(mode)) return null;
    final direction = mode == 'match' || mode == 'triplet' ? 'flagToCountry' : mode;
    final targetStage = catalogue.stages.indexWhere((s) => s.countryIds.contains(target));
    final allowed = introducedIds ?? (targetStage < 0
        ? <String>{} : _introducedThrough(targetStage));
    if (!allowed.contains(target) ||
        !catalogue.candidateIds(direction).contains(target)) return null;
    final candidates = catalogue.candidates(direction);
    // Keep the exact shuffle (including its seed consumption) in saved mail
    // routes. New Mix tasks are persisted in full, and only need 3-4 draws.
    Iterable<MailCountry> draw() sync* {
      if (!sample) {
        yield* (candidates.where((c) => c.id != target && allowed.contains(c.id)).toList()
            ..shuffle(random));
        return;
      }
      final pool = [...candidates];
      while (pool.isNotEmpty) {
        final index = random.nextInt(pool.length);
        final other = pool[index];
        pool[index] = pool.last;
        pool.removeLast();
        if (other.id != target && allowed.contains(other.id)) yield other;
      }
    }
    final chosen = <String>[target];
    final length = mode == 'match' || mode == 'triplet' ? 3 : 4;
    for (final other in draw()) {
      if (chosen.length == length) break;
      final proposed = MailRound(mode, target, [...chosen, other.id], fromError: fromError);
      // Check unique labels and similar flags while collecting (>=3 for final).
      final cs = proposed.options.map((id) => catalogue.byId[id]!).toList();
      if (cs.map((c) => c.nameRu.toLowerCase()).toSet().length != cs.length) continue;
      if ((mode == 'countryToCapital' || mode == 'match' || mode == 'triplet') &&
          cs.map((c) => c.primaryCapital.nameRu.toLowerCase()).toSet().length != cs.length) {
        continue;
      }
      if (mode != 'countryToCapital' && mode != 'capitalToCountry') {
        final groups = cs.map((c) => c.flagSimilarityGroup).whereType<String>().toList();
        if (groups.toSet().length != groups.length) continue;
      }
      chosen.add(other.id);
    }
    if (chosen.length < 3) return null;
    chosen.shuffle(random);
    final result = MailRound(mode, target, chosen, fromError: fromError);
    return MailRound.isUsable(result, catalogue) ? result : null;
  }
}
