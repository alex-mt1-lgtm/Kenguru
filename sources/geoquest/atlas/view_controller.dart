import '../browser.dart';
import 'dart:convert';




import '../map_bank.dart';
import '../progress_reset/progress_reset.dart';
import 'hierarchy.dart';

abstract class AtlasViewStore {
  Future<String?> load();
  Future<void> save(String value);
}

class DeviceAtlasViewStore implements AtlasViewStore {
  static const key = 'geoquest.atlas_view.v1';

  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);

  @override
  Future<void> save(String value) async {
    if (!await (await SharedPreferences.getInstance()).setString(key, value)) {
      throw StateError('Запись состояния атласа не подтверждена устройством');
    }
  }
}

/// Raster-relative center (0..1 on each axis) and zoom relative to image-fit.
/// Not geographic coordinates: never copy a camera between different rasters.
class NormalizedCamera {
  NormalizedCamera(this.x, this.y, this.scale) {
    if (!x.isFinite ||
        !y.isFinite ||
        !scale.isFinite ||
        x < 0 ||
        x > 1 ||
        y < 0 ||
        y > 1 ||
        scale < 1 ||
        scale > 16) {
      throw ArgumentError('Invalid normalized camera');
    }
  }

  final double x, y, scale;
}

/// Navigation belongs to this controller only. A reader scope has its own copy
/// of the selection and cameras and never writes the atlas preference key.
class AtlasViewController extends ChangeNotifier {
  AtlasViewController(MapBank bank, this.store)
    : bank = bank,
      hierarchy = AtlasHierarchy(bank),
      _selectedId = bank.initial.id;

  AtlasViewController.reader(AtlasViewController atlas)
    : bank = atlas.bank,
      hierarchy = atlas.hierarchy,
      store = null,
      _selectedId = atlas._selectedId {
    if (!atlas.ready || atlas._closed) {
      throw StateError('Load the atlas before opening a reader');
    }
    _cameras.addAll(atlas._cameras);
    ready = true;
  }

  final MapBank bank;
  final AtlasHierarchy hierarchy;
  final AtlasViewStore? store;
  final int _resetEpoch = ProgressResetBarrier.instance.epoch;
  String _selectedId;
  final Map<String, NormalizedCamera> _cameras = {};
  final Set<String> _touchedCameraIds = {};
  final List<String> _history = [];
  Future<void> _writes = Future<void>.value();
  Future<void>? _closeFuture;
  int _revision = 0;
  bool _closed = false;
  bool _disposed = false;
  bool _loading = false;

  bool ready = false;
  String? error;
  String? warning;
  BankMap get selectedMap => hierarchy.map(_selectedId)!;
  AtlasNode get selectedNode => hierarchy.nodeForMap(_selectedId)!;
  List<AtlasNode> get breadcrumbs => hierarchy.path(selectedNode.id);
  List<String> get availableKinds =>
      List.unmodifiable(selectedNode.maps.map((map) => map.kind).toSet());
  NormalizedCamera? camera(String mapId) => _cameras[mapId]; // null = image-fit
  bool get canBack => _history.isNotEmpty;

  void _notify() {
    if (!_closed) notifyListeners();
  }

  void _requireReady() {
    if (!ready || _closed) throw StateError('Atlas is not ready or is closed');
  }

  /// On malformed/unknown schema or read failure, keep the store untouched.
  /// Call retryLoad after fixing the error; editing is blocked meanwhile.
  Future<void> load() async {
    if (_closed || ready || _loading || store == null) return;
    _loading = true;
    error = null;
    _notify();
    try {
      final raw = await store!.load();
      if (_closed) return;
      if (raw != null) {
        final data = jsonDecode(raw);
        if (data is! Map<String, dynamic> ||
            data['schema'] != 1 ||
            data['selected'] is! String ||
            data['cameras'] is! Map<String, dynamic>) {
          throw const FormatException('Неподдерживаемое сохранение атласа');
        }
        warning = null;
        final savedId = data['selected'] as String;
        if (hierarchy.map(savedId) != null) {
          _selectedId = savedId;
        } else {
          warning = 'Сохранённая карта недоступна; показана начальная карта.';
        }
        final restored = <String, NormalizedCamera>{};
        for (final entry in (data['cameras'] as Map<String, dynamic>).entries) {
          final map = hierarchy.map(entry.key);
          final value = entry.value;
          if (map == null) continue;
          if (value is! Map<String, dynamic> ||
              value['asset'] != map.asset ||
              value['width'] != map.width ||
              value['height'] != map.height ||
              value['x'] is! num ||
              value['y'] is! num ||
              value['scale'] is! num) {
            warning =
                'Некоторые виды карт сброшены из-за изменения изображения.';
            continue;
          }
          try {
            restored[entry.key] = NormalizedCamera(
              (value['x'] as num).toDouble(),
              (value['y'] as num).toDouble(),
              (value['scale'] as num).toDouble(),
            );
          } on ArgumentError {
            warning = 'Некоторые сохранённые виды карт недействительны.';
          }
        }
        _cameras
          ..clear()
          ..addAll(restored);
      }
      ready = true;
      error = null;
    } catch (_) {
      error = 'Не удалось прочитать состояние атласа. Повторите загрузку; сохранение не изменено.';
    } finally {
      _loading = false;
      _notify();
    }
  }

