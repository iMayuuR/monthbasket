import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/catalog.dart';
import '../core/price_book.dart';
import '../core/quantity.dart';
import '../core/search.dart';
import '../data/app.dart';
import '../data/models.dart';
import '../l10n/names.dart';
import 'prefs.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// What most homes buy every month, for a family without earlier lists. By item id.
const _staples = [1, 900027, 2, 3, 900008, 17, 31, 21, 14, 28, 15, 12, 19, 16, 900062, 900063, 900064, 900065, 20, 30, 900009, 32, 26, 900018, 900021, 25, 900024];

/// The items to offer first: what this family usually buys, or the staples.
final usualCatalogProvider = Provider.family<List<CatalogItem>, String>((ref, month) {
  final catalog = ref.watch(catalogProvider);
  final byId = {for (final item in catalog) item.id: item};
  final byKey = {for (final item in catalog.reversed) item.key: item};
  final usual = <num, CatalogItem>{};
  for (final item in ref.watch(usualItemsProvider(month))) {
    if (byId[item.catalogId] ?? byKey[item.key] case final known?) usual[known.id] = known;
  }
  if (usual.length < 8) {
    for (final id in _staples) {
      if (byId[id] case final known?) usual[known.id] = known;
    }
  }
  return usual.values.toList();
});

/// Finds items by any name: the family's, English, the chosen languages, and what shops call them.
final searchProvider = Provider<SearchIndex<CatalogItem>>((ref) {
  final languages = [namesNow(ref.watch(prefsProvider.select((prefs) => prefs.language))), ref.watch(secondNamesProvider).value].nonNulls;
  return SearchIndex([
    for (final item in ref.watch(catalogProvider))
      (
        item,
        [
          item.localName, item.englishName, ...aliasesFor(item.key), //
          for (final names in languages) ?names.byId[item.id],
        ],
      ),
  ]);
});

/// The entries of a month by the catalog item they came from, and by what they are.
class OnList {
  OnList(List<ListItem> items) : _byId = {for (final item in items) item.catalogId: item}, _byKey = {for (final item in items) item.key: item};

  final Map<num?, ListItem> _byId;
  final Map<String, ListItem> _byKey;

  /// "Poha" and "Thin poha" share a price but are two things on a list.
  ListItem? find(CatalogItem item) => _byId[item.id] ?? (_byKey[item.key]?.catalogId == null || baseItem(item.id) == null ? _byKey[item.key] : null);
}

final onListProvider = Provider.family<OnList, String>((ref, month) => OnList(ref.watch(monthListProvider(month)).items));

extension Shelf on WidgetRef {
  App get app => read(appProvider.notifier);

  /// Puts something on the list, in the amount that this family usually takes.
  ListItem putOnList(String month, CatalogItem item, {String? quantity}) {
    HapticFeedback.lightImpact();
    final entry = ListItem.of(item, quantity: quantity ?? usualQuantity(item, read(habitsProvider)[item.key] ?? const []), by: read(appProvider).me);
    app.addItems(month, [entry]);
    return entry;
  }

  void takeOff(BuildContext context, String month, ListItem item) {
    HapticFeedback.mediumImpact();
    app.removeItems(month, [item]);
    toast(context, '${context.s.removed}: ${context.w.name(item)}', action: context.s.undo, onAction: () => app.restoreItems(month, [item]));
  }

  /// One step up or down. Below the smallest amount the item leaves the list.
  void step(BuildContext context, String month, ListItem item, int direction) {
    final next = stepQuantity(item.quantity, direction);
    if (next == null) return takeOff(context, month, item);
    HapticFeedback.selectionClick();
    app.editItem(month, item, {'quantity': next});
  }
}

/// - 1 kg +
class QuantityStepper extends StatelessWidget {
  const QuantityStepper({super.key, required this.text, required this.onStep, this.onText, this.height = 38, this.strong = true});

  final String text;
  final ValueChanged<int> onStep;
  final VoidCallback? onText;
  final double height;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final (back, front) = strong ? (c.accent, c.accentInk) : (c.raised, c.ink);
    Widget side(String sign, int direction, String label) => Press(
          depth: 0.85,
          label: label,
          onTap: () => onStep(direction),
          child: SizedBox(
            width: height * 0.9,
            height: height,
            child: Center(child: CustomPaint(size: const Size.square(13), painter: _Sign(front, plus: direction > 0))),
          ),
        );
    return Container(
      height: height,
      decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(height * 0.34)),
      child: Row(
        children: [
          side('-', -1, '${context.s.quantity} -'),
          Expanded(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onText,
              child: Center(
                // Between the buttons of a narrow card there is no room for letters. The amount also stands above them.
                child: LayoutBuilder(
                  builder: (context, room) => room.maxWidth < 44
                      ? Container(width: 1.5, height: height * 0.45, color: front.withValues(alpha: 0.3))
                      : FittedBox(
                          fit: BoxFit.scaleDown,
                          child: AnimatedSwitcher(
                            duration: Motion.quick,
                            child: Text(text, key: ValueKey(text), maxLines: 1, style: (height > 44 ? Type.name : Type.label).copyWith(color: front, fontWeight: FontWeight.w700)),
                          ),
                        ),
                ),
              ),
            ),
          ),
          side('+', 1, '${context.s.quantity} +'),
        ],
      ),
    );
  }
}

class _Sign extends CustomPainter {
  const _Sign(this.color, {required this.plus});

  final Color color;
  final bool plus;

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = color
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    final middle = size.center(Offset.zero);
    canvas.drawLine(Offset(1, middle.dy), Offset(size.width - 1, middle.dy), line);
    if (plus) canvas.drawLine(Offset(middle.dx, 1), Offset(middle.dx, size.height - 1), line);
  }

  @override
  bool shouldRepaint(_Sign old) => old.color != color || old.plus != plus;
}
