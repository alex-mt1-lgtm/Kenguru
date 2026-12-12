import '../../browser.dart';


/// Raw access to ONE namespace. Null means absent only after a successful read.
/// Adapters must return wrong-type values unchanged and propagate read errors.
abstract interface class VoyageStore {
  /// Stable reference identity shared by all adapters for the same backing key.
  /// Independent in-memory stores must use independent scopes.
  Object get scope;
  Future<Object?> read();
  Future<bool> write(String value);
}

final class DeviceVoyageStore implements VoyageStore {
  DeviceVoyageStore({Future<SharedPreferences> Function()? preferences})
    : _preferences = preferences ?? SharedPreferences.getInstance;

  static const key = 'geoquest.voyages.v1';
  static final Object _deviceScope = Object();
  final Future<SharedPreferences> Function() _preferences;

  @override
  Object get scope => _deviceScope;

  @override
  Future<Object?> read() async {
    final preferences = await _preferences();
    // A failed setString can still change the plugin's local cache. Reload also
    // makes the conflict check observe platform writes, not an old cached value.
    await preferences.reload();
    return preferences.get(key);
  }

  @override
  Future<bool> write(String value) async =>
      (await _preferences()).setString(key, value);
}
