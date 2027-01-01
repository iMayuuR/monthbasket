import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../data/app.dart';
import '../l10n/languages.dart';
import 'home.dart';
import 'prefs.dart';
import 'role_page.dart';
import 'theme.dart';
import 'welcome.dart';
import 'words.dart';

final _navigator = GlobalKey<NavigatorState>();

class MonthBasket extends ConsumerStatefulWidget {
  const MonthBasket({super.key, this.links = true});

  /// Listen for links that open the app. Tests have no such thing.
  final bool links;

  @override
  ConsumerState<MonthBasket> createState() => _MonthBasketState();
}

class _MonthBasketState extends ConsumerState<MonthBasket> with WidgetsBindingObserver {
  StreamSubscription<Uri>? _links;
  StreamSubscription<void>? _signedIn;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(ref.read(appProvider.notifier).sync());
    _signedIn = ref.read(backendProvider)?.signedIn.listen((_) => _finishSignIn());
    if (widget.links) _links = AppLinks().uriLinkStream.listen(_open, onError: (_) {});
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_links?.cancel());
    unawaited(_signedIn?.cancel());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      // The list of another month may be due, and the others may have changed this one.
      ref.invalidate(monthProvider);
      unawaited(ref.read(appProvider.notifier).sync());
    } else {
      unawaited(ref.read(storeProvider).flush());
    }
  }

  /// A guest signs in again after every start. Only someone with an email or Google lands here for the first time.
  Future<void> _finishSignIn() async {
    final store = ref.read(storeProvider);
    if (!ref.read(backendProvider)!.hasEmail) return;
    final move = store.values['move'] as String?;
    if (move == null && store.section('login').isEmpty && ref.read(appProvider).phase == Phase.ready) return;
    store.save({'move': null});
    await ref.read(appProvider.notifier).signedIn(moveCode: move);
  }

  void _open(Uri link) {
    final code = codeInLink(link);
    if (code == null) return;
    final phase = ref.read(appProvider).phase;
    if (phase == Phase.ready) return;
    _navigator.currentState
      ?..popUntil((route) => route.isFirst)
      ..push(MaterialPageRoute<void>(builder: (_) => EnterPage(join: true, code: code)));
  }

  @override
  Widget build(BuildContext context) {
    final prefs = ref.watch(prefsProvider);
    final inside = ref.watch(appProvider.select((app) => app.phase == Phase.ready || app.phase == Phase.local));
    final shopper = inside && prefs.role == Role.shopper;
    return MaterialApp(
      title: 'MonthBasket',
      debugShowCheckedModeBanner: false,
      navigatorKey: _navigator,
      theme: buildTheme(Brightness.light, shopper: shopper),
      darkTheme: buildTheme(Brightness.dark, shopper: shopper),
      themeMode: prefs.theme,
      themeAnimationDuration: Motion.slow,
      locale: localeOf(prefs.language),
      supportedLocales: [for (final language in languages) localeOf(language.code)],
      localizationsDelegates: localizationsDelegates,
      // Android can start with a window of no size at all, which no page is made for.
      builder: (context, child) => MediaQuery.sizeOf(context).isEmpty
          ? const SizedBox.shrink()
          : AnnotatedRegion(value: systemBars(Theme.of(context).brightness), child: WordsScope(child: child!)),
      home: const Gate(),
    );
  }
}

/// Shows the page that fits: welcome, who are you, or the lists.
class Gate extends ConsumerWidget {
  const Gate({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final phase = ref.watch(appProvider.select((app) => app.phase));
    final role = ref.watch(prefsProvider.select((prefs) => prefs.role));
    return AnimatedSwitcher(
      duration: context.still ? Duration.zero : Motion.slow,
      switchInCurve: Motion.ease,
      child: switch (phase) {
        Phase.welcome || Phase.noFamily => const WelcomePage(),
        _ when role == null => const RolePage(),
        _ => Home(role: role, key: ValueKey(role)),
      },
    );
  }
}
