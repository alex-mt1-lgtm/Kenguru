import '../map_bank.dart';

/// A geographic location, not an administrative boundary or a raster image.
class AtlasNode {
  const AtlasNode(this.id, this.label, this.parentId, this.maps);

  final String id;
  final String label;
  final String? parentId;
  final List<BankMap> maps;
}

class AtlasHierarchy {
  AtlasHierarchy(MapBank bank) {
    final byRegion = <String, List<BankMap>>{};
    for (final map in bank.approved) {
      byRegion.putIfAbsent(map.region, () => []).add(map);
      _byMap[map.id] = map;
    }
    void add(String id, String label, String? parent) {
      _nodes[id] = AtlasNode(
        id,
        label,
        parent,
        List.unmodifiable(byRegion.remove(id) ?? <BankMap>[]),
      );
    }

    add('world', 'Мир', null);
    add('eurasia', 'Евразия', 'world');
    add('europe', 'Европа · часть Евразии', 'eurasia');
    add('asia', 'Азия · часть Евразии', 'eurasia');
    // Russia spans Europe and Asia; it is not a child of either part alone.
    add('russia', 'Россия · Европа и Азия', 'eurasia');
    add('east_european_plain', 'Восточно-Европейская равнина', 'russia');
    add('urals', 'Урал', 'russia');
    add('western_siberia', 'Западная Сибирь', 'russia');
    add('eastern_siberia', 'Восточная Сибирь', 'russia');
    add('far_east', 'Дальний Восток', 'russia');
    add('africa', 'Африка', 'world');
    add('north_america', 'Северная Америка', 'world');
    add('south_america', 'Южная Америка', 'world');
    add('australia', 'Австралия и Океания · охват карт', 'world');
    add('antarctica', 'Антарктида', 'world');
    // New approved regions stay accessible even before a curated tree update.
    for (final entry in byRegion.entries) {
      final id = 'other/${entry.key}';
      _nodes[id] = AtlasNode(
        id,
        'Другие карты: ${entry.value.first.title}',
        'world',
        List.unmodifiable(entry.value),
      );
    }
    for (final node in _nodes.values) {
      for (final map in node.maps) {
        _nodeByMap[map.id] = node;
      }
    }
  }

  final Map<String, AtlasNode> _nodes = {};
  final Map<String, AtlasNode> _nodeByMap = {};
  final Map<String, BankMap> _byMap = {};

  Iterable<AtlasNode> get nodes => _nodes.values;
  AtlasNode? node(String id) => _nodes[id];
  BankMap? map(String id) => _byMap[id];
  AtlasNode? nodeForMap(String id) => _nodeByMap[id];
  List<AtlasNode> children(String id) =>
      List.unmodifiable(_nodes.values.where((node) => node.parentId == id));

  /// Root-first breadcrumb, including the node itself; unknown IDs are rejected.
  List<AtlasNode> path(String id) {
    final path = <AtlasNode>[];
    final seen = <String>{};
    AtlasNode? current = _nodes[id];
    if (current == null) throw ArgumentError.value(id, 'id');
    while (current != null) {
      if (!seen.add(current.id)) throw StateError('Cycle in atlas hierarchy');
      path.add(current);
      current = current.parentId == null ? null : _nodes[current.parentId];
    }
    if (path.last.id != 'world') throw StateError('Orphan atlas node: $id');
    return List.unmodifiable(path.reversed);
  }
}
