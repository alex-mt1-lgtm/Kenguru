import '../browser.dart';
import 'dart:convert';




import '../catalog.dart';
import '../game.dart';
import '../progress.dart';
import '../progress_reset/progress_reset.dart';

abstract class LegacyQuizStore {
  Future<String?> load();
  Future<void> save(String value);
}

class DeviceLegacyQuizStore implements LegacyQuizStore {
  static const key = 'geoquest.legacy_quizzes.v1';
  @override
  Future<String?> load() async =>
      (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String value) async {
    if (!await (await SharedPreferences.getInstance()).setString(key, value)) {
      throw StateError('Запись не подтверждена устройством');
    }
  }
}

/// Separate from AtlasProgress: quiz checkpoints never replace visited/known/stamp.
/// Every transition is visible only after its own confirmed checkpoint write.
class LegacyQuizProgress extends ChangeNotifier {
  LegacyQuizProgress(this.atlas, this.store);
  final AtlasProgress atlas;
  final LegacyQuizStore store;
  final int _resetEpoch = ProgressResetBarrier.instance.epoch;
  final Map<ChallengeMode, Quiz> _quizzes = {};
  bool loading = true, saving = false, readOnly = false;
  String? error;
  bool _disposed = false;
  void _changed() {
    if (!_disposed) notifyListeners();
  }

  Quiz quiz(ChallengeMode mode) =>
      _quizzes.putIfAbsent(mode, () => Quiz(mode, atlas));

  Future<void> load() async {
    if (saving) return;
    loading = true;
    _changed();
    try {
      if (atlas.readOnly && atlas.error == null) await atlas.load();
      final raw = await store.load();
      final restored = <ChallengeMode, Quiz>{};
      if (raw != null) {
        final data = jsonDecode(raw);
        if (data is! Map || data['schema'] != 1 || data['modes'] is! Map) {
          throw const FormatException(
            'Неподдерживаемое сохранение заданий по материкам и океанам',
          );
        }
        error = null;
        for (final mode in ChallengeMode.values) {
          final saved = data['modes'][mode.name];
          if (saved is! Map) continue;
          final index = saved['index'], answer = saved['answer'];
          if (index is! int ||
              index < 0 ||
              index > places.length ||
              saved['completed'] != (index == places.length) ||
              saved['at'] !=
                  (index == places.length ? 'finished' : places[index].id) ||
              (answer != null &&
                  (index == places.length ||
                      answer is! String ||
                      (mode == ChallengeMode.choices
                          ? !Question(
                              places[index],
                              mode,
                            ).options.any((p) => p.id == answer)
                          : !places.any((p) => p.id == answer))))) {
            error = 'Некоторые записи заданий по материкам и океанам повреждены. Остальные сохранены.';
            continue;
          }
          final q = Quiz(mode, atlas);
          q.index = index;
          q.answer = answer as String?;
          restored[mode] = q;
        }
      }
      _quizzes
        ..clear()
        ..addAll(restored);
      // The quiz checkpoint may have been confirmed just before process death,
      // while the separate atlas write was still pending. Only a validated,
      // currently correct answer is sufficient evidence for this award.
      for (final q in restored.values) {
        if (q.correct) await atlas.markCorrect(q.current.target.id);
      }
      readOnly = false;
      if (raw == null) error = null;
    } catch (_) {
      readOnly = true;
      error = 'Не удалось прочитать сохранение заданий по материкам и океанам. Запись отключена, чтобы не стереть прежний прогресс.';
    } finally {
      loading = false;
      _changed();
    }
  }

  Future<bool> retryLoad() async {
    if (!readOnly || saving || loading) return false;
    await load();
    return !readOnly;
  }

  String _snapshot(ChallengeMode mode, int index, String? answer) =>
      jsonEncode({
        'schema': 1,
        'modes': {
          for (final entry in _quizzes.entries)
            entry.key.name: _checkpoint(entry.value.index, entry.value.answer),
          mode.name: _checkpoint(index, answer),
        },
      });

  Map<String, Object?> _checkpoint(int index, String? answer) => {
    'index': index,
    'at': index == places.length ? 'finished' : places[index].id,
    'answer': answer,
    'completed': index == places.length,
  };

  Future<bool> _move(
    ChallengeMode mode,
    int index,
    String? answer, {
    String? award,
  }) async {
    if (loading || saving || readOnly) return false;
    saving = true;
    _changed();
    try {
      await ProgressResetBarrier.instance.write(
        () => store.save(_snapshot(mode, index, answer)),
        epoch: _resetEpoch,
      );
      final q = quiz(mode);
      q.index = index;
      q.answer = answer;
      if (award != null) await atlas.markCorrect(award);
      error = null;
      return true;
    } catch (_) {
      error = 'Не удалось сохранить задание по материкам и океанам. Ответ не зачтён, попробуй ещё раз.';
      return false;
    } finally {
      saving = false;
      _changed();
    }
  }

  Future<bool> answer(ChallengeMode mode, String? id) async {
    final q = quiz(mode);
    if (q.finished ||
        q.answer != null ||
        id == null ||
        !(mode == ChallengeMode.map
            ? places.any((p) => p.id == id)
            : q.current.options.any((p) => p.id == id))) {
      return false;
    }
    return _move(
      mode,
      q.index,
      id,
      award: id == q.current.target.id ? id : null,
    );
  }

  Future<bool> retry(ChallengeMode mode) async {
    final q = quiz(mode);
    if (q.answer == null || q.correct) return false;
    return _move(mode, q.index, null);
  }

  Future<bool> next(ChallengeMode mode) async {
    final q = quiz(mode);
    if (!q.correct) return false;
    return _move(mode, q.index + 1, null);
  }

  Future<bool> replay(ChallengeMode mode) async {
    if (!quiz(mode).finished) return false;
    return _move(mode, 0, null);
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
