import '../../browser.dart';
import 'dart:convert';



import '../../traveler_mail/mail_catalogue.dart';
import '../../traveler_mail/mail_progress.dart';
import '../../traveler_mail_packs/country_pack.dart';
import '../../progress_reset/progress_reset.dart';
import '../generator/mail_routes.dart';
import '../state/mail_state.dart';
import '../state/mail_exposure.dart';
import '../presentation/mail_models.dart';
import '../state/catalogue_history.dart';

/// Retain this exact nonvisual token from preparation to explicit start.
class MailSessionPreparation {
  MailSessionPreparation._(
    this.kind,
    this.series,
    this._owner,
    this._snapshot,
    this._rootBytes,
    this._exposureBytes,
    this._materialRevision,
    this._epoch,
  );
  final MailPracticeKind kind;
  final PreparedMailSeries series;
  final MailV2Controller _owner;
  final MailSnapshot _snapshot;
  final String _rootBytes, _exposureBytes;
  final int _materialRevision, _epoch;
  int get count => series.count;
  String? get emptyReason => series.emptyReason;
}

/// Projection of the release-time validators in web_map_index.dart.
/// No player state, stage grants or answers belong to this shared index.
class _MapIndex {
  _MapIndex(Map<String, dynamic> data, MailCatalogue catalogue)
    : show = Set.of((data['show'] as List).cast<String>()),
      find = Set.of((data['find'] as List).cast<String>()),
      places = {
        for (final entry in (data['places'] as Map).entries)
          entry.key as String: Set.of((entry.value as List).cast<String>()),
      } {
    final owners = data['owners'] as Map;
    if (data['version'] != catalogue.contentVersion ||
        owners.length != reviewedCountryPackForId.length ||
        !reviewedCountryPackForId.entries.every((e) =>
            owners[e.key] == e.value && catalogue.byId.containsKey(e.key))) {
      throw const FormatException('Версия карт не совпадает с каталогом.');
    }
    // Same exact prefixes as PackGeo.parse. Only previously introduced
    // countries in the player's actual stage may appear as distractors.
    final prefix = <String>{};
    for (final stage in catalogue.stages) {
      prefix.addAll(stage.countryIds);
      prefixes.add(Set.unmodifiable(prefix));
    }
  }
  final Set<String> show, find;
  final Map<String, Set<String>> places;
  final prefixes = <Set<String>>[];
}

class MailUiSession extends ChangeNotifier {
  MailUiSession({
    required this.loadCatalogue,
    required this.legacyStore,
    MailV2Store? v2Store,
    MailExposureStore? exposureStore,
  }) : v2Store = v2Store ?? DeviceMailV2Store(),
       exposureStore = exposureStore ?? DeviceMailExposureStore() {
    ready = reload();
  }

  late Future<void> ready;

  final Future<MailCatalogue> Function() loadCatalogue;
  _MapIndex? _index;
  final MailStore legacyStore;
  final MailV2Store v2Store;
  final MailExposureStore exposureStore;
  MailCatalogue? catalogue;
  final Map<String, PackSelection> _packs = {};
  MailGeoAdmission? _admissionSnapshot;
  bool _hasOutline(String id) => _index!.show.contains(id) ||
      _packs.containsKey(reviewedCountryPackForId[id]);

  MailV2Controller? controller;
  String? catalogueError, actionError;
  bool loading = true;
  bool _disposed = false;
  int _loadGeneration = 0;
  String? selected, groupCountry, groupFlag;
  final Set<String> matched = {};
  bool hint = false, expanded = false, postcardExpanded = false;
  String? _questionIdentity;
  int _practiceRequest = 0, _materialRevision = 0;
  int _practiceRevision = 0;

  /// Changes to readiness inputs, not rebuilds or preparation's own seed draw.
  int get practiceRevision => _practiceRevision;
  final int _sessionEpoch = ProgressResetBarrier.instance.epoch;
  MailPracticeKind? _practiceKind;
  MailSessionPreparation? _preparedPractice;
  Future<MailSessionPreparation?>? _practiceFuture;
  bool _preparingPractice = false;
  bool _startingPreparedPractice = false;
  bool get startingPreparedPractice => _startingPreparedPractice;
  String? _preparationReason;

  bool _validPreparation(MailSessionPreparation prepared) =>
      !_disposed &&
      !loading &&
      identical(controller, prepared._owner) &&
      identical(controller?.visible, prepared._snapshot) &&
      controller!.canPrepareSeries &&
      _materialRevision == prepared._materialRevision &&
      ProgressResetBarrier.instance.epoch == prepared._epoch &&
      _sessionEpoch == prepared._epoch;

