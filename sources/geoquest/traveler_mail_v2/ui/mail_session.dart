import '../../browser.dart';
import 'dart:convert';



import '../../traveler_mail/mail_catalogue.dart';
import '../../traveler_mail/mail_progress.dart';
import '../../traveler_mail_packs/country_pack.dart';
import '../../progress_reset/progress_reset.dart';
import '../../mail_redesign_probe/geo/probe_data.dart' show ProbeCountry;
import '../generator/mail_routes.dart';
import '../geo/regional_geo.dart';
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

/// Owned by Home (not a page). A standalone old route gets precisely the same
/// adapter, but owns its instance until that route is disposed.
class MailUiSession extends ChangeNotifier {
  MailUiSession({
    required this.loadCatalogue,
    required this.legacyStore,
    MailV2Store? v2Store,
    MailExposureStore? exposureStore,
    Future<RegionalGeo> Function()? loadGeo,
    Future<CountryPack> Function()? loadPack,
    Future<CountryPack> Function(String packId)? loadPackById,
    this.onMapTiming,
  }) : firstPackOnly = loadPack != null && loadPackById == null,
       v2Store = v2Store ?? DeviceMailV2Store(),
       exposureStore = exposureStore ?? DeviceMailExposureStore(),
       loadGeo = loadGeo ?? RegionalGeo.load {
    this.loadPack = loadPack ?? () => _materialCache.load('south_america_01');
    this.loadPackById =
        loadPackById ??
        (loadPack == null
            ? _materialCache.load
            : (id) => Future.error(StateError('Packet $id not injected')));
    ready = reload();
  }

  late Future<void> ready;

  final Future<MailCatalogue> Function() loadCatalogue;
  final Future<RegionalGeo> Function() loadGeo;
  late final Future<CountryPack> Function() loadPack;
  late final Future<CountryPack> Function(String packId) loadPackById;
  final void Function(String stage, int microseconds)? onMapTiming;
  late final _materialCache = CountryPackMaterialCache(onTiming: onMapTiming);

  /// Existing injected packet-01 fixtures must not silently read device/root
  /// assets for additional countries absent from their test bundle.
  final bool firstPackOnly;
  final MailStore legacyStore;
  final MailV2Store v2Store;
  final MailExposureStore exposureStore;
  MailCatalogue? catalogue;
  RegionalGeo? geo;
  CountryPack? pack;
  final Map<String, CountryPack> _packs = {};
  final Map<String, Future<CountryPack?>> _loadingPacks = {};
  final Map<String, String> packErrors = {};
  MailGeoAdmission? _admissionSnapshot;
  CountryPack? packForCountry(String id) =>
      _packs[reviewedCountryPackForId[id]];
  CountryPack? packForProfile(String profile) {
    if (profile == southAmerica01MailProfile) return _packs['south_america_01'];
    final slash = profile.indexOf('/');
    return slash < 0 ? null : _packs[profile.substring(0, slash)];
  }

