import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/languages.dart';
import '../l10n/names.dart';
import 'parts.dart';
import 'prefs.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Every language of the app. Picking one changes everything at once.
Future<void> chooseLanguage(BuildContext context) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const LanguagePage()));

class LanguagePage extends ConsumerStatefulWidget {
  const LanguagePage({super.key});

  @override
  ConsumerState<LanguagePage> createState() => _LanguagePageState();
}

class _LanguagePageState extends ConsumerState<LanguagePage> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, side) = (context.c, context.s, sideRoom(context, 16));
    final chosen = ref.watch(prefsProvider.select((prefs) => prefs.language));
    final query = _search.text.trim().toLowerCase();
    final shown = [
      for (final language in languages)
        if (language.name.toLowerCase().contains(query) || language.english.toLowerCase().contains(query)) language,
    ];
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: CustomScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          slivers: [
            SliverPadding(
              padding: EdgeInsets.fromLTRB(side, 8, side, 16),
              sliver: SliverList.list(children: [
                Row(
                  children: [
                    const BackCircle(),
                    const SizedBox(width: 14),
                    Expanded(child: Semantics(header: true, child: Text(s.language, style: Type.title))),
                  ],
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _search,
                  onChanged: (_) => setState(() {}),
                  style: Type.name,
                  decoration: InputDecoration(hintText: s.search, prefixIcon: Icon(LucideIcons.search, size: 20, color: c.muted)),
                ),
              ]),
            ),
            SliverPadding(
              padding: EdgeInsets.fromLTRB(side, 0, side, 30 + MediaQuery.viewPaddingOf(context).bottom),
              sliver: SliverGrid.builder(
                gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 240, mainAxisExtent: 78, mainAxisSpacing: 10, crossAxisSpacing: 10),
                itemCount: shown.length,
                itemBuilder: (context, i) {
                  final language = shown[i];
                  return _Choice(
                    title: language.name,
                    text: language.english,
                    on: language.code == chosen,
                    onTap: () => ref.read(prefsProvider.notifier).setLanguage(language.code),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({required this.title, required this.text, required this.on, required this.onTap});

  final String title;
  final String text;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      selected: on,
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      child: AnimatedContainer(
        duration: Motion.quick,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(
          color: on ? c.accentSoft : c.surface,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: on ? c.accent : Colors.transparent, width: 2),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.name),
                  const SizedBox(height: 2),
                  Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: c.muted)),
                ],
              ),
            ),
            if (on) Icon(LucideIcons.circleCheckBig, size: 20, color: c.accent),
          ],
        ),
      ),
    );
  }
}

/// A second language next to the names of items, for a family that writes in one and shops in another.
Future<void> chooseSecond(BuildContext context) => showSheet<void>(
      context,
      builder: (context) => Consumer(builder: (context, ref, _) {
        final prefs = ref.watch(prefsProvider);
        final now = prefs.second ?? ref.watch(secondNamesProvider).value?.code ?? '';
        void pick(String code) {
          ref.read(prefsProvider.notifier).setSecond(code);
          Navigator.pop(context);
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SheetTitle(context.s.alsoNames),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Pick(context.s.none, on: now.isEmpty, onTap: () => pick('')),
                for (final language in languages)
                  if (language.code != prefs.language && (const {'en', 'mr'}.contains(language.code) || namedLanguages.contains(language.code)))
                    Pick(language.name, on: now == language.code, onTap: () => pick(language.code)),
              ],
            ),
          ],
        );
      }),
    );
