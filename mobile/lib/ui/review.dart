import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:speech_to_text/speech_to_text.dart';

import '../core/catalog.dart';
import '../core/quantity.dart';
import '../core/search.dart';
import '../data/app.dart';
import '../data/models.dart';
import '../l10n/languages.dart';
import 'ask_ai.dart';
import 'item_sheet.dart';
import 'parts.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Something that was spoken, photographed or worked out by the AI, before it goes on the list.
class Draft {
  Draft(this.item, {required this.quantity, this.sure = true, this.isNew = false});

  CatalogItem item;
  String quantity;

  /// False when the writing was hard to read.
  final bool sure;

  /// Not in the catalog yet.
  bool isNew;
  bool on = true;
}

/// The catalog item that a name means, if it is clear enough.
CatalogItem? matchItem(WidgetRef ref, String name, [double least = 0.56]) => switch (ref.read(searchProvider).find(name, limit: 1)) {
      [(final item, final score)] when score >= least => item,
      _ => null,
    };

Draft _draft(WidgetRef ref, String name, String quantity, {CatalogItem? known, String english = '', String category = 'Other', bool sure = true}) {
  final item = known ?? CatalogItem(id: newId(), localName: name, englishName: english.isEmpty ? name : english, category: category, quantity: quantity);
  final habits = ref.read(habitsProvider)[item.key] ?? const [];
  return Draft(item, quantity: quantity.isEmpty ? usualQuantity(item, habits) : tidyQuantity(quantity), sure: sure, isNew: known == null);
}

List<Draft> draftsOf(WidgetRef ref, List<SpokenItem> spoken) => [for (final (:name, :quantity) in spoken) _draft(ref, name, quantity, known: matchItem(ref, name))];

/// The AI gives the number of the catalog item where it knows one.
List<Draft> _draftsOfAnswer(WidgetRef ref, Json answer, List<CatalogItem> catalog) => [
      for (final entry in (answer['items'] as List? ?? const []).whereType<Map<String, Object?>>())
        if ((entry['name'] as String? ?? '').trim() case final name when name.isNotEmpty)
          _draft(
            ref, name, entry['quantity'] as String? ?? '', //
            known: switch (entry['number']) {
              final num number when number >= 1 && number <= catalog.length => catalog[number.toInt() - 1],
              _ => matchItem(ref, name, 0.85) ?? matchItem(ref, entry['englishName'] as String? ?? '', 0.85),
            },
            english: entry['englishName'] as String? ?? '',
            category: categories.contains(entry['category']) ? entry['category']! as String : 'Other',
            sure: entry['sure'] != false,
          ),
    ];

List<String> _catalogLines(List<CatalogItem> catalog) =>
    [for (final item in catalog) item.localName == item.englishName ? item.localName : '${item.localName} / ${item.englishName}'];

/// Takes a photo of a handwritten list and reads it.
Future<void> photoOfList(BuildContext context, WidgetRef ref, String month) async {
  if (!await readyForAi(context, ref) || !context.mounted) return;
  final pages = await pickPages(context, title: context.s.photoOfList);
  if (pages == null || !context.mounted) return;
  await _askAndReview(context, ref, month, context.s.readingList, {
    'task': 'list',
    'files': [for (final page in pages) {'mimeType': page.mimeType, 'base64': page.base64}],
  });
}

/// "Pav bhaji for 10 people" becomes a list of what to buy.
Future<void> planMeal(BuildContext context, WidgetRef ref, String month) async {
  if (!await readyForAi(context, ref) || !context.mounted) return;
  final wish = await askText(context, title: context.s.planMeal, label: context.s.planMeal, hint: context.s.planHint);
  if (wish == null || wish.isEmpty || !context.mounted) return;
  await _askAndReview(context, ref, month, context.s.thinking, {'task': 'plan', 'text': wish, 'language': languageOf(context.w.code).english});
}

Future<void> _askAndReview(BuildContext context, WidgetRef ref, String month, String title, Json question) async {
  final catalog = ref.read(catalogProvider);
  final drafts = await waitFor(context, title: title, work: () async {
    final answer = await ref.read(backendProvider)!.call('ai', {...question, 'catalog': _catalogLines(catalog)});
    final drafts = _draftsOfAnswer(ref, answer, catalog);
    return drafts.isEmpty ? throw const AppError('nothing_found') : drafts;
  });
  if (drafts != null && context.mounted) await reviewItems(context, month, drafts);
}

