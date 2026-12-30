import '../browser.dart';
import 'dart:convert';
import 'dart:math';



import '../progress_reset/progress_reset.dart';
import '../traveler_mail_packs/country_pack.dart' show reviewedCountryPackForId;
import 'challenge_progress.dart';
import 'challenge_bank.dart';
import 'mix_bank.dart';
import 'mix_task.dart';

/// Shared physical challenge key; every unrelated JSON value stays opaque.
/// Legacy Mix is ignored, not rewritten. No migration write on read/cancel.
class MixRun {
  MixRun(
    this.id,
    this.seed,
    List<MaterializedMixTask> tasks,
    this.index,
    this.streak,
    Set<String> matched,
    this.answer,
    this.reason,
  ) : tasks = List.unmodifiable(tasks),
      matched = Set.unmodifiable(matched);
  final String id;
  final int seed, index, streak;
  final List<MaterializedMixTask> tasks;
  final Set<String> matched;
  final MixAttempt? answer;
  final String? reason;
  MaterializedMixTask? get current =>
      index < tasks.length ? tasks[index] : null;
  String get identity => 'mix:$id:$index';
  Map<String, Object?> toJson() => {
    'id': id,
    'seed': seed,
    'tasks': tasks.map((t) => t.toJson()).toList(),
    'index': index,
    'streak': streak,
    'matched': matched.toList()..sort(),
    'answer': answer?.toJson(),
    'reason': reason,
  };
  static MixRun parse(Object? value, MixBank? bank, {ChallengeBank? trials}) {
    if (value is! Map ||
        value['id'] is! String ||
        !RegExp(r'^[A-Za-z0-9_-]{1,64}$').hasMatch(value['id']) ||
        value['seed'] is! int ||
        value['tasks'] is! List ||
        value['index'] is! int ||
        value['streak'] is! int ||
        value['matched'] is! List ||
        (value['reason'] != null &&
            !{'wrong', 'exhausted'}.contains(value['reason']))) {
      throw const FormatException('Повреждена серия Микса');
    }
    final tasks = (value['tasks'] as List)
        .map(MaterializedMixTask.parse)
        .toList();
    if (bank != null) {
      bank.validateSeries(tasks);
    } else {
      // Summary performs the same checkpoint consistency checks without
      // loading every map. Actual eligibility is revalidated before playing.
      final facts = tasks.expand((t) => t.facts).toList();
      if (facts.length != 693 || facts.toSet().length != facts.length) {
        throw const FormatException('Повтор или пропуск фактов');
      }
      for (final task in tasks) {
        if (!task.options.contains(task.target)) {
          throw const FormatException('Нет правильного варианта');
        }
        if (task.source == MixSource.mail) {
          final expected = mailTaskFacts(task.mode, task.target, task.options);
          if (expected.length != task.facts.length ||
              !expected.containsAll(task.facts)) {
            throw const FormatException('Подмена факта Почты');
          }
        } else if (task.source == MixSource.legacy) {
          if (!validLegacyTarget(task.target) ||
              task.facts.length != 1 ||
              !task.facts.contains(legacyFact(task.target))) {
            throw const FormatException('Подмена legacy факта');
          }
        } else if (trials != null) {
          final question = trials.questions[task.sourceId];
          if (question == null ||
              task.target != question.answerId ||
              task.options.length != 4 ||
              !task.options.toSet().containsAll(
                question.options.map((o) => o.id),
              ) ||
              task.facts.length != 1 ||
              !task.facts.contains(
                mixFactAliases[question.dedupeKey] ??
                    'trial:${question.dedupeKey}',
              )) {
            throw const FormatException('Подмена факта испытаний');
          }
        }
      }
    }
    final index = value['index'] as int, streak = value['streak'] as int;
    final matchedRaw = value['matched'] as List;
    if (matchedRaw.any((e) => e is! String) ||
        matchedRaw.toSet().length != matchedRaw.length ||
        index < 0 ||
        index > tasks.length ||
        streak < 0 ||
        streak > tasks.length) {
      throw const FormatException('Поврежден шаг Микса');
    }
    final matched = matchedRaw.cast<String>().toSet();
    final answer = value['answer'] == null
        ? null
        : MixAttempt.parse(value['answer']);
    final task = index < tasks.length ? tasks[index] : null;
    final reason = value['reason'] as String?;
    if (task == null
        ? reason != 'exhausted' ||
              answer != null ||
              matched.isNotEmpty ||
              streak != index
        : reason == 'exhausted' ||
              (!task.group && matched.isNotEmpty) ||
              !task.options.toSet().containsAll(matched) ||
              matched.length > 3 ||
              (answer != null && !admitsMixAttempt(task, answer, const {})) ||
              (reason == 'wrong' &&
                  (answer == null || correctMixAttempt(task, answer))) ||
              (reason == null &&
                  answer != null &&
                  !correctMixAttempt(task, answer)) ||
              streak != index + (answer != null && reason == null ? 1 : 0) ||
              (task.group &&
                  ((answer != null && reason == null) !=
                      (matched.length == 3)))) {
      throw const FormatException('Несогласованный результат Микса');
    }
    return MixRun(
      value['id'],
      value['seed'],
      tasks,
      index,
      streak,
      matched,
      answer,
      reason,
    );
  }
}

