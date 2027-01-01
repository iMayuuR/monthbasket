import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import '../data/models.dart';
import '../l10n/languages.dart';
import 'drawings.dart';
import 'language_sheet.dart';
import 'parts.dart';
import 'prefs.dart';
import 'sign_in.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// The first thing anyone sees: what the app does, and the three ways in.
class WelcomePage extends ConsumerWidget {
  const WelcomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s) = (context.c, context.s);
    final noFamily = ref.watch(appProvider.select((app) => app.phase)) == Phase.noFamily;
    final ways = ref.watch(signInWaysProvider).value ?? const SignInWays();
    final size = MediaQuery.sizeOf(context);
    final side = sideRoom(context, 24);

    void open(Widget page) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: systemBars(context.isDark ? Brightness.dark : Brightness.light).copyWith(statusBarIconBrightness: Brightness.light),
      child: Scaffold(
        body: CustomScrollView(
          slivers: [
            SliverFillRemaining(
              hasScrollBody: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: Container(
                      constraints: BoxConstraints(minHeight: size.height * 0.4),
                      decoration: BoxDecoration(
                        color: brandOrange,
                        borderRadius: BorderRadius.vertical(bottom: Radius.elliptical(size.width / 2, 44)),
                      ),
                      child: SafeArea(
                        bottom: false,
                        child: Column(
                          children: [
                            Padding(
                              padding: EdgeInsetsDirectional.fromSTEB(side, 10, 14, 0),
                              child: Row(
                                children: [
                                  Expanded(child: Text('MonthBasket', style: Type.heading.copyWith(color: Colors.white, fontWeight: FontWeight.w800))),
                                  LanguageChip(onTap: () => chooseLanguage(context)),
                                ],
                              ),
                            ),
                            const Spacer(),
                            BasketScene(
                              const ['tomato', 'banana', 'milk', 'bread', 'coriander-leaves'],
                              size: min(size.width * 0.78, max(170, size.height * 0.33)),
                              tick: brandOrange,
                            ),
                            const Spacer(),
                            const SizedBox(height: 18),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(side, 26, side, 18 + MediaQuery.viewPaddingOf(context).bottom),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Entrance(order: 1, child: Text(s.welcomeTitle, textAlign: TextAlign.center, style: Type.title.copyWith(fontSize: 31, height: 1.14))),
                        const SizedBox(height: 10),
                        Entrance(order: 2, child: Text(s.welcomeText, textAlign: TextAlign.center, style: Type.body.copyWith(color: c.muted))),
                        const SizedBox(height: 26),
                        Entrance(order: 3, child: BigButton(s.startFamily, icon: LucideIcons.house, onTap: () => open(const EnterPage(join: false)))),
                        const SizedBox(height: 10),
                        Entrance(order: 4, child: BigButton(s.haveCode, tone: Tone.soft, icon: LucideIcons.ticket, onTap: () => open(const EnterPage(join: true)))),
                        const SizedBox(height: 4),
                        Entrance(
                          order: 5,
                          child: Wrap(
                            alignment: WrapAlignment.center,
                            children: [
                              if (noFamily)
                                _Link(s.signOut, onTap: () => ref.read(appProvider.notifier).signOut())
                              else ...[
                                _Link(s.justMe, onTap: ref.read(appProvider.notifier).useWithoutAccount),
                                if (ways.any) _Link(s.signIn, onTap: () => open(const SignInPage())),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link(this.text, {required this.onTap});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Press(
        onTap: onTap,
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14), child: Text(text, style: Type.label.copyWith(fontSize: 15, color: context.c.muted))),
      );
}

/// "English", to change the language before anything else.
class LanguageChip extends ConsumerWidget {
  const LanguageChip({super.key, required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Press(
        onTap: onTap,
        label: '${context.s.language}: ${languageOf(ref.watch(prefsProvider).language).name}',
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(LucideIcons.languages, size: 18, color: Color(0xFF1C1712)),
              const SizedBox(width: 8),
              Text(languageOf(ref.watch(prefsProvider).language).name, style: Type.label.copyWith(color: const Color(0xFF1C1712))),
            ],
          ),
        ),
      );
}

final _notInCode = RegExp('[^A-Z0-9]');

/// Starting a family or joining one. It needs a name and a picture, nothing else.
class EnterPage extends ConsumerStatefulWidget {
  const EnterPage({super.key, required this.join, this.code = ''});

  final bool join;

  /// From an invite link.
  final String code;

  @override
  ConsumerState<EnterPage> createState() => _EnterPageState();
}

class _EnterPageState extends ConsumerState<EnterPage> {
  late final _code = TextEditingController(text: widget.code);
  final _name = TextEditingController();
  final _family = TextEditingController();
  int _avatar = 0;
  bool _keepList = false;
  bool _busy = false;
  Object? _problem;

  @override
  void dispose() {
    for (final field in [_code, _name, _family]) {
      field.dispose();
    }
    super.dispose();
  }

  bool get _ready => _name.text.trim().isNotEmpty && (!widget.join || _code.text.length == 8);

  Future<void> _go() async {
    if (!_ready || _busy) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _problem = null;
    });
    final app = ref.read(appProvider.notifier);
    final name = _name.text.trim();
    try {
      if (widget.join) {
        await app.joinFamily(code: _code.text, name: name, avatar: _avatar, keepList: _keepList);
      } else {
        final family = _family.text.trim();
        await app.startFamily(family: family.isEmpty ? context.s.ourFamily : family, name: name, avatar: _avatar);
      }
      HapticFeedback.mediumImpact();
      if (mounted) Navigator.popUntil(context, (route) => route.isFirst);
    } on AppError catch (error) {
      if (mounted) setState(() => _problem = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = context.s;
    final hasList = ref.watch(dataProvider.select((data) => data.months.values.any((list) => list.items.isNotEmpty)));
    return SubPage(
      title: widget.join ? s.haveCode : s.startFamily,
      bottom: BigButton(widget.join ? s.join : s.startFamily, busy: _busy, onTap: _ready ? _go : null),
      children: [
        if (_problem case final problem?) Padding(padding: const EdgeInsets.only(bottom: 18), child: Problem(context.w.error(problem))),
        if (widget.join)
          Field(
            label: s.familyCode,
            controller: _code,
            help: s.familyCodeHelp,
            autofocus: widget.code.isEmpty,
            correct: false,
            capitals: TextCapitalization.characters,
            align: TextAlign.center,
            hint: '••••••••',
            style: Type.title.copyWith(letterSpacing: 7),
            formatters: [
              TextInputFormatter.withFunction((old, typed) {
                final text = typed.text.toUpperCase().replaceAll(_notInCode, '');
                final short = text.length > 8 ? text.substring(0, 8) : text;
                return short == typed.text ? typed : TextEditingValue(text: short, selection: TextSelection.collapsed(offset: short.length));
              }),
            ],
            onChanged: (_) => setState(() {}),
          ),
        Field(
          label: s.yourName,
          controller: _name,
          autofocus: !widget.join || widget.code.isNotEmpty,
          capitals: TextCapitalization.words,
          autofill: const [AutofillHints.givenName],
          formatters: [LengthLimitingTextInputFormatter(40)],
          onChanged: (_) => setState(() {}),
        ),
        FacePicker(_avatar, onPick: (avatar) => setState(() => _avatar = avatar)),
        const SizedBox(height: 20),
        if (!widget.join)
          Field(
            label: s.familyName,
            controller: _family,
            hint: s.ourFamily,
            capitals: TextCapitalization.words,
            formatters: [LengthLimitingTextInputFormatter(40)],
          )
        else if (hasList)
          Panel(
            radius: 18,
            padding: EdgeInsets.zero,
            child: CheckboxListTile(
              value: _keepList,
              onChanged: (on) => setState(() => _keepList = on!),
              title: Text(s.keepMyList, style: Type.body),
              controlAffinity: ListTileControlAffinity.leading,
            ),
          ),
      ],
    );
  }
}

class FacePicker extends StatelessWidget {
  const FacePicker(this.avatar, {super.key, required this.onPick});

  final int avatar;
  final ValueChanged<int> onPick;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 12), child: Text(context.s.choosePicture, style: Type.label.copyWith(color: context.c.muted))),
          LayoutBuilder(builder: (context, room) {
            final inRow = (room.maxWidth / 66).floor().clamp(5, 10);
            const gap = 12.0;
            final size = (room.maxWidth - gap * (inRow - 1)) / inRow;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                for (var i = 0; i < faces; i++)
                  Press(
                    depth: 0.88,
                    selected: i == avatar,
                    label: '${context.s.choosePicture} ${i + 1}',
                    onTap: () {
                      HapticFeedback.selectionClick();
                      onPick(i);
                    },
                    child: AnimatedScale(
                      scale: i == avatar ? 1 : 0.9,
                      duration: Motion.normal,
                      curve: Motion.pop,
                      child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Face(i, size: size, ring: i == avatar ? context.c.accent : null),
                          if (i == avatar)
                            PositionedDirectional(
                              end: -3,
                              bottom: -3,
                              child: Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(color: context.c.accent, shape: BoxShape.circle, border: Border.all(color: context.c.bg, width: 2)),
                                child: Icon(LucideIcons.check, size: 11, color: context.c.accentInk),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          }),
        ],
      );
}
