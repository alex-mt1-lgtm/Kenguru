enum MailPracticeKind { errors, reinforcement }

enum MailPreparationState { idle, loading, ready, empty, unavailable }

/// Machine readiness only: no display copy or invented count before preparation.
class MailPracticeReadiness {
  const MailPracticeReadiness(this.state, {this.kind, this.count, this.reason});
  final MailPreparationState state;
  final MailPracticeKind? kind;
  final int? count;
  final String? reason;
}
