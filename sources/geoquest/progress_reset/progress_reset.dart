import '../browser.dart';
import 'dart:async';




import '../atlas/view_controller.dart';
import '../challenges/challenge_progress.dart';
import '../challenges/legacy_quiz_progress.dart';
import '../progress.dart';
import '../quests/quest_progress.dart';
import '../traveler_mail/mail_progress.dart';
import '../traveler_mail_v2/state/mail_exposure.dart';
import '../voyages/state/voyage_store.dart';

/// A process-wide fence and operation lane shared by ALL service instances.
/// Admission closes the fence synchronously, before any preferences read. No
/// contender can reopen it while a prior operation or confirmed intent owns it.
class ProgressResetBarrier {
  ProgressResetBarrier._();
  static final instance = ProgressResetBarrier._();
  bool _paused = false;
  int _epoch = 0;
  int get epoch => _epoch;
  final Set<Future<void>> _pending = {};
  bool get paused => _paused;
  Future<void>? _tail;
  int _queued = 0;
  int _confirmationAdmissions = 0;
  Object? _owner;
  bool _hadIntent = false;
  bool _unknownMarkerObserved = false;
  bool _verifiedAllKeys = false;
  Future<void>? _confirmation;
  Object? _confirmationScope;

  Future<T> write<T>(Future<T> Function() operation, {required int epoch}) {
    if (_paused || epoch != _epoch) {
      return Future.error(StateError('Сброс прогресса выполняется'));
    }
    final result = Future.sync(operation);
    late final Future<void> settled;
    settled = result
        .then<void>((_) {}, onError: (Object _, StackTrace _) {})
        .whenComplete(() => _pending.remove(settled));
    _pending.add(settled);
    return result;
  }

  Future<void> _drain() async {
    while (_pending.isNotEmpty) {
      await Future.wait(_pending.toList());
    }
  }

  Future<T> _serial<T>(
    Object scope,
    Future<T> Function() body, {
    required bool confirmation,
  }) {
    // The write fence closes on admission, not after awaiting the lane. Only
    // real confirmations (or a validated recovery marker) invalidate models.
    _paused = true;
    if (confirmation) _epoch++;
    if (confirmation) _confirmationAdmissions++;
    _queued++;
    final previous = _tail;
    final release = Completer<void>();
    _tail = release.future;
    return () async {
      try {
        if (previous != null) await previous;
        if (_owner != null && !identical(_owner, scope)) {
          throw const ProgressResetTerminal(
            'Другая операция сброса не завершена. Игровые данные недоступны.',
          );
        }
        await _drain();
        return await body();
      } finally {
        _queued--;
        if (identical(_tail, release.future)) _tail = null;
        release.complete();
        if (_queued == 0 && _owner == null) _paused = false;
      }
    }();
  }

  Future<void> confirm(Object scope, Future<void> Function() body) {
    if (identical(_confirmationScope, scope) && _confirmation != null) {
      return _confirmation!;
    }
    final result = _serial(scope, body, confirmation: true);
    _confirmationScope = scope;
    _confirmation = result;
    result.then<void>(
      (_) {
        if (identical(_confirmation, result)) _confirmation = null;
      },
      onError: (Object _, StackTrace _) {
        if (identical(_confirmation, result)) _confirmation = null;
      },
    );
    return result;
  }

  Future<T> inspect<T>(Object scope, Future<T> Function() body) =>
      _serial(scope, body, confirmation: false);

  int get confirmationAdmissions => _confirmationAdmissions;
  Future<void> waitUntilIdle() async {
    while (true) {
      final tail = _tail;
      if (tail == null) return;
      await tail;
    }
  }

  void claim(Object scope) {
    if (_owner == null) {
      _owner = scope;
      _epoch++;
    } else if (!identical(_owner, scope)) {
      throw const ProgressResetTerminal('Другая операция сброса не завершена.');
    }
  }

  void verifiedIntent(Object scope) {
    claim(scope);
    _hadIntent = true;
  }

  bool get unknownMarkerObserved => _unknownMarkerObserved;
  void observedUnknownMarker(Object scope) {
    claim(scope);
    _unknownMarkerObserved = true;
  }

