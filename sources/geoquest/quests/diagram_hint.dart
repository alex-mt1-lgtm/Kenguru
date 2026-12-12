/// Editorial, per-diagram targets. A target is an element of the existing
/// drawing, never an answer option or a rectangle around the entire diagram.
class DiagramHint {
  const DiagramHint(this.target);
  final String target;

  static DiagramHint? parse(Object? raw, String? diagramId) {
    if (raw is! Map<String, dynamic> ||
        raw.length != 1 ||
        raw['target'] is! String ||
        !supports(diagramId, raw['target'] as String)) {
      return null;
    }
    return DiagramHint(raw['target'] as String);
  }

  static bool supports(String? diagramId, String target) =>
      targets[diagramId]?.contains(target) ?? false;

  /// Only reviewed mappings are registered. Add a renderer branch AND a test
  /// before extending this table; unknown targets silently fall back to text.
  static const targets = <String, Set<String>>{
    'b2_v2': {'baikal_angara'},
    'b3_v2': {'inlet_7'},
    'b5_v2': {'ice_bubbles'},
    'k4_v2': {'known_scratches'},
    'k5_v2': {'erratic_boulder'},
    'm4_v2': {'ground_heat_arrow'},
    'i2_v2': {'snowfall_arrows'},
    'i4_v2': {'eruption_arrow'},
    'amazonia_04_v1': {'a_b'},
    'ural_04_v1': {'west_220', 'ridge_920'},
    'volga_delta_04_v1': {'input_12', 'branch_7'},
    'andes_03_v1': {'west_1200', 'east_240'},
    'andes_04_v1': {'windward_rise'},
    'amazonia_03_v1': {'creek_link'},
    'panama_04_v1': {'canal_2200', 'detour_7000'},
    'panama_03_v1': {'rain_to_lake'},
  };
}