class UnifiedMixProgress extends ChangeNotifier {
  UnifiedMixProgress(this.bank, this.store);
  final MixBank bank;
  final ChallengeStore store;
  final int _epoch = ProgressResetBarrier.instance.epoch;
  Map<String, dynamic> _root = {};
  String? _raw, _proposal;
  MixRun? _proposedRun;
  Map<String, dynamic>? _proposedRoot;
  Future<(int, List<MaterializedMixTask>)?>? _preparing;
  bool? _intro;

  int _proposedBest = 0;
  MixRun? run;
  int best = 0;
  bool loading = true, saving = false, readOnly = false, _disposed = false;
  String? warning;
  bool get pending => _proposal != null;
  bool get _active =>
      !_disposed &&
      !ProgressResetBarrier.instance.paused &&
      _epoch == ProgressResetBarrier.instance.epoch;
  void _notify() {
    if (!_disposed) notifyListeners();
  }

  static int? recordFromRoot(Object? root, {ChallengeBank? trials}) {
    if (root is! Map) {
      return null;
    }
    final mix = root['unifiedMix'];
    if (mix == null) return 0;
    if (mix is! Map ||
        mix['schema'] != 1 ||
        mix['bankVersion'] != unifiedMixBankVersion ||
        mix['best'] is! int ||
        mix['best'] < 0 ||
        mix['best'] > 693) {
      return null;
    }
    try {
      final admitted = mix['admitted'];
      if (admitted is! List ||
          admitted.length != reviewedCountryPackForId.length ||
          admitted.any((e) => e is! String) ||
          admitted.toSet().length != reviewedCountryPackForId.length ||
          !admitted.toSet().containsAll(reviewedCountryPackForId.keys)) {
        return null;
      }
      if (mix['run'] != null &&
          MixRun.parse(mix['run'], null, trials: trials).streak > mix['best']) {
        return null;
      }
    } catch (_) {
      return null;
    }
    return mix['best'];
  }

  Future<void> load() async {
    if (saving || pending) return;
    loading = true;
    _notify();
    try {
      final raw = await store.load();
      final value = raw == null
          ? <String, dynamic>{
              'schema': 1,
              'contentVersion': bank.trials.contentVersion,
              'packs': {},
              'mix': null,
              'best': 0,
            }
          : jsonDecode(raw);
      if (value is! Map<String, dynamic> ||
          value['schema'] != 1 ||
          value['contentVersion'] is! int ||
          value['packs'] is! Map) {
        throw const FormatException('Неподдерживаемое сохранение испытаний');
      }
      final mix = value['unifiedMix'];
      MixRun? restored;
      var record = 0;
      if (mix != null) {
        if (mix is! Map ||
            mix['schema'] != 1 ||
            mix['bankVersion'] != unifiedMixBankVersion ||
            mix['best'] is! int ||
            mix['best'] < 0 ||
            mix['best'] > bank.inventory.length) {
          throw const FormatException('Неподдерживаемая версия Микса');
        }
        final savedAdmission = mix['admitted'];
        if (savedAdmission is! List ||
            savedAdmission.length != bank.admitted.length ||
            savedAdmission.any((e) => e is! String) ||
            savedAdmission.toSet().length != bank.admitted.length ||
            !savedAdmission.toSet().containsAll(bank.admitted)) {
          throw const FormatException('Подмена допуска карт');
        }
        record = mix['best'];
        if (mix['run'] != null) restored = MixRun.parse(mix['run'], bank);
        if (restored != null && record < restored.streak) {
          throw const FormatException('Подмена рекорда');
        }
      }
      if (!_active) throw StateError('Сброс прогресса');
      _root = value;
      _raw = raw;
      run = restored;
      best = record;
      readOnly = false;
      warning = legacyMixKind(value) == LegacyMixKind.opaque
          ? 'Прежний формат Микса сохранён без изменений; новая серия хранится отдельно.'
          : mix == null && legacyMixKind(value) == LegacyMixKind.recognized
          ? 'Микс обновлён: начнётся новая серия и новый рекорд. Остальные достижения сохранены.'
          : null;
    } catch (_) {
      readOnly = true;
      warning = 'Сохранение не прочитано. Запись отключена, прежние данные сохранены.';
    } finally {
      loading = false;
      _notify();
    }
  }

