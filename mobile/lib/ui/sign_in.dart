import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'parts.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Settings that the server sends to every phone: ways to sign in, ads, the newest version. Kept for the next start.
final remoteProvider = FutureProvider<Json>((ref) async {
  final store = ref.read(storeProvider);
  try {
    final config = await ref.read(backendProvider)!.config();
    store.save({'remote': config});
    return config;
  } on Object {
    return store.section('remote');
  }
});

/// The ways to sign in that are turned on. Without any, people join with a name and the family's code.
class SignInWays {
  const SignInWays({this.email = false, this.google = false});

  final bool email;
  final bool google;
  bool get any => email || google;
}

final signInWaysProvider = FutureProvider<SignInWays>((ref) async {
  final backend = ref.read(backendProvider);
  if (backend == null) return const SignInWays();
  final (remote, google) = await (ref.watch(remoteProvider.future), backend.hasGoogle(serverUrl, serverKey)).wait;
  return SignInWays(email: (remote['login'] as Map?)?['email'] == true, google: google);
});

/// Signing in with Google or a code by email. A guest who does this keeps the place in the family.
class SignInPage extends ConsumerStatefulWidget {
  const SignInPage({super.key});

  @override
  ConsumerState<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends ConsumerState<SignInPage> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _sent = false;
  bool _busy = false;
  Object? _problem;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _try(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await work();
    } on AppError catch (error) {
      if (mounted) setState(() => _problem = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// A guest's place in the family moves along with this code, which has to be made before the guest is signed out.
  Future<void> _rememberGuest() async {
    final app = ref.read(appProvider);
    if (app.phase != Phase.ready) return;
    final code = await ref.read(backendProvider)!.rpc('make_move_code');
    ref.read(storeProvider).save({'move': '$code'});
  }

  Future<void> _google() => _try(() async {
        await _rememberGuest();
        await ref.read(backendProvider)!.google('$appScheme://signed-in');
      });

  Future<void> _send() => _try(() async {
        await ref.read(backendProvider)!.emailCode(_email.text.trim());
        if (mounted) setState(() => _sent = true);
      });

  Future<void> _useCode() => _try(() async {
        await _rememberGuest();
        try {
          await ref.read(backendProvider)!.useEmailCode(_email.text.trim(), _code.text.trim());
        } on AppError catch (error) {
          throw error.code == 'wrong_code' ? const AppError('wrong_email_code') : error;
        }
        if (mounted) Navigator.popUntil(context, (route) => route.isFirst);
      });

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    final ways = ref.watch(signInWaysProvider).value ?? const SignInWays();
    final problem = _problem;
    return SubPage(
      title: s.signIn,
      children: [
        if (problem != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 18),
            child: Problem(problem is AppError && problem.code == 'wrong_email_code' ? s.errorEmailCode : context.w.error(problem)),
          ),
        if (ways.google) ...[
          BigButton(s.withGoogle, icon: LucideIcons.logIn, busy: _busy && !_sent && _email.text.isEmpty, onTap: _google),
          const SizedBox(height: 24),
        ],
        if (ways.email) ...[
          Field(
            label: s.email,
            controller: _email,
            keyboard: TextInputType.emailAddress,
            capitals: TextCapitalization.none,
            correct: false,
            autofill: const [AutofillHints.email],
            onChanged: (_) => setState(() => _sent = false),
          ),
          if (_sent) ...[
            Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(s.emailSent(_email.text.trim()), style: Type.body.copyWith(color: c.muted))),
            Field(
              label: s.emailCode,
              controller: _code,
              autofocus: true,
              keyboard: TextInputType.number,
              formatters: [FilteringTextInputFormatter.digitsOnly],
              style: Type.title.copyWith(letterSpacing: 6),
              autofill: const [AutofillHints.oneTimeCode],
              onChanged: (_) => setState(() {}),
            ),
          ],
          BigButton(
            _sent ? s.signIn : s.withEmail,
            tone: ways.google && !_sent ? Tone.soft : Tone.strong,
            busy: _busy && _email.text.isNotEmpty,
            onTap: !_email.text.contains('@') || (_sent && _code.text.length < 6) ? null : (_sent ? _useCode : _send),
          ),
        ],
      ],
    );
  }
}
