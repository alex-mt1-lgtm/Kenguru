import 'catalog.dart';
import 'progress.dart';

enum ChallengeMode { map, choices }

class Question {
  Question(this.target, this.mode);
  final Place target;
  final ChallengeMode mode;
  List<Place> get options {
    final pool = ofKind(target.kind);
    final index = pool.indexWhere((p) => p.id == target.id);
    // Rotate the correct position so the first choice is not always the answer.
    final choices = [
      pool[index],
      pool[(index + 1) % pool.length],
      pool[(index + 2) % pool.length],
    ];
    final rotation = index % choices.length;
    return [...choices.skip(rotation), ...choices.take(rotation)];
  }
}

class Quiz {
  Quiz(this.mode, this.progress, {List<Place>? bank}) : bank = bank ?? places;
  final ChallengeMode mode;
  final AtlasProgress progress;
  final List<Place> bank;
  int index = 0;
  String? answer;
  bool get finished => index >= bank.length;
  Question get current => Question(bank[index], mode);
  bool get correct => !finished && answer == current.target.id;

  bool respond(String? id) {
    if (finished || answer != null || id == null) return false;
    answer = id;
    if (correct) progress.markCorrect(current.target.id);
    return correct;
  }

  void next() {
    if (!correct) return;
    index++;
    answer = null;
  }

  void retry() {
    if (answer != null && !correct) answer = null;
  }
}

// Learning is an explicit first step; then four checks lead to the ocean clue.
class Expedition {
  Expedition(this.progress);
  final AtlasProgress progress;
  static const ids = ['africa', 'eurasia', 'australia', 'indian'];
  int step = -1; // introduction and learning
  String? answer;
  bool hint = false;
  bool get finished => step >= ids.length;
  Place get target => place(ids[step]);
  ChallengeMode get mode =>
      step >= 2 ? ChallengeMode.map : ChallengeMode.choices;
  bool get correct => step >= 0 && !finished && answer == target.id;

  void begin() {
    if (step == -1) step = 0;
  }

  bool respond(String? id) {
    if (step < 0 || finished || answer != null || id == null) return false;
    answer = id;
    if (correct) progress.markCorrect(target.id);
    return correct;
  }

  void retry() {
    if (answer != null && !correct) answer = null;
  }

  void next() {
    if (!correct) return;
    step++;
    answer = null;
    hint = false;
    if (finished) progress.awardStamp();
  }

  void replay() {
    step = -1;
    answer = null;
    hint = false;
  }
}
