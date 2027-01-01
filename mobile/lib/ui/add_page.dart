import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/catalog.dart';
import '../core/estimates.dart';
import '../core/quantity.dart';
import '../core/search.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'item_sheet.dart';
import 'parts.dart';
import 'review.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

Future<void> openAdd(BuildContext context, String month, {bool typing = false}) =>
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => AddPage(month, typing: typing)));

/// The whole store on shelves. One tap puts something on the list.
class AddPage extends ConsumerStatefulWidget {
  const AddPage(this.month, {super.key, this.typing = false});

  final String month;
  final bool typing;

  @override
  ConsumerState<AddPage> createState() => _AddPageState();
}

const _usual = 'usual';

class _AddPageState extends ConsumerState<AddPage> {
  final _search = TextEditingController();
  final _scroll = ScrollController();
  String _aisle = _usual;

  @override
  void dispose() {
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _open(String aisle) {
    setState(() => _aisle = aisle);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  @override
  Widget build(BuildContext context) {
    final (c, s, side) = (context.c, context.s, sideRoom(context, 14));
    final spoken = readItems(_search.text);
    final catalog = ref.watch(catalogProvider);
    final query = spoken.length == 1 ? spoken.first : null;
    final habits = ref.watch(habitsProvider);

    final found = query == null
        ? const <(CatalogItem, double)>[]
        : ref.watch(searchProvider).find(query.name, limit: 24, boost: (item) => habits.containsKey(item.key) ? 0.06 : 0);
    final shown = query != null
        ? [for (final (item, _) in found) item]
        : _aisle == _usual
            ? ref.watch(usualCatalogProvider(widget.month))
            : [for (final item in catalog) if (item.category == _aisle) item];
    final isNew = query != null && query.name.length > 1 && (found.isEmpty || found.first.$2 < 1);

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(side, 8, side, 10),
              child: Row(
                children: [
                  const BackCircle(),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _search,
                      autofocus: widget.typing,
                      onChanged: (_) => setState(() {}),
                      textInputAction: TextInputAction.search,
                      style: Type.name,
                      decoration: InputDecoration(
                        hint: OneLine(s.searchHint, style: Type.body.copyWith(color: c.muted)),
                        contentPadding: const EdgeInsetsDirectional.only(start: 18, top: 15, bottom: 15),
                        suffixIcon: _search.text.isEmpty
                            ? Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  RoundButton(LucideIcons.mic, size: 42, label: s.speakList, back: Colors.transparent, onTap: () => speakList(context, ref, widget.month)),
                                  // On a narrow phone the words need the room. The page before this one has the camera too.
                                  if (MediaQuery.sizeOf(context).width >= 380)
                                    RoundButton(LucideIcons.camera, size: 42, label: s.photoOfList, back: Colors.transparent, onTap: () => photoOfList(context, ref, widget.month)),
                                  const SizedBox(width: 4),
                                ],
                              )
                            : RoundButton(LucideIcons.x, size: 42, label: s.cancel, back: Colors.transparent, onTap: () => setState(_search.clear)),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            AnimatedSize(
              duration: context.still ? Duration.zero : Motion.normal,
              curve: Motion.ease,
              child: _search.text.trim().isEmpty
                  ? _Aisles(aisle: _aisle, side: side, onPick: _open, aisles: sortCategories(catalog.map((item) => item.category)))
                  : const SizedBox(width: double.infinity),
            ),
            Expanded(
              child: CustomScrollView(
                controller: _scroll,
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                slivers: [
                  if (spoken.length > 1)
                    SliverPadding(
                      padding: EdgeInsets.fromLTRB(side, 6, side, 10),
                      sliver: SliverToBoxAdapter(
                        child: BigButton(
                          '${s.checkFirst} (${spoken.length})',
                          icon: LucideIcons.listChecks,
                          onTap: () async {
                            final added = await reviewItems(context, widget.month, draftsOf(ref, spoken));
                            if (added && mounted) setState(_search.clear);
                          },
                        ),
                      ),
                    ),
                  if (query == null && spoken.isEmpty && _aisle == _usual)
                    SliverPadding(
                      padding: EdgeInsets.fromLTRB(side, 2, side, 12),
                      sliver: SliverToBoxAdapter(child: _PlanCard(onTap: () => planMeal(context, ref, widget.month))),
                    ),
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(side, 2, side, 12),
                    sliver: SliverGrid.builder(
                      gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
                        maxCrossAxisExtent: 150,
                        mainAxisExtent: 198 + 24 * (MediaQuery.textScalerOf(context).scale(10) / 10 - 1) * 3,
                        mainAxisSpacing: 10,
                        crossAxisSpacing: 10,
                      ),
                      itemCount: shown.length,
                      itemBuilder: (context, i) => _ShelfCard(widget.month, shown[i], quantity: query?.quantity ?? '', key: ValueKey(shown[i].id)),
                    ),
                  ),
                  if (isNew)
                    SliverPadding(
                      padding: EdgeInsets.fromLTRB(side, 2, side, 20),
                      sliver: SliverToBoxAdapter(child: _NewItem(query.name, onTap: () => addNew(context, widget.month, query.name, query.quantity))),
                    ),
                  SliverToBoxAdapter(child: SizedBox(height: 110 + MediaQuery.viewPaddingOf(context).bottom)),
                ],
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: _Basket(widget.month, side: side),
      extendBody: true,
    );
  }
}

class _Aisles extends StatelessWidget {
  const _Aisles({required this.aisle, required this.aisles, required this.onPick, required this.side});

  final String aisle;
  final List<String> aisles;
  final ValueChanged<String> onPick;
  final double side;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 72 + MediaQuery.textScalerOf(context).scale(32),
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: EdgeInsets.symmetric(horizontal: side - 4),
          children: [
            _Aisle(context.s.usual, art: 'rice', category: 'Grains', on: aisle == _usual, icon: LucideIcons.sparkles, onTap: () => onPick(_usual)),
            for (final name in aisles) _Aisle(context.w.category(name), art: categoryArt(categories.contains(name) ? name : 'Other'), category: name, on: name == aisle, onTap: () => onPick(name)),
          ],
        ),
      );
}