  /// Pure getters: no seed draw, material load, storage write or auto-start.
  MailSessionPreparation? get practicePreparation =>
      _preparedPractice != null && _validPreparation(_preparedPractice!)
      ? _preparedPractice
      : null;
  MailPracticeReadiness get practiceReadiness {
    if (_preparingPractice) {
      return MailPracticeReadiness(
        MailPreparationState.loading,
        kind: _practiceKind,
      );
    }
    final prepared = practicePreparation;
    if (prepared != null) {
      return MailPracticeReadiness(
        prepared.count == 0
            ? MailPreparationState.empty
            : MailPreparationState.ready,
        kind: prepared.kind,
        count: prepared.count,
        reason: prepared.emptyReason,
      );
    }
    final reason = _preparedPractice != null
        ? 'progressChanged'
        : _preparationReason;
    return MailPracticeReadiness(
      reason == null
          ? MailPreparationState.idle
          : MailPreparationState.unavailable,
      kind: _practiceKind,
      reason: reason,
    );
  }

  void _invalidatePractice({String? reason}) {
    _practiceRevision++;
    _practiceRequest++;
    _preparedPractice = null;
    _preparingPractice = false;
    _preparationReason = reason;
  }

  Future<MailSessionPreparation?> prepareErrorsReview({int? seed}) =>
      _preparePractice(MailPracticeKind.errors, seed);
  Future<MailSessionPreparation?> prepareReinforcement({int? seed}) =>
      _preparePractice(MailPracticeKind.reinforcement, seed);

  Future<MailSessionPreparation?> _preparePractice(
    MailPracticeKind kind,
    int? seed,
  ) {
    final existing = practicePreparation;
    if (existing?.kind == kind) return Future.value(existing);
    if (_preparingPractice &&
        _practiceKind == kind &&
        _practiceFuture != null) {
      return _practiceFuture!;
    }
    final owner = controller, snapshot = controller?.visible;
    if (_disposed ||
        loading ||
        _sessionEpoch != ProgressResetBarrier.instance.epoch ||
        owner == null ||
        snapshot == null ||
        !owner.canPrepareSeries) {
      _invalidatePractice(reason: 'busy');
      _practiceKind = kind;
      changed();
      return Future.value(null);
    }
    final request = ++_practiceRequest;
    _preparedPractice = null;
    _preparationReason = null;
    _practiceKind = kind;
    _preparingPractice = true;
    changed();
    late final Future<MailSessionPreparation?> future;
    future = _materializePractice(owner, snapshot, kind, seed, request)
        .whenComplete(() {
          if (identical(_practiceFuture, future)) _practiceFuture = null;
          if (request == _practiceRequest) {
            _preparingPractice = false;
            changed();
          }
        });
    _practiceFuture = future;
    return future;
  }

  Future<MailSessionPreparation?> _materializePractice(
    MailV2Controller owner,
    MailSnapshot snapshot,
    MailPracticeKind kind,
    int? seed,
    int request,
  ) async {
    try {
      final admitted = introduced;
      _loadForIntroduced(admitted);
      if (_disposed ||
          _sessionEpoch != ProgressResetBarrier.instance.epoch ||
          request != _practiceRequest ||
          !identical(controller, owner) ||
          !identical(owner.visible, snapshot) ||
          !owner.canPrepareSeries) {
        return null;
      }

      // Read-only fingerprints also fence another retained root's changes.
      final rootBytes = await v2Store.load();
      final exposureBytes = await exposureStore.load();
      if (_disposed ||
          _sessionEpoch != ProgressResetBarrier.instance.epoch ||
          request != _practiceRequest ||
          !identical(owner.visible, snapshot) ||
          !owner.canPrepareSeries) {
        return null;
      }
      if (rootBytes == null ||
          exposureBytes == null ||
          jsonEncode(jsonDecode(rootBytes)) != jsonEncode(snapshot.json)) {
        _preparationReason = 'progressChanged';
        return null;
      }
      final journal = MailExposureJournal.parse(exposureBytes, {
        ...trustedHistoricalCountryIds,
        ...catalogue!.byId.keys,
      }, maxCursor: snapshot.json['exposureCursor'] as int);
      if (journal.owner != snapshot.json['exposureJournalId'] ||
          journal.tickets.isNotEmpty) {
        _preparationReason = 'unavailable';
        return null;
      }
      final actualSeed =
          seed ?? DateTime.now().microsecondsSinceEpoch & 0x7fffffff;
      final series = kind == MailPracticeKind.errors
          ? owner.prepareErrorsReview(actualSeed, admitted)
          : owner.prepareReinforcement(actualSeed, admitted);
      return _preparedPractice = MailSessionPreparation._(
        kind,
        series,
        owner,
        snapshot,
        rootBytes,
        exposureBytes,
        _materialRevision,
        _sessionEpoch,
      );
    } catch (_) {
      if (!_disposed && request == _practiceRequest) {
        _preparationReason = 'unavailable';
      }
      return null;
    }
  }

