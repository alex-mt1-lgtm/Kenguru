import '../../browser.dart';
import 'dart:convert';
import 'dart:math';




import '../../progress_reset/progress_reset.dart';
import '../../traveler_mail/mail_catalogue.dart';
import '../../traveler_mail/mail_progress.dart';
import '../../traveler_mail/mail_rounds.dart';
import '../generator/mail_routes.dart';
import 'catalogue_history.dart';
import 'legacy_codec.dart';
import 'mail_exposure.dart';
import 'question_history.dart';

abstract class MailV2Store {
  Future<String?> load();
  Future<void> save(String raw);
}

class DeviceMailV2Store implements MailV2Store {
  static const key = 'geoquest.traveler_mail.v2';
  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String raw) async {
    if (!await (await SharedPreferences.getInstance()).setString(key, raw)) {
      throw StateError('Запись почты v2 не подтверждена');
    }
  }
}

Map<String, dynamic> _copy(Map<String, dynamic> value) =>
    jsonDecode(jsonEncode(value)) as Map<String, dynamic>;

void _requireTrustedRouteIds(MailRoute route, Set<String> trusted) {
  if ([
    ...route.admitted,
    ...route.known,
    ...route.previous,
    if (route.anchor != null) route.anchor!,
    if (route.wish != null) route.wish!,
    for (final task in route.tasks) ...[task.target, ...task.choices],
  ].any((id) => !trusted.contains(id))) {
    throw const FormatException('Маршрут содержит неподтверждённую страну');
  }
}

Object? _canonicalJson(Object? value) {
  if (value is Map<String, dynamic>) {
    return {
      for (final key in value.keys.toList()..sort())
        key: _canonicalJson(value[key]),
    };
  }
  if (value is List) return value.map(_canonicalJson).toList();
  return value;
}

/// Every active route answer has exactly one receipt, whose key identifies the
/// same materialized task and whose payload agrees with that receipt. A proof
/// for another step is not transferable, even if its JSON shape is valid.
void _validateOperationJournal(MailRoute? route, Map operations) {
  if (route == null) {
    if (operations.isNotEmpty) {
      throw const FormatException('Журнал без активного маршрута');
    }
    return;
  }
  if (operations.length != route.answerHistory.length) {
    throw const FormatException('Неполный журнал ответов');
  }
  final keys = <String>{};
  for (var index = 0; index < route.answerHistory.length; index++) {
    final receipt = route.answerHistory[index];
    final key = receipt['key'] as String;
    final prefix = '${route.serial}:$index:';
    if (!key.startsWith(prefix) ||
        key.length == prefix.length ||
        !keys.add(key) ||
        operations[key] is! String) {
      throw const FormatException('Неверный ключ операции');
    }
    final proof = operations[key] as String;
    try {
      final decoded = jsonDecode(proof);
      if (decoded is! Map<String, dynamic> ||
          decoded.length != 4 ||
          decoded['task'] is! Map<String, dynamic> ||
          decoded['choice'] != receipt['choice'] ||
          decoded['revealed'] != receipt['revealed'] ||
          decoded['hint'] != receipt['hint'] ||
          jsonEncode(decoded) != proof ||
          jsonEncode(_canonicalJson(decoded['task'])) !=
              jsonEncode(_canonicalJson(route.tasks[index].toJson()))) {
        throw const FormatException('Несовпадающее доказательство ответа');
      }
    } catch (_) {
      throw const FormatException('Повреждено доказательство ответа');
    }
  }
  if (operations.keys.toSet().difference(keys).isNotEmpty) {
    throw const FormatException('Лишняя операция маршрута');
  }
}

/// The baseline alone never proves an award. Every new permanent award in an
/// active route also needs a matching acknowledged, unrevealed answer receipt;
/// the ordinary journal validator binds each receipt to its exact task.
void _validateRouteAwards(
  MailRoute route,
  Set<String> earned,
  Set<String> stamps,
  Set<String> trusted, {
  required bool active,
}) {
  final baseline = route.awardBaseline;
  if (baseline == null) return; // Older unreleased route: report no new awards.
  if (!route.hasMaterializedProof ||
      !trusted.containsAll(baseline.earned) ||
      !trusted.containsAll(baseline.stamps) ||
      !earned.containsAll(baseline.earned) ||
      !stamps.containsAll(baseline.stamps)) {
    throw const FormatException('Повреждена исходная награда маршрута');
  }
  final creditedPostcards = <String>{}, creditedStamps = <String>{};
  for (var i = 0; i < route.answerHistory.length; i++) {
    final receipt = route.answerHistory[i], task = route.tasks[i];
    if (receipt['choice'] == task.target && receipt['revealed'] == false) {
      if (task.isGeo) {
        creditedStamps.add(task.target);
      } else {
        creditedPostcards.add(task.target);
      }
    }
  }
  if (!stamps.containsAll(creditedStamps) ||
      active &&
          (!creditedStamps.containsAll(stamps.difference(baseline.stamps)) ||
              !creditedPostcards.containsAll(
                earned.difference(baseline.earned),
              ))) {
    throw const FormatException('Награда маршрута без ответа');
  }
}

/// The old session may insert a retry *after* answered rounds. Earlier
/// materialized rounds stay at their indices, so receipts are checked against
/// the current (or explicitly archived) serialized rounds, not regenerated.
void _validateLegacyReceipts(
  LegacyViewV2 original,
  LegacyViewV2? advanced,
  List receipts,
  Map operations,
) {
  final initial = original.session;
  final session = advanced?.session;
  if (operations.length != receipts.length ||
      receipts.length > 10 ||
      initial == null && receipts.isNotEmpty ||
      initial != null && session == null && receipts.isNotEmpty) {
    throw const FormatException('Повреждён журнал legacy');
  }
  if (initial == null || session == null) return;
  final first = initial.position + (initial.answer != null ? 1 : 0);
  final answered = session.position + (session.answer != null ? 1 : 0);
  if (answered < first ||
      receipts.length != answered - first ||
      session.seed != initial.seed) {
    throw const FormatException('Неполный журнал legacy');
  }
  final materialized = session.opaque['rounds'] as List;
  final keys = <String>{};
  for (var i = 0; i < receipts.length; i++) {
    final step = first + i;
    final item = receipts[i];
    if (item is! Map<String, dynamic> ||
        item.length != 4 ||
        item['key'] is! String ||
        item['round'] is! Map<String, dynamic> ||
        item['choice'] is! String ||
        item['revealed'] is! bool ||
        step >= session.rounds.length) {
      throw const FormatException('Повреждён ответ legacy');
    }
    final prefix = 'legacy:${initial.seed}:$step:';
    final key = item['key'] as String;
    if (!key.startsWith(prefix) ||
        key.length == prefix.length ||
        !keys.add(key) ||
        operations[key] is! String ||
        !session.rounds[step].options.contains(item['choice']) ||
        jsonEncode(_canonicalJson(item['round'])) !=
            jsonEncode(_canonicalJson(materialized[step])) ||
        (step == session.position && session.answer != item['choice'])) {
      throw const FormatException('Несовпадающее доказательство legacy');
    }
    final proof = operations[key] as String;
    try {
      final parsed = jsonDecode(proof);
      if (parsed is! Map<String, dynamic> ||
          parsed.length != 3 ||
          parsed['round'] is! Map<String, dynamic> ||
          parsed['choice'] != item['choice'] ||
          parsed['revealed'] != item['revealed'] ||
          jsonEncode(parsed) != proof ||
          jsonEncode(_canonicalJson(parsed['round'])) !=
              jsonEncode(_canonicalJson(item['round']))) {
        throw const FormatException('Несовпадающее доказательство legacy');
      }
    } catch (_) {
      throw const FormatException('Повреждён журнал legacy');
    }
  }
  if (operations.keys.toSet().difference(keys).isNotEmpty) {
    throw const FormatException('Лишнее доказательство legacy');
  }
}

