import 'dart:convert';

import '../../traveler_mail/mail_catalogue.dart';
import '../../traveler_mail/mail_rounds.dart';

/// Structural v1 reader; it never opens preferences or serializes to v1.
class LegacySessionV2 {
  LegacySessionV2(
    this.seed,
    this.contentVersion,
    List<MailRound> rounds,
    this.position,
    this.answer,
    this.correct,
    this.opaque,
  ) : rounds = List.unmodifiable(rounds);
  final int seed, position;
  final String contentVersion;
  final List<MailRound> rounds;
  final String? answer;
  final bool? correct;
  final Map<String, dynamic> opaque;
  MailRound? get current => position < rounds.length ? rounds[position] : null;
}

class LegacyViewV2 {
  LegacyViewV2(
    this.raw,
    this.learned,
    this.errors,
    this.session,
    this.requiresTransition,
    this.opaque,
  );
  final String raw;
  final Map<String, int> learned;
  final List<String> errors;
  final LegacySessionV2? session;
  final bool requiresTransition;
  final Map<String, dynamic> opaque;

  static LegacyViewV2 parse(String raw, MailCatalogue catalogue) {
    final root = jsonDecode(raw);
    if (root is! Map<String, dynamic> ||
        root['schema'] != 1 ||
        root['learned'] is! Map ||
        root['errors'] is! List ||
        !root.containsKey('session')) {
      throw const FormatException('Неизвестный v1');
    }
    final learned = <String, int>{};
    for (final entry in (root['learned'] as Map).entries) {
      if (entry.key is! String || entry.value is! int || entry.value < 0) {
        throw const FormatException('Повреждён v1 learned');
      }
      learned[entry.key as String] = entry.value as int;
    }
    final errors = root['errors'] as List;
    if (errors.any((e) => e is! String) ||
        errors.toSet().length != errors.length) {
      throw const FormatException('Повреждён v1 errors');
    }
    LegacySessionV2? session;
    var incompatible = false;
    if (root['session'] != null) {
      final saved = root['session'];
      if (saved is! Map ||
          saved['rounds'] is! List ||
          saved['seed'] is! int ||
          saved['position'] is! int ||
          saved['contentVersion'] is! String) {
        throw const FormatException('Повреждён v1 session');
      }
      final rounds = (saved['rounds'] as List)
          .map((e) => MailRound.parse(e, catalogue, requireUsable: false))
          .toList();
      final position = saved['position'] as int;
      final answer = saved['answer'];
      final correct = saved['correct'];
      if (rounds.isEmpty ||
          rounds.length > 10 ||
          position < 0 ||
          position > rounds.length ||
          (saved['contentVersion'] as String).isEmpty ||
          (answer != null && answer is! String) ||
          (correct != null && correct is! bool) ||
          ((answer == null) != (correct == null)) ||
          (position == rounds.length && answer != null) ||
          (answer != null &&
              (!rounds[position].options.contains(answer) ||
                  correct != (answer == rounds[position].target)))) {
        throw const FormatException('Повреждён v1 шаг');
      }
      for (var i = 0; i < rounds.length; i++) {
        if (rounds.skip(i + 1).take(2).any((r) => r.key == rounds[i].key)) {
          throw const FormatException('Повреждён v1 порядок');
        }
      }
      incompatible =
          position < rounds.length &&
          rounds.any((round) => !MailRound.isUsable(round, catalogue));
      session = LegacySessionV2(
        saved['seed'] as int,
        saved['contentVersion'] as String,
        rounds,
        position,
        answer as String?,
        correct as bool?,
        Map<String, dynamic>.of(saved.cast<String, dynamic>()),
      );
    }
    return LegacyViewV2(
      raw,
      Map.unmodifiable(learned),
      List.unmodifiable(errors.cast<String>()),
      session,
      incompatible,
      Map.unmodifiable(root),
    );
  }
}
