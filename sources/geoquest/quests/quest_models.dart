import '../map_hint.dart';
import 'diagram_hint.dart';

enum FlowNode {
  baikal('baikal', 'Байкал'),
  angara('angara', 'Ангара'),
  yenisei('yenisei', 'Енисей');

  const FlowNode(this.id, this.label);
  final String id;
  final String label;
}

/// The water's direction, not a boat route or a multiple-choice slot.
class FlowChain {
  const FlowChain();
  static const cards = [FlowNode.yenisei, FlowNode.baikal, FlowNode.angara];
  static const correct = [FlowNode.baikal, FlowNode.angara, FlowNode.yenisei];

  String? firstError(List<FlowNode> order) {
    if (order.length != correct.length) return null;
    if (order.first != FlowNode.baikal) {
      return 'Начни с Байкала: на схеме Селенга впадает в озеро, а вода выходит из него.';
    }
    if (order[1] != FlowNode.angara) {
      return 'Проверь стрелку Байкал → ${order[1].label}: из озера вытекает Ангара.';
    }
    if (order[2] != FlowNode.yenisei) {
      return 'Проверь стрелку Ангара → ${order[2].label}: Ангара впадает в Енисей.';
    }
    return null;
  }
}

/// A card's evidence and its required visual materials are separate from the
/// answer. A question may require both a map and a diagram or several maps.
class QuestQuestion {
  const QuestQuestion(
    this.id,
    this.reference,
    this.prompt,
    this.options,
    this.correct,
    this.hint,
    this.explanation, {
    this.mapId,
    this.viewport,
    this.diagramId,
    this.additionalMapIds = const [],
    this.sourceUrls = const [],
    this.materialStatus,
    this.legacyPlaceId,
    this.flowChain,
    this.mapHints = const [],
    this.diagramHint,
  });
  final String id;
  final String reference;
  final String prompt;
  final List<String> options;
  final int correct;
  final String hint;
  final String explanation;
  final String? mapId;
  final String? diagramId;
  final List<String> additionalMapIds;
  final List<String> sourceUrls;
  final String? materialStatus;

  /// Optional old-atlas achievement for the four migrated signal questions.
  final String? legacyPlaceId;
  final FlowChain? flowChain;

  /// One optional original-raster marker per required sheet. Never inferred.
  final List<MapHint> mapHints;
  final DiagramHint? diagramHint;

  MapHint? hintFor(String id) {
    if (!requiredMapIds.contains(id)) return null;
    for (final hint in mapHints) {
      if (hint.validFor(id)) return hint;
    }
    return null;
  }

  /// Normalized (left, top, right, bottom) on the original unmodified raster.
  /// Null shows the whole original sheet, NOT an inferred crop.
  final List<double>? viewport;

  List<String> get requiredMapIds => [?mapId, ...additionalMapIds];
}

class QuestStory {
  const QuestStory(
    this.id,
    this.title,
    this.intro,
    this.dialogue,
    this.research,
    this.questions, {
    this.futureMaterial,
    this.placeLabel,
  });
  final String id;
  final String title;
  final String intro;
  final String dialogue;
  final String research;
  final List<QuestQuestion> questions;

  /// Editorial region label, separate from the reviewed narrative title.
  final String? placeLabel;
  String get displayTitle =>
      placeLabel == null ? title : '$placeLabel · $title';
  // Optional planning reference for details absent from the current map.
  final String? futureMaterial;
}
