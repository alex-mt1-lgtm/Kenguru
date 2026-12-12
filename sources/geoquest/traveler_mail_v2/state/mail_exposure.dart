import '../../browser.dart';
import 'dart:convert';



abstract class MailExposureStore {
  Future<String?> load();
  Future<void> save(String raw);
}

class DeviceMailExposureStore implements MailExposureStore {
  static const key = 'geoquest.traveler_mail.exposure.v1';
  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String raw) async {
    if (!await (await SharedPreferences.getInstance()).setString(key, raw)) {
      throw StateError('Запись фактов почты не подтверждена');
    }
  }
}

const mailExposureRelations = {'capital', 'flag', 'position'};
final mailExposureOwnerPattern = RegExp(r'^[A-Za-z0-9_-]{22}$');

class MailExposureFact {
  MailExposureFact(this.country, this.relation, this.cursor, this.opaque);
  final String country, relation;
  final int cursor;
  final Map<String, dynamic> opaque;
  String get key => '$country:$relation';
  Map<String, dynamic> toJson() => {
    ...opaque,
    'country': country,
    'relation': relation,
    'cursor': cursor,
  };
}

/// A durable permission to attempt one display, not evidence of a displayed
/// fact. A restored ticket is uncertain and must never be cancelled as unseen.
class MailExposureTicket {
  const MailExposureTicket(
    this.id,
    this.country,
    this.relation,
    this.cursor,
    this.question,
    this.view,
    [this.opaque = const {}]
  );
  final String id, country, relation, question, view;
  final int cursor;
  final Map<String, dynamic> opaque;
  Map<String, dynamic> toJson() => {
    ...opaque,
    'id': id,
    'country': country,
    'relation': relation,
    'cursor': cursor,
    'question': question,
    'view': view,
  };
}

/// Only displayed relations, never a reward or a progress counter. Future
/// unknown fields survive a write, but cannot grant exposure or exceed 64 KiB.
class MailExposureJournal {
  MailExposureJournal(this.owner, this.facts, this.opaque, [
    this.tickets = const [],
  ]);
  final String owner;
  final List<MailExposureFact> facts;
  final Map<String, dynamic> opaque;
  final List<MailExposureTicket> tickets;
  Map<String, dynamic> toJson() => {
    ...opaque,
    'schemaVersion': 1,
    'owner': owner,
    'facts': facts.map((e) => e.toJson()).toList(),
    'tickets': tickets.map((e) => e.toJson()).toList(),
  };
  String encode() => jsonEncode(toJson());

  static MailExposureJournal empty(String owner) =>
      MailExposureJournal(owner, [], {});

  static MailExposureJournal parse(
    String raw,
    Set<String> trusted, {
    required int maxCursor,
  }) {
    if (utf8.encode(raw).length > 64 * 1024) {
      throw const FormatException('Журнал фактов переполнен');
    }
    final value = jsonDecode(raw);
    if (value is! Map<String, dynamic> ||
        value['schemaVersion'] != 1 ||
        value['owner'] is! String ||
        !mailExposureOwnerPattern.hasMatch(value['owner'] as String) ||
        value['facts'] is! List ||
        (value['facts'] as List).length > 585 ||
        (value.containsKey('tickets') && value['tickets'] is! List) ||
        (value['tickets'] is List && (value['tickets'] as List).length > 32)) {
      throw const FormatException('Повреждён журнал фактов');
    }
    final seen = <String>{};
    final facts = <MailExposureFact>[];
    for (final entry in value['facts'] as List) {
      if (entry is! Map<String, dynamic> ||
          entry['country'] is! String ||
          !trusted.contains(entry['country']) ||
          entry['relation'] is! String ||
          !mailExposureRelations.contains(entry['relation']) ||
          entry['cursor'] is! int ||
          entry['cursor'] < 0 ||
          entry['cursor'] > maxCursor) {
        throw const FormatException('Повреждён факт почты');
      }
      final fact = MailExposureFact(
        entry['country'] as String,
        entry['relation'] as String,
        entry['cursor'] as int,
        entry,
      );
      if (!seen.add(fact.key)) {
        throw const FormatException('Повтор факта почты');
      }
      facts.add(fact);
    }
    final tickets = <MailExposureTicket>[];
    final ticketIds = <String>{};
    for (final entry in (value['tickets'] as List?) ?? const []) {
      if (entry is! Map<String, dynamic> ||
          entry['id'] is! String ||
          !mailExposureOwnerPattern.hasMatch(entry['id'] as String) ||
          !ticketIds.add(entry['id'] as String) ||
          entry['country'] is! String ||
          !trusted.contains(entry['country']) ||
          entry['relation'] is! String ||
          !mailExposureRelations.contains(entry['relation']) ||
          entry['cursor'] is! int ||
          entry['cursor'] < 0 ||
          entry['cursor'] > maxCursor ||
          entry['question'] is! String ||
          (entry['question'] as String).isEmpty ||
          (entry['question'] as String).length > 128 ||
          entry['view'] is! String ||
          (entry['view'] as String).isEmpty ||
          (entry['view'] as String).length > 128) {
        throw const FormatException('Повреждён билет показа');
      }
      tickets.add(MailExposureTicket(
        entry['id'] as String,
        entry['country'] as String,
        entry['relation'] as String,
        entry['cursor'] as int,
        entry['question'] as String,
        entry['view'] as String,
        entry,
      ));
    }
    return MailExposureJournal(value['owner'] as String, facts, value, tickets);
  }
}