  bool selectMap(String id) {
    _requireReady();
    if (hierarchy.map(id) == null) return false;
    if (_selectedId == id) return true;
    _history.add(_selectedId);
    _selectedId = id;
    _changed();
    return true;
  }

  /// Choose only a map actually present at this node. Prefer current kind,
  /// then physical (when present), then the first approved catalog entry.
  bool enterNode(String id) {
    _requireReady();
    final maps = hierarchy.node(id)?.maps;
    if (maps == null || maps.isEmpty) return false;
    final preferred = maps.where((map) => map.kind == selectedMap.kind);
    final physical = maps.where((map) => map.kind == 'physical');
    return selectMap(
      (preferred.isNotEmpty
              ? preferred.first
              : physical.isNotEmpty
              ? physical.first
              : maps.first)
          .id,
    );
  }

  /// Returns false if this kind does not exist for the SAME geographic node.
  bool switchKind(String kind) {
    _requireReady();
    for (final map in selectedNode.maps) {
      if (map.kind == kind) return selectMap(map.id);
    }
    return false;
  }

  bool jumpToAncestor(String id) {
    _requireReady();
    if (id == selectedNode.id || !breadcrumbs.any((node) => node.id == id)) {
      return false;
    }
    return enterNode(id);
  }

  bool back() {
    _requireReady();
    if (_history.isEmpty) return false;
    _selectedId = _history.removeLast();
    _changed();
    return true;
  }

  void setCamera(String mapId, NormalizedCamera? camera) {
    _requireReady();
    if (hierarchy.map(mapId) == null) throw ArgumentError.value(mapId, 'mapId');
    if (camera == null) {
      _cameras.remove(mapId);
    } else {
      _cameras[mapId] = camera;
    }
    if (store == null) _touchedCameraIds.add(mapId);
    _changed();
  }

  /// Only an explicit action imports the reader selection and camera edits.
  /// A reset imports image-fit; untouched atlas views are never overwritten.
  /// No cross-image camera transfer: each map retains its own center/scale.
  void adoptReader(AtlasViewController reader) {
    _requireReady();
    if (!identical(hierarchy, reader.hierarchy) ||
        reader._closed ||
        reader.store != null ||
        !reader.ready ||
        hierarchy.map(reader._selectedId) == null) {
      throw ArgumentError('Invalid reader scope');
    }
    for (final id in reader._touchedCameraIds) {
      final camera = reader._cameras[id];
      if (camera == null) {
        _cameras.remove(id);
      } else {
        _cameras[id] = camera;
      }
    }
    if (_selectedId != reader._selectedId) {
      _history.add(_selectedId);
      _selectedId = reader._selectedId;
    }
    _changed();
  }

  String _snapshot() => jsonEncode({
    'schema': 1,
    'selected': _selectedId,
    'cameras': {
      for (final entry in _cameras.entries)
        if (hierarchy.map(entry.key) case final map?)
          entry.key: {
            'asset': map.asset,
            'width': map.width,
            'height': map.height,
            'x': entry.value.x,
            'y': entry.value.y,
            'scale': entry.value.scale,
          },
    },
  });

  void _changed() {
    _notify();
    if (store != null) _enqueue();
  }

  void _enqueue() {
    final snapshot = _snapshot();
    final revision = ++_revision;
    // Serialize snapshots: a slow older write cannot overwrite the last one.
    // Failure is observable and does not stop subsequent writes or retrySave.
    _writes = _writes.then((_) async {
      try {
        await ProgressResetBarrier.instance.write(
          () => store!.save(snapshot),
          epoch: _resetEpoch,
        );
        if (revision == _revision) {
          error = null;
          _notify();
        }
      } catch (_) {
        if (revision == _revision) {
          error = 'Не удалось сохранить вид атласа. Повторите сохранение.';
          _notify();
        }
      }
    });
  }

  void retrySave() {
    _requireReady();
    if (store != null) _enqueue();
  }

  Future<void> flush() => _writes;

  /// Await before leaving the atlas. Concurrent callers await the same drain.
  Future<void> close() => _closeFuture ??= _drainAndDispose();

  Future<void> _drainAndDispose() async {
    _closed = true;
    await flush();
    dispose();
  }

  @override
  void dispose() {
    _closed = true;
    if (_disposed) return;
    _disposed = true;
    super.dispose();
    // If synchronous disposal is unavoidable, caller must await flush first.
  }
}