/// The visible object is detached from its persisted JSON. Only the controller
/// may construct a newer value after exact-byte acknowledgement.
class MailSnapshot {
  MailSnapshot._(
    Map<String, dynamic> raw,
    this.route,
    this.legacy, {
    required this.requiresTransition,
    required this.questionHistory,
  }) : _raw = _copy(raw);
  final Map<String, dynamic> _raw;
  final MailRoute? route;
  final LegacyViewV2? legacy;
  final bool requiresTransition;
  Map<String, int> get marks =>
      Map.unmodifiable((_raw['marks'] as Map).cast<String, int>());
  Set<String> get earned =>
      Set.unmodifiable((_raw['earned'] as List).cast<String>());
  Set<String> get stamps =>
      Set.unmodifiable((_raw['stamps'] as List).cast<String>());

  /// New *confirmed* awards in this route, including after next() or restart.
  /// An older route without a baseline never manufactures an award.
  Set<String> get currentRoutePostcards => Set.unmodifiable(
    earned.difference(route?.awardBaseline?.earned ?? earned),
  );
  Set<String> get currentRouteStamps => Set.unmodifiable(
    stamps.difference(route?.awardBaseline?.stamps ?? stamps),
  );
  List<String> get queuedErrors =>
      List.unmodifiable((_raw['queuedErrors'] as List).cast<String>());
  final List<MailAnsweredQuestion> questionHistory;
  bool get introductionPending => _raw['introductionPending'] == true;
  String? get wish => _raw['wish'] as String?;
  String? awardLabel(String id) => !earned.contains(id)
      ? null
      : (_raw['awardDates'] as Map)[id] as String? ?? 'Получено ранее';
  String status(String id) => earned.contains(id)
      ? 'earned'
      : basicDirections.any((m) => (marks['$id:$m'] ?? 0) > 0)
      ? 'collecting'
      : 'notStarted';
  bool get hasActiveLegacy => legacy?.session?.current != null;
  Map<String, dynamic> get migration => Map.unmodifiable(
    _copy((_raw['migration'] as Map?)?.cast<String, dynamic>() ?? {}),
  );
  Map<String, dynamic> get json => _copy(_raw);

  static Map<String, dynamic> empty({MailCatalogue? catalogue}) => {
    'schemaVersion': 2,
    'marks': <String, int>{},
    'earned': <String>[],
    'awardDates': <String, String?>{},
    'stamps': <String>[],
    'queuedErrors': <String>[],
    'wish': null,
    'route': null,
    'archivedRoutes': <Object?>[],
    'migration': null,
    'operations': <String, String>{},
    'serial': 0,
    'recentRelations': <String>[],
    if (catalogue != null) ...{
      'catalogueOriginVersion': catalogue.contentVersion,
      'catalogueIds': catalogue.byId.keys.toList()..sort(),
    },
  };

