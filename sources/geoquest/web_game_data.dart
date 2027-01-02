import 'browser.dart';

// Nonvisual adapter for the browser edition. The site owns every screen.
import 'dart:convert';
import 'dart:math';

import 'equal_earth.dart';
import 'catalog.dart';
import 'game.dart';
import 'progress.dart';
import 'world.dart';
import 'progress_reset/progress_reset.dart';
import 'quests/quest_content.dart';
import 'quests/quest_progress.dart';
import 'challenges/challenge_bank.dart';
import 'challenges/challenge_progress.dart';
import 'challenges/legacy_quiz_progress.dart';
import 'challenges/mix_bank.dart';
import 'challenges/mix_progress.dart';
import 'challenges/mix_task.dart';
import 'traveler_mail/mail_catalogue.dart';
import 'traveler_mail/mail_progress.dart';
import 'traveler_mail_v2/ui/mail_session.dart';
import 'traveler_mail_v2/generator/mail_routes.dart' show japanStampChoices;
import 'player_profile/player_profile.dart';

class WebGameData {
  final reset = ProgressResetService(DeviceProgressResetStorage());
  final atlas = AtlasProgress(DeviceStore());
  late final legacy = LegacyQuizProgress(atlas, DeviceLegacyQuizStore());
  late final quests = QuestProgress(
    DeviceQuestStore(),
    legacyAtlasProgress: atlas,
  );
  late final profile = PlayerProfileService(DevicePlayerProfileStorage());
  late final bank = ChallengeBank.load(rootBundle);
  late final mixBank = bank.then((b) => MixBank.load(b, rootBundle));
  final _layers = <Kind, Future<World>>{};
  Future<World> hitLayer(Kind kind) async {
    try {
      return await _layers.putIfAbsent(kind, () async {
        try {
          return World.parse(await rootBundle.loadString('assets/world-${kind.name}.json'));
        } catch (_) {
          return World.load();
        }
      });
    } catch (_) {
      _layers.remove(kind);
      rethrow;
    }
  }
  final store = DeviceChallengeStore();
  ChallengeProgress? trials;
  UnifiedMixProgress? mix;
  late final mail = MailUiSession(
    loadCatalogue: () async => MailCatalogue.parse(
      await rootBundle.loadString('assets/traveler_mail/catalogue.json'),
    ),
    legacyStore: DeviceMailStore(),
  );
  late final startup = reset.resumeAtStartup();
  Future<void> lane = Future.value();

  Future<String> request(String bytes) {
    final work = lane.then((_) async {
      try {
        await startup;
        final result = await handle(jsonDecode(bytes) as Map<String, dynamic>);
        return jsonEncode({'ok': true, 'value': result});
      } catch (e) {
        return jsonEncode({
          'ok': false,
          'message': e is StateError
              ? e.message
              : 'Не удалось прочитать игровые данные. Попробуйте ещё раз.',
        });
      }
    });
    lane = work.then((_) {});
    return work;
  }

  void check(bool ok, [String? reason]) {
    if (!ok)
      throw StateError(
        reason ??
            'Изменение не сохранено. Обновите задание и попробуйте ещё раз.',
      );
  }