  PackMapProfile? mapProfile(String profile) {
    final pack = packForProfile(profile);
    if (pack == null) return null;
    if (profile == southAmerica01MailProfile) {
      return PackMapProfile.southAmerica;
    }
    final slash = profile.indexOf('/');
    if (slash < 0) return null;
    for (final candidate in PackMapProfile.values) {
      if (candidate.name == profile.substring(slash + 1) &&
          pack.geo.supports(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  MailV2Controller? controller;
  String? catalogueError, geoError, packError, actionError;
  ProbeCountry? countryOutline(String id) =>
      geo?.countryOutline(id) ?? packForCountry(id)?.geo.outline(id);
  bool loading = true;
  bool _disposed = false;
  int _loadGeneration = 0;
  Object _mapMaterialOwner = Object();

  /// Read-only lifetime fence for reference caches/prefetch; not an ACK/grant.
  Object get mapMaterialOwner => _mapMaterialOwner;
  bool get mapMaterialCurrent =>
      !_disposed && _sessionEpoch == ProgressResetBarrier.instance.epoch;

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
      await _loadForIntroduced(admitted);
      if (_disposed ||
          _sessionEpoch != ProgressResetBarrier.instance.epoch ||
          request != _practiceRequest ||
          !identical(controller, owner) ||
          !identical(owner.visible, snapshot) ||
          !owner.canPrepareSeries) {
        return null;
      }
      final neededPacks = {
        for (final id in admitted)
          if (!firstPackOnly ||
              reviewedCountryPackForId[id] == 'south_america_01')
            reviewedCountryPackForId[id],
      };
      if (packErrors.keys.any(neededPacks.contains)) {
        _preparationReason = 'materialsUnavailable';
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

  Future<CountryPack?> ensureCountryMaterial(String countryId) async {
    final packId = reviewedCountryPackForId[countryId];
    if (!mapMaterialCurrent ||
        packId == null ||
        catalogue?.contentVersion != 'complete-v2') {
      return null;
    }
    return _ensurePack(packId, countryId);
  }

  Future<void> retryFailedPacks() async {
    final failed = packErrors.keys.toList();
    for (final packId in failed) {
      final countryId = reviewedCountryPackForId.entries
          .firstWhere((entry) => entry.value == packId)
          .key;
      await _ensurePack(packId, countryId, retry: true);
    }
    // Reconstruct a formerly unavailable saved route only if no immutable
    // pending answer could be lost; an ordinary Atlas detour keeps its owner.
    if (controller?.readOnly == true &&
        controller?.visible?.requiresTransition == true &&
        controller?.pending == null) {
      await reload();
    }
  }

  Future<CountryPack?> _ensurePack(
    String packId,
    String countryId, {
    bool retry = false,
  }) async {
    if (!mapMaterialCurrent) return null;
    final materialOwner = _mapMaterialOwner;
    final sourceCatalogue = catalogue;
    bool current() =>
        mapMaterialCurrent &&
        identical(materialOwner, _mapMaterialOwner) &&
        identical(sourceCatalogue, catalogue);
    if (_packs[packId] case final cached?) return cached;
    if (!retry && packErrors.containsKey(packId)) return null;
    Future<CountryPack?> read() async {
      try {
        final loaded = packId == 'south_america_01'
            ? await loadPack()
            : await loadPackById(packId);
        final bank = catalogue;
        if (loaded.packId != packId ||
            bank == null ||
            loaded.catalogue.contentVersion != bank.contentVersion ||
            loaded.catalogue.byId.keys
                .toSet()
                .difference(bank.byId.keys.toSet())
                .isNotEmpty ||
            reviewedCountryPackForId[countryId] != packId) {
          throw const FormatException('Packet catalogue, ID or owner differs');
        }
        if (!current()) return null;
        if (current()) {
          _packs[packId] = loaded;
          _materialRevision++;
          _practiceRevision++;
          if (_preparedPractice != null) {
            _preparedPractice = null;
            _preparationReason = 'progressChanged';
          }
          _admissionSnapshot = null;
          packErrors.remove(packId);
          if (packId == 'south_america_01') pack = loaded;
          packError = packErrors.isEmpty
              ? null
              : 'Материалы ${packErrors.keys.join(', ')} недоступны. Повторите загрузку.';
          changed();
        }
        return loaded;
      } catch (_) {
        if (current()) {
          packErrors[packId] = 'Недоступен пакет $packId';
          packError =
              'Материалы ${packErrors.keys.join(', ')} недоступны. Повторите загрузку.';
          changed();
        }
        return null;
      }
    }

    final pending = _loadingPacks.putIfAbsent(packId, read);
    try {
      return await pending;
    } finally {
      if (identical(_loadingPacks[packId], pending)) {
        _loadingPacks.remove(packId);
      }
    }
  }

  Future<void> _loadForIntroduced(Set<String> ids) async {
    if (catalogue?.contentVersion != 'complete-v2') return;
    for (final id in ids) {
      if (_disposed) return;
      if (firstPackOnly && reviewedCountryPackForId[id] != 'south_america_01') {
        continue;
      }
      await ensureCountryMaterial(id);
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
            await _loadForIntroduced(japanStampChoices.toSet());
            continue;
          }
          final target = task['target'] as String;
          final packet = profile == southAmerica01MailProfile
              ? 'south_america_01'
              : profile is String && profile.contains('/')
              ? profile.split('/').first
              : null;
          if (packet != null && reviewedCountryPackForId[target] == packet) {
            await _ensurePack(packet, target);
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
    final asia = {
      for (final id in regionalCandidateIds)
        if (geo?.findCountry(id) == true) id,
    };
    final japan = japanStampChoices.every((id) => countryOutline(id) != null);
    final profiles = <String, Set<String>>{
      if (asia.isNotEmpty) southAsiaMailProfile: asia,
      if (japan) japanStampProfile: {'jpn'},
    };
    final options = <String, Set<String>>{
      if (asia.isNotEmpty) southAsiaMailProfile: asia,
      if (japan) japanStampProfile: japanStampChoices.toSet(),
    };
    final packetProfiles = <String, (CountryPack, PackMapProfile)>{};
    for (final pack in _packs.values) {
      for (final profile in PackMapProfile.values) {
        if (!pack.geo.supports(profile)) continue;
        final pool = pack.geo.candidates(all, profile: profile);
        if (pool.length < 4) continue;
        final owned = {
          for (final id in pool)
            if (pack.geo.canFindFor(id, all, profile: profile)) id,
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
          if (geo?.showCountry(id) == true || packForCountry(id) != null) id,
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
            : entry.$1.geo.candidates(introduced, profile: entry.$2);
      },
      places: {
        for (final country in bank.countries)
          if (geo != null)
            country.id: {
              for (final place in country.capitals)
                if (geo!.showPlace(country.id, place.id)) place.id,
            },
      },
    );
  }

  void changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> reload() async {
    if (controller?.pending != null || controller?.saving == true) return;
    _invalidatePractice();
    final generation = ++_loadGeneration;
    _mapMaterialOwner = Object();
    _materialCache.invalidate();
    _packs.clear();
    _loadingPacks.clear();
    packErrors.clear();
    pack = null;
    loading = true;
    catalogueError = null;
    geoError = null;
    packError = null;
    actionError = null;
    changed();
    try {
      final bank = await loadCatalogue();
      if (_disposed || generation != _loadGeneration) return;
      catalogue = bank;
      // The read-only reference does not depend on geometry or save I/O.
      changed();
      try {
        geo = await loadGeo();
      } catch (_) {
        geo = null;
        geoError = 'Карта недоступна. Задания на карте отключены.';
      }
      _admissionSnapshot = null;
      if (bank.contentVersion == 'complete-v2' &&
          bank.countries.length == 195) {
        // Preserve the accepted first-packet startup behaviour. Other packs
        // are validated only for a saved route, introduced prefix, or a real
        // reference/album row that the learner actually opens.
        await _ensurePack('south_america_01', 'arg', retry: true);
        await _loadForSavedRoute();
      } else {
        // Older injected catalogues retain their own reference/legacy rules;
        // a complete-v2-only packet does not claim their editorial IDs.
        pack = null;
        _packs.clear();
        _admissionSnapshot = null;
      }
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
        await _loadForIntroduced(japanStampChoices.toSet());
      } else if (stamp) {
        await ensureCountryMaterial(id);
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
      await _loadForIntroduced(admitted);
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
    _mapMaterialOwner = Object();
    _materialCache.invalidate();
    _invalidatePractice();
    ++_loadGeneration;
    controller?.removeListener(_controllerChanged);
    controller?.dispose();
    super.dispose();
  }
}