  static MailSnapshot decode(
    String raw,
    MailCatalogue catalogue, {
    MailGeoAdmission? geo,
  }) {
    final value = jsonDecode(raw);
    if (value is! Map<String, dynamic> ||
        value['schemaVersion'] != 2 ||
        value['marks'] is! Map ||
        value['earned'] is! List ||
        value['awardDates'] is! Map ||
        value['stamps'] is! List ||
        value['queuedErrors'] is! List ||
        value['operations'] is! Map ||
        (value['archivedRoutes'] != null && value['archivedRoutes'] is! List) ||
        value['serial'] is! int ||
        value['serial'] < 0 ||
        value['recentRelations'] is! List ||
        value['recentRelations'].length > 2 ||
        (value['wish'] != null && value['wish'] is! String) ||
        (value['route'] != null && value['route'] is! Map<String, dynamic>)) {
      throw const FormatException('Неизвестное сохранение v2');
    }
    final ids = catalogue.byId.keys.toSet();
    final trustedIds = {...trustedHistoricalCountryIds, ...ids};
    if (value.containsKey('questionHistory') &&
            value['questionHistory'] == null ||
        value.containsKey('introductionPending') &&
            value['introductionPending'] is! bool) {
      throw const FormatException('Повреждена политика маршрутов');
    }
    final history = decodeMailQuestionHistory(
      value['questionHistory'],
      trustedIds,
      maxSerial: value['serial'] as int,
    );
    if (value['introductionPending'] == true &&
        (value['serial'] != 0 ||
            (value['marks'] as Map).keys.any(
              (key) =>
                  key is String &&
                  basicDirections.contains(key.split(':').last),
            ) ||
            (value['earned'] as List).isNotEmpty ||
            (value['stamps'] as List).isNotEmpty ||
            (value['queuedErrors'] as List).isNotEmpty ||
            history.isNotEmpty ||
            value['migration'] != null ||
            value['route'] != null ||
            (value['recentRelations'] as List).isNotEmpty)) {
      throw const FormatException(
        'Повторное введение с существующим прогрессом',
      );
    }
    final owner = value['exposureJournalId'];
    final cursor = value['exposureCursor'];
    final trail = value['exposureTrail'];
    if (owner == null
        ? cursor != null ||
              trail != null ||
              value.containsKey('exposureJournalId')
        : owner is! String ||
              !mailExposureOwnerPattern.hasMatch(owner) ||
              cursor is! int ||
              cursor < 0 ||
              cursor > 0x7fffffff ||
              cursor > (value['serial'] as int) * 10 + 10 ||
              trail is! List ||
              trail.length > 32 ||
              trail.length > cursor ||
              trail.any(
                (entry) =>
                    entry is! List ||
                    entry.isEmpty ||
                    entry.length > 4 ||
                    entry.toSet().length != entry.length ||
                    entry.any(
                      (id) => id is! String || !trustedIds.contains(id),
                    ),
              )) {
      throw const FormatException('Повреждена привязка журнала фактов');
    }
    final originIds = value['catalogueIds'];
    final originVersion = value['catalogueOriginVersion'];
    if ((originIds == null) != (originVersion == null) ||
        (originIds != null &&
            (originIds is! List ||
                originVersion is! String ||
                originVersion.isEmpty ||
                originIds.toSet().length != originIds.length ||
                originIds.any(
                  (id) => id is! String || !RegExp(r'^[a-z]{3}$').hasMatch(id),
                ) ||
                originIds.any((id) => !trustedIds.contains(id))))) {
      throw const FormatException('Повреждён исходный состав каталога');
    }
    if (originVersion == catalogue.contentVersion &&
        originIds != null &&
        ((originIds as List).length != ids.length ||
            !(originIds).toSet().containsAll(ids))) {
      throw const FormatException(
        'Неизменённая версия каталога потеряла страну',
      );
    }
    final marks = value['marks'] as Map;
    final earned = value['earned'] as List;
    final dates = value['awardDates'] as Map;
    final stamps = value['stamps'] as List;
    final errors = value['queuedErrors'] as List;
    final recent = value['recentRelations'] as List;
    final ops = value['operations'] as Map;
    bool validKey(Object? key) =>
        key is String &&
        RegExp(r'^[a-z]{3}:[A-Za-z][A-Za-z0-9]*$').hasMatch(key);
    bool validBasic(Object? key) =>
        validKey(key) &&
        (!basicDirections.contains((key as String).split(':').last) ||
            trustedIds.contains(key.split(':').first));
    bool validError(Object? key) =>
        validKey(key) && trustedIds.contains((key as String).split(':').first);
    bool validIds(List list) =>
        list.every((e) => e is String && trustedIds.contains(e)) &&
        list.toSet().length == list.length;
    if (marks.entries.any(
          (e) => !validBasic(e.key) || e.value is! int || e.value < 0,
        ) ||
        !validIds(earned) ||
        !validIds(stamps) ||
        errors.any((e) => !validError(e)) ||
        errors.toSet().length != errors.length ||
        recent.any((e) => e is! String || !trustedIds.contains(e)) ||
        dates.entries.any(
          (e) =>
              e.key is! String ||
              !trustedIds.contains(e.key) ||
              (e.value != null &&
                  (e.value is! String ||
                      DateTime.tryParse(e.value as String) == null ||
                      !(e.value as String).endsWith('Z'))),
        ) ||
        !dates.keys.toSet().containsAll(earned) ||
        earned.any(
          (e) => !basicDirections.every((m) => (marks['$e:$m'] ?? 0) > 0),
        ) ||
        (value['wish'] != null && !trustedIds.contains(value['wish'])) ||
        ops.length > 32 ||
        ops.entries.any(
          (e) =>
              e.key is! String ||
              (e.key as String).isEmpty ||
              e.value is! String,
        )) {
      throw const FormatException('Повреждены результаты почты');
    }
    LegacyViewV2? legacy;
    var transition = false;
    final migration = value['migration'];
    if (migration != null) {
      if (migration is! Map<String, dynamic> ||
          migration['sourceSchema'] != 1 ||
          migration['sourceV1Fingerprint'] is! String ||
          migration['legacyErrors'] is! List ||
          migration['requiresTransition'] is! bool ||
          migration['legacyLearned'] is! Map ||
          migration['legacyCurrentErrors'] is! List ||
          migration['legacyReceipts'] is! List ||
          migration['legacyOperations'] is! Map ||
          (migration['legacySession'] != null &&
              migration['legacySession'] is! Map<String, dynamic>)) {
        throw const FormatException('Повреждена миграция');
      }
      final String oldRaw;
      try {
        oldRaw = utf8.decode(
          base64Url.decode(migration['sourceV1Fingerprint'] as String),
        );
      } catch (_) {
        throw const FormatException('Повреждён исходный v1');
      }
      if (base64Url.encode(utf8.encode(oldRaw)) !=
          migration['sourceV1Fingerprint']) {
        throw const FormatException('Неканонический fingerprint v1');
      }
      final original = LegacyViewV2.parse(oldRaw, catalogue);
      if (jsonEncode(original.errors) !=
              jsonEncode(migration['legacyErrors']) ||
          (original.session == null) !=
              (migration['legacySession'] == null &&
                  migration['abandonedLegacySession'] == null) ||
          (migration['abandonedLegacySession'] != null &&
              migration['abandonedLegacySession'] is! Map<String, dynamic>)) {
        throw const FormatException('Не совпадают исходные данные v1');
      }
      // Current session is independently validated: unlike the immutable raw
      // evidence it legitimately advances after every acknowledged v2 step.
      final oldObject = jsonDecode(oldRaw) as Map<String, dynamic>;
      LegacyViewV2? abandoned;
      if (migration['abandonedLegacySession'] != null) {
        if (migration['legacySession'] != null) {
          throw const FormatException('Две активные legacy серии');
        }
        abandoned = LegacyViewV2.parse(
          jsonEncode({
            ...oldObject,
            'session': migration['abandonedLegacySession'],
          }),
          catalogue,
        );
      }
      final currentRaw = jsonEncode({
        ...oldObject,
        'learned': migration['legacyLearned'],
        'errors': migration['legacyCurrentErrors'],
        'session': migration['legacySession'],
      });
      legacy = LegacyViewV2.parse(currentRaw, catalogue);
      _validateLegacyReceipts(
        original,
        abandoned ?? legacy,
        migration['legacyReceipts'] as List,
        migration['legacyOperations'] as Map,
      );
      for (final entry in history.where(
        (e) => e.operation.startsWith('legacy:'),
      )) {
        final receipts = (migration['legacyReceipts'] as List).cast<Map>();
        final at = receipts.indexWhere((r) => r['key'] == entry.operation);
        if (at < 0) {
          throw const FormatException('История legacy без ответа');
        }
        final receipt = receipts[at], round = receipt['round'] as Map;
        if (entry.key != '${round['target']}:${round['mode']}' ||
            entry.correct != (receipt['choice'] == round['target']) ||
            entry.revealed != receipt['revealed']) {
          throw const FormatException('История не совпадает с ответом legacy');
        }
      }
      if (original.session != null &&
          legacy.session != null &&
          (original.session!.seed != legacy.session!.seed ||
              original.session!.position > legacy.session!.position ||
              original.session!.current == null &&
                  legacy.session!.current != null)) {
        throw const FormatException('Несовместимый текущий v1 сеанс');
      }
      transition =
          migration['requiresTransition'] == true ||
          legacy.requiresTransition && legacy.session?.current != null;
      if (legacy.session?.current != null && value['route'] != null) {
        throw const FormatException('Два активных маршрута');
      }
    }
    if (migration == null &&
        history.any((e) => e.operation.startsWith('legacy:'))) {
      throw const FormatException('История legacy без миграции');
    }
    MailRoute? route;
    if (value['route'] != null) {
      route = MailRoute.parse(value['route']);
      _requireTrustedRouteIds(route, trustedIds);
      if (route.serial != value['serial']) {
        throw const FormatException('Неверный номер маршрута');
      }
      final expectedRecent = [
        ...route.previous,
        ...route.tasks.take(route.position).map((task) => task.target),
      ].reversed.take(2).toList().reversed.toList();
      if (jsonEncode(expectedRecent) != jsonEncode(recent)) {
        throw const FormatException('Повреждена история вопросов');
      }
      _validateOperationJournal(route, ops);
      for (final entry in history.where(
        (e) => e.operation.startsWith('${route!.serial}:'),
      )) {
        final index = route.answerHistory.indexWhere(
          (r) => r['key'] == entry.operation,
        );
        if (index < 0 ||
            entry.key != route.tasks[index].key ||
            entry.correct !=
                (route.answerHistory[index]['choice'] ==
                    route.tasks[index].target) ||
            entry.revealed != route.answerHistory[index]['revealed']) {
          throw const FormatException(
            'История не совпадает с ответом маршрута',
          );
        }
      }
      _validateRouteAwards(
        route,
        earned.cast<String>().toSet(),
        stamps.cast<String>().toSet(),
        trustedIds,
        active: true,
      );
      try {
        route.validate(catalogue: catalogue, geo: geo);
      } on MailEditorialUnavailable {
        transition = true;
      }
    }
    if (route == null) _validateOperationJournal(null, ops);
    final archives = value['archivedRoutes'] as List? ?? const [];
    if (archives.length > 16) {
      throw const FormatException('Повреждён архив маршрутов');
    }
    final archiveSerials = <int>{};
    for (final archive in archives) {
      if (archive is! Map<String, dynamic> ||
          archive.length != 2 ||
          archive['route'] is! Map<String, dynamic> ||
          archive['operations'] is! Map) {
        throw const FormatException('Повреждён архив маршрутов');
      }
      final archived = MailRoute.parse(archive['route']);
      _requireTrustedRouteIds(archived, trustedIds);
      _validateOperationJournal(archived, archive['operations'] as Map);
      _validateRouteAwards(
        archived,
        earned.cast<String>().toSet(),
        stamps.cast<String>().toSet(),
        trustedIds,
        active: false,
      );
      if (!archiveSerials.add(archived.serial) ||
          archived.serial > value['serial'] ||
          archived.serial == route?.serial) {
        throw const FormatException('Повторный номер архивного маршрута');
      }
    }
    if (utf8.encode(raw).length > 512 * 1024) {
      throw const FormatException('Сохранение превышает допустимый размер');
    }
    return MailSnapshot._(
      value,
      route,
      legacy,
      requiresTransition: transition,
      questionHistory: history,
    );
  }
}

class MailAwardEvent {
  const MailAwardEvent({this.postcardId, this.stampId});
  final String? postcardId, stampId;
}

class PendingMailAction {
  PendingMailAction(
    this.operationId,
    this.taskKey,
    this.choice,
    this.revealedAnswer,
    this.proposed,
    this.before,
    this._events,
  );
  final String operationId, taskKey;
  final String? choice;
  final bool revealedAnswer;
  final String proposed;
  final String? before;
  final List<MailAwardEvent> _events;
}

/// Materialized once against one exact confirmed root. Retain this object from
/// count/preview to start; an intervening progress/wish write requires reprepare.
class PreparedMailSeries {
  PreparedMailSeries._(this._owner, this._before, this.selection);
  final MailV2Controller _owner;
  final String? _before;
  final MailPracticeSelection selection;
  int get count => selection.count;
  String? get emptyReason => selection.emptyReason;
  MailRoute? get route => selection.route;
}

/// A view owns only its newly prepared ticket. After a cold restart an
/// uncertain ticket can be redisplayed and confirmed, but never cancelled as
/// unseen. The controller outlives a popped widget and owns completion.
class MailDisplayReceipt {
  MailDisplayReceipt(this.owner, this.ticket, {required this.cancellable});
  final MailV2Controller owner;
  final MailExposureTicket ticket;
  final bool cancellable;
  Future<bool> confirm() => owner.confirmDisplay(ticket);
  Future<bool> cancel() =>
      cancellable ? owner.cancelUnpaintedDisplay(ticket) : Future.value(false);
}

