import '../browser.dart';
import 'dart:convert';



import '../map_hint.dart';

const challengeAsset = 'assets/challenges/catalog.json';

class ChallengePack {
  const ChallengePack(this.id, this.title, this.description, this.questionIds);
  final String id, title, description;
  final List<String> questionIds;
}

class ChallengeQuestion {
  const ChallengeQuestion(
    this.id,
    this.dedupeKey,
    this.prompt,
    this.options,
    this.answerId,
    this.hint,
    this.explanation,
    this.evidence,
    this.material,
    this.sourceUrls,
    this.difficulty, [
    this.mapHint,
    this.textEmphasis,
  ]);
  final String id,
      dedupeKey,
      prompt,
      answerId,
      hint,
      explanation,
      evidence,
      difficulty;
  final List<ChallengeOption> options;
  final ChallengeMaterial? material;
  final MapHint? mapHint;
  final String? textEmphasis;
  final List<String> sourceUrls;
}

class ChallengeOption {
  const ChallengeOption(this.id, this.text);
  final String id, text;
}

class ChallengeMaterial {
  const ChallengeMaterial(this.mapId, this.viewport);
  final String mapId;
  final List<double>? viewport;
}

/// Invalid entries are isolated; a broken root or unsupported schema is fatal.
/// Maps are checked against the approved MapBank at rendering time, not guessed.
class ChallengeBank {
  ChallengeBank._(
    this.contentVersion,
    this.packs,
    this.questions,
    this.warnings,
  );
  final int contentVersion;
  final List<ChallengePack> packs;
  final Map<String, ChallengeQuestion> questions;
  final List<String> warnings;

  static Future<ChallengeBank> load(AssetBundle bundle) async =>
      ChallengeBank.parse(await bundle.loadString(challengeAsset));

  static ChallengeBank parse(String source, {int? expectedPackSize = 10}) {
    final data = jsonDecode(source);
    if (data is! Map<String, dynamic> ||
        data['schemaVersion'] != 1 ||
        data['contentVersion'] is! int ||
        data['contentVersion'] < 1 ||
        data['packs'] is! List ||
        data['questions'] is! List) {
      throw const FormatException('Неподдерживаемый каталог испытаний');
    }
    final warnings = <String>[];
    final questions = <String, ChallengeQuestion>{};
    final seenIds = <String>{};
    for (final raw in data['questions'] as List) {
      final id = raw is Map ? raw['id'] : null;
      try {
        final q = _question(raw);
        if (!seenIds.add(q.id)) throw const FormatException('Повтор ID');
        questions[q.id] = q;
      } catch (_) {
        if (id is String) {
          // A duplicate poisons both entries rather than silently changing an answer.
          if (!seenIds.add(id)) questions.remove(id);
        }
        warnings.add(
          'Вопрос ${id is String ? id : "без ID"} недоступен: ошибка данных.',
        );
      }
    }
    final packs = <ChallengePack>[];
    final packIds = <String>{};
    for (final raw in data['packs'] as List) {
      final id = raw is Map ? raw['id'] : null;
      try {
        final map = _map(raw);
        final packId = _id(map, 'id');
        if (!packIds.add(packId)) throw const FormatException('Повтор ID');
        final ids = map['questionIds'];
        if (ids is! List ||
            ids.isEmpty ||
            (expectedPackSize != null && ids.length != expectedPackSize) ||
            ids.any((i) => i is! String || !questions.containsKey(i)) ||
            ids.toSet().length != ids.length) {
          throw const FormatException('Неверные ссылки на вопросы');
        }
        packs.add(
          ChallengePack(
            packId,
            _text(map, 'title'),
            _text(map, 'description'),
            List.unmodifiable(ids.cast<String>()),
          ),
        );
      } catch (_) {
        packs.removeWhere((p) => p.id == id);
        warnings.add(
          'Набор ${id is String ? id : "без ID"} недоступен: ошибка данных.',
        );
      }
    }
    if (expectedPackSize != null) {
      const expectedIds = {
        'continents_oceans',
        'eurasia',
        'africa',
        'north_america',
        'south_america',
        'australia_oceania',
        'russia_overview',
        'russia_regions',
        'rivers_lakes',
        'mountains_islands',
      };
      final actual = packs.map((p) => p.id).toSet();
      if (actual.length != expectedIds.length ||
          !actual.containsAll(expectedIds)) {
        warnings.add('Часть из десяти наборов отсутствует или недоступна.');
      }
    }
    return ChallengeBank._(
      data['contentVersion'] as int,
      List.unmodifiable(packs),
      Map.unmodifiable(questions),
      List.unmodifiable(warnings),
    );
  }
}