class _Aisle extends StatelessWidget {
  const _Aisle(this.title, {required this.art, required this.category, required this.on, required this.onTap, this.icon});

  final String title;
  final String art;
  final String category;
  final bool on;
  final IconData? icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      selected: on,
      depth: 0.93,
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      child: SizedBox(
        width: 78,
        child: Column(
          children: [
            AnimatedContainer(
              duration: Motion.quick,
              width: 60,
              height: 60,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: icon == null ? tintOf(context, category) : c.accentSoft,
                borderRadius: BorderRadius.circular(21),
                border: Border.all(color: on ? c.accent : Colors.transparent, width: 2.5),
              ),
              child: icon == null ? Art(art, size: 38) : Icon(icon, color: c.accent, size: 27),
            ),
            const SizedBox(height: 6),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 3),
              child: WholeWords(title, align: TextAlign.center, style: Type.tiny.copyWith(height: 1.2, color: on ? c.ink : c.muted)),
            ),
          ],
        ),
      ),
    );
  }
}

/// "Pav bhaji for 10 people", and the AI works out what to buy.
class _PlanCard extends StatelessWidget {
  const _PlanCard({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      onTap: onTap,
      child: Panel(
        radius: 20,
        padding: const EdgeInsets.fromLTRB(14, 12, 16, 12),
        child: Row(
          children: [
            Container(
              width: 46,
              height: 46,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(15)),
              child: Icon(LucideIcons.chefHat, color: c.accent, size: 23),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(context.s.planMeal, style: Type.name),
                  OneLine(context.s.planHint, style: Type.small.copyWith(color: c.muted)),
                ],
              ),
            ),
            Icon(LucideIcons.sparkles, size: 18, color: c.muted),
          ],
        ),
      ),
    );
  }
}

/// One product on the shelf, with a button that turns into - 1 kg +.
class _ShelfCard extends ConsumerWidget {
  const _ShelfCard(this.month, this.item, {super.key, required this.quantity});

  final String month;
  final CatalogItem item;