/// One owner for all v2 entries. A draft is local to the UI; submit freezes
/// the exact answer, exposure, reward proof and complete envelope before I/O.
class MailV2Controller extends ChangeNotifier {
  MailV2Controller(
    this.catalogue,
    this.legacyStore, {
    MailV2Store? v2Store,
    MailExposureStore? exposureStore,
    MailGeoAdmission? geo,
    DateTime Function()? clock,
  }) : v2Store = v2Store ?? DeviceMailV2Store(),
       exposureStore = exposureStore ?? DeviceMailExposureStore(),
       geo = geo ?? MailGeoAdmission(),
       clock = clock ?? DateTime.now {
    MailWriteLane.registerV2(legacyStore, this.v2Store.load);
  }
  final MailCatalogue catalogue;
  final MailStore legacyStore;
  final MailV2Store v2Store;
  final MailExposureStore exposureStore;
  final MailGeoAdmission geo;
  final DateTime Function() clock;
  final int _epoch = ProgressResetBarrier.instance.epoch;
  String? _raw;
  MailExposureJournal? _exposure;
  String? _exposureRaw;
  bool exposureReady = false;
  String? exposureError;
  int _preparingDisplays = 0;
  final Set<String> _liveDisplayTickets = {};
  final Set<String> _externalDisplayContexts = {};
  static bool isMixDisplayContext(String question) =>
      RegExp(r'^mix:[A-Za-z0-9_-]{1,64}:[0-9]+$').hasMatch(question);
  bool get hasUnresolvedDisplay =>
      _preparingDisplays != 0 || (_exposure?.tickets.isNotEmpty ?? false);
  List<MailExposureTicket> get unresolvedDisplays => List.unmodifiable(
    (_exposure?.tickets ?? const <MailExposureTicket>[]).where(
      (ticket) => !_liveDisplayTickets.contains(ticket.id),
    ),
  );
  bool _submitting = false;
  MailSnapshot? _visible;
  MailSnapshot? get visible => _visible;
  PendingMailAction? _pending;
  PendingMailAction? get pending => _pending;
  bool loading = true, readOnly = true, saving = false;
  bool _disposed = false;
  bool _conflicted = false;
  String? notice;
  List<MailAwardEvent> _lastEvents = const [];
  List<MailAwardEvent> get lastEvents => _lastEvents;
  bool get _active =>
      !_disposed &&
      !ProgressResetBarrier.instance.paused &&
      _epoch == ProgressResetBarrier.instance.epoch;
  void _notify() {
    if (!_disposed) notifyListeners();
  }

  String? get currentQuestionId {
    final route = visible?.route;
    if (route?.current != null) {
      return '${route!.serial}:${route.position}:${route.current!.key}';
    }
    final session = visible?.legacy?.session;
    if (session?.current != null) {
      return 'legacy:${session!.seed}:${session.position}:${session.current!.key}';
    }
    return null;
  }

  String get _displayQuestion =>
      currentQuestionId ?? 'reference:${visible!.json['serial']}';

  String? _questionRelation(String id, String relation) {
    final route = visible?.route?.current;
    if (route != null && route.target == id) {
      return switch (route.mode) {
        'countryToCapital' ||
        'capitalToCountry' when relation == 'capital' => relation,
        'countryToFlag' || 'flagToCountry' when relation == 'flag' => relation,
        'findCountry' when relation == 'position' => relation,
        _ => null,
      };
    }
    final legacy = visible?.legacy?.session?.current;
    if (legacy == null) return null;
    if (legacy.isGroup && legacy.options.contains(id)) {
      if (legacy.mode == 'match' && relation == 'capital' ||
          legacy.mode == 'triplet' && {'capital', 'flag'}.contains(relation)) {
        return relation;
      }
    } else if (legacy.target == id) {
      if (legacy.mode == 'countryToCapital' ||
          legacy.mode == 'capitalToCountry') {
        return relation == 'capital' ? relation : null;
      }
      if (legacy.mode == 'countryToFlag' || legacy.mode == 'flagToCountry') {
        return relation == 'flag' ? relation : null;
      }
    }
    return null;
  }

  bool get currentQuestionRevealed {
    final snapshot = visible;
    final journal = _exposure;
    if (!_active ||
        !exposureReady ||
        snapshot == null ||
        journal == null ||
        currentQuestionId == null) {
      return false;
    }
    final root = snapshot.json;
    final cursor = root['exposureCursor'] as int;
    final trail = (root['exposureTrail'] as List).cast<List>();
    for (final fact in journal.facts) {
      if (_questionRelation(fact.country, fact.relation) == null) continue;
      if (fact.cursor == cursor) return true;
      var unrelated = 0;
      final first = cursor - trail.length;
      for (var i = 0; i < trail.length; i++) {
        if (first + i >= fact.cursor && !trail[i].contains(fact.country)) {
          unrelated++;
        }
      }
      if (unrelated < 2) return true;
    }
    return false;
  }

  Set<String> get _trustedIds => {
    ...trustedHistoricalCountryIds,
    ...catalogue.byId.keys,
  };

  String _newExposureOwner() {
    final random = Random.secure();
    return base64Url
        .encode(List<int>.generate(16, (_) => random.nextInt(256)))
        .replaceAll('=', '');
  }

  void _advanceExposureCursor(
    Map<String, dynamic> next,
    List<String> participants,
  ) {
    final cursor = next['exposureCursor'] as int;
    if (cursor == 0x7fffffff) throw StateError('История фактов переполнена');
    next['exposureCursor'] = cursor + 1;
    next['exposureTrail'] = [
      ...(next['exposureTrail'] as List),
      participants.toSet().toList(),
    ].reversed.take(32).toList().reversed.toList();
  }

  Future<MailExposureJournal> _prepareExposure(
    Map<String, dynamic> root,
  ) async {
    final owner = root['exposureJournalId'] as String?;
    final raw = await exposureStore.load();
    if (owner != null) {
      if (raw == null) throw const FormatException('Отсутствует журнал фактов');
      final journal = MailExposureJournal.parse(
        raw,
        _trustedIds,
        maxCursor: root['exposureCursor'] as int,
      );
      if (journal.owner != owner) {
        throw const FormatException('Чужой журнал фактов');
      }
      _exposureRaw = raw;
      return journal;
    }
    if (raw != null) {
      final orphan = MailExposureJournal.parse(raw, _trustedIds, maxCursor: 0);
      if (orphan.facts.isNotEmpty || orphan.tickets.isNotEmpty) {
        throw const FormatException('Журнал без привязки к сохранению');
      }
      _exposureRaw = raw;
      return orphan;
    }
    final fresh = MailExposureJournal.empty(_newExposureOwner());
    final candidate = fresh.encode();
    await ProgressResetBarrier.instance.write(() async {
      if (await exposureStore.load() != null) {
        throw StateError('Журнал изменился до инициализации');
      }
      try {
        await exposureStore.save(candidate);
      } catch (_) {
        // A thrown platform write may already be durable.
      }
      if (await exposureStore.load() != candidate) {
        throw StateError('Инициализация журнала не подтверждена');
      }
    }, epoch: _epoch);
    _exposureRaw = candidate;
    return fresh;
  }

  void _linkExposure(Map<String, dynamic> root, MailExposureJournal journal) {
    root['exposureJournalId'] = journal.owner;
    root['exposureCursor'] = 0;
    root['exposureTrail'] = <Object>[];
  }

  Future<bool> _refreshExposureUnderLane() async {
    try {
      final current = await v2Store.load();
      if (current != _raw && current != _pending?.proposed) {
        readOnly = true;
        _conflicted = true;
        throw StateError('Другое окно изменило сохранение');
      }
      final root = visible!.json;
      final raw = await exposureStore.load();
      if (raw == null) throw const FormatException('Отсутствует журнал фактов');
      final journal = MailExposureJournal.parse(
        raw,
        _trustedIds,
        maxCursor: root['exposureCursor'] as int,
      );
      if (journal.owner != root['exposureJournalId']) {
        throw const FormatException('Чужой журнал фактов');
      }
      if (!_active) throw StateError('Сброс прогресса');
      _exposure = journal;
      _exposureRaw = raw;
      exposureReady = true;
      exposureError = null;
      return true;
    } catch (_) {
      exposureReady = false;
      exposureError =
          'Журнал фактов не подтверждён. Ответы и факты недоступны.';
      _notify();
      return false;
    }
  }

