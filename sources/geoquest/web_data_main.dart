import 'browser.dart';

import 'dart:js_interop';

import 'web_game_data.dart';

@JS('connectGeoData')
external void connectGeoData(JSFunction handler);

final adapter = WebGameData();
void main() {
  connectGeoData(
    ((
      JSString json,
    ) => adapter.request(json.toDart).then((v) => v.toJS).toJS).toJS,
  );
}
