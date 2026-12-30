// Build-time only. Run the original validators once per release, including
// imported outlines, verified points, profile pools and source revisions.
import 'dart:convert';
import 'dart:js_interop';
import 'traveler_mail_packs/country_pack.dart';
import 'traveler_mail_v2/geo/regional_geo.dart';

@JS('saveIndex')
external void saveIndex(String json);

Future<void> main() async {
  final region = await RegionalGeo.load();
  final loader = CountryPackMaterialCache();
  final first = await loader.load('south_america_01');
  final bank = first.catalogue;
  final owners = <String, String>{};
  for (final id in reviewedCountryPackIds) {
    final pack = await loader.load(id);
    for (final country in pack.geo.packCountryIds) {
      if (pack.geo.outline(country) == null ||
          reviewedCountryPackForId[country] != id ||
          owners.containsKey(country)) {
        throw FormatException('Missing or ambiguous outline: $country');
      }
      owners[country] = id;
    }
  }
  if (owners.length != 195) throw FormatException('Incomplete map index');
  saveIndex(jsonEncode({
    'version': bank.contentVersion,
    'owners': owners,
    'show': bank.byId.keys.where(region.showCountry).toList(),
    'find': bank.byId.keys.where(region.findCountry).toList(),
    'places': {
      for (final c in bank.countries)
        if (c.capitals.any((p) => region.showPlace(c.id, p.id)))
          c.id: [for (final p in c.capitals) if (region.showPlace(c.id, p.id)) p.id],
    },
  }));
}