  Future<bool> _commit(MixRun next, int record) async {
    if (!_active || loading || saving || readOnly || pending) return false;
    final oldMix = _root['unifiedMix'];
    _proposedRoot = {
      ..._root,
      'unifiedMix': {
        if (oldMix is Map) ...oldMix.cast<String, dynamic>(),
        'schema': 1,
        'bankVersion': unifiedMixBankVersion,
        'best': record,
        'admitted': bank.admitted.toList()..sort(),
        'run': next.toJson(),
      },
    };
    _proposal = jsonEncode(_proposedRoot);
    _proposedRun = next;
    _proposedBest = record;
    return retrySave();
  }

  Future<bool> retrySave() async {
    if (!_active || saving || _proposal == null || readOnly) return false;
    final proposal = _proposal!;
    saving = true;
    _notify();
    try {
      await ChallengeWriteLane.run(store, () async {
        if (!_active) {
          throw StateError('Сброс прогресса');
        }
        final actual = await store.load();
        if (!_active) throw StateError('Владелец сохранения изменился');
        if (actual != _raw && actual != proposal) {
          readOnly = true;
          throw StateError('Сохранение изменилось в другом окне');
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
          }, epoch: _epoch);
        }
        if (!_active) throw StateError('Владелец сохранения изменился');
        final finalRead = await store.load();
        if (!_active || finalRead != proposal) {
          throw StateError('Нет ACK');
        }
      });
      if (!_active) throw StateError('Владелец сохранения изменился');
      _raw = proposal;
      _root = _proposedRoot!;
      _proposedRoot = null;
      run = _proposedRun;
      best = _proposedBest;
      _proposal = null;
      _proposedRun = null;
      warning = null;
      return true;
    } catch (_) {
      warning = readOnly
          ? 'Сохранение изменилось. Вернитесь и откройте Микс снова.'
          : 'Ответ не подтверждён. Результат не начислен; повторите сохранение.';
      return false;
    } finally {
      saving = false;
      _notify();
    }
  }

  // No user state is touched on the introduction screen. A click is still
  // required to create a run ID and commit it against the current store.
  void prepare({required bool intro}) {
    if (!_active || pending || readOnly || saving) return;
    if (_preparing != null && _intro == intro) return;
    _intro = intro;
    final seed = Random().nextInt(0x7fffffff);
    _preparing = () async {
      try {
        return (seed, await bank.create(seed, intro: intro));
      } catch (_) {
        return null;
      }
    }();
  }

  Future<bool> start({bool intro = false}) async {
    if (!_active || pending || readOnly || saving) return false;
    prepare(intro: intro);
    final prepared = await _preparing;
    _preparing = null;
    if (prepared == null || !_active) {
      warning = 'Не удалось подготовить серию. Попробуй ещё раз.';
      return false;
    }
    final (seed, tasks) = prepared;
    final nonce = Random.secure();
    final id = base64Url
        .encode(List.generate(16, (_) => nonce.nextInt(256)))
        .replaceAll('=', '');
    return _commit(MixRun(id, seed, tasks, 0, 0, const {}, null, null), best);
  }

  Future<bool> answer(MixAttempt attempt, {required MixRun expected}) async {
    final state = run, task = run?.current;
    if (state == null ||
        task == null ||
        !identical(expected, state) ||
        state.answer != null ||
        state.reason != null ||
        !bank.admitsAttempt(task, attempt, state.matched)) {
      return false;
    }
    final correct = bank.correct(task, attempt);
    final matched = {
      ...state.matched,
      if (correct && task.group) attempt.choice,
    };
    final complete = correct && (!task.group || matched.length == 3);
    final streak = state.streak + (complete ? 1 : 0);
    return _commit(
      MixRun(
        state.id,
        state.seed,
        state.tasks,
        state.index,
        streak,
        matched,
        !correct || complete ? attempt : null,
        correct ? null : 'wrong',
      ),
      max(best, streak),
    );
  }

  Future<bool> next({required MixRun expected}) async {
    final state = run;
    if (state == null ||
        !identical(state, expected) ||
        state.answer == null ||
        state.reason != null) {
      return false;
    }
    final index = state.index + 1;
    return _commit(
      MixRun(
        state.id,
        state.seed,
        state.tasks,
        index,
        state.streak,
        const {},
        null,
        index == state.tasks.length ? 'exhausted' : null,
      ),
      best,
    );
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
