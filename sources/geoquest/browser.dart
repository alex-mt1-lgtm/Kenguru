// Browser bindings for the non-visual Geoquest game models.
import 'dart:convert';
import 'dart:js_interop';

@JS('globalThis.scheduler')
external JSObject? get _scheduler;
@JS('globalThis.scheduler.yield')
external JSFunction? get _canYield;
@JS('globalThis.scheduler.yield')
external JSPromise<JSAny?> _resumeLater();

// Timers are clamped to at least 4 ms when nested. On supported browsers,
// explicitly yield to input and rendering between batches of new tasks.
Future<void> yieldToBrowser() async {
  if (_scheduler != null && _canYield != null) {
    await _resumeLater().toDart;
  } else {
    await Future<void>.delayed(Duration.zero);
  }
}

@JS('geoRead')
external String? readKey(String name);
@JS('geoWrite')
external void writeKey(String name, String? value);
@JS('geoShortName')
external String shortName(String name);
@JS('geoAsset')
external JSPromise<JSString> fetchAsset(String path);

// Retain the original shared_preferences_web encoding and guest keys.
@JS('JSON.parse')
external String _parseString(String source);
@JS('JSON.stringify')
external String _encodeString(String value);

class SharedPreferences {
  static Future<SharedPreferences> getInstance() async => SharedPreferences();
  Future<void> reload() async {}
  Object? get(String k) {
    final v = readKey('flutter.$k');
    return v == null ? null : jsonDecode(v);
  }

  String? getString(String k) {
    final v = readKey('flutter.$k');
    return v == null ? null : _parseString(v);
  }
  bool containsKey(String k) => readKey('flutter.$k') != null;
  Future<bool> setString(String k, String v) async {
    writeKey('flutter.$k', _encodeString(v));
    return true;
  }

  Future<bool> setBool(String k, bool v) async {
    writeKey('flutter.$k', jsonEncode(v));
    return true;
  }

  Future<bool> remove(String k) async {
    writeKey('flutter.$k', null);
    return true;
  }
}

class AssetBundle {
  Future<String> loadString(String path, {bool cache = true}) async =>
      (await fetchAsset(path).toDart).toDart;
}

final rootBundle = AssetBundle();
const kIsWeb = true;
const visibleForTesting = Object();
Future<R> compute<T, R>(R Function(T) f, T v, {String? debugLabel}) async =>
    f(v);

class ChangeNotifier {
  final _listeners = <void Function()>{};
  void addListener(void Function() f) => _listeners.add(f);
  void removeListener(void Function() f) => _listeners.remove(f);
  void notifyListeners() {
    for (final f in _listeners.toList()) {
      f();
    }
  }

  void dispose() => _listeners.clear();
}

class Offset {
  final double dx, dy;
  const Offset(this.dx, this.dy);
  @override
  bool operator ==(Object other) =>
      other is Offset && other.dx == dx && other.dy == dy;
  @override
  int get hashCode => Object.hash(dx, dy);
  static const zero = Offset(0, 0);
  Rect operator &(Size size) =>
      Rect.fromLTRB(dx, dy, dx + size.width, dy + size.height);
}

class Size {
  final double width, height;
  const Size(this.width, this.height);
  Offset center(Offset o) => Offset(o.dx + width / 2, o.dy + height / 2);
}

class Rect {
  final double left, top, right, bottom;
  const Rect.fromLTRB(this.left, this.top, this.right, this.bottom);
  factory Rect.fromCenter({
    required Offset center,
    required double width,
    required double height,
  }) => Rect.fromLTRB(
    center.dx - width / 2,
    center.dy - height / 2,
    center.dx + width / 2,
    center.dy + height / 2,
  );
  double get width => right - left;
  double get height => bottom - top;
}

class Color {
  final int value;
  const Color(this.value);
}
