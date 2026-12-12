import '../browser.dart';
import 'dart:convert';





import '../atlas/view_controller.dart';
import '../challenges/challenge_progress.dart';
import '../challenges/legacy_quiz_progress.dart';
import '../progress.dart';
import '../quests/quest_progress.dart';

enum AddressingMode { boy, girl, neutral }

class PlayerProfile {
  const PlayerProfile(this.name, this.mode);
  final String name;
  final AddressingMode mode;

  static String normalizeName(String input) {
    // Flutter's characters iterator counts user-visible grapheme clusters,
    // including emoji and combining marks, rather than UTF-16 code units.
    return shortName(input
        .trim()
        .replaceAll(RegExp(r'\s+'), ' ')
);
  }

  String encode() => jsonEncode({
    'schema': 1,
    'setupDone': true,
    'name': name,
    'addressing': mode.name,
  });

  static PlayerProfile decode(Object raw) {
    if (raw is! String) throw const FormatException('Invalid profile value');
    final data = jsonDecode(raw);
    if (data is! Map<String, dynamic> ||
        data['schema'] != 1 ||
        data['setupDone'] != true ||
        data['name'] is! String ||
        data['addressing'] is! String) {
      throw const FormatException('Unknown profile schema');
    }
    final name = data['name'] as String;
    if (normalizeName(name) != name) {
      throw const FormatException('Invalid profile name');
    }
    final mode = AddressingMode.values.where(
      (m) => m.name == data['addressing'],
    );
    if (mode.length != 1) {
      throw const FormatException('Unknown addressing mode');
    }
    return PlayerProfile(name, mode.single);
  }
}

/// Historical v8 test-reset keys (retained for compatibility; never deleted at startup).
const oldTestProgressKeys = <String>[
  DeviceStore.key,
  DeviceQuestStore.key,
  DeviceChallengeStore.key,
  DeviceLegacyQuizStore.key,
  DeviceAtlasViewStore.key,
];

abstract class PlayerProfileStorage {
  Future<Object?> readProfile();
  Future<void> writeProfile(String value);
  Future<Object?> readResetMarker();
  Future<void> removeOldKey(String key);
  Future<void> markResetDone();
}

class DevicePlayerProfileStorage implements PlayerProfileStorage {
  static const profileKey = 'geoquest.player_profile.v1';
  static const resetKey = 'geoquest.player_profile.test_reset_v8';

  Future<SharedPreferences> get _prefs => SharedPreferences.getInstance();

  @override
  Future<Object?> readProfile() async => (await _prefs).get(profileKey);
  @override
  Future<Object?> readResetMarker() async => (await _prefs).get(resetKey);
  @override
  Future<void> writeProfile(String value) async {
    if (!await (await _prefs).setString(profileKey, value)) {
      throw StateError('Запись профиля не подтверждена');
    }
  }

  @override
  Future<void> removeOldKey(String key) async {
    if (!oldTestProgressKeys.contains(key)) throw ArgumentError.value(key);
    if (!await (await _prefs).remove(key)) {
      throw StateError('Удаление тестового прогресса не подтверждено');
    }
  }

  @override
  Future<void> markResetDone() async {
    if (!await (await _prefs).setBool(resetKey, true)) {
      throw StateError('Отметка сброса не подтверждена');
    }
  }
}

/// Reads the local profile without ever deleting gameplay progress. The old
/// test-reset marker is historical metadata, not permission for a new wipe.
class PlayerProfileService extends ChangeNotifier {
  PlayerProfileService(this.storage);
  PlayerProfileService.testReady()
    : storage = DevicePlayerProfileStorage(),
      profile = const PlayerProfile('', AddressingMode.neutral),
      initialized = true;
  final PlayerProfileStorage storage;
  PlayerProfile? profile;
  bool initialized = false;
  Future<void>? _initializing;
  Future<void>? _saving;
  bool _disposed = false;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  /// [isActive] prevents a removed app root from starting a marker write.
  Future<void> initialize({bool Function()? isActive}) {
    if (_disposed) return Future.error(StateError('Профиль закрыт'));
    return _initializing ??= _initialize(isActive)
        .whenComplete(() => _initializing = null);
  }

  bool _active(bool Function()? isActive) =>
      !_disposed && (isActive == null || isActive());

  Future<void> _initialize(bool Function()? isActive) async {
    final raw = await storage.readProfile();
    if (!_active(isActive)) return;
    // An unreadable or unknown profile is NEVER treated as an empty profile.
    final decoded = raw == null ? null : PlayerProfile.decode(raw);
    final marker = await storage.readResetMarker();
    if (!_active(isActive)) return;
    if (marker != null && marker != true && marker != false) {
      throw const FormatException('Invalid reset marker');
    }
    // A valid profile already proves setup happened; neither a missing marker
    // nor a missing profile can justify deleting game data. A marker write is
    // safe in either case, including a fresh install with no game keys.
    if (marker != true) await storage.markResetDone();
    if (!_active(isActive)) return;
    profile = decoded;
    initialized = true;
    notifyListeners();
  }

  Future<void> save(String name, AddressingMode mode) {
    if (_disposed) return Future.error(StateError('Профиль закрыт'));
    if (!initialized) {
      return Future.error(StateError('Профиль ещё не прочитан'));
    }
    // Reject ALL concurrent requests, including duplicates. In particular,
    // another editor must never observe A's confirmation as B's success.
    if (_saving != null) {
      return Future.error(StateError('Сохранение профиля ещё выполняется'));
    }
    final next = PlayerProfile(PlayerProfile.normalizeName(name), mode);
    return _saving = _save(next).whenComplete(() => _saving = null);
  }

  Future<void> _save(PlayerProfile next) async {
    await storage.writeProfile(next.encode());
    if (_disposed) return;
    profile = next;
    notifyListeners();
  }
}
