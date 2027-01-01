import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/estimates.dart';
import '../core/quantity.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'family_page.dart';
import 'keys_sheet.dart';
import 'parts.dart';
import 'spending_page.dart' show FromTo;
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// One market price before and after an update. [before] is null when only a rough guess was known.
typedef MovedPrice = ({String key, String localName, String englishName, num id, String category, num? before, num now, PriceUnit unit});

/// Prices that came back from the server, as they are saved and as they are shown.
({Map<String, num?> saved, List<MovedPrice> moved}) newPrices(Json rates, List<ListItem> asked, Prices prices, DateTime time) {
  final saved = <String, num?>{};
  final moved = <MovedPrice>[];
  for (final item in {for (final item in asked) item.key: item}.values) {
    for (final perPack in const [false, true]) {
      final rate = ((rates['${perPack ? 'pack' : 'kg'}:${item.key}'] as Map?)?['rate'] as num?);
      if (rate == null || rate <= 0) continue;
      final key = marketKey(item.key, perPack: perPack);
      final old = prices.market(localName: item.localName, englishName: item.englishName, category: item.category);
      final before = prices.saved[key] ?? (perPack ? old?.perPack : old?.perBase);
      if (prices.saved[key] != rate) saved[key] = rate;
      if (before == null || (before - rate).abs() / rate >= 0.01) {
        moved.add((
          key: item.key, localName: item.localName, englishName: item.englishName, id: item.catalogId ?? 0, category: item.category, //
          before: before, now: rate, unit: perPack ? PriceUnit.piece : (quantityOf(item.quantity).unit == PriceUnit.litre ? PriceUnit.litre : PriceUnit.kg),
        ));
      }
    }
  }
  saved[marketUpdated] = time.millisecondsSinceEpoch;
  double size(MovedPrice price) => price.before == null ? 0 : ((price.now - price.before!) / price.before!).abs();
  return (saved: saved, moved: moved..sort((a, b) => size(b).compareTo(size(a))));
}

/// One tap asks the server for today's prices of everything this family buys. No AI takes part.
Future<void> updatePrices(BuildContext context, WidgetRef ref) async {
  final family = ref.read(appProvider).family;
  if (family == null) return;
  if (family.pincode == null) {
    await editStore(context);
    if (!context.mounted || ref.read(appProvider).family?.pincode == null) return;
  }
  await showSheet<void>(context, builder: (_) => const _UpdateSheet());
}

class _UpdateSheet extends ConsumerStatefulWidget {
  const _UpdateSheet();

  @override
  ConsumerState<_UpdateSheet> createState() => _UpdateSheetState();
}

class _UpdateSheetState extends ConsumerState<_UpdateSheet> {
  Object? _problem;
  List<MovedPrice>? _moved;
  Map<String, num?> _before = const {};
  String _note = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _ask());
  }

  /// This month's list, and what the family usually buys.
  List<ListItem> get _wanted {
    final month = ref.read(monthProvider);
    final usual = {for (final item in ref.read(usualItemsProvider(month))) item.key: item};
    for (final item in ref.read(monthListProvider(month)).items) {
      usual[item.key] = item;
    }
    return [for (final item in usual.values) if (!item.key.startsWith('name:')) item];
  }

  Future<void> _ask() async {
    setState(() => _problem = null);
    try {
      final wanted = _wanted;
      final prices = ref.read(pricesProvider);
      final answer = await ref.read(backendProvider)!.call('prices', {
        'keys': [
          for (final item in wanted)
            '${quantityOf(item.quantity).unit == PriceUnit.piece && (prices.market(localName: item.localName, englishName: item.englishName)?.perBase == null) ? 'pack' : 'kg'}:${item.key}',
        ],
      });
      final rates = (answer['rates'] as Map? ?? const {}).cast<String, Object?>();
      final problem = answer['problem'] as String? ?? '';
      final (:saved, :moved) = newPrices(rates, wanted, prices, now());
      if (rates.isNotEmpty) {
        _before = {for (final key in saved.keys) key: prices.saved[key]};
        ref.read(appProvider.notifier).setPrices(saved);
      }
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      setState(() {
        _moved = moved;
        _note = rates.isEmpty && problem.isNotEmpty ? problem : '';
      });
    } on Object catch (error) {
      if (mounted) setState(() => _problem = error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, w, moved) = (context.c, context.s, context.w, _moved);
    final done = BigButton(s.done, onTap: () => Navigator.pop(context));
    if (_problem case final problem?) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [SheetTitle(s.updatePrices), Problem(w.error(problem)), const SizedBox(height: 16), BigButton(s.tryAgain, onTap: _ask)],
      );
    }
    if (moved == null) {
      return Column(
        children: [
          const SizedBox(height: 30),
          const SizedBox.square(dimension: 54, child: CircularProgressIndicator(strokeWidth: 5, strokeCap: StrokeCap.round)),
          const SizedBox(height: 26),
          Text(s.updatingPrices, style: Type.title.copyWith(fontSize: 25)),
          const SizedBox(height: 6),
          Text(s.takesAMinute, textAlign: TextAlign.center, style: Type.body.copyWith(color: c.muted)),
          const SizedBox(height: 40),
        ],
      );
    }
    if (_note.isNotEmpty) {
      final noKey = _note == 'no_key';
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(s.updatePrices, text: noKey ? s.pricesSoon : w.error(AppError(_note))),
          if (ref.watch(appProvider).isOwner) ...[
            BigButton(
              s.priceKey,
              icon: LucideIcons.keyRound,
              onTap: () {
                Navigator.pop(context);
                showPriceKey(context);
              },
            ),
            const SizedBox(height: 10),
          ],
          BigButton(s.done, tone: Tone.plain, onTap: () => Navigator.pop(context)),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(moved.isEmpty ? s.pricesSame : s.pricesUpdated(moved.length)),
        for (final price in moved.take(12))
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              children: [
                ItemTile(art: artOf(price.key, price.category), category: price.category, size: 44),
                const SizedBox(width: 13),
                Expanded(
                  child: Text(
                    w.name(ListItem({'catalogItemId': price.id, 'marathiName': price.localName, 'name': price.englishName})),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Type.name,
                  ),
                ),
                const SizedBox(width: 8),
                if (price.before case final before?)
                  FromTo(w.money(before), s.perUnit(w.money(price.now), w.perUnit(price.unit)))
                else
                  Text(s.perUnit(w.money(price.now), w.perUnit(price.unit)), style: Type.label),
              ],
            ),
          ),
        const SizedBox(height: 10),
        done,
        if (moved.isNotEmpty) ...[
          const SizedBox(height: 10),
          BigButton(
            s.undo,
            tone: Tone.plain,
            onTap: () {
              ref.read(appProvider.notifier).setPrices(_before);
              Navigator.pop(context);
            },
          ),
        ],
      ],
    );
  }
}
