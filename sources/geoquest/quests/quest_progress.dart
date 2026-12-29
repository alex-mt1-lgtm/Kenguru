import '../browser.dart';
import 'dart:async';
import 'dart:convert';




import '../progress.dart';
import '../progress_reset/progress_reset.dart';
import 'quest_content.dart';

class FlowDraft {
  FlowDraft(List<FlowNode> order) : order = List.unmodifiable(order);
  final List<FlowNode> order;

  static FlowDraft parse(Object? value) {
    if (value is! Map ||
        value.length != 2 ||
        value['at'] != 'b2_v2' ||
        value['order'] is! List) {
      throw const FormatException('Invalid flow draft');
    }
    final ids = value['order'] as List;
    if (ids.length > 3) throw const FormatException('Long flow draft');
    final order = <FlowNode>[];
    for (final id in ids) {
      if (id is! String) throw const FormatException('Invalid flow ID');
      final matches = FlowNode.values.where((node) => node.id == id);
      if (matches.length != 1 || order.contains(matches.single)) {
        throw const FormatException('Unknown or repeated flow ID');
      }
      order.add(matches.single);
    }
    return FlowDraft(order);
  }

  Map<String, Object> toJson() => {
    'at': 'b2_v2',
    'order': [for (final node in order) node.id],
  };
}

abstract class QuestStore {
  Future<String?> load();
  Future<void> save(String json);
}

class DeviceQuestStore implements QuestStore {
  static const key = 'geoquest.quests.v1';
  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String json) async {
    if (!await (await SharedPreferences.getInstance()).setString(key, json)) {
      throw StateError('Запись не подтверждена устройством');
    }
  }
}

class QuestCheckpoint {
  const QuestCheckpoint({
    this.step = -1,
    this.completed = false,
    this.flowDraft,
  });
  // -1 = introduction; length = finished research page.
  final int step;
  // Earned completion survives a replay; replay does not award another stamp.
  final bool completed;
  final FlowDraft? flowDraft;
}

// v1 card ids retain the original migration: affected stories restart, but
// earned completions survive. Only a known v2 id for the *current unanswered*
// question may resume at the same index after a v3 question edit.
const _previousQuestions = <String, List<String>>{
  'baikal': ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'],
  'karelia': ['k1', 'k2', 'k3', 'k4', 'k5'],
  'kamchatka': ['m1', 'm2', 'm3', 'm4', 'm5'],
  'iceland': ['i1', 'i2', 'i3', 'i4', 'i5'],
};

class _QuestWriteConflict implements Exception {}

class QuestProgress extends ChangeNotifier {
  // DeviceQuestStore instances share one physical preferences key; injected
  // stores sharing the same object also share a lane. Keep a disposed writer in
  // the lane until its in-flight save finishes before any new root reads.
  static final _storeTails = Expando<Future<void>>('quest save lane');
  static final Object _deviceStoreKey = Object();

  QuestProgress(this.store, {this.legacyAtlasProgress});
  final QuestStore store;
  final int _resetEpoch = ProgressResetBarrier.instance.epoch;
  final AtlasProgress? legacyAtlasProgress;
  final Map<String, QuestCheckpoint> _states = {};
  // Unknown IDs and unrecognized known checkpoints are both opaque until the
  // player explicitly replaces that story's checkpoint.
  Map<String, dynamic> _opaqueCheckpoints = {};
  final Set<String> _unrecognizedStories = {};
  bool loading = true;
  bool saving = false;
  bool readOnly = true;
  String? error;
  bool _disposed = false;
  Future<void> Function()? _pending;
  bool pendingIsDraft = false;
  Future<void>? _reading;
  String? _confirmedRaw;

  Future<T> _serial<T>(Future<T> Function() operation) async {
    final key = store is DeviceQuestStore ? _deviceStoreKey : store;
    final previous = _storeTails[key];
    final release = Completer<void>();
    final tail = release.future;
    _storeTails[key] = tail;
    try {
      if (previous != null) await previous;
      return await operation();
    } finally {
      if (identical(_storeTails[key], tail)) _storeTails[key] = null;
      release.complete();
    }
  }

