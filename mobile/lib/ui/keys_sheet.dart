import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/app.dart';
import '../data/models.dart';
import 'parts.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

const aiProviders = {'gemini': 'Google Gemini', 'openai': 'OpenAI', 'openrouter': 'OpenRouter', 'fastrouter': 'FastRouter', 'quickcommerce': 'QuickCommerce API'};

/// Every provider starts its keys in its own way. Null when it could be any.
String? providerOf(String key) => switch (key) {
      _ when key.startsWith('AIza') || key.startsWith('AQ.') => 'gemini',
      _ when key.startsWith('sk-or-') => 'openrouter',
      _ when key.startsWith('sk-v1-') => 'fastrouter',
      _ when key.startsWith('sk-') => 'openai',
      _ => null,
    };

/// The key that lets the whole family use AI. [instead] is another way to get the job done without one.
Future<void> showAiKey(BuildContext context, {({String text, VoidCallback onTap})? instead}) =>
    showSheet<void>(context, builder: (_) => _KeySheet(kind: 'ai', instead: instead));

Future<void> showPriceKey(BuildContext context) => showSheet<void>(context, builder: (_) => const _KeySheet(kind: 'prices'));

class _KeySheet extends ConsumerStatefulWidget {
  const _KeySheet({required this.kind, this.instead});

  final String kind;
  final ({String text, VoidCallback onTap})? instead;

  @override
  ConsumerState<_KeySheet> createState() => _KeySheetState();
}

class _KeySheetState extends ConsumerState<_KeySheet> {
  final _key = TextEditingController();
  String _provider = 'gemini';
  bool _busy = false;
  Object? _problem;

  bool get _isAi => widget.kind == 'ai';

  @override
  void dispose() {
    _key.dispose();
    super.dispose();
  }

  Future<void> _try(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await work();
      HapticFeedback.mediumImpact();
      _key.clear();
    } on AppError catch (error) {
      if (mounted) setState(() => _problem = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _paste() async {
    final text = (await Clipboard.getData(Clipboard.kTextPlain))?.text?.trim() ?? '';
    if (text.isEmpty || !mounted) return;
    _key.text = text;
    _typed(text);
  }

  void _typed(String text) => setState(() => _provider = providerOf(text.trim()) ?? _provider);

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    final app = ref.watch(appProvider);
    final saved = app.keys[widget.kind];
    final owner = app.members.where((member) => member.owner).firstOrNull;
    final instead = widget.instead;
    final canChange = app.phase == Phase.ready && app.isOwner;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(_isAi ? s.aiKey : s.priceKey, text: _isAi ? s.aiKeyText : s.priceKeyText),
        if (_problem case final problem?) Padding(padding: const EdgeInsets.only(bottom: 16), child: Problem(context.w.error(problem))),
        if (saved != null) ...[
          Panel(
            radius: 20,
            padding: const EdgeInsets.all(16),
            color: c.accentSoft,
            child: Row(
              children: [
                Icon(LucideIcons.badgeCheck, color: c.accent),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(s.aiKeyOn, style: Type.name),
                      Text('${aiProviders[saved.provider] ?? saved.provider}  ••••${saved.hint}', style: Type.small.copyWith(color: c.muted)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          BigButton(s.done, onTap: () => Navigator.pop(context)),
          if (canChange) ...[
            const SizedBox(height: 10),
            BigButton(s.removeKey, tone: Tone.danger, busy: _busy, onTap: () => _try(() => ref.read(appProvider.notifier).removeKey(widget.kind))),
          ],
        ] else if (!canChange) ...[
          Panel(
            radius: 20,
            child: Row(
              children: [
                Icon(LucideIcons.keyRound, color: c.accent),
                const SizedBox(width: 14),
                Expanded(child: Text(app.phase == Phase.ready && owner != null ? s.aiKeyAsk(owner.name) : s.errorNoKey, style: Type.body)),
              ],
            ),
          ),
        ] else ...[
          if (_isAi)
            Padding(
              padding: const EdgeInsets.only(bottom: 20),
              child: Press(
                onTap: () => launchUrl(Uri.parse('https://aistudio.google.com/apikey'), mode: LaunchMode.externalApplication),
                child: Panel(
                  radius: 20,
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      Container(width: 44, height: 44, decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(14)), child: Icon(LucideIcons.gift, size: 22, color: c.accent)),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(s.freeKey, style: Type.name),
                            const SizedBox(height: 2),
                            Text(s.freeKeySteps, style: Type.small.copyWith(color: c.muted)),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Icon(LucideIcons.externalLink, size: 18, color: c.muted),
                    ],
                  ),
                ),
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.only(bottom: 20),
              child: RowGroup([
                RowButton(icon: LucideIcons.store, title: 'quickcommerceapi.com', onTap: () => launchUrl(Uri.parse('https://quickcommerceapi.com'), mode: LaunchMode.externalApplication), trailing: Icon(LucideIcons.externalLink, size: 18, color: c.muted)),
              ]),
            ),
          Field(
            label: s.pasteKey,
            controller: _key,
            correct: false,
            capitals: TextCapitalization.none,
            onChanged: _typed,
            help: s.keySafe,
            suffix: RoundButton(LucideIcons.clipboardPaste, label: s.pasteKey, size: 42, back: Colors.transparent, onTap: _paste),
          ),
          if (_isAi && _key.text.trim().isNotEmpty && providerOf(_key.text.trim()) == null)
            Padding(
              padding: const EdgeInsets.only(bottom: 18),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final provider in const ['gemini', 'openai', 'openrouter', 'fastrouter'])
                    Pick(aiProviders[provider]!, on: provider == _provider, onTap: () => setState(() => _provider = provider)),
                ],
              ),
            ),
          BigButton(
            s.save,
            busy: _busy,
            onTap: _key.text.trim().length < 12 ? null : () => _try(() => ref.read(appProvider.notifier).saveKey(widget.kind, _isAi ? _provider : 'quickcommerce', _key.text.trim())),
          ),
        ],
        if (instead != null && saved == null) ...[
          const SizedBox(height: 10),
          BigButton(
            instead.text,
            tone: Tone.plain,
            onTap: () {
              Navigator.pop(context);
              instead.onTap();
            },
          ),
        ],
      ],
    );
  }
}