Map<String, dynamic> _map(Object? raw) {
  if (raw is! Map<String, dynamic>) {
    throw const FormatException('Не объект');
  }
  return raw;
}

String _text(Map<String, dynamic> map, String field) {
  final value = map[field];
  if (value is! String || value.trim().isEmpty) {
    throw FormatException('Нет $field');
  }
  return value;
}

String _string(Map<String, dynamic> map, String field) {
  final value = map[field];
  if (value is! String) throw FormatException('Нет $field');
  return value;
}

String _id(Map<String, dynamic> map, String field) {
  final value = _text(map, field);
  if (!RegExp(r'^[a-z0-9_]+$').hasMatch(value)) {
    throw FormatException('Неверный $field');
  }
  return value;
}

ChallengeQuestion _question(Object? raw) {
  final map = _map(raw);
  final options = map['options'];
  if (options is! List || options.length != 4) {
    throw const FormatException('Нужно четыре ответа');
  }
  final choices = options.map((o) {
    final option = _map(o);
    return ChallengeOption(_id(option, 'id'), _text(option, 'text'));
  }).toList();
  if (choices.map((o) => o.id).toSet().length != 4) {
    throw const FormatException('Повтор ответа');
  }
  final answer = _id(map, 'answerId');
  if (!choices.any((o) => o.id == answer)) {
    throw const FormatException('Нет правильного ответа');
  }
  final difficulty = _text(map, 'difficulty');
  if (!const {'intro', 'core', 'star'}.contains(difficulty)) {
    throw const FormatException('Уровень');
  }
  final urls = map['sourceUrls'];
  if (urls is! List ||
      urls.isEmpty ||
      urls.any(
        (u) =>
            u is! String ||
            (Uri.tryParse(u)?.hasScheme != true ||
                Uri.tryParse(u)?.host.isEmpty != false),
      )) {
    throw const FormatException('Источники');
  }
  ChallengeMaterial? material;
  if (map['material'] != null) {
    final m = _map(map['material']);
    final viewport = m['viewport'];
    if (viewport != null &&
        (viewport is! List ||
            viewport.length != 4 ||
            viewport.any((v) => v is! num || !v.isFinite || v < 0 || v > 1) ||
            viewport[0] >= viewport[2] ||
            viewport[1] >= viewport[3])) {
      throw const FormatException('Неверная область карты');
    }
    material = ChallengeMaterial(
      _id(m, 'mapId'),
      viewport == null
          ? null
          : List.unmodifiable(viewport.cast<num>().map((v) => v.toDouble())),
    );
  }
  return ChallengeQuestion(
    _id(map, 'id'),
    _id(map, 'dedupeKey'),
    _text(map, 'prompt'),
    List.unmodifiable(choices),
    answer,
    _text(map, 'hint'),
    _text(map, 'explanation'),
    _string(map, 'evidence'),
    material,
    List.unmodifiable(urls.cast<String>()),
    difficulty,
    MapHint.parse(map['mapHint'], material?.mapId),
    _emphasis(map['textEmphasis'], map['evidence']),
  );
}

// A verbatim source excerpt, not a generated answer or arbitrary HTML markup.
String? _emphasis(Object? raw, Object? evidence) =>
    raw is String &&
        raw.trim().isNotEmpty &&
        evidence is String &&
        evidence.contains(raw)
    ? raw
    : null;