  Future<bool> startPreparedPractice(MailSessionPreparation prepared) async {
    if (_startingPreparedPractice ||
        !identical(prepared, _preparedPractice) ||
        !_validPreparation(prepared) ||
        prepared.count == 0) {
      return false;
    }
    _startingPreparedPractice = true;
    try {
      final root = await v2Store.load(), exposure = await exposureStore.load();
      if (!identical(prepared, _preparedPractice) ||
          !_validPreparation(prepared)) {
        return false;
      }
      if (root != prepared._rootBytes || exposure != prepared._exposureBytes) {
        _invalidatePractice(reason: 'progressChanged');
        changed();
        return false;
      }
      final ok = await prepared._owner.startPreparedSeries(prepared.series);
      if (!ok && prepared._owner.pending == null) {
        _invalidatePractice(reason: 'progressChanged');
      }
      changed();
      return ok;
    } catch (_) {
      _invalidatePractice(reason: 'unavailable');
      changed();
      return false;
    } finally {
      _startingPreparedPractice = false;
      changed();
    }
  }

  void _admitCountry(String id) {
    final packId = reviewedCountryPackForId[id];
    if (_disposed || _sessionEpoch != ProgressResetBarrier.instance.epoch ||
        packId == null || _packs.containsKey(packId)) return;
    _packs[packId] = PackSelection(packId, _index!.prefixes);
    _materialRevision++;
    _practiceRevision++;
    _admissionSnapshot = null;
    if (_preparedPractice != null) {
      _preparedPractice = null;
      _preparationReason = 'progressChanged';
    }
  }

  void _loadForIntroduced(Set<String> ids) {
    for (final id in ids) {
      _admitCountry(id);
    }
  }

  Future<void> _loadForSavedRoute() async {
    try {
      final raw = await v2Store.load();
      if (raw == null) return;
      final root = jsonDecode(raw);
      if (root is! Map<String, dynamic>) return;
      final route = root['route'];
      if (route is! Map<String, dynamic> || route['rounds'] is! List) return;
      for (final task in route['rounds'] as List) {
        if (task is Map<String, dynamic> &&
            task['mode'] == findCountryMode &&
            task['target'] is String) {
          final profile = task['regionProfile'];
          if (profile == null || profile == southAsiaMailProfile) continue;
          if (profile == japanStampProfile) {
            _loadForIntroduced(japanStampChoices.toSet());
            continue;
          }
          final target = task['target'] as String;
          final packet = profile == southAmerica01MailProfile
              ? 'south_america_01'
              : profile is String && profile.contains('/')
              ? profile.split('/').first
              : null;
          if (packet != null && reviewedCountryPackForId[target] == packet) {
            _admitCountry(target);
          }
        }
      }
    } catch (_) {
      // The authoritative controller, not this preload hint, must reject bad
      // saved bytes without falling back to a new route or to v1.
    }
  }

  MailGeoAdmission _verifiedAdmission() {
    if (_admissionSnapshot case final ready?) return ready;
    final bank = catalogue!;
    final all = bank.stages.expand((stage) => stage.countryIds).toSet();
    final asia = _index!.find;
    final japan = japanStampChoices.every(_hasOutline);
    final profiles = <String, Set<String>>{
      if (asia.isNotEmpty) southAsiaMailProfile: asia,
      if (japan) japanStampProfile: {'jpn'},
    };
    final options = <String, Set<String>>{
      if (asia.isNotEmpty) southAsiaMailProfile: asia,
      if (japan) japanStampProfile: japanStampChoices.toSet(),
    };
    final packetProfiles = <String, (PackSelection, PackMapProfile)>{};
    for (final pack in _packs.values) {
      for (final profile in PackMapProfile.values) {
        if (!pack.supports(profile)) continue;
        final pool = pack.candidates(all, profile: profile);
        if (pool.length < 4) continue;
        final owned = {
          for (final id in pool)
            if (pack.canFindFor(id, all, profile: profile)) id,
        };
        if (owned.isEmpty) continue;
        final name = pack.packId == 'south_america_01'
            ? southAmerica01MailProfile
            : '${pack.packId}/${profile.name}';
        profiles[name] = owned;
        options[name] = pool.toSet();
        packetProfiles[name] = (pack, profile);
      }
    }
    return _admissionSnapshot = MailGeoAdmission(
      show: {
        for (final id in bank.byId.keys)
          if (_hasOutline(id)) id,
      },
      find: profiles.values.expand((ids) => ids).toSet(),
      findProfiles: profiles,
      choiceProfiles: options,
      candidateProvider: (name, introduced) {
        if (name == southAsiaMailProfile) {
          return asia.where(introduced.contains).toList();
        }
        if (name == japanStampProfile && japan) {
          return japanStampChoices.where(introduced.contains).toList();
        }
        final entry = packetProfiles[name];
        return entry == null
            ? const []
            : entry.$1.candidates(introduced, profile: entry.$2);
      },
      places: _index!.places,
    );
  }