  bool get hadIntent => _hadIntent;
  bool get verifiedAllKeys => _verifiedAllKeys;
  void verifiedKeys(Object scope) {
    if (!identical(_owner, scope) || !_hadIntent) {
      throw StateError('Нет подтверждённой операции');
    }
    _verifiedAllKeys = true;
  }

  void finish(Object scope) {
    if (!identical(_owner, scope)) throw StateError('Нет владельца сброса');
    // A model constructed (and even loaded) while deletion was underway must
    // also be stale once the last key is gone, not only pre-confirmation models.
    if (_hadIntent) _epoch++;
    _owner = null;
    _hadIntent = false;
    _unknownMarkerObserved = false;
    _verifiedAllKeys = false;
    // _serial releases the fence only after queued operations have finished.
  }

  @visibleForTesting
  void resetForTest() {
    if (_queued != 0 || _pending.isNotEmpty) {
      throw StateError('Операция ещё выполняется');
    }
    _paused = false;
    _owner = null;
    _hadIntent = false;
    _unknownMarkerObserved = false;
    _verifiedAllKeys = false;
    _confirmation = null;
    _confirmationScope = null;
  }
}

class ProgressResetTerminal implements Exception {
  const ProgressResetTerminal(this.message);
  final String message;
  @override
  String toString() => message;
}

abstract class ProgressResetStorage {
  Future<Object?> read(String key);
  Future<void> writeIntent(String value);
  Future<void> remove(String key);
}

class DeviceProgressResetStorage implements ProgressResetStorage {
  static final Object scope = Object();
  Future<SharedPreferences> get _prefs => SharedPreferences.getInstance();
  @override
  Future<Object?> read(String key) async => (await _prefs).get(key);
  @override
  Future<void> writeIntent(String value) async {
    if (!await (await _prefs).setString(
      ProgressResetService.intentKey,
      value,
    )) {
      throw StateError('Намерение сброса не подтверждено');
    }
  }

  @override
  Future<void> remove(String key) async {
    if (!ProgressResetService.keys.contains(key) &&
        key != ProgressResetService.intentKey) {
      throw ArgumentError.value(key);
    }
    if (!await (await _prefs).remove(key)) {
      throw StateError('Удаление не подтверждено');
    }
  }
}

/// An intent exists ONLY after an explicit confirmation. Never infer consent
/// from absent profile, historical test marker, or an unknown marker value.
class ProgressResetService {
  ProgressResetService(this.storage, {ProgressResetBarrier? barrier})
    : barrier = barrier ?? ProgressResetBarrier.instance;
  final ProgressResetStorage storage;
  final ProgressResetBarrier barrier;
  Object get _scope => storage is DeviceProgressResetStorage
      ? DeviceProgressResetStorage.scope
      : storage;
  static const intentKey = 'geoquest.progress_reset.pending.v1';
  static const _intent = 'confirmed-all-progress-v1';
  static const keys = <String>[
    DeviceStore.key,
    DeviceQuestStore.key,
    DeviceChallengeStore.key,
    DeviceLegacyQuizStore.key,
    DeviceAtlasViewStore.key,
    DeviceMailStore.key,
    'geoquest.traveler_mail.v2',
    DeviceMailExposureStore.key,
    DeviceVoyageStore.key,
  ];
  Future<void> confirm() => barrier.confirm(_scope, _confirm);

  Future<void> _confirm() async {
    final marker = await storage.read(intentKey);
    if (barrier.unknownMarkerObserved) {
      throw const ProgressResetTerminal(
        'Неизвестный маркер уже обнаружен. Безопасное продолжение сброса невозможно.',
      );
    }
    if (marker != null && marker != _intent) {
      barrier.observedUnknownMarker(_scope);
      throw const ProgressResetTerminal(
        'Неизвестный маркер сброса. Данные не изменены.',
      );
    }
    if (marker == null) {
      if (barrier.hadIntent) {
        if (!barrier.verifiedAllKeys) {
          throw const ProgressResetTerminal(
            'Маркер подтверждённого сброса исчез до завершения.',
          );
        }
        barrier.finish(_scope);
        return;
      }
      barrier.claim(_scope);
      await storage.writeIntent(_intent);
      if (await storage.read(intentKey) != _intent) {
        throw StateError('Намерение сброса не подтверждено чтением');
      }
    }
    barrier.verifiedIntent(_scope);
    await _finish();
  }

