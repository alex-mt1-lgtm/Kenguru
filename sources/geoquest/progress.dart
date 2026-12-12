import 'browser.dart';
import 'dart:convert';




import 'catalog.dart';
import 'progress_reset/progress_reset.dart';

abstract class ProgressStore {
  Future<String?> load();
  Future<void> save(String json);
}

class DeviceStore implements ProgressStore {
  static const key = 'geoquest.progress.v1';
  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String json) async {
    final ok = await (await SharedPreferences.getInstance()).setString(
      key,
      json,
    );
    if (!ok) throw StateError('Запись не подтверждена устройством');
  }
}

class AtlasProgress extends ChangeNotifier {
  AtlasProgress(this.store);
  final ProgressStore store;
  final int _resetEpoch = ProgressResetBarrier.instance.epoch;
  int get resetEpoch => _resetEpoch;
  final Set<String> visited = {};
  final Set<String> known = {};
  bool stamp = false;
  // An absent value is a valid new atlas only after a successful device read.
  bool readOnly = true;
  bool loading = false;
  String? error;
  Future<void> _writes = Future.value();
  Future<void>? _reading;
  bool _disposed = false;

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> load() =>
      _reading ??= _load().whenComplete(() => _reading = null);

  Future<void> _load() async {
    loading = true;
    _changed();
    // Never replace a newer confirmed write with a late read.
    await _writes;
    try {
      final value = await store.load();
      final data = value == null ? null : jsonDecode(value);
      // Only an absent preference is a new atlas. JSON `null`, a different
      // root, or a partial/wrongly typed v1 snapshot must remain read-only:
      // every v1 writer includes all three fields. Unknown IDs inside valid
      // lists can still be filtered without discarding the rest of the save.
      if (value != null &&
          (data is! Map<String, dynamic> ||
              data['schema'] != 1 ||
              data['visited'] is! List ||
              data['known'] is! List ||
              data['stamp'] is! bool)) {
        throw const FormatException('Unsupported atlas save');
      }
      final valid = places.map((p) => p.id).toSet();
      Set<String> read(dynamic list) => list is List
          ? list.whereType<String>().where(valid.contains).toSet()
          : {};
      visited
        ..clear()
        ..addAll(read(data?['visited']));
      known
        ..clear()
        ..addAll(read(data?['known']));
      stamp = data?['stamp'] == true;
      readOnly = false;
      error = null;
    } catch (_) {
      readOnly = true;
      error = 'Не удалось прочитать сохранение атласа. Запись отключена, чтобы не стереть прежний прогресс. Повторите чтение.';
    } finally {
      loading = false;
      _changed();
    }
  }

  Future<bool> retryLoad() async {
    if (!readOnly || loading) return false;
    await load();
    return !readOnly;
  }

  Future<bool> markVisited(String id) => _persist(id: id, field: 'visited');

  Future<bool> markCorrect(String id) => _persist(id: id, field: 'known');

  Future<bool> awardStamp() => _persist(field: 'stamp');

  Future<bool> _persist({String? id, required String field}) {
    if (readOnly || loading || (id != null && !places.any((p) => p.id == id))) {
      return Future.value(false);
    }
    final result = _writes.then((_) async {
      final nextVisited = Set<String>.of(visited);
      final nextKnown = Set<String>.of(known);
      var nextStamp = stamp;
      final changed = switch (field) {
        'visited' => nextVisited.add(id!),
        'known' => nextKnown.add(id!),
        _ => !nextStamp,
      };
      if (!changed) return true;
      if (field == 'stamp') nextStamp = true;
      try {
        await ProgressResetBarrier.instance.write(
          () => store.save(
            jsonEncode({
              'schema': 1,
              'visited': nextVisited.toList()..sort(),
              'known': nextKnown.toList()..sort(),
              'stamp': nextStamp,
            }),
          ),
          epoch: _resetEpoch,
        );
        visited
          ..clear()
          ..addAll(nextVisited);
        known
          ..clear()
          ..addAll(nextKnown);
        stamp = nextStamp;
        error = null;
        _changed();
        return true;
      } catch (_) {
        error = 'Не удалось сохранить атлас. Отметка не зачтена; проверьте память устройства и повторите действие.';
        _changed();
        return false;
      }
    });
    _writes = result.then((_) {});
    return result;
  }

  Future<void> get settled => _writes;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