  Future<Object?> handle(Map<String, dynamic> a) async {
    final mode = a['mode'],
        op = a['op'] ?? 'read',
        id = a['id'] as String? ?? '',
        value = a['value'];
    if (mode == 'places')
      return [
        for (final p in places)
          {
            'id': p.id,
            'title': p.name,
            'kind': p.kind.name,
            'px': EqualEarth.project(p.longitude, p.latitude).dx,
            'py': EqualEarth.project(p.longitude, p.latitude).dy,
            'lat': p.latitude,
            'lon': p.longitude,
            'location': p.location,
            'description': p.description,
            'facts': p.facts,
          },
      ];
    if (mode == 'hit') {
      final kind = Kind.values.byName(a['kind']);
      final surface = await hitLayer(kind);
      if (op == 'prepare') return true;
      final ll = EqualEarth.inverse(
        Offset((a['x'] as num).toDouble(), (a['y'] as num).toDouble()),
      );
      return ll == null
          ? null
          : surface.at(ll.dx, ll.dy, kind);
    }
    if (mode == 'reset') {
      await reset.confirm();
      return true;
    }
    if (mode == 'summary') {
      final c = ChallengeProgress(await bank, store);
      await c.load();
      await quests.load();
      await atlas.load();
      final info = {
        'trials': [
          for (final p in c.bank.packs)
            if (c.pack(p.id)?.completed == true) p.title,
        ],
        'quests': [
          for (final q in questStories)
            if (quests.state(q).completed)
              {'id': q.id, 'title': q.displayTitle, 'research': q.research},
        ],
        'visited': atlas.visited.length,
        'known': atlas.known.length,
        'stamp': atlas.stamp,
      };
      c.dispose();
      return info;
    }
    if (mode == 'profile') {
      if (!profile.initialized) await profile.initialize();
      if (op == 'save')
        await profile.save(
          a['name'],
          AddressingMode.values.byName(a['addressing']),
        );
      return {
        'name': profile.profile?.name ?? '',
        'addressing': profile.profile?.mode.name ?? 'neutral',
      };
    }
    if (mode == 'challenge') {
      final owner = trials ??= ChallengeProgress(await bank, store);
      if (op == 'read' || owner.loading) await owner.load();
      if (owner.readOnly)
        throw StateError(owner.warning ?? 'Сохранение недоступно.');
      var state = owner.pack(id);
      if (state == null || op == 'restart') {
        check(await owner.startPack(id), owner.warning);
        state = owner.pack(id);
      }
      if (a['at'] != null && a['at'] != state?.currentId)
        throw StateError('Задание уже изменилось. Обновите страницу.');
      if (op == 'answer')
        check(
          await owner.answerPack(id, value, expected: state),
          owner.warning,
        );
      if (op == 'hint' && state?.hint != true)
        check(await owner.hint(id), owner.warning);
      if (op == 'next') check(await owner.nextPack(id), owner.warning);
      if (op == 'retry') check(await owner.retryPack(id), owner.warning);
      return owner.pack(id)!.toJson();
    }
    if (mode == 'quest') {
      if (op == 'read' || quests.loading) await quests.load();
      final story = questStories.firstWhere((v) => v.id == id);
      if (quests.readOnly)
        throw StateError(quests.error ?? 'Сохранение недоступно.');
      if (op == 'move')
        check(
          await quests.move(
            story,
            a['from'],
            a['to'],
            webRoute: a['webRoute'],
            selectedRivers: a['selectedRivers'],
          ),
          quests.error,
        );
      if (op == 'flow')
        check(
          await quests.saveFlowDraft(story, [
            for (final s in value) FlowNode.values.firstWhere((v) => v.id == s),
          ]),
          quests.error,
        );
      final s = quests.state(story);
      return {
        'step': s.step,
        'completed': s.completed,
        'draft': s.flowDraft?.toJson()['order'],
      };
    }
    if (mode == 'atlas') {
      if (op == 'read' || atlas.readOnly) await atlas.load();
      if (op == 'visit') check(await atlas.markVisited(id));
      return {
        'visited': atlas.visited.toList(),
        'known': atlas.known.toList(),
        'stamp': atlas.stamp,
      };
    }
    if (mode == 'legacy') {
      if (op == 'read' || legacy.loading) await legacy.load();
      final m = ChallengeMode.values.byName(id);
      if (op == 'answer') check(await legacy.answer(m, value), legacy.error);
      if (op == 'next') check(await legacy.next(m), legacy.error);
      if (op == 'retry') check(await legacy.retry(m), legacy.error);
      if (op == 'restart') check(await legacy.replay(m), legacy.error);
      final q = legacy.quiz(m);
      return {
        'index': q.index,
        'target': q.finished ? null : q.current.target.id,
        'answer': q.answer,
        'options': q.finished
            ? []
            : q.current.options.map((x) => x.id).toList(),
      };
    }
    if (mode == 'mail') {
      if (mail.controller == null) {
        await mail.ready;
      } else if (op == 'read') {
        await mail.reload();
      }
      final owner = mail.controller;
      if (owner == null || owner.readOnly)
        throw StateError(
          mail.catalogueError ?? owner?.notice ?? 'Почта недоступна.',
        );
      if (op == 'start' || op == 'review')
        check(await mail.start(review: op == 'review'), mail.actionError);
      if (op == 'practice') {
        final p = value == 'errors'
            ? await mail.prepareErrorsReview()
            : await mail.prepareReinforcement();
        if (p == null || p.count == 0)
          throw StateError(
            p?.emptyReason ?? 'Для повторения пока нет заданий.',
          );
        check(await mail.startPreparedPractice(p), mail.actionError);
      }
      if (op == 'destination' || op == 'stamp') {
        check(await mail.startDestination(id, stamp: op == 'stamp'), mail.actionError);
      }
      if (op == 'answer') check(await mail.submit(value), mail.actionError);
      if (op == 'next') check(await mail.advance(), mail.actionError);
      if (op == 'wish')
        check(
          await owner.saveWish(value, replaceConfirmed: a['replace'] == true),
          owner.notice,
        );
      final s = owner.visible!;
      final old = s.legacy?.session;
      final route =
          s.route?.toJson() ??
          (old == null
              ? null
              : {
                  'rounds': [for (final round in old.rounds) round.toJson()],
                  'position': old.position,
                  'answer': old.answer,
                  'correct': old.correct,
                  'kind': 'legacy',
                });
      final current = s.route;
      return {
        if (current != null && current.kind == 'postcard' && current.anchor == 'jpn' &&
            current.answer != null && current.position + 1 == current.tasks.length &&
            !s.stamps.contains('jpn')) 'nextMap': japanStampChoices,
        'route': route,
        'earned': s.earned.toList(),
        'stamps': s.stamps.toList(),
        'wish': s.wish,
        'marks': s.marks,
        'errors': s.queuedErrors.length,
        'introduced': mail.introduced.toList(),
      };
    }
    if (mode == 'mix') {
      final owner = mix ??= UnifiedMixProgress(await mixBank, store);
      if (op == 'read' || owner.loading) await owner.load();
      if (owner.readOnly) throw StateError(owner.warning ?? 'Микс недоступен.');
      if (op == 'start')
        check(
          await owner.start(intro: owner.run == null),
          owner.warning,
        );
      if (op == 'answer')
        check(
          await owner.answer(MixAttempt.parse(value), expected: owner.run!),
          owner.warning,
        );
      if (op == 'next')
        check(await owner.next(expected: owner.run!), owner.warning);
      final r = owner.run;
      // Do not compete with the verdict and its map on a failed attempt.
      // A replay can be warmed on intent, or started directly via start().
      if (r == null || (op == 'prepare' && r.reason != null)) {
        owner.prepare(intro: r == null);
      }
      final next = r != null && r.reason == null && r.answer != null &&
          r.index + 1 < r.tasks.length ? r.tasks[r.index + 1] : null;
      return {
        if (next != null && next.geo) 'nextMap': next.options,
        'best': owner.best,
        'index': r?.index,
        'task': r?.current?.toJson(),
        'streak': r?.streak,
        'matched': r?.matched.toList(),
        'reason': r?.reason,
        'answer': r?.answer?.toJson(),
      };
    }
    throw StateError('Неизвестный игровой режим.');
  }
}