  QuestCheckpoint state(QuestStory story) =>
      _states[story.id] ?? const QuestCheckpoint();

  bool needsRepair(QuestStory story) => _unrecognizedStories.contains(story.id);

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> load() {
    if (saving || _pending != null) return Future.value();
    return _reading ??= _load().whenComplete(() => _reading = null);
  }

  Future<bool> retryLoad() async {
    if (!readOnly || loading || saving || _pending != null) return false;
    await load();
    return !readOnly;
  }

  Future<void> _load() => _serial(_loadInLane);

  Future<void> _loadInLane() async {
    loading = true;
    _changed();
    var hadSignalEntry = false;
    try {
      final atlas = legacyAtlasProgress;
      if (atlas != null && atlas.readOnly && atlas.error == null) {
        await atlas.load();
      }
      final raw = await store.load();
      final restored = <String, QuestCheckpoint>{};
      final opaque = <String, dynamic>{};
      final unrecognized = <String>{};
      String? notice;
      if (raw != null) {
        final decoded = jsonDecode(raw);
        if (decoded is! Map ||
            decoded['schema'] != questPackVersion ||
            decoded['quests'] is! Map) {
          throw const FormatException('Unsupported quest save');
        }
        final quests = decoded['quests'] as Map;
        for (final key in quests.keys) {
          if (key is! String) throw const FormatException('Invalid quest ID');
          final entry = quests[key];
          if (entry is Map && entry.containsKey('flowDraft')) {
            if (key != 'baikal' ||
                entry['step'] is! int ||
                entry['step'] != 1 ||
                entry['at'] != 'b2_v2' ||
                entry['completed'] is! bool) {
              throw const FormatException('Foreign flow draft');
            }
            FlowDraft.parse(entry['flowDraft']);
          }
          if (!questStories.any((story) => story.id == key)) {
            opaque[key] = entry;
          }
        }
        hadSignalEntry = quests.containsKey('signal_ocean');
        var updatedQuest = false;
        for (final story in questStories) {
          final entry = quests[story.id];
          if (!quests.containsKey(story.id)) continue;
          if (entry is! Map) {
            opaque[story.id] = entry;
            unrecognized.add(story.id);
            continue;
          }
          final step = entry['step'];
          final completed = entry['completed'];
          // Anchoring to the question id avoids resuming at a different question
          // if content is reordered. Obsolete/malformed entries reset safely.
          final expected =
              step is int && step >= 0 && step < story.questions.length
              ? story.questions[step].id
              : step == -1
              ? 'intro'
              : step == story.questions.length
              ? 'research'
              : null;
          if (completed is bool &&
              expected != null &&
              (entry['at'] == expected ||
                  step is int &&
                      step >= 0 &&
                      step < story.questions.length &&
                      story.questions[step].id.endsWith('_v3') &&
                      entry['at'] ==
                          story.questions[step].id.replaceFirst(
                            '_v3',
                            '_v2',
                          )) &&
              (step != story.questions.length || completed)) {
            restored[story.id] = QuestCheckpoint(
              step: step as int,
              completed: completed,
              flowDraft: entry.containsKey('flowDraft')
                  ? FlowDraft.parse(entry['flowDraft'])
                  : null,
            );
          } else if (completed is bool &&
              step is int &&
              step >= 0 &&
              step < story.questions.length &&
              _previousQuestions[story.id]?.elementAt(step) == entry['at']) {
            restored[story.id] = QuestCheckpoint(completed: completed);
            updatedQuest = true;
          } else {
            opaque[story.id] = entry;
            unrecognized.add(story.id);
          }
        }
        if (updatedQuest) {
          notice = 'Задания обновились: начатые квесты начнутся сначала. Уже завершённые останутся завершёнными.';
        }
      }
      if (_disposed) return;
      _confirmedRaw = raw;
      _states
        ..clear()
        ..addAll(restored);
      _opaqueCheckpoints = opaque;
      _unrecognizedStories
        ..clear()
        ..addAll(unrecognized);
      error = notice;
      readOnly = false;
      if (legacyAtlasProgress != null) {
        await _reconcileSignal(hadSignalEntry: hadSignalEntry);
      }
    } catch (_) {
      readOnly = true;
      error = 'Не удалось прочитать сохранение квестов. Запись отключена, чтобы не стереть прежний прогресс. Повторите чтение.';
      if (_states.isEmpty && legacyAtlasProgress?.stamp == true) {
        // Visible evidence from the independent, successfully read atlas is
        // not permission to replace an unreadable quest save.
        _states['signal_ocean'] = QuestCheckpoint(
          step: questStories.last.questions.length,
          completed: true,
        );
      }
    } finally {
      loading = false;
      _changed();
    }
  }