  /// Called before any gameplay controller loads. Missing marker is a no-op;
  /// corrupt/unreadable markers fail closed without deleting a single key.
  Future<bool> resumeAtStartup() async {
    var recoveredAny = false;
    while (true) {
      var observedAdmissions = 0;
      final recovered = await barrier.inspect(_scope, () {
        observedAdmissions = barrier.confirmationAdmissions;
        return _inspect();
      });
      recoveredAny |= recovered;
      // A confirmation admitted while our marker read was pending may still
      // be queued behind us. Do not publish a root until it has finished.
      await barrier.waitUntilIdle();
      if (barrier.confirmationAdmissions == observedAdmissions) {
        return recoveredAny;
      }
    }
  }

  Future<bool> _inspect() async {
    try {
      final marker = await storage.read(intentKey);
      // A later absence (or even a manually replaced valid-looking value)
      // cannot prove that a previously unknown journal was authorized.
      if (barrier.unknownMarkerObserved) {
        throw const ProgressResetTerminal(
          'Неизвестный маркер уже обнаружен. Игровые данные остаются заблокированы.',
        );
      }
      if (marker == null) {
        if (barrier.hadIntent && !barrier.verifiedAllKeys) {
          throw const ProgressResetTerminal(
            'Маркер подтверждённого сброса исчез до завершения.',
          );
        }
        if (barrier.verifiedAllKeys) {
          barrier.finish(_scope);
          return true;
        }
        // A failed read/write before a verified intent never deleted anything.
        if (barrier._owner != null) barrier.finish(_scope);
        return false;
      }
      if (marker != _intent) {
        barrier.observedUnknownMarker(_scope);
        throw const ProgressResetTerminal(
          'Неизвестный маркер сброса. Данные не изменены.',
        );
      }
      barrier.verifiedIntent(_scope);
      await _finish();
      return true;
    } catch (_) {
      barrier.claim(
        _scope,
      ); // Do not expose gameplay after an unreadable marker.
      rethrow;
    }
  }

  Future<void> _finish() async {
    // Reads can race the journal even within this lane (platform/external
    // changes). Never use a single earlier check to authorize later removes.
    await _requireIntent();
    for (final key in keys) {
      if (await storage.read(key) != null) {
        await _requireIntent();
        await storage.remove(key);
        if (await storage.read(key) != null) {
          throw StateError('Ключ прогресса остался после удаления: $key');
        }
      }
    }
    await _requireIntent();
    // All three related keys must be absent after a partial reset, before the
    // final intent read or a new mail controller may be admitted.
    for (final key in [
      DeviceMailStore.key,
      'geoquest.traveler_mail.v2',
      DeviceMailExposureStore.key,
    ]) {
      if (await storage.read(key) != null) {
        throw StateError('Ключ прогресса остался после удаления: $key');
      }
    }
    // The verification reads themselves can race the confirmed intent. The
    // last journal check must be after them and immediately before admission.
    await _requireIntent();
    // No await between marking verified and our own journal removal. If the
    // final read fails or sees a changed marker, this flag stays false.
    barrier.verifiedKeys(_scope);
    await storage.remove(intentKey);
    final remaining = await storage.read(intentKey);
    if (remaining != null && remaining != _intent) {
      barrier.observedUnknownMarker(_scope);
      throw const ProgressResetTerminal(
        'Маркер сброса изменён при завершении. Игровые данные заблокированы.',
      );
    }
    if (remaining != null) {
      throw StateError('Операция сброса ещё не завершена');
    }
    barrier.finish(_scope);
  }

  Future<void> _requireIntent() async {
    final marker = await storage.read(intentKey);
    if (marker != null && marker != _intent) {
      barrier.observedUnknownMarker(_scope);
    }
    if (barrier.unknownMarkerObserved || marker != _intent) {
      throw const ProgressResetTerminal(
        'Маркер подтверждённого сброса исчез или повреждён. Игровые данные заблокированы.',
      );
    }
  }
}