  /// The amount that was typed with the name, if any.
  final String quantity;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final entry = ref.watch(onListProvider(month).select((list) => list.find(item)));
    final habits = ref.watch(habitsProvider.select((habits) => habits[item.key])) ?? const [];
    final amount = entry?.quantity ?? (quantity.isNotEmpty ? quantity : usualQuantity(item, habits));
    final estimate = ref.watch(pricesProvider).estimate(
          localName: item.localName, englishName: item.englishName, category: item.category, quantity: amount, catalogId: item.id, price: entry?.price, //
        );
    final on = entry != null;
    // "2 kg rice" while the list says 5 kg: the button offers the change.
    final change = on && quantity.isNotEmpty && w.quantity(quantity) != w.quantity(entry.quantity);
    final strong = context.isDark ? Color.lerp(c.accent, c.ink, 0.25) : c.accent;

    void add() {
      if (entry == null) {
        ref.putOnList(month, item, quantity: quantity.isEmpty ? null : quantity);
      } else if (quantity.isNotEmpty) {
        ref.app.editItem(month, entry, {'quantity': quantity});
      } else {
        _pickAmount(context, ref, entry, habits);
      }
    }

    return Press(
      depth: 0.97,
      onTap: add,
      child: AnimatedContainer(
        duration: Motion.quick,
        decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(22), border: Border.all(color: on ? c.accent : Colors.transparent, width: 2)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 76,
              margin: const EdgeInsets.all(6),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: tintOf(context, item.category), borderRadius: BorderRadius.circular(16)),
              child: AnimatedScale(scale: on ? 1.1 : 1, duration: Motion.normal, curve: Motion.pop, child: Art(artOf(item.key, item.category), size: 54, moving: true)),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(10, 1, 10, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    WholeWords(w.nameOf(item), style: Type.label.copyWith(height: 1.18)),
                    const Spacer(),
                    OneLine(
                      estimate.source == EstimateSource.unknown ? w.quantity(amount) : '${w.quantity(amount)} · ${w.round(estimate.total)}',
                      style: Type.small.copyWith(fontSize: 12.5, color: on ? c.ink : c.muted, fontWeight: on ? FontWeight.w700 : null),
                    ),
                    const SizedBox(height: 6),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 0, 6, 6),
              child: AnimatedSwitcher(
                duration: context.still ? Duration.zero : Motion.quick,
                child: on && !change
                    ? QuantityStepper(
                        key: const ValueKey('on'),
                        text: w.quantity(amount),
                        height: 36,
                        onStep: (direction) => ref.step(context, month, entry, direction),
                        onText: () => _pickAmount(context, ref, entry, habits),
                      )
                    : Container(
                        key: ValueKey('off $change'),
                        height: 36,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(12)),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        child: Semantics(
                          label: change ? '${s.edit}: ${w.quantity(quantity)}' : s.add,
                          excludeSemantics: true,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (change) ...[Icon(LucideIcons.pencil, size: 14, color: strong), const SizedBox(width: 6)],
                              Flexible(child: OneLine(change ? w.quantity(quantity) : s.add, align: Alignment.center, style: Type.label.copyWith(fontWeight: FontWeight.w800, color: strong))),
                            ],
                          ),
                        ),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _pickAmount(BuildContext context, WidgetRef ref, ListItem entry, List<String> habits) => showSheet<void>(
        context,
        builder: (context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetTitle(context.w.nameOf(item)),
            QuantityPicks(
              options: quantityOptions(item, habits),
              chosen: entry.quantity,
              onPick: (quantity) {
                ref.app.editItem(month, entry, {'quantity': quantity});
                Navigator.pop(context);
              },
            ),
          ],
        ),
      );
}

class _NewItem extends StatelessWidget {
  const _NewItem(this.name, {required this.onTap});

  final String name;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), border: Border.all(color: c.line, width: 2)),
        child: Row(
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(15)),
              child: Icon(LucideIcons.packagePlus, color: c.accent, size: 23),
            ),
            const SizedBox(width: 14),
            Expanded(child: Text(context.s.addNamed(name), style: Type.name)),
            Icon(LucideIcons.plus, color: c.accent),
          ],
        ),
      ),
    );
  }
}

