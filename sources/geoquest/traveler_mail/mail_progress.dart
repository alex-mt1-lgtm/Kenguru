import '../browser.dart';
import 'dart:async';
import 'dart:convert';
import 'dart:math';




import '../progress_reset/progress_reset.dart';
import 'mail_catalogue.dart';
import 'mail_rounds.dart';

abstract class MailStore {
  Future<String?> load();
  Future<void> save(String raw);
}

class DeviceMailStore implements MailStore {
  static const key = 'geoquest.traveler_mail.v1';
  Future<bool> get hasV2 async =>
      (await SharedPreferences.getInstance()).containsKey('geoquest.traveler_mail.v2');
  @override
  Future<String?> load() async => (await SharedPreferences.getInstance()).getString(key);
  @override
  Future<void> save(String raw) async {
    // A stale v1 controller must not resurrect an obsolete save after the v2
    // key appears, even if it was opened before the new entry point.
    if (MailWriteLane.migrated(this) || await MailWriteLane.hasV2(this)) {
      throw StateError('Почта перенесена в v2');
    }
    if (!await (await SharedPreferences.getInstance()).setString(key, raw)) {
      throw StateError('Запись не подтверждена устройством');
    }
  }
}

/// One in-process lane for the old controller and every v2 entry using the
/// same injected v1 store. The device identity is shared by all device stores.
/// This does not claim a platform or inter-process compare-and-swap.
class MailWriteLane {
  MailWriteLane._();
  static final _tails = Expando<Future<void>>('mail v1/v2 lane');
  static final _transitions = Expando<int>('mail transition epoch');
  static final _v2Readers = Expando<Future<String?> Function()>('mail v2 reader');
  static final _deviceKey = Object();
  static Object _key(MailStore store) => store is DeviceMailStore ? _deviceKey : store;
  static bool migrated(MailStore store) =>
      _transitions[_key(store)] == ProgressResetBarrier.instance.epoch;
  static void registerV2(MailStore store, Future<String?> Function() reader) =>
      _v2Readers[_key(store)] = reader;
  static Future<bool> hasV2(MailStore store) async =>
      store is DeviceMailStore && await store.hasV2 ||
      await (_v2Readers[_key(store)]?.call() ?? Future<String?>.value()) != null;
  static void markMigrated(MailStore store) =>
      _transitions[_key(store)] = ProgressResetBarrier.instance.epoch;