  Future<void> _reconcileSignal({required bool hadSignalEntry}) async {
    final signal = questStories.last;
    final atlas = legacyAtlasProgress!;
    if (signal.id != 'signal_ocean') throw StateError('Signal must be last');
    // An unreadable atlas cannot prove an absent stamp; defer cross-store
    // reconciliation until its own retry confirms the saved value.
    if (atlas.readOnly) return;
    if (atlas.stamp && !_states.containsKey(signal.id)) {
      final earned = QuestCheckpoint(
        step: signal.questions.length,
        completed: true,
      );
      _states[signal.id] = earned;
      if (hadSignalEntry) {
        // A present but invalid checkpoint may be an interrupted replay. The
        // atlas stamp proves completion, not its intended step. Show the earned
        // research page without replacing the original quest-save bytes.
        error =
            '${error == null ? '' : '$error '}'
            'Квест завершён ранее; повреждённый шаг сигнала не перезаписан. '
            'Пройдите историю снова, чтобы сохранить новый шаг.';
      } else {
        try {
          // Only the absent signal entry is added; existing checkpoints survive.
          final snapshot = _snapshot(_states);
          await ProgressResetBarrier.instance.write(
            () => store.save(snapshot),
            epoch: _resetEpoch,
          );
          _confirmedRaw = snapshot;
        } catch (_) {
          // The old stamp is still durable and remains visible in memory. A
          // later confirmed quest write retries this checkpoint with all states.
          error = 'Квест завершён ранее, но запись восстановленного шага сигнала не подтверждена. Повторите вход или пройдите историю снова, чтобы повторить запись.';
        }
      }
    }
    if (state(signal).completed) await _awardLegacyStamp();
  }

  Future<void> _awardLegacyStamp() async {
    final atlas = legacyAtlasProgress;
    if (atlas == null || atlas.stamp) return;
    if (!await atlas.awardStamp()) {
      error = atlas.readOnly
          ? 'Квест завершён и сохранён, но связанные данные атласа не прочитаны. Повторите чтение атласа на главном экране.'
          : 'Квест завершён и сохранён, но связанные данные атласа не удалось записать. Проверьте память устройства и повторите вход.';
    }
  }

  String _snapshot(Map<String, QuestCheckpoint> states) => jsonEncode({
    'schema': questPackVersion,
    'quests': {
      ..._opaqueCheckpoints,
      for (final story in questStories)
        if (states.containsKey(story.id) &&
            (!needsRepair(story) || states[story.id] != _states[story.id]))
          story.id: {
            'step': states[story.id]!.step,
            'at': states[story.id]!.step == -1
                ? 'intro'
                : states[story.id]!.step == story.questions.length
                ? 'research'
                : story.questions[states[story.id]!.step].id,
            'completed': states[story.id]!.completed,
            if (states[story.id]!.flowDraft case final draft?)
              'flowDraft': draft.toJson(),
          },
    },
  });

  Future<void> _writeSnapshot(String snapshot) => _serial(() async {
    // Checking inside the lane protects a controller loaded before another
    // root's write. An unchanged document retains the exact pending snapshot
    // across an ordinary failed save/retry; a changed one must be reloaded.
    if (await store.load() != _confirmedRaw) throw _QuestWriteConflict();
    await ProgressResetBarrier.instance.write(
      () => store.save(snapshot),
      epoch: _resetEpoch,
    );
    _confirmedRaw = snapshot;
  });

