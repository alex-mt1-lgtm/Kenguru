import '../browser.dart';
import 'dart:async';
import 'dart:convert';
import 'dart:math';




import 'challenge_bank.dart';
import '../progress_reset/progress_reset.dart';

abstract class ChallengeStore {
  Future<String?> load();
  Future<void> save(String json);
}

class DeviceChallengeStore implements ChallengeStore {
  static const key = 'geoquest.challenges.v1';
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

/// The pack and unified-Mix owners serialize the same physical JSON key.
class ChallengeWriteLane {
  static final _tails = Expando<Future<void>>('challenge lane');
  static final _device = Object();
  static Future<T> run<T>(
    ChallengeStore store,
    Future<T> Function() body,
  ) async {
    final key = store is DeviceChallengeStore ? _device : store;
    final previous = _tails[key], release = Completer<void>();
    _tails[key] = release.future;
    try {
      if (previous != null) await previous;
      return await body();
    } finally {
      if (identical(_tails[key], release.future)) _tails[key] = null;
      release.complete();
    }
  }
}

class PackCheckpoint {
  const PackCheckpoint(
    this.order,
    this.index,
    this.answer,
    this.hint,
    this.completed,
  );
  final List<String> order;
  final int index;
  final String? answer;
  final bool hint, completed;
  bool get finished => index == order.length;
  String? get currentId => finished ? null : order[index];
  Map<String, Object?> toJson() => {
    'order': order,
    'index': index,
    'answer': answer,
    'hint': hint,
    'completed': completed,
  };
}

class MixCheckpoint {
  const MixCheckpoint(
    this.order,
    this.index,
    this.seen,
    this.streak,
    this.reason,
    this.wrongAnswer,
  );
  final List<String> order;
  final int index, streak;
  final Set<String> seen;
  final String? reason, wrongAnswer;
  String? get currentId =>
      reason == null && index < order.length ? order[index] : null;
  Map<String, Object?> toJson() => {
    'order': order,
    'index': index,
    'seen': seen.toList()..sort(),
    'streak': streak,
    'reason': reason,
    'wrongAnswer': wrongAnswer,
  };
}

enum LegacyMixKind { absent, recognized, opaque }

/// Root schema 1 does not make an arbitrary future Mix payload ours to reset.
LegacyMixKind legacyMixKind(Map root) {
  final record = root['best'];
  if (record != null && (record is! int || record < 0)) {
    return LegacyMixKind.opaque;
  }
  final value = root['mix'];
  if (value == null) {
    return record == null || record == 0
        ? LegacyMixKind.absent
        : LegacyMixKind.recognized;
  }
  if (value is! Map ||
      value.containsKey('schema') ||
      value.containsKey('schemaVersion') ||
      value['order'] is! List ||
      value['seen'] is! List ||
      value['index'] is! int ||
      value['streak'] is! int ||
      !(value['order'] as List).every((e) => e is String) ||
      !(value['seen'] as List).every((e) => e is String) ||
      !(value['reason'] == null ||
          {'wrong', 'exhausted'}.contains(value['reason'])) ||
      !(value['wrongAnswer'] == null || value['wrongAnswer'] is String)) {
    return LegacyMixKind.opaque;
  }
  return LegacyMixKind.recognized;
}

class _PendingChallengeWrite {
  _PendingChallengeWrite(this.json, this.packs, this.mix, this.best);
  final String json;
  final Map<String, PackCheckpoint> packs;
  final MixCheckpoint? mix;
  final int best;
}

/// Confirmed writes only: until save returns, no answer or record changes.
class ChallengeProgress extends ChangeNotifier {
  ChallengeProgress(this.bank, this.store, {Random? random})
    : random = random ?? Random();
  final ChallengeBank bank;
  final ChallengeStore store;
  final int _resetEpoch = ProgressResetBarrier.instance.epoch;
  final Random random;
  final Map<String, PackCheckpoint> _packs = {};
  MixCheckpoint? mix;
  int best = 0;
  bool loading = true, saving = false, readOnly = false;
  String? warning;
  bool _disposed = false;
  Map<String, dynamic> _opaque = {};
  String? _raw;
  _PendingChallengeWrite? _pending;
  bool get pending => _pending != null;
  bool get _active =>
      !ProgressResetBarrier.instance.paused &&
      _resetEpoch == ProgressResetBarrier.instance.epoch;
  bool get canEditLegacyMix => legacyMixKind(_opaque) != LegacyMixKind.opaque;
  Map<String, dynamic> get opaqueSnapshot => Map.unmodifiable(_opaque);

