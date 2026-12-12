import '../generator/mail_routes.dart';

/// Last 80 *acknowledged answers*, not generated tasks, next() or exposure.
/// No backfill from aggregate mastery or old saves: absence means unknown.
const mailQuestionHistoryLimit = 80;

List<MailAnsweredQuestion> decodeMailQuestionHistory(
  Object? raw,
  Set<String> trusted, {
  required int maxSerial,
}) {
  if (raw == null) return const [];
  if (raw is! Map<String, dynamic> ||
      raw['version'] != 1 ||
      raw['entries'] is! List ||
      raw['entries'].length > mailQuestionHistoryLimit) {
    throw const FormatException('Повреждена история заданий');
  }
  final operations = <String>{};
  final result = <MailAnsweredQuestion>[];
  for (final entry in raw['entries'] as List) {
    if (entry is! Map<String, dynamic> ||
        entry.length != 4 ||
        entry['key'] is! String ||
        entry['operation'] is! String ||
        entry['correct'] is! bool ||
        entry['revealed'] is! bool) {
      throw const FormatException('Повреждён ответ в истории');
    }
    final parts = (entry['key'] as String).split(':');
    final operation = entry['operation'] as String;
    final address = operation.split(':');
    final legacy = address.first == 'legacy';
    final serial = legacy ? null : int.tryParse(address.first);
    final position = int.tryParse(
      address.length > (legacy ? 2 : 1) ? address[legacy ? 2 : 1] : '',
    );
    if (parts.length != 2 ||
        !trusted.contains(parts.first) ||
        !{
          ...basicDirections,
          findCountryMode,
          'match',
          'triplet',
        }.contains(parts.last) ||
        !RegExp(r'^(?:[1-9][0-9]*:[0-9]+:|legacy:-?[0-9]+:[0-9]+:).+$')
            .hasMatch(operation) ||
        !operations.add(operation) ||
        position == null ||
        position < 0 ||
        position >= 10 ||
        (!legacy && (serial == null || serial > maxSerial))) {
      throw const FormatException('Неподтверждённое задание в истории');
    }
    result.add(
      MailAnsweredQuestion(
        entry['key'] as String,
        operation,
        entry['correct'] as bool,
        entry['revealed'] as bool,
      ),
    );
  }
  return List.unmodifiable(result);
}

void appendMailQuestionHistory(
  Map<String, dynamic> root,
  MailAnsweredQuestion answer,
) {
  final old = root['questionHistory'] as Map<String, dynamic>?;
  root['questionHistory'] = {
    ...?old,
    'version': 1,
    'entries': [
      ...?(old?['entries'] as List?),
      answer.toJson(),
    ].reversed.take(mailQuestionHistoryLimit).toList().reversed.toList(),
  };
}