  void changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> reload() async {
    if (controller?.pending != null || controller?.saving == true) return;
    _invalidatePractice();
    final generation = ++_loadGeneration;
    _packs.clear();
    _admissionSnapshot = null;
    loading = true;
    catalogueError = null;
    actionError = null;
    changed();
    try {
      // Re-read the player's stores on every entry. Only immutable release
      // data may survive a change of route.
      final bank = catalogue ?? await loadCatalogue();
      if (_disposed || generation != _loadGeneration) return;
      catalogue = bank;
      _index ??= _MapIndex(jsonDecode(await rootBundle.loadString(
        'assets/traveler_mail_packs/admission.json',
      )) as Map<String, dynamic>, bank);
      if (_disposed || generation != _loadGeneration) return;
      _admitCountry('arg'); // first reviewed packet
      await _loadForSavedRoute();
      if (_disposed || generation != _loadGeneration) return;
      controller?.removeListener(_controllerChanged);
      controller?.dispose();
      controller = MailV2Controller(
        bank,
        legacyStore,
        v2Store: v2Store,
        exposureStore: exposureStore,
        geo: MailGeoAdmission(live: _verifiedAdmission),
      )..addListener(_controllerChanged);
      await controller!.load();
    } catch (_) {
      catalogueError =
          'Каталог недоступен. Проверьте офлайн-ресурсы и повторите загрузку.';
    } finally {
      if (!_disposed && generation == _loadGeneration) {
        loading = false;
        changed();
      }
    }
  }

  void _controllerChanged() {
    // Exposure ACK/failure and pending/save changes also invalidate readiness.
    _invalidatePractice(
      reason: _practiceKind == null ? null : 'progressChanged',
    );
    syncQuestion();
    changed();
  }

  String? get questionIdentity => controller?.currentQuestionId;

  void syncQuestion() {
    final identity = questionIdentity;
    if (identity == _questionIdentity) return;
    _questionIdentity = identity;
    selected = groupCountry = groupFlag = null;
    matched.clear();
    hint = expanded = postcardExpanded = false;
  }

  Future<MailDisplayReceipt?> prepareVisibleFact(
    String id, {
    required String view,
    bool capital = false,
    bool flag = false,
    bool mapLabel = false,
  }) async {
    final owner = controller;
    final question = owner?.currentQuestionId;
    final relation = capital
        ? 'capital'
        : flag
        ? 'flag'
        : mapLabel
        ? 'position'
        : null;
    if (owner == null || relation == null) return null;
    final receipt = await owner.prepareDisplay(id, relation, view);
    if (receipt == null ||
        _disposed ||
        !identical(controller, owner) ||
        question != owner.currentQuestionId) {
      if (receipt?.cancellable == true) await receipt!.cancel();
      if (!_disposed) {
        actionError = owner.exposureError ?? 'Билет показа не подтверждён.';
        changed();
      }
      return null;
    }
    actionError = null;
    return receipt;
  }

  bool get revealed => controller?.currentQuestionRevealed ?? false;

  /// Passive external display only. Does not start/answer/advance a mail route.
  /// The retained Home owner also adopts cold Mix tickets for explicit redisplay.
  Future<MailDisplayReceipt?> prepareMixFact(
    String id,
    String relation, {
    required String context,
    required String view,
  }) async {
    final owner = controller;
    if (_disposed || owner == null) return null;
    final receipt = await owner.prepareDisplay(
      id,
      relation,
      view,
      externalContext: context,
    );
    if (_disposed || !identical(controller, owner)) {
      if (receipt?.cancellable == true) await receipt!.cancel();
      return null;
    }
    return receipt;
  }