/// Shows what was understood. Returns true when things went on the list.
Future<bool> reviewItems(BuildContext context, String month, List<Draft> drafts) async =>
    await Navigator.push<bool>(context, MaterialPageRoute(fullscreenDialog: true, builder: (_) => _ReviewPage(month, drafts))) ?? false;

class _ReviewPage extends ConsumerStatefulWidget {
  const _ReviewPage(this.month, this.drafts);

  final String month;
  final List<Draft> drafts;

  @override
  ConsumerState<_ReviewPage> createState() => _ReviewPageState();
}

class _ReviewPageState extends ConsumerState<_ReviewPage> {
  late final Map<Draft, bool> _onList;

  @override
  void initState() {
    super.initState();
    final list = ref.read(onListProvider(widget.month));
    _onList = {for (final draft in widget.drafts) draft: list.find(draft.item) != null};
    for (final draft in widget.drafts) {
      draft.on = !_onList[draft]!;
    }
  }

  void _add() {
    final picked = widget.drafts.where((draft) => draft.on).toList();
    for (final draft in picked) {
      if (draft.isNew) ref.app.saveCatalogItem(draft.item);
    }
    ref.app.addItems(widget.month, [for (final draft in picked) ListItem.of(draft.item, quantity: draft.quantity, by: ref.read(appProvider).me)]);
    HapticFeedback.mediumImpact();
    toast(context, '${context.s.added}: ${context.s.itemCount(picked.length)}');
    Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final count = widget.drafts.where((draft) => draft.on).length;
    return SubPage(
      title: s.checkFirst,
      text: s.checkFirstText,
      bottom: BigButton('${s.add} ($count)', icon: LucideIcons.plus, onTap: count == 0 ? null : _add),
      children: [
        for (final draft in widget.drafts)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Press(
              depth: 0.985,
              selected: draft.on,
              onTap: () => setState(() => draft.on = !draft.on),
              child: AnimatedOpacity(
                duration: Motion.quick,
                opacity: draft.on ? 1 : 0.55,
                child: Panel(
                  radius: 20,
                  padding: const EdgeInsetsDirectional.only(start: 4, end: 10, top: 9, bottom: 9),
                  child: Row(
                    children: [
                      Checkbox(value: draft.on, onChanged: (on) => setState(() => draft.on = on!)),
                      ItemTile(art: artOf(draft.item.key, draft.item.category), category: draft.item.category, size: 48),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(w.nameOf(draft.item), maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.name),
                            if (!draft.sure || _onList[draft]!)
                              Text(_onList[draft]! ? s.onList : s.unsure, style: Type.small.copyWith(color: _onList[draft]! ? c.muted : c.danger))
                            else if (w.otherNameOf(draft.item) case final other?)
                              Text(other, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: c.muted)),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Press(
                        onTap: () => _amount(draft),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 42, minWidth: 58, maxWidth: 110),
                          padding: const EdgeInsets.symmetric(horizontal: 13),
                          decoration: BoxDecoration(color: c.raised, borderRadius: BorderRadius.circular(14)),
                          alignment: Alignment.center,
                          child: Text(w.quantity(draft.quantity), textAlign: TextAlign.center, style: Type.label),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Future<void> _amount(Draft draft) => showSheet<void>(
        context,
        builder: (context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetTitle(context.w.nameOf(draft.item)),
            QuantityPicks(
              options: quantityOptions(draft.item, ref.read(habitsProvider)[draft.item.key] ?? const []),
              chosen: draft.quantity,
              onPick: (quantity) {
                setState(() {
                  draft.quantity = quantity;
                  draft.on = true;
                });
                Navigator.pop(context);
              },
            ),
            if (draft.isNew) ...[
              const SizedBox(height: 22),
              CategoryPicks(
                draft.item.category,
                onPick: (category) {
                  setState(() => draft.item = draft.item.copyWith(category: category));
                  Navigator.pop(context);
                },
              ),
              const SizedBox(height: 18),
              BigButton(
                context.s.itemName,
                tone: Tone.plain,
                icon: LucideIcons.pencil,
                onTap: () async {
                  final name = await askText(context, title: context.s.edit, label: context.s.itemName, text: draft.item.localName);
                  if (name == null || name.isEmpty || !context.mounted) return;
                  setState(() => draft.item = draft.item.copyWith(localName: name, englishName: name));
                  Navigator.pop(context);
                },
              ),
            ],
          ],
        ),
      );
}

/// Listens to a spoken list. The phone turns it into words, so this needs no AI key.
Future<void> speakList(BuildContext context, WidgetRef ref, String month) async {
  final text = await showSheet<String>(context, builder: (_) => const _Listening());
  if (text == null || !context.mounted) return;
  final drafts = draftsOf(ref, readItems(text));
  if (drafts.isEmpty) return toast(context, context.s.errorNothingFound);
  await reviewItems(context, month, drafts);
}

class _Listening extends ConsumerStatefulWidget {
  const _Listening();

  @override
  ConsumerState<_Listening> createState() => _ListeningState();
}

class _ListeningState extends ConsumerState<_Listening> {
  static final _speech = SpeechToText();

  /// Android stops after every pause, so what was heard before is kept here.
  String _before = '';
  String _now = '';
  double _level = 0;
  String? _locale;
  bool _failed = false;
  bool _done = false;

  String get _text => [_before, _now].where((part) => part.isNotEmpty).join(', ');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _start());
  }

  @override
  void dispose() {
    _done = true;
    unawaited(_speech.cancel());
    super.dispose();
  }

  Future<void> _start() async {
    final code = nearest(context.w.code);
    var ready = false;
    try {
      ready = await _speech.initialize(
        onError: (error) {
          if (!mounted || _done) return;
          // Silence is no reason to stop. A missing permission or language is.
          const quiet = {'error_no_match', 'error_speech_timeout', 'error_busy', 'error_client'};
          quiet.contains(error.errorMsg) ? _again() : setState(() => _failed = true);
        },
        onStatus: (status) {
          if (status == SpeechToText.doneStatus) _again();
        },
      );
      if (ready) _locale = _bestLocale([for (final locale in await _speech.locales()) locale.localeId], code);
    } on Object {
      ready = false;
    }
    if (!mounted) return;
    if (!ready) return setState(() => _failed = true);
    await _listen();
  }

  static String? _bestLocale(List<String> known, String code) {
    final fitting = known.where((id) => id.split(RegExp('[_-]')).first == code).toList();
    return fitting.where((id) => id.endsWith('IN')).firstOrNull ?? fitting.firstOrNull;
  }

  Future<void> _listen() async {
    if (_done || !mounted) return;
    await _speech.listen(
      onResult: (result) {
        if (!mounted || _done) return;
        setState(() {
          _now = result.recognizedWords;
          if (result.finalResult) {
            _before = _text;
            _now = '';
          }
        });
      },
      onSoundLevelChange: (level) {
        if (mounted) setState(() => _level = ((level + 2) / 12).clamp(0, 1));
      },
      listenOptions: SpeechListenOptions(
        listenMode: ListenMode.dictation,
        localeId: _locale,
        pauseFor: const Duration(seconds: 6),
        listenFor: const Duration(minutes: 2),
      ),
    );
  }

  void _again() {
    if (!mounted || _done) return;
    setState(() {
      _before = _text;
      _now = '';
      _level = 0;
    });
    Future.delayed(const Duration(milliseconds: 250), _listen);
  }

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(s.speakList, text: _failed ? null : s.listening),
        if (_failed)
          Padding(padding: const EdgeInsets.only(bottom: 20), child: Problem(s.errorMicrophone, action: s.tryAgain, onAction: () {
            setState(() => _failed = false);
            _start();
          }))
        else ...[
          SizedBox(
            height: 150,
            child: Center(
              child: Stack(
                alignment: Alignment.center,
                children: [
                  for (final (size, alpha) in const [(140.0, 0.12), (112.0, 0.2)])
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 120),
                      width: 84 + (size - 84) * _level,
                      height: 84 + (size - 84) * _level,
                      decoration: BoxDecoration(shape: BoxShape.circle, color: c.accent.withValues(alpha: alpha)),
                    ),
                  Container(width: 84, height: 84, decoration: BoxDecoration(color: c.accent, shape: BoxShape.circle), child: Icon(LucideIcons.mic, size: 36, color: c.accentInk)),
                ],
              ),
            ),
          ),
          Container(
            constraints: const BoxConstraints(minHeight: 88),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text(_text, textAlign: TextAlign.center, maxLines: 6, overflow: TextOverflow.ellipsis, style: Type.heading),
          ),
          const SizedBox(height: 8),
        ],
        BigButton(
          s.done,
          onTap: _text.isEmpty
              ? null
              : () {
                  _done = true;
                  Navigator.pop(context, _text);
                },
        ),
      ],
    );
  }
}