  // Transactional: UI and completion change only after a confirmed write.
  // While a write is pending, further transitions are rejected (not queued).
  Future<bool> move(
    QuestStory story,
    int from,
    int to, {
    int? webRoute,
    Object? selectedRivers,
  }) async {
    // The web map already supplies the lake. Check only the two rivers
    // the pupil chose, at the step where that edition asks the question.
    if (story.id == 'baikal') {
      if (webRoute != null && webRoute != 11 && webRoute != 12) return false;
      final riverStep = webRoute == 12 ? 4 : 1;
      if (from == riverStep && to == from + 1) {
        if (webRoute == null) {
          if (!_isCorrectFlow(state(story).flowDraft?.order)) return false;
        } else if (selectedRivers is! List ||
            selectedRivers.length != 2 ||
            selectedRivers[0] != 'angara' ||
            selectedRivers[1] != 'yenisei') {
          return false;
        }
      }
    }
    if (loading ||
        _reading != null ||
        readOnly ||
        saving ||
        _pending != null ||
        _disposed ||
        state(story).step != from ||
        to < 0 ||
        to > story.questions.length ||
        !(from == -1 && to == 0 ||
            from >= 0 && to == from + 1 ||
            from == story.questions.length && to == 0)) {
      return false;
    }
    final next = Map<String, QuestCheckpoint>.of(_states);
    next[story.id] = QuestCheckpoint(
      step: to,
      completed: state(story).completed || to == story.questions.length,
    );
    final snapshot = _snapshot(next);
    pendingIsDraft = false;
    _pending = () async {
      await _writeSnapshot(snapshot);
      _opaqueCheckpoints.remove(story.id);
      _unrecognizedStories.remove(story.id);
      _states
        ..clear()
        ..addAll(next);
      if (story.id == 'signal_ocean' && to == story.questions.length) {
        await _awardLegacyStamp();
      }
    };
    return retrySave();
  }

  bool _isCorrectFlow(List<FlowNode>? order) =>
      order != null &&
      order.length == FlowChain.correct.length &&
      List.generate(
        order.length,
        (i) => order[i] == FlowChain.correct[i],
      ).every((correct) => correct);

  /// Persist exactly one arrangement; no new tap is accepted until confirmed.
  Future<bool> saveFlowDraft(QuestStory story, List<FlowNode> order) async {
    if (story.id != 'baikal' ||
        story.questions[1].flowChain == null ||
        state(story).step != 1 ||
        loading ||
        _reading != null ||
        readOnly ||
        saving ||
        _pending != null ||
        _disposed ||
        order.length > 3 ||
        order.toSet().length != order.length) {
      return false;
    }
    final draft = FlowDraft(order);
    final next = Map<String, QuestCheckpoint>.of(_states);
    next[story.id] = QuestCheckpoint(
      step: 1,
      completed: state(story).completed,
      flowDraft: draft,
    );
    final snapshot = _snapshot(next);
    pendingIsDraft = true;
    _pending = () async {
      await _writeSnapshot(snapshot);
      _opaqueCheckpoints.remove(story.id);
      _unrecognizedStories.remove(story.id);
      if (_disposed) return;
      _states
        ..clear()
        ..addAll(next);
    };
    return retrySave();
  }

  Future<bool> retrySave() async {
    // A load can be queued behind another controller's writer before loading
    // flips to true. Never prepare or submit from that stale presentation.
    if (loading ||
        _reading != null ||
        readOnly ||
        saving ||
        _pending == null ||
        _disposed) {
      return false;
    }
    saving = true;
    error = null;
    _changed();
    try {
      await _pending!();
      _pending = null;
      pendingIsDraft = false;
      return true;
    } on _QuestWriteConflict {
      // The old whole-document snapshot cannot be retried against another
      // controller's confirmed changes. Discard only this pending operation;
      // retryLoad re-reads the new document before offering any new action.
      _pending = null;
      pendingIsDraft = false;
      readOnly = true;
      error = 'Сохранение квестов изменилось в другом окне. Этот шаг не записан; повторите чтение квестов перед новой попыткой.';
      return false;
    } catch (_) {
      error = 'Не удалось сохранить квест: изменение не сохранено. Проверьте память устройства и повторите запись.';
      return false;
    } finally {
      saving = false;
      _changed();
    }
  }

  bool get hasPendingSave => _pending != null;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