  Future<bool> recordExposure(
    String id, {
    bool capital = false,
    bool flag = false,
    bool mapLabel = false,
  }) async {
    final relations = [
      if (capital) 'capital',
      if (flag) 'flag',
      if (mapLabel) 'position',
    ];
    if (!_active ||
        loading ||
        (readOnly && (_conflicted || visible?.requiresTransition != true)) ||
        visible == null ||
        _submitting ||
        (_pending != null && _pending!.choice == null) ||
        !_trustedIds.contains(id) ||
        relations.isEmpty) {
      return false;
    }
    return MailWriteLane.run(legacyStore, () async {
      if (!_active || !await _refreshExposureUnderLane()) return false;
      if (!_active) return false;
      final journal = _exposure!;
      final cursor = visible!.json['exposureCursor'] as int;
      final updated = [...journal.facts];
      var changed = false;
      for (final relation in relations) {
        final index = updated.indexWhere((fact) => fact.key == '$id:$relation');
        if (index >= 0 && updated[index].cursor == cursor) continue;
        final opaque = index < 0
            ? <String, dynamic>{}
            : updated.removeAt(index).opaque;
        updated.add(MailExposureFact(id, relation, cursor, opaque));
        changed = true;
      }
      if (!changed) return _active;
      final proposed = MailExposureJournal(
        journal.owner,
        updated,
        journal.opaque,
        journal.tickets,
      ).encode();
      try {
        MailExposureJournal.parse(proposed, _trustedIds, maxCursor: cursor);
        await ProgressResetBarrier.instance.write(() async {
          if (await exposureStore.load() != _exposureRaw) {
            throw StateError('Другое окно изменило журнал фактов');
          }
          try {
            await exposureStore.save(proposed);
          } catch (_) {
            // Resolve postwrite throw by exact readback only.
          }
          if (await exposureStore.load() != proposed) {
            throw StateError('Факт не подтверждён');
          }
        }, epoch: _epoch);
        if (!_active || await exposureStore.load() != proposed) return false;
        _exposureRaw = proposed;
        _exposure = MailExposureJournal.parse(
          proposed,
          _trustedIds,
          maxCursor: cursor,
        );
        exposureReady = true;
        exposureError = null;
        _notify();
        return true;
      } catch (_) {
        exposureReady = false;
        exposureError = 'Факт не подтверждён. Не показывайте его до повтора.';
        _notify();
        return false;
      }
    });
  }

  Future<bool> _saveDisplayJournal(MailExposureJournal updated) async {
    final proposed = updated.encode();
    try {
      MailExposureJournal.parse(
        proposed,
        _trustedIds,
        maxCursor: visible!.json['exposureCursor'] as int,
      );
      await ProgressResetBarrier.instance.write(() async {
        if (await exposureStore.load() != _exposureRaw) {
          throw StateError('Другое окно изменило журнал фактов');
        }
        try {
          await exposureStore.save(proposed);
        } catch (_) {
          // A postwrite throw needs exact readback, not a second blind write.
        }
        if (await exposureStore.load() != proposed) {
          throw StateError('Билет показа не подтверждён');
        }
      }, epoch: _epoch);
      if (!_active || await exposureStore.load() != proposed) return false;
      _exposureRaw = proposed;
      _exposure = updated;
      exposureReady = true;
      exposureError = null;
      _notify();
      return true;
    } catch (_) {
      exposureReady = false;
      exposureError = 'Билет показа не подтверждён. Повторите чтение.';
      _notify();
      return false;
    }
  }

  Future<MailDisplayReceipt?> prepareDisplay(
    String id,
    String relation,
    String view, {
    String? externalContext,
  }) async {
    if (!_active ||
        loading ||
        visible == null ||
        !_trustedIds.contains(id) ||
        !mailExposureRelations.contains(relation) ||
        view.isEmpty ||
        view.length > 128 ||
        (externalContext != null && !isMixDisplayContext(externalContext))) {
      return null;
    }
    final question = externalContext ?? _displayQuestion;
    if (externalContext != null) _externalDisplayContexts.add(externalContext);
    _preparingDisplays++;
    try {
      return await MailWriteLane.run(legacyStore, () async {
        if (!_active || !await _refreshExposureUnderLane()) return null;
        final journal = _exposure!;
        final cursor = visible!.json['exposureCursor'] as int;
        if (externalContext == null && _displayQuestion != question) {
          return null;
        }
        for (final existing in journal.tickets) {
          if (existing.country == id &&
              existing.relation == relation &&
              existing.cursor == cursor &&
              existing.question == question &&
              existing.view == view) {
            if (_liveDisplayTickets.contains(existing.id)) {
              exposureError = 'Прежний показ ещё завершается. Повторите позже.';
              _notify();
              return null;
            }
            return MailDisplayReceipt(this, existing, cancellable: false);
          }
        }
        if (journal.tickets.length >= 32) {
          exposureError = 'Слишком много незавершённых показов. Повторите их.';
          _notify();
          return null;
        }
        final ticket = MailExposureTicket(
          _newExposureOwner(),
          id,
          relation,
          cursor,
          question,
          view,
        );
        final updated = MailExposureJournal(
          journal.owner,
          journal.facts,
          journal.opaque,
          [...journal.tickets, ticket],
        );
        if (!await _saveDisplayJournal(updated)) return null;
        _liveDisplayTickets.add(ticket.id);
        return MailDisplayReceipt(this, ticket, cancellable: true);
      });
    } finally {
      _preparingDisplays--;
    }
  }

  bool _sameTicket(MailExposureTicket a, MailExposureTicket b) =>
      a.id == b.id &&
      a.country == b.country &&
      a.relation == b.relation &&
      a.cursor == b.cursor &&
      a.question == b.question &&
      a.view == b.view;

  Future<bool> cancelUnpaintedDisplay(MailExposureTicket ticket) async {
    if (!_liveDisplayTickets.contains(ticket.id)) return false;
    try {
      return await MailWriteLane.run(legacyStore, () async {
        if (!_active || visible == null || !await _refreshExposureUnderLane()) {
          return false;
        }
        final journal = _exposure!;
        final index = journal.tickets.indexWhere((e) => e.id == ticket.id);
        if (index < 0) return true; // Exact readback resolved an earlier write.
        if (!_sameTicket(journal.tickets[index], ticket)) return false;
        return _saveDisplayJournal(
          MailExposureJournal(
            journal.owner,
            journal.facts,
            journal.opaque,
            [...journal.tickets]..removeAt(index),
          ),
        );
      });
    } finally {
      _liveDisplayTickets.remove(ticket.id);
      if (_exposure?.tickets.any((e) => e.id == ticket.id) ?? false) _notify();
    }
  }

  Future<bool> confirmDisplay(MailExposureTicket ticket) async {
    try {
      return await MailWriteLane.run(legacyStore, () async {
        if (!_active || visible == null || !await _refreshExposureUnderLane()) {
          return false;
        }
        final journal = _exposure!;
        final cursor = visible!.json['exposureCursor'] as int;
        if (ticket.cursor != cursor ||
            (isMixDisplayContext(ticket.question)
                ? !_externalDisplayContexts.contains(ticket.question)
                : ticket.question != _displayQuestion)) {
          return false;
        }
        final index = journal.tickets.indexWhere((e) => e.id == ticket.id);
        if (index < 0) {
          return journal.facts.any(
            (e) =>
                e.key == '${ticket.country}:${ticket.relation}' &&
                e.cursor == cursor &&
                e.opaque['displayReceiptId'] == ticket.id,
          );
        }
        if (!_sameTicket(journal.tickets[index], ticket)) return false;
        final facts = [...journal.facts];
        final previous = facts.indexWhere(
          (e) => e.key == '${ticket.country}:${ticket.relation}',
        );
        final opaque = previous < 0
            ? <String, dynamic>{}
            : {...facts.removeAt(previous).opaque};
        opaque['displayReceiptId'] = ticket.id;
        facts.add(
          MailExposureFact(ticket.country, ticket.relation, cursor, opaque),
        );
        return _saveDisplayJournal(
          MailExposureJournal(
            journal.owner,
            facts,
            journal.opaque,
            [...journal.tickets]..removeAt(index),
          ),
        );
      });
    } finally {
      _liveDisplayTickets.remove(ticket.id);
      if (_exposure?.tickets.any((e) => e.id == ticket.id) ?? false) _notify();
    }
  }