  PackCheckpoint? pack(String id) => _packs[id];
  void _notify() {
    if (!_disposed) notifyListeners();
  }

  Future<void> load() async {
    if (saving || pending || !_active || _disposed) return;
    try {
      final raw = await store.load();
      if (!_active) throw StateError('Владелец сохранения изменился');
      if (raw != null) {
        final data = jsonDecode(raw);
        if (data is! Map ||
            data['schema'] != 1 ||
            data['packs'] is! Map ||
            data['contentVersion'] is! int) {
          throw const FormatException('Неподдерживаемая версия');
        }
        _opaque = Map<String, dynamic>.from(data);
        _raw = raw;
        _packs.clear();
        mix = null;
        best = 0;
        warning = null;
        final savedBest = data['best'];
        if (savedBest is int && savedBest >= 0) best = savedBest;
        final old = data['contentVersion'] != bank.contentVersion;
        for (final p in bank.packs) {
          final entry = data['packs'][p.id];
          if (entry is! Map) continue;
          final completed = entry['completed'] == true;
          final order = entry['order'];
          final index = entry['index'];
          final answer = entry['answer'];
          if (!old &&
              order is List &&
              order.length == p.questionIds.length &&
              order.every((id) => id is String && p.questionIds.contains(id)) &&
              order.toSet().length == order.length &&
              index is int &&
              index >= 0 &&
              index <= order.length &&
              (index != order.length ||
                  completed && answer == null && entry['hint'] == false) &&
              (answer == null ||
                  index < order.length &&
                      bank.questions[order[index]]!.options.any(
                        (o) => o.id == answer,
                      ))) {
            _packs[p.id] = PackCheckpoint(
              List.unmodifiable(order.cast<String>()),
              index,
              answer as String?,
              entry['hint'] == true,
              completed,
            );
          } else {
            if (completed) {
              _packs[p.id] = PackCheckpoint(const [], 0, null, false, true);
            }
            warning = 'Задания обновились: часть начатых наборов нужно начать заново. Достижения сохранены.';
          }
        }
        final m = data['mix'];
        if (m is Map && canEditLegacyMix) {
          final order = m['order'], index = m['index'], seen = m['seen'];
          final valid =
              !old &&
              order is List &&
              order.every(
                (id) =>
                    id is String &&
                    bank.packs.any((p) => p.questionIds.contains(id)),
              ) &&
              order.toSet().length == order.length &&
              order.map((id) => bank.questions[id]!.dedupeKey).toSet().length ==
                  order.length &&
              seen is List &&
              seen.every((key) => key is String) &&
              index is int &&
              index >= 0 &&
              index <= order.length &&
              seen.toSet().length == seen.length &&
              seen.toSet().containsAll(
                order.take(index).map((id) => bank.questions[id]!.dedupeKey),
              ) &&
              seen.length == index &&
              m['streak'] is int &&
              m['streak'] == index &&
              best >= index &&
              (m['reason'] == null ||
                  const {'wrong', 'exhausted'}.contains(m['reason'])) &&
              (m['reason'] == 'wrong' || m['wrongAnswer'] == null) &&
              (m['reason'] != null || index < order.length) &&
              (m['reason'] != 'exhausted' || index == order.length) &&
              (m['reason'] != 'wrong' ||
                  index < order.length &&
                      bank.questions[order[index]]!.options.any(
                        (o) =>
                            o.id == m['wrongAnswer'] &&
                            o.id != bank.questions[order[index]]!.answerId,
                      ));
          if (valid) {
            mix = MixCheckpoint(
              List.unmodifiable(order.cast<String>()),
              index,
              Set.unmodifiable(seen.cast<String>().toSet()),
              m['streak'] as int,
              m['reason'] as String?,
              m['wrongAnswer'] as String?,
            );
          } else {
            warning = 'Забег изменился или сохранён с ошибкой. Рекорд сохранён; начните новый забег.';
          }
        }
        if (!canEditLegacyMix) warning = 'Прежний формат Микса не поддерживается и сохранён без изменений.';
        if (old) warning = 'Задания обновились. Проверьте начатые наборы; для «Микса» нужен новый забег. Рекорд сохранён.';
      }
      readOnly = false;
      if (raw == null) warning = null;
    } catch (_) {
      readOnly = true;
      warning = 'Не удалось прочитать сохранение испытаний. Запись отключена, чтобы не стереть прежний прогресс.';
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<bool> retryLoad() async {
    if (!readOnly || loading || saving) return false;
    loading = true;
    // Explicit read-only recovery reconciles another owner, never overwrites it.
    _pending = null;
    _notify();
    await load();
    return !readOnly;
  }

  String _snapshot(
    Map<String, PackCheckpoint> packs,
    MixCheckpoint? run,
    int record, {
    bool legacyMixWrite = false,
  }) => jsonEncode({
    ..._opaque,
    'schema': 1,
    'contentVersion': bank.contentVersion,
    'packs': {
      if (_opaque['packs'] is Map)
        ...(_opaque['packs'] as Map).cast<String, dynamic>(),
      for (final entry in packs.entries)
        entry.key: _packJson(entry.key, entry.value),
    },
    if (legacyMixWrite || !_opaque.containsKey('mix')) 'mix': run?.toJson(),
    if (legacyMixWrite || !_opaque.containsKey('best')) 'best': record,
  });

  Object? _packJson(String id, PackCheckpoint checkpoint) {
    final saved = _opaque['packs'] is Map
        ? (_opaque['packs'] as Map)[id]
        : null;
    if (saved != null && identical(checkpoint, _packs[id])) return saved;
    return {
      if (saved is Map) ...saved.cast<String, dynamic>(),
      ...checkpoint.toJson(),
    };
  }

  Future<bool> _commit(
    Map<String, PackCheckpoint> packs,
    MixCheckpoint? run,
    int record, {
    bool legacyMixWrite = false,
  }) async {
    if (_disposed ||
        !_active ||
        saving ||
        loading ||
        readOnly ||
        legacyMixWrite && !canEditLegacyMix) {
      return false;
    }
    final nextPacks = Map<String, PackCheckpoint>.of(packs);
    final proposal = _snapshot(
      nextPacks,
      run,
      record,
      legacyMixWrite: legacyMixWrite,
    );
    if (_pending != null && _pending!.json != proposal) return false;
    _pending ??= _PendingChallengeWrite(
      proposal,
      Map.unmodifiable(nextPacks),
      run,
      record,
    );
    return retrySave();
  }

  Future<bool> retrySave() async {
    final accepted = _pending;
    if (_disposed ||
        !_active ||
        accepted == null ||
        saving ||
        loading ||
        readOnly) {
      return false;
    }
    final proposal = accepted.json;
    saving = true;
    _notify();
    try {
      await ChallengeWriteLane.run(store, () async {
        if (!_active) throw StateError('Владелец сохранения изменился');
        final actual = await store.load();
        if (!_active) throw StateError('Владелец сохранения изменился');
        if (actual != _raw && actual != proposal) {
          readOnly = true;
          throw StateError('Другое окно изменило сохранение');
        }
        if (actual != proposal) {
          await ProgressResetBarrier.instance.write(() async {
            try {
              await store.save(proposal);
            } catch (_) {
              /* exact readback */
            }
            if (!_active) throw StateError('Владелец сохранения изменился');
            final written = await store.load();
            if (!_active || written != proposal) throw StateError('Нет ACK');
          }, epoch: _resetEpoch);
        }
        if (!_active) throw StateError('Владелец сохранения изменился');
        final finalRead = await store.load();
        if (!_active || finalRead != proposal) throw StateError('Нет ACK');
      });
      if (!_active) {
        throw StateError('Сброс прогресса');
      }
      // Preserve the historical pack-store contract for an already admitted
      // durable write, but never publish checkpoint/record into a disposed UI.
      if (_disposed) return true;
      _raw = proposal;
      _opaque = jsonDecode(proposal);
      _packs
        ..clear()
        ..addAll(accepted.packs);
      mix = accepted.mix;
      best = accepted.best;
      _pending = null;
      warning = null;
      return true;
    } catch (_) {
      warning = 'Не удалось сохранить ответ. Прогресс не изменился. Проверьте память и попробуйте снова.';
      return false;
    } finally {
      saving = false;
      _notify();
    }
  }

  Future<bool> startPack(String id) async {
    final pack = bank.packs.where((p) => p.id == id).firstOrNull;
    if (pack == null || saving) return false;
    final order = [...pack.questionIds]..shuffle(random);
    return _commit(
      {
        ..._packs,
        id: PackCheckpoint(
          List.unmodifiable(order),
          0,
          null,
          false,
          _packs[id]?.completed ?? false,
        ),
      },
      mix,
      best,
    );
  }

  Future<bool> hint(String id) async {
    final state = _packs[id];
    if (state == null || state.currentId == null || state.answer != null) {
      return false;
    }
    return _commit(
      {
        ..._packs,
        id: PackCheckpoint(
          state.order,
          state.index,
          null,
          true,
          state.completed,
        ),
      },
      mix,
      best,
    );
  }

  Future<bool> answerPack(
    String id,
    String option, {
    PackCheckpoint? expected,
  }) async {
    final state = _packs[id];
    if (state == null ||
        (expected != null && !identical(state, expected)) ||
        state.currentId == null ||
        state.answer != null ||
        !bank.questions[state.currentId]!.options.any((o) => o.id == option)) {
      return false;
    }
    return _commit(
      {
        ..._packs,
        id: PackCheckpoint(
          state.order,
          state.index,
          option,
          state.hint,
          state.completed,
        ),
      },
      mix,
      best,
    );
  }

  Future<bool> retryPack(String id) async {
    final state = _packs[id];
    if (state == null ||
        state.currentId == null ||
        state.answer == null ||
        state.answer == bank.questions[state.currentId]!.answerId) {
      return false;
    }
    return _commit(
      {
        ..._packs,
        id: PackCheckpoint(
          state.order,
          state.index,
          null,
          state.hint,
          state.completed,
        ),
      },
      mix,
      best,
    );
  }

  // Review records the first choice. A checked answer unlocks the next
  // question even on a mistake, which can be practised after the pack.
  Future<bool> nextPack(String id) async {
    final state = _packs[id];
    if (state == null ||
        state.currentId == null ||
        state.answer == null) {
      return false;
    }
    final next = state.index + 1;
    return _commit(
      {
        ..._packs,
        id: PackCheckpoint(
          state.order,
          next,
          null,
          false,
          state.completed || next == state.order.length,
        ),
      },
      mix,
      best,
    );
  }

  Future<bool> startMix() async {
    if (saving || !canEditLegacyMix) return false;
    final ids = bank.packs.expand((p) => p.questionIds).toSet().toList()
      ..shuffle(random);
    final keys = <String>{};
    final unique = ids
        .where((id) => keys.add(bank.questions[id]!.dedupeKey))
        .toList();
    final run = MixCheckpoint(
      List.unmodifiable(unique),
      0,
      const {},
      0,
      unique.isEmpty ? 'exhausted' : null,
      null,
    );
    return _commit(_packs, run, best, legacyMixWrite: true);
  }

  Future<bool> answerMix(
    String id,
    String option, {
    MixCheckpoint? expected,
  }) async {
    final state = mix;
    if (state == null ||
        (expected != null && !identical(state, expected)) ||
        state.currentId != id ||
        state.reason != null ||
        !bank.questions[id]!.options.any((o) => o.id == option)) {
      return false;
    }
    final q = bank.questions[id]!;
    if (option != q.answerId) {
      return _commit(
        _packs,
        MixCheckpoint(
          state.order,
          state.index,
          state.seen,
          state.streak,
          'wrong',
          option,
        ),
        best,
        legacyMixWrite: true,
      );
    }
    final next = state.index + 1;
    final streak = state.streak + 1;
    return _commit(
      _packs,
      MixCheckpoint(
        state.order,
        next,
        {...state.seen, q.dedupeKey},
        streak,
        next == state.order.length ? 'exhausted' : null,
        null,
      ),
      max(best, streak),
      legacyMixWrite: true,
    );
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