/// How many things are on the list and what they cost, always in sight while adding.
class _Basket extends ConsumerWidget {
  const _Basket(this.month, {required this.side});

  final String month;
  final double side;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, w) = (context.c, context.w);
    final count = ref.watch(monthListProvider(month)).items.length;
    final total = ref.watch(costsProvider(month)).estimated;
    return AnimatedSlide(
      offset: count == 0 ? const Offset(0, 1.4) : Offset.zero,
      duration: context.still ? Duration.zero : Motion.normal,
      curve: Motion.ease,
      child: Padding(
        padding: EdgeInsets.fromLTRB(side, 0, side, 14 + (MediaQuery.viewInsetsOf(context).bottom > 0 ? 0 : MediaQuery.viewPaddingOf(context).bottom)),
        child: Press(
          onTap: () => Navigator.pop(context),
          depth: 0.98,
          child: Container(
            constraints: const BoxConstraints(minHeight: 66),
            padding: const EdgeInsetsDirectional.fromSTEB(20, 8, 12, 8),
            decoration: BoxDecoration(
              color: c.accent,
              borderRadius: BorderRadius.circular(24),
              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: context.isDark ? 0.5 : 0.18), blurRadius: 24, offset: const Offset(0, 8))],
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(context.s.itemCount(count), maxLines: 1, style: Type.small.copyWith(color: c.accentInk.withValues(alpha: 0.8), height: 1.2)),
                      Rolling(total, format: w.round, style: Type.heading.copyWith(color: c.accentInk, height: 1.2)),
                    ],
                  ),
                ),
                Container(
                  constraints: const BoxConstraints(minHeight: 44),
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                  decoration: BoxDecoration(color: c.accentInk.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(16)),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(context.s.done, style: Type.name.copyWith(color: c.accentInk)),
                      const SizedBox(width: 8),
                      Icon(LucideIcons.check, size: 20, color: c.accentInk),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Something the catalog does not have. It is in there from now on.
Future<void> addNew(BuildContext context, String month, String name, String quantity) =>
    showSheet<void>(context, builder: (_) => _NewSheet(month, name, quantity));

class _NewSheet extends ConsumerStatefulWidget {
  const _NewSheet(this.month, this.name, this.quantity);

  final String month;
  final String name;
  final String quantity;

  @override
  ConsumerState<_NewSheet> createState() => _NewSheetState();
}

class _NewSheetState extends ConsumerState<_NewSheet> {
  late final _name = TextEditingController(text: widget.name[0].toUpperCase() + widget.name.substring(1));
  String _category = 'Other';
  late String _quantity = widget.quantity.isEmpty ? '1 piece' : widget.quantity;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final name = _name.text.trim();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(context.s.addNamed(name.isEmpty ? widget.name : name)),
        Field(label: context.s.itemName, controller: _name, capitals: TextCapitalization.words, formatters: [LengthLimitingTextInputFormatter(60)], onChanged: (_) => setState(() {})),
        QuantityStepper(
          text: context.w.quantity(_quantity),
          height: 54,
          strong: false,
          onStep: (direction) => setState(() => _quantity = stepQuantity(_quantity, direction) ?? _quantity),
          onText: () async {
            final typed = await askText(context, title: context.s.otherQuantity, label: context.s.quantity, text: _quantity);
            if (typed != null && typed.isNotEmpty) setState(() => _quantity = tidyQuantity(typed));
          },
        ),
        const SizedBox(height: 20),
        CategoryPicks(_category, onPick: (category) => setState(() => _category = category)),
        const SizedBox(height: 22),
        BigButton(
          context.s.add,
          onTap: name.isEmpty
              ? null
              : () {
                  final item = CatalogItem(id: newId(), localName: name, englishName: name, category: _category, quantity: _quantity);
                  ref.app.saveCatalogItem(item);
                  ref.putOnList(widget.month, item, quantity: _quantity);
                  Navigator.pop(context);
                },
        ),
      ],
    );
  }
}