  void choose(String? value) {
    if (controller?.visible?.route?.answer != null ||
        controller?.visible?.legacy?.session?.answer != null ||
        controller?.saving == true ||
        controller?.pending != null) {
      return;
    }
    selected = value;
    changed();
  }

  Future<bool> submit(String choice) async {
    final owner = controller;
    if (owner == null ||
        owner.pending != null ||
        owner.saving ||
        owner.readOnly ||
        owner.visible?.route?.answer != null ||
        owner.visible?.legacy?.session?.answer != null) {
      return false;
    }
    final identity = questionIdentity;
    if (identity == null) return false;
    actionError = null;
    final ok = await owner.answer(
      choice,
      operationId: 'ui:$identity',
      revealedAnswer: revealed,
      hintOpened: hint,
    );
    if (!ok && owner.pending == null) {
      actionError = 'Не удалось подтвердить ответ. Результат не начислен.';
    }
    changed();
    return ok;
  }

  Future<bool> retry() async {
    final ok = await controller?.retrySave() ?? false;
    changed();
    return ok;
  }

  Future<bool> advance() async {
    actionError = null;
    final ok = await controller?.next() ?? false;
    if (!ok && controller?.pending == null) {
      actionError = 'Не удалось сохранить переход. Повторите попытку.';
    }
    changed();
    return ok;
  }

  Set<String> get introduced {
    final bank = catalogue;
    final snapshot = controller?.visible;
    if (bank == null || snapshot == null) return {};
    // An ACTIVE route keeps its proven admission, but the completed route's
    // prefix is not the admission for the next series. Advance by whole stages
    // only after the first stage's eligible postcards have actually been earned.
    final existing =
        snapshot.route?.current != null || snapshot.route?.answer != null
        ? snapshot.route?.admitted
        : null;
    if (existing != null) return existing;
    final stages = bank.stages;
    var prefix = <String>{};
    for (final stage in stages) {
      prefix = {...prefix, ...stage.countryIds};
      if (stage.countryIds.any(
        (id) =>
            bank.byId[id]?.readyToShip == true && !snapshot.earned.contains(id),
      )) {
        return prefix;
      }
    }
    return prefix;
  }

  Future<bool> startDestination(String id, {required bool stamp}) async {
    final owner = controller;
    final snapshot = owner?.visible;
    actionError = null;
    if (owner == null || snapshot == null || !owner.canPrepareSeries) {
      actionError = 'Сначала заверши текущую доставку.';
      return false;
    }
    try {
      if (stamp && id == 'jpn') {
        _loadForIntroduced(japanStampChoices.toSet());
      } else if (stamp) {
        _admitCountry(id);
      }
      if (_disposed || !identical(controller, owner) || !identical(owner.visible, snapshot)) {
        return false;
      }
      final seed = DateTime.now().microsecondsSinceEpoch & 0x7fffffff;
      final ok = await owner.startDestination(seed, id, stamp: stamp);
      if (!ok) actionError = owner.notice ?? 'Не удалось начать доставку.';
      return ok;
    } on InsufficientMailBank catch (e) {
      actionError = e.reason;
      return false;
    }
  }

  Future<bool> start({bool review = false}) async {
    final owner = controller;
    final snapshot = owner?.visible;
    if (owner == null ||
        snapshot == null ||
        owner.readOnly ||
        owner.pending != null) {
      return false;
    }
    actionError = null;
    try {
      final admitted = introduced;
      _loadForIntroduced(admitted);
      if (_disposed ||
          !identical(controller, owner) ||
          !identical(owner.visible, snapshot) ||
          owner.pending != null ||
          owner.saving) {
        return false;
      }
      final seed = DateTime.now().microsecondsSinceEpoch & 0x7fffffff;
      // A saved wish is selected from a named reference. On cold restart the
      // in-memory click is gone, but the persisted explicit wish still proves
      // the country was already known as a country (not its capital/flag).
      final known = snapshot.wish != null;
      final ok = review
          ? await owner.startReview(seed, admitted, knownWish: known)
          : await owner.startDelivery(seed, admitted, knownWish: known);
      if (!ok && owner.pending == null) {
        actionError = 'Не удалось начать маршрут. Попробуйте повторение или повторите сохранение.';
      }
      changed();
      return ok;
    } on InsufficientMailBank catch (e) {
      actionError = e.reason;
      changed();
      return false;
    } catch (_) {
      actionError = 'Проверенного маршрута пока нет. Попробуйте повторение.';
      changed();
      return false;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _invalidatePractice();
    ++_loadGeneration;
    controller?.removeListener(_controllerChanged);
    controller?.dispose();
    super.dispose();
  }
}