  static Future<T> run<T>(MailStore store, Future<T> Function() body) async {
    final key = _key(store);
    final previous = _tails[key];
    final release = Completer<void>();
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

class MailSession {
  MailSession(this.seed, this.contentVersion, List<MailRound> rounds, this.position,
      this.answer, this.correct) : rounds = List.unmodifiable(rounds);
  final int seed, position;
  final String contentVersion;
  final List<MailRound> rounds;
  final bool? correct;
  final String? answer;
  MailRound? get current => position < rounds.length ? rounds[position] : null;
  Map<String, Object?> toJson() => {
    'seed': seed, 'contentVersion': contentVersion,
    'rounds': rounds.map((r) => r.toJson()).toList(),
    'position': position, 'answer': answer, 'correct': correct,
  };

  static MailSession parse(Object? input, MailCatalogue catalogue) {
    if (input is! Map || input['seed'] is! int || input['contentVersion'] is! String ||
        input['rounds'] is! List || input['position'] is! int) {
      throw const FormatException('Повреждён сеанс');
    }
    // Validate the complete serialized shape before diagnosing unavailable
    // editorial content; a corrupt future-format record is never discarded as
    // if it were merely an old, otherwise valid content version.
    final rounds = (input['rounds'] as List)
        .map((e) => MailRound.parse(e, catalogue, requireUsable: false)).toList();
    final position = input['position'] as int;
    final answer = input['answer'];
    final correct = input['correct'];
    if ((input['contentVersion'] as String).isEmpty ||
        rounds.isEmpty || rounds.length > 10 || position < 0 || position > rounds.length ||
        (answer != null && answer is! String) || (correct != null && correct is! bool) ||
        ((answer == null) != (correct == null)) || (position == rounds.length && answer != null) ||
        (answer != null && (!rounds[position].options.contains(answer) ||
            correct != (answer == rounds[position].target)))) {
      throw const FormatException('Повреждён шаг сеанса');
    }
    for (var i = 0; i < rounds.length; i++) {
      if (rounds.skip(i + 1).take(2).any((r) => r.key == rounds[i].key)) {
        throw const FormatException('Повреждён порядок повторов');
      }
    }
    if (rounds.any((r) => !MailRound.isUsable(r, catalogue))) {
      throw MailRoundUnavailable();
    }
    return MailSession(input['seed'] as int, input['contentVersion'] as String,
        rounds, position, answer as String?, correct as bool?);
  }
}

/// Writes are serialized process-wide per physical store; stale roots cannot
/// overwrite each other. All mutations are published after device ack only.
class MailProgress extends ChangeNotifier {
  MailProgress(this.catalogue, this.store);
  final MailCatalogue catalogue;
  final MailStore store;
  final int _epoch = ProgressResetBarrier.instance.epoch;
  Map<String, int> learned = {};
  List<String> errors = [];
  MailSession? session;
  Map<String, dynamic> _opaque = {};
  String? _raw;
  Future<void>? _reading;
  String? _pending;
  void Function()? _applyPending;
  bool loading = true, readOnly = true, saving = false;
  String? notice;
  bool _disposed = false;

  void _notify() { if (!_disposed) notifyListeners(); }
  Future<T> _serial<T>(Future<T> Function() body) => MailWriteLane.run(store, body);

  Future<void> load() => _reading ??= _serial(_load).whenComplete(() => _reading = null);
  Future<bool> retryLoad() async {
    if (saving || _pending != null) return false;
    await load();
    return !readOnly;
  }

  Future<void> _load() async {
    loading = true; _notify();
    try {
      final raw = await store.load();
      if (MailWriteLane.migrated(store) || await MailWriteLane.hasV2(store)) {
        MailWriteLane.markMigrated(store);
        throw StateError('Почта перенесена в v2');
      }
      if (_epoch != ProgressResetBarrier.instance.epoch ||
          ProgressResetBarrier.instance.paused) {
        throw StateError('Сброс прогресса: нужен новый экран');
      }
      final nextLearned = <String, int>{};
      final nextErrors = <String>[];
      MailSession? nextSession;
      Map<String, dynamic> nextOpaque = {};
      String? warning;
      if (raw != null) {
        final decoded = jsonDecode(raw);
        if (decoded is! Map<String, dynamic> || decoded['schema'] != 1 ||
            decoded['learned'] is! Map || decoded['errors'] is! List ||
            !decoded.containsKey('session')) {
          throw const FormatException('Неизвестная версия сохранения');
        }
        nextOpaque = Map.of(decoded);
        final savedLearned = decoded['learned'] as Map;
        for (final entry in savedLearned.entries) {
          if (entry.key is! String || entry.value is! int || entry.value < 0) {
            throw const FormatException('Повреждён прогресс');
          }
          nextLearned[entry.key as String] = entry.value as int;
        }
        final savedErrors = decoded['errors'] as List;
        if (savedErrors.any((e) => e is! String) || savedErrors.toSet().length != savedErrors.length) {
          throw const FormatException('Повреждены повторы');
        }
        nextErrors.addAll(savedErrors.cast<String>());
        if (decoded['session'] != null) {
          try {
            nextSession = MailSession.parse(decoded['session'], catalogue);
            if (nextSession.contentVersion != catalogue.contentVersion) {
              warning = 'Каталог обновился. Проверенная незаконченная серия совместима и продолжается; изученное сохранено.';
              nextSession = MailSession(nextSession.seed, catalogue.contentVersion,
                  nextSession.rounds, nextSession.position,
                  nextSession.answer, nextSession.correct);
            }
          } on MailRoundUnavailable {
            if (decoded['session'] is! Map ||
                (decoded['session'] as Map)['contentVersion'] == catalogue.contentVersion) {
              throw const FormatException('Неподтверждённое сохранение сеанса');
            }
            // Only an unusable session is dropped from the in-memory view.
            // The raw bytes remain untouched until an explicitly requested write.
            warning = 'Незаконченный раунд недоступен в этом каталоге. Изученное сохранено; начните новый сеанс.';
          }
        }
      }
      if (_disposed) return;
      learned = nextLearned; errors = nextErrors; session = nextSession;
      _opaque = nextOpaque; _raw = raw;
      readOnly = false; notice = warning;
    } catch (_) {
      readOnly = true;
      notice = _epoch != ProgressResetBarrier.instance.epoch
          ? 'Прогресс сброшен. Вернитесь на карту и откройте почту заново.'
          : 'Сохранение не прочитано или версия неизвестна. Запись отключена; повторите чтение. Справочник доступен.';
    } finally {
      loading = false; _notify();
    }
  }

  Map<String, Object?>? _sessionSnapshot(MailSession? run) {
    if (run == null) return null;
    final result = run.toJson();
    final old = _opaque['session'];
    if (old is! Map || old['seed'] != run.seed) {
      return result;
    }
    final oldRounds = old['rounds'];
    final remaining = oldRounds is List ? [...oldRounds] : <Object?>[];
    final merged = <Map<String, Object?>>[];
    for (final round in run.rounds) {
      final fresh = round.toJson();
      final index = remaining.indexWhere((entry) => entry is Map &&
          entry['mode'] == round.mode && entry['target'] == round.target &&
          entry['fromError'] == round.fromError &&
          jsonEncode(entry['options']) == jsonEncode(round.options));
      if (index < 0) { merged.add(fresh); continue; }
      final previous = remaining.removeAt(index) as Map;
      merged.add({...previous.cast<String, dynamic>(), ...fresh});
    }
    return {...old.cast<String, dynamic>(), ...result, 'rounds': merged};
  }

  String _snapshot(Map<String, int> mastery, List<String> mistakes, MailSession? run) => jsonEncode({
    ..._opaque, 'schema': 1, 'learned': {
      ...?_opaque['learned'] is Map ? _opaque['learned'] as Map : null,
      ...mastery,
    }, 'errors': mistakes, 'session': _sessionSnapshot(run),
  });

  Future<bool> _commit(Map<String, int> mastery, List<String> mistakes,
      MailSession? run) async {
    if (loading || readOnly || saving || _reading != null || _pending != null || _disposed) return false;
    _pending = _snapshot(mastery, mistakes, run);
    _applyPending = () { learned = mastery; errors = mistakes; session = run; };
    return retrySave();
  }

  bool get hasPendingSave => _pending != null;
  Future<bool> retrySave() async {
    if (loading || readOnly || saving || _reading != null || _pending == null || _disposed) return false;
    saving = true; _notify();
    try {
      await _serial(() async {
        if (MailWriteLane.migrated(store) || await MailWriteLane.hasV2(store)) {
          readOnly = true;
          _pending = null; _applyPending = null;
          throw StateError('Почта перенесена в v2');
        }
        if (ProgressResetBarrier.instance.paused || _epoch != ProgressResetBarrier.instance.epoch) {
          throw StateError('Сброс прогресса выполняется');
        }
        if (await store.load() != _raw) {
          readOnly = true;
          _pending = null; _applyPending = null;
          throw StateError('Другое окно изменило сохранение');
        }
        await ProgressResetBarrier.instance.write(() async {
          await store.save(_pending!);
          if (await store.load() != _pending) {
            throw StateError('Запись не подтверждена повторным чтением');
          }
        }, epoch: _epoch);
        if (_epoch != ProgressResetBarrier.instance.epoch ||
            ProgressResetBarrier.instance.paused) {
          throw StateError('Сброс прогресса подтверждён до публикации');
        }
        // Keep confirmed raw even if the view is disposed mid-write.
        _raw = _pending;
      });
      // A reset may be admitted synchronously between the lane completing and
      // this continuation. No learner state or success is exposed after that.
      if (_epoch != ProgressResetBarrier.instance.epoch ||
          ProgressResetBarrier.instance.paused) {
        throw StateError('Сброс прогресса подтверждён до публикации');
      }
      if (_disposed) {
        _pending = null; _applyPending = null;
        return false; // The confirmed bytes can be restored by a fresh root.
      }
      _opaque = jsonDecode(_pending!) as Map<String, dynamic>;
      _applyPending?.call();
      _pending = null; _applyPending = null; notice = null;
      return true;
    } catch (_) {
      if (_epoch != ProgressResetBarrier.instance.epoch) {
        _pending = null; _applyPending = null; readOnly = true;
        notice = 'Прогресс сброшен. Вернитесь на карту и откройте почту заново.';
        return false;
      }
      notice = readOnly
          ? 'Сохранение изменилось в другом окне. Ответ не принят; повторите чтение.'
          : 'Не удалось подтвердить запись. Ответ не принят; повторите сохранение.';
      return false;
    } finally { saving = false; _notify(); }
  }

  Future<bool> start(int seed) async {
    if (session?.current != null) return false; // Resume the unfinished batch.
    final rounds = MailRoundFactory(catalogue).create(seed, learned, errors);
    if (rounds.isEmpty) { notice = 'Пока недостаточно проверенных вариантов для игры.'; _notify(); return false; }
    return _commit(Map.of(learned), List.of(errors),
        MailSession(seed, catalogue.contentVersion, rounds, 0, null, null));
  }

  Future<bool> answer(String id) async {
    final run = session;
    final round = run?.current;
    if (run == null || round == null || run.answer != null || !round.options.contains(id)) return false;
    final success = id == round.target;
    final nextLearned = Map<String, int>.of(learned);
    final nextErrors = List<String>.of(errors);
    if (success) {
      nextLearned[round.key] = (nextLearned[round.key] ?? 0) + 1;
      nextErrors.remove(round.key);
    } else if (!nextErrors.contains(round.key)) {
      nextErrors.add(round.key);
    }
    return _commit(nextLearned, nextErrors, MailSession(run.seed, run.contentVersion,
        run.rounds, run.position, id, success));
  }

  Future<bool> next() async {
    final run = session;
    if (run == null || run.answer == null) return false;
    var rounds = run.rounds;
    if (run.correct == false) {
      final factory = MailRoundFactory(catalogue);
      final retry = factory.make(run.current!.mode, run.current!.target,
          _retryRandom(run), fromError: true);
      final index = factory.retryIndex(rounds, run.current!.key,
          start: run.position + 3);
      if (retry != null && index != null) {
        rounds = [...rounds];
        rounds.insert(index, retry);
        if (rounds.length > 10) rounds.removeLast();
      }
    }
    return _commit(Map.of(learned), List.of(errors),
        MailSession(run.seed, run.contentVersion, rounds, run.position + 1, null, null));
  }

  // Deterministic retry even if the app closes between answer and Continue.
  Random _retryRandom(MailSession run) => Random(run.seed ^ (run.position * 7919));

  @override
  void dispose() { _disposed = true; super.dispose(); }
}