  Future<bool> load() async {
    if (saving || _submitting || _pending != null || !_active) return false;
    loading = true;
    exposureReady = false;
    _notify();
    try {
      return await MailWriteLane.run(legacyStore, () async {
        if (!_active) throw StateError('Сброс прогресса');
        final current = await v2Store.load();
        if (current != null) {
          MailWriteLane.markMigrated(
            legacyStore,
          ); // Invalid v2 still blocks v1.
          var decoded = MailSnapshot.decode(current, catalogue, geo: geo);
          final journal = await _prepareExposure(decoded.json);
          var confirmed = current;
          if (decoded.json['exposureJournalId'] == null) {
            final upgraded = decoded.json;
            _linkExposure(upgraded, journal);
            final candidate = jsonEncode(upgraded);
            MailSnapshot.decode(candidate, catalogue, geo: geo);
            await ProgressResetBarrier.instance.write(() async {
              if (await v2Store.load() != current) {
                throw StateError('Сохранение изменилось при привязке журнала');
              }
              try {
                await v2Store.save(candidate);
              } catch (_) {
                // Exact readback resolves postwrite throws.
              }
              if (await v2Store.load() != candidate) {
                throw StateError('Привязка журнала не подтверждена');
              }
            }, epoch: _epoch);
            confirmed = candidate;
            decoded = MailSnapshot.decode(candidate, catalogue, geo: geo);
          }
          if (!_active) return false;
          _raw = confirmed;
          _visible = decoded;
          _exposure = journal;
          exposureReady = true;
          exposureError = null;
          _conflicted = false;
          _lastEvents = const [];
          readOnly = decoded.requiresTransition;
          notice = readOnly ? 'Требуется явный переход' : null;
          return true;
        }
        final oldRaw = await legacyStore.load();
        final next = MailSnapshot.empty(catalogue: catalogue);
        // Even an existing empty v1 envelope is not a proven fresh install.
        next['introductionPending'] = oldRaw == null;
        if (oldRaw != null) {
          final old = LegacyViewV2.parse(oldRaw, catalogue);
          final trustedIds = {
            ...trustedHistoricalCountryIds,
            ...catalogue.byId.keys,
          };
          final marks = <String, int>{};
          for (final e in old.learned.entries) {
            final parts = e.key.split(':');
            if (parts.length == 2 &&
                trustedIds.contains(parts[0]) &&
                basicDirections.contains(parts[1]) &&
                e.value > 0) {
              marks[e.key] = e.value;
            }
          }
          next['marks'] = marks;
          final earned = trustedIds
              .where(
                (id) =>
                    basicDirections.every((m) => (marks['$id:$m'] ?? 0) > 0),
              )
              .toList();
          next['earned'] = earned;
          next['awardDates'] = {for (final id in earned) id: null};
          next['queuedErrors'] = old.errors.where((key) {
            final parts = key.split(':');
            return parts.length == 2 &&
                trustedIds.contains(parts[0]) &&
                basicDirections.contains(parts[1]);
          }).toList();
          next['migration'] = {
            'sourceSchema': 1,
            'sourceV1Fingerprint': base64Url.encode(utf8.encode(oldRaw)),
            'legacyErrors': old.errors,
            'legacyLearned': old.learned,
            'legacyCurrentErrors': old.errors,
            'legacyReceipts': <Object?>[],
            'legacyOperations': <String, String>{},
            'legacySession': old.session?.opaque,
            'requiresTransition': old.requiresTransition,
          };
        }
        if (await v2Store.load() != null ||
            await legacyStore.load() != oldRaw) {
          throw StateError('Исходные байты изменились при миграции');
        }
        final journal = await _prepareExposure(next);
        _linkExposure(next, journal);
        final candidate = jsonEncode(next);
        if (utf8.encode(candidate).length > 512 * 1024) {
          throw const FormatException(
            'Не хватает места для сохранения исходного v1',
          );
        }
        await ProgressResetBarrier.instance.write(() async {
          try {
            await v2Store.save(candidate);
          } catch (_) {
            /* Readback resolves post-write throws. */
          }
          if (await v2Store.load() != candidate) {
            throw StateError('Миграция v2 не подтверждена');
          }
        }, epoch: _epoch);
        MailWriteLane.markMigrated(legacyStore);
        final decoded = MailSnapshot.decode(candidate, catalogue, geo: geo);
        if (!_active) return false;
        _raw = candidate;
        _visible = decoded;
        _exposure = journal;
        exposureReady = true;
        exposureError = null;
        _conflicted = false;
        _lastEvents = const [];
        readOnly = decoded.requiresTransition;
        notice = readOnly ? 'Требуется явный переход' : null;
        return true;
      });
    } catch (_) {
      _visible = null;
      _raw = null;
      _exposure = null;
      exposureReady = false;
      exposureError = 'Журнал или сохранение не прочитаны и не подтверждены.';
      _lastEvents = const [];
      readOnly = true;
      notice = 'Сохранение не прочитано или не подтверждено. Запись отключена.';
      return false;
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<bool> _submit(
    String operationId,
    Map<String, dynamic> Function(
      Map<String, dynamic>,
      List<MailAwardEvent>,
      bool,
    )
    change, {
    String taskKey = '',
    String? choice,
    bool revealed = false,
    bool exposureSensitive = false,
    bool allowTransition = false,
  }) async {
    if (!_active ||
        loading ||
        readOnly && !allowTransition ||
        saving ||
        _submitting ||
        !exposureReady ||
        _visible == null ||
        _pending != null ||
        operationId.isEmpty ||
        hasUnresolvedDisplay) {
      return false;
    }
    _submitting = true;
    try {
      final prepared = await MailWriteLane.run(legacyStore, () async {
        if (!_active || !await _refreshExposureUnderLane()) return false;
        if (!_active || _exposure!.tickets.isNotEmpty) return false;
        final actualRevealed =
            revealed || (exposureSensitive && currentQuestionRevealed);
        final events = <MailAwardEvent>[];
        final updated = change(_visible!.json, events, actualRevealed);
        final proposed = jsonEncode(updated);
        MailSnapshot.decode(proposed, catalogue, geo: geo);
        if (utf8.encode(proposed).length > 512 * 1024) return false;
        if (proposed == _raw) {
          _lastEvents = const [];
          _notify();
          return true;
        }
        _lastEvents = const [];
        _pending = PendingMailAction(
          operationId,
          taskKey,
          choice,
          actualRevealed,
          proposed,
          _raw,
          List.unmodifiable(events),
        );
        _notify();
        return true;
      });
      if (!prepared) return false;
      if (_pending == null) return true;
      return await retrySave();
    } catch (_) {
      return false;
    } finally {
      _submitting = false;
    }
  }

  Future<bool> retrySave() async {
    final transaction = _pending;
    if (!_active || saving || transaction == null || _conflicted) return false;
    saving = true;
    _notify();
    try {
      final acknowledged = await MailWriteLane.run(legacyStore, () async {
        if (!_active) return false;
        final current = await v2Store.load();
        if (current != transaction.proposed && current != transaction.before) {
          readOnly = true;
          _conflicted = true;
          return false;
        }
        if (current != transaction.proposed) {
          try {
            await ProgressResetBarrier.instance.write(() async {
              if (await v2Store.load() != transaction.before) {
                throw StateError('Другое окно изменило почту');
              }
              try {
                await v2Store.save(transaction.proposed);
              } catch (_) {
                /* A thrown write may already have persisted. */
              }
            }, epoch: _epoch);
          } catch (_) {
            /* Resolve only via exact readback below. */
          }
        }
        if (await v2Store.load() != transaction.proposed || !_active) {
          return false;
        }
        MailWriteLane.markMigrated(legacyStore);
        return true;
      });
      if (!acknowledged || !_active || _disposed) return false;
      final restored = MailSnapshot.decode(
        transaction.proposed,
        catalogue,
        geo: geo,
      );
      _raw = transaction.proposed;
      _visible = restored;
      readOnly = restored.requiresTransition;
      _lastEvents = transaction._events;
      _pending = null;
      notice = null;
      _notify();
      return true;
    } catch (_) {
      return false;
    } finally {
      saving = false;
      _notify();
    }
  }

  Future<bool> saveWish(String? id, {bool replaceConfirmed = false}) =>
      _submit('wish:${id ?? 'none'}', (next, events, revealed) {
        if (id != null && !catalogue.byId.containsKey(id)) {
          throw StateError('Неизвестная страна');
        }
        if (next['wish'] != null && next['wish'] != id && !replaceConfirmed) {
          throw StateError('Подтвердите замену');
        }
        next['wish'] = id;
        return next;
      });

  Future<bool> startDestination(int seed, String id, {required bool stamp}) {
    final prior = visible;
    if (!canPrepareSeries || prior == null ||
        stamp && (!prior.earned.contains(id) || prior.stamps.contains(id))) {
      return Future.value(false);
    }
    final serial = (prior.json['serial'] as int) + 1;
    final route = MailRouteFactory(catalogue, geo: geo)
        .destination(seed, serial, id, stamp: stamp, previous: (prior.json['recentRelations'] as List).cast<String>())
        .withAwardBaseline(prior.earned, prior.stamps);
    route.validate(catalogue: catalogue, geo: geo, starting: true);
    return _submit('route:$serial', (next, events, revealed) {
      if (!identical(visible, prior)) throw StateError('Доставка изменилась');
      next['route'] = route.toJson();
      next['serial'] = serial;
      next['operations'] = <String, String>{};
      next['introductionPending'] = false;
      return next;
    });
  }

  Future<bool> startDelivery(
    int seed,
    Set<String> introduced, {
    bool knownWish = false,
  }) => _start(seed, introduced, knownWish: knownWish);
  Future<bool> startReview(
    int seed,
    Set<String> introduced, {
    bool knownWish = false,
  }) => _start(seed, introduced, knownWish: knownWish, review: true);

  bool get canPrepareSeries =>
      _active &&
      !loading &&
      !readOnly &&
      !saving &&
      !_submitting &&
      pending == null &&
      exposureReady &&
      !hasUnresolvedDisplay &&
      visible != null &&
      !visible!.hasActiveLegacy &&
      visible!.route?.current == null &&
      visible!.route?.answer == null;

  PreparedMailSeries prepareErrorsReview(int seed, Set<String> introduced) =>
      _preparePractice(seed, introduced, errorsOnly: true);

  PreparedMailSeries prepareReinforcement(int seed, Set<String> introduced) =>
      _preparePractice(seed, introduced, errorsOnly: false);

  PreparedMailSeries _preparePractice(
    int seed,
    Set<String> introduced, {
    required bool errorsOnly,
  }) {
    if (!canPrepareSeries) {
      throw StateError('Сначала завершите текущую серию/запись');
    }
    final prior = visible!;
    final serial = (prior.json['serial'] as int) + 1;
    final factory = MailRouteFactory(catalogue, geo: geo);
    final previous = (prior.json['recentRelations'] as List).cast<String>();
    final selection = errorsOnly
        ? factory.errorsReview(
            seed,
            serial,
            introduced,
            prior.queuedErrors,
            previous: previous,
            history: prior.questionHistory,
          )
        : factory.reinforcement(
            seed,
            serial,
            introduced,
            prior.marks,
            stamps: prior.stamps,
            errors: prior.queuedErrors,
            previous: previous,
            history: prior.questionHistory,
          );
    return PreparedMailSeries._(
      this,
      _raw,
      MailPracticeSelection(
        selection.route?.withAwardBaseline(prior.earned, prior.stamps),
        selection.emptyReason,
      ),
    );
  }

  Future<bool> startPreparedSeries(PreparedMailSeries prepared) {
    final route = prepared.route;
    if (!identical(prepared._owner, this) ||
        prepared._before != _raw ||
        !canPrepareSeries ||
        route == null) {
      return Future.value(false);
    }
    route.validate(catalogue: catalogue, geo: geo, starting: true);
    return _submit('route:${route.serial}', (next, events, revealed) {
      if (prepared._before != _raw) {
        throw StateError('Подготовленная серия устарела');
      }
      next['route'] = route.toJson();
      next['serial'] = route.serial;
      next['operations'] = <String, String>{};
      next['introductionPending'] = false;
      // Practice neither consumes nor invents a delivery wish.
      return next;
    });
  }

  Future<bool> _start(
    int seed,
    Set<String> introduced, {
    required bool knownWish,
    bool review = false,
  }) {
    final prior = visible;
    if (prior == null ||
        prior.hasActiveLegacy ||
        prior.route?.current != null ||
        prior.route?.answer != null) {
      return Future.value(false);
    }
    final nextSerial = (prior.json['serial'] as int) + 1;
    final factory = MailRouteFactory(catalogue, geo: geo);
    final route = review
        ? factory.review(
            seed,
            nextSerial,
            introduced,
            prior.marks,
            prior.queuedErrors,
            stamps: prior.stamps,
            wish: prior.wish,
            knownWish: knownWish,
            previous: (prior.json['recentRelations'] as List).cast<String>(),
          )
        : factory.delivery(
            seed,
            nextSerial,
            introduced,
            prior.earned,
            wish: prior.wish,
            knownWish: knownWish,
            previous: (prior.json['recentRelations'] as List).cast<String>(),
            introduction: prior.introductionPending,
            marks: prior.marks,
            errors: prior.queuedErrors,
            stamps: prior.stamps,
            history: prior.questionHistory,
          );
    route.validate(
      catalogue: catalogue,
      geo: geo,
      starting: true,
      earned: prior.earned,
    );
    return _submit('route:$nextSerial', (next, events, revealed) {
      if (next['wish'] != route.wish) throw StateError('Пожелание изменилось');
      next['route'] = route
          .withAwardBaseline(prior.earned, prior.stamps)
          .toJson();
      next['serial'] = nextSerial;
      next['wish'] = null;
      next['operations'] = <String, String>{}; // Previous route fully archived.
      next['introductionPending'] = false;
      return next;
    });
  }

  Future<bool> answer(
    String choice, {
    required String operationId,
    bool revealedAnswer = false,
    bool hintOpened = false,
  }) {
    if (operationId.isEmpty) return Future.value(false);
    final snapshot = visible;
    final route = snapshot?.route;
    if (route == null) {
      return _answerLegacy(
        choice,
        operationId: operationId,
        revealedAnswer: revealedAnswer,
      );
    }
    final task = route.current;
    if (task == null || !task.choices.contains(choice)) {
      return Future.value(false);
    }
    final key = '${route.serial}:${route.position}:$operationId';
    String makeProof(bool revealed) => jsonEncode({
      'task': task.toJson(),
      'choice': choice,
      'revealed': revealed,
      'hint': hintOpened,
    });
    if (route.answer != null &&
        (snapshot!.json['operations'] as Map)[key] !=
            makeProof(revealedAnswer)) {
      return Future.value(false);
    }
    return _submit(
      key,
      (next, events, revealed) {
        final proof = makeProof(revealed);
        final ops = (next['operations'] as Map).cast<String, dynamic>();
        if (ops.containsKey(key)) {
          if (ops[key] != proof) throw StateError('Конфликт operationId');
          return next;
        }
        if (ops.length >= 32) {
          throw StateError('Журнал активного маршрута переполнен');
        }
        final correct = choice == task.target;
        final marks = (next['marks'] as Map).cast<String, dynamic>();
        final earned = (next['earned'] as List).cast<String>();
        final dates = (next['awardDates'] as Map).cast<String, dynamic>();
        final stamps = (next['stamps'] as List).cast<String>();
        final errors = (next['queuedErrors'] as List).cast<String>();
        if (correct && !revealed) {
          errors.remove(task.key);
          if (task.isGeo) {
            // A materialized profile may contain source-verified wrong-only
            // peers. Only its owned target needs find rights; all four choices
            // must remain in that same verified full-prefix option pool.
            if (!geo.admitsTask(
              task.geoProfile ?? southAsiaMailProfile,
              task.target,
              task.choices,
              introduced: route.admitted,
            )) {
              throw StateError('Право выбора не подтверждено');
            }
            if (!stamps.contains(task.target)) {
              stamps.add(task.target);
              events.add(MailAwardEvent(stampId: task.target));
            }
          } else {
            marks[task.key] = (marks[task.key] ?? 0) + 1;
            errors.remove(task.key);
            if (!earned.contains(task.target) &&
                basicDirections.every(
                  (mode) => (marks['${task.target}:$mode'] ?? 0) > 0,
                )) {
              earned.add(task.target);
              dates[task.target] = clock().toUtc().toIso8601String();
              events.add(MailAwardEvent(postcardId: task.target));
            }
          }
        } else if (!errors.contains(task.key)) {
          errors.add(task.key);
        }
        next['route'] = route
            .step(
              answer: choice,
              correct: correct,
              receipt: {
                'key': key,
                'choice': choice,
                'revealed': revealed,
                'hint': hintOpened,
              },
            )
            .toJson();
        next['operations'] = {...ops, key: proof};
        appendMailQuestionHistory(
          next,
          MailAnsweredQuestion(task.key, key, correct, revealed),
        );
        return next;
      },
      taskKey: task.key,
      choice: choice,
      revealed: revealedAnswer,
      exposureSensitive: route.answer == null,
    );
  }

  Future<bool> next() {
    final route = visible?.route;
    if (route != null) {
      if (route.answer == null) return Future.value(false);
      return _submit('next:${route.serial}:${route.position}', (
        next,
        events,
        revealed,
      ) {
        final advanced = route.step(position: route.position + 1);
        next['route'] = advanced.toJson();
        next['recentRelations'] = [
          ...(next['recentRelations'] as List).cast<String>(),
          route.current!.target,
        ].reversed.take(2).toList().reversed.toList();
        _advanceExposureCursor(next, [route.current!.target]);
        return next;
      });
    }
    return _nextLegacy();
  }

  Future<bool> _answerLegacy(
    String choice, {
    required String operationId,
    required bool revealedAnswer,
  }) {
    final old = visible?.legacy;
    final session = old?.session;
    final round = session?.current;
    if (round == null || !round.options.contains(choice)) {
      return Future.value(false);
    }
    if (session!.answer != null) {
      final key = 'legacy:${session.seed}:${session.position}:$operationId';
      final roundEvidence =
          (session.opaque['rounds'] as List)[session.position];
      final proof = jsonEncode({
        'round': roundEvidence,
        'choice': choice,
        'revealed': revealedAnswer,
      });
      if (visible!.migration['legacyOperations']?[key] != proof) {
        return Future.value(false);
      }
      _lastEvents = const [];
      _notify();
      return Future.value(true);
    }
    return _submit(
      'legacy:${session.seed}:${session.position}:$operationId',
      (next, events, revealed) {
        final migration = (next['migration'] as Map).cast<String, dynamic>();
        final current = (migration['legacySession'] as Map)
            .cast<String, dynamic>();
        final correct = choice == round.target;
        migration['legacySession'] = {
          ...current,
          'answer': choice,
          'correct': correct,
        };
        final key = 'legacy:${session.seed}:${session.position}:$operationId';
        final evidence = (current['rounds'] as List)[session.position];
        (migration['legacyReceipts'] as List).add({
          'key': key,
          'round': evidence,
          'choice': choice,
          'revealed': revealed,
        });
        (migration['legacyOperations'] as Map)[key] = jsonEncode({
          'round': evidence,
          'choice': choice,
          'revealed': revealed,
        });
        final errors = (next['queuedErrors'] as List).cast<String>();
        final legacyLearned = (migration['legacyLearned'] as Map)
            .cast<String, dynamic>();
        final legacyErrors = (migration['legacyCurrentErrors'] as List)
            .cast<String>();
        if (correct) {
          legacyLearned[round.key] = (legacyLearned[round.key] ?? 0) + 1;
          legacyErrors.remove(round.key);
        } else if (!legacyErrors.contains(round.key)) {
          legacyErrors.add(round.key);
        }
        if (correct && !revealed && basicDirections.contains(round.mode)) {
          final marks = (next['marks'] as Map).cast<String, dynamic>();
          marks[round.key] = (marks[round.key] ?? 0) + 1;
          errors.remove(round.key);
          final earned = (next['earned'] as List).cast<String>();
          if (!earned.contains(round.target) &&
              basicDirections.every(
                (m) => (marks['${round.target}:$m'] ?? 0) > 0,
              )) {
            earned.add(round.target);
            (next['awardDates'] as Map)[round.target] = clock()
                .toUtc()
                .toIso8601String();
            events.add(MailAwardEvent(postcardId: round.target));
          }
        } else if (!correct &&
            !errors.contains(round.key) &&
            basicDirections.contains(round.mode)) {
          errors.add(round.key);
        }
        appendMailQuestionHistory(
          next,
          MailAnsweredQuestion(round.key, key, correct, revealed),
        );
        return next;
      },
      taskKey: round.key,
      choice: choice,
      revealed: revealedAnswer,
      exposureSensitive: true,
    );
  }

  Future<bool> _nextLegacy() {
    final session = visible?.legacy?.session;
    if (session == null || session.answer == null || session.current == null) {
      return Future.value(false);
    }
    return _submit('legacy-next:${session.seed}:${session.position}', (
      next,
      events,
      revealed,
    ) {
      final migration = (next['migration'] as Map).cast<String, dynamic>();
      final previous = (migration['legacySession'] as Map)
          .cast<String, dynamic>();
      final oldRounds = (previous['rounds'] as List).cast<Map>();
      var rounds = oldRounds
          .map((e) => Map<String, dynamic>.of(e.cast<String, dynamic>()))
          .toList();
      if (session.correct == false) {
        final factory = MailRoundFactory(catalogue);
        final retry = factory.make(
          session.current!.mode,
          session.current!.target,
          Random(session.seed ^ (session.position * 7919)),
          fromError: true,
        );
        final at = factory.retryIndex(
          session.rounds,
          session.current!.key,
          start: session.position + 3,
        );
        if (retry != null && at != null) {
          rounds.insert(at, retry.toJson());
          if (rounds.length > 10) rounds.removeLast();
        }
      }
      migration['legacySession'] = {
        ...previous,
        'rounds': rounds,
        'position': session.position + 1,
        'answer': null,
        'correct': null,
      };
      next['recentRelations'] = [
        ...(next['recentRelations'] as List).cast<String>(),
        session.current!.target,
      ].reversed.take(2).toList().reversed.toList();
      _advanceExposureCursor(
        next,
        session.current!.isGroup
            ? session.current!.options
            : [session.current!.target],
      );
      return next;
    });
  }

  /// Explicit user-confirmed editorial transition. Preserve immutable source,
  /// unknown current session and rewards; archive the active session separately.
  Future<bool> confirmLegacyTransition() {
    if (visible?.requiresTransition != true ||
        visible?.legacy?.session?.current == null ||
        visible?.route != null) {
      return Future.value(false);
    }
    return _submit('legacy-transition', (next, events, revealed) {
      final migration = (next['migration'] as Map).cast<String, dynamic>();
      migration['abandonedLegacySession'] = migration['legacySession'];
      migration['legacySession'] = null;
      migration['requiresTransition'] = false;
      return next;
    }, allowTransition: true);
  }

  /// Only a proven materialized route made unavailable by changed current
  /// editorial data/geo rights can be archived on explicit confirmation.
  Future<bool> confirmRouteTransition() {
    final route = visible?.route;
    if (route == null ||
        visible?.requiresTransition != true ||
        visible?.hasActiveLegacy == true) {
      return Future.value(false);
    }
    try {
      route.validate(catalogue: catalogue, geo: geo);
      return Future.value(false);
    } on MailEditorialUnavailable {
      return _submit('route-transition:${route.serial}', (
        next,
        events,
        revealed,
      ) {
        final archives = (next['archivedRoutes'] as List?)?.toList() ?? [];
        if (archives.length >= 16) {
          throw StateError('Архив переполнен');
        }
        archives.add({
          'route': next['route'],
          'operations': next['operations'],
        });
        next['archivedRoutes'] = archives;
        next['route'] = null;
        next['operations'] = <String, String>{};
        return next;
      }, allowTransition: true);
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
