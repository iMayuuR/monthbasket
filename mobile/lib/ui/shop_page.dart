import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import '../data/models.dart';
import 'bill_page.dart';
import 'drawings.dart';
import 'home.dart';
import 'item_sheet.dart';
import 'list_page.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Tells the family that someone is in the shop, from the first thing in the cart until a while after the last.
final _trip = Provider<void Function(String? month)>((ref) {
  Timer? end;
  ref.onDispose(() => end?.cancel());
  return (month) {
    final app = ref.read(appProvider.notifier);
    end?.cancel();
    app.showShopping(month);
    if (month != null) end = Timer(const Duration(minutes: 40), () => app.showShopping(null));
  };
});

/// The Shopper's first page: what is still to buy, aisle by aisle, in big cards for one hand.
class ShopPage extends ConsumerWidget {
  const ShopPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final month = ref.watch(monthProvider);
    final items = ref.watch(monthListProvider(month)).items;
    final toBuy = items.where((item) => !item.checked);
    final missing = toBuy.where((item) => item.missing).toList();
    return MainPage(slivers: [
      if (items.isEmpty)
        SliverToBoxAdapter(
          child: Nothing(
            picture: const BasketScene([], size: 200, color: Color(0xFF7C5CD6), tick: Colors.white),
            title: s.nothingToBuy,
            text: s.nothingToBuyText(context.w.monthName(month)),
          ),
        )
      else if (toBuy.isEmpty)
        SliverToBoxAdapter(child: _AllDone(month))
      else ...[
        SliverToBoxAdapter(child: _Progress(month, items)),
        for (final (category, group) in byCategory(toBuy.where((item) => !item.missing))) ...[
          SliverToBoxAdapter(child: _Aisle(category, group.length)),
          SliverList.builder(itemCount: group.length, itemBuilder: (context, i) => _BuyCard(month, group[i], key: ValueKey(group[i].id))),
        ],
        if (missing.isNotEmpty) ...[
          SliverToBoxAdapter(child: SectionTitle(s.notInStore)),
          SliverList.builder(itemCount: missing.length, itemBuilder: (context, i) => _BuyCard(month, missing[i], key: ValueKey(missing[i].id))),
        ],
      ],
    ]);
  }
}

class _Aisle extends StatelessWidget {
  const _Aisle(this.category, this.count);

  final String category;
  final int count;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 24, 4, 10),
        child: Row(
          children: [
            Art(categoryArt(category), size: 26),
            const SizedBox(width: 10),
            Expanded(child: Semantics(header: true, child: Text(context.w.category(category), style: Type.heading))),
            Text('$count', style: Type.label.copyWith(color: context.c.muted)),
          ],
        ),
      );
}

class _Progress extends ConsumerWidget {
  const _Progress(this.month, this.items);

  final String month;
  final List<ListItem> items;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, w) = (context.c, context.w);
    final costs = ref.watch(costsProvider(month));
    final inCart = items.where((item) => item.checked).toList();
    final ink = c.accentInk;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: c.accent, borderRadius: BorderRadius.circular(28)),
      child: Stack(
        children: [
          PositionedDirectional(
            end: 14,
            top: 12,
            child: BasketScene({for (final item in inCart.reversed) artOf(item.key, item.category)}.toList(), size: 90, tick: inCart.length == items.length ? c.accent : null),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 104),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(context.s.cartProgress(inCart.length, items.length), style: Type.title.copyWith(fontSize: 24, height: 1.2, color: ink)),
                      const SizedBox(height: 6),
                      Text('~${w.round(costs.inCart)} / ${w.round(costs.inCart + costs.toBuy)}', style: Type.name.copyWith(color: ink.withValues(alpha: 0.8))),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                Meter(inCart.length / items.length, color: ink, track: ink.withValues(alpha: 0.2), height: 12),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// One thing to find. A tap puts it in the cart.
class _BuyCard extends ConsumerStatefulWidget {
  const _BuyCard(this.month, this.item, {super.key});

  final String month;
  final ListItem item;

  @override
  ConsumerState<_BuyCard> createState() => _BuyCardState();
}

class _BuyCardState extends ConsumerState<_BuyCard> {
  bool _picked = false;
  bool _gone = false;

  Future<void> _pick() async {
    if (_picked) return;
    HapticFeedback.mediumImpact();
    final (app, trip) = (ref.app, ref.read(_trip));
    if (!context.still) {
      setState(() => _picked = true);
      await Future<void>.delayed(const Duration(milliseconds: 260));
      if (mounted) setState(() => _gone = true);
      await Future<void>.delayed(const Duration(milliseconds: 200));
    }
    app.editItem(widget.month, widget.item, {'checked': true, 'missing': null});
    trip(widget.month);
  }

  Future<void> _more() => showSheet<void>(context, builder: (context) => _MoreSheet(widget.month, widget.item.id));

  @override
  Widget build(BuildContext context) {
    final (c, w, item) = (context.c, context.w, widget.item);
    final other = w.otherName(item);
    return AnimatedSize(
      duration: context.still ? Duration.zero : const Duration(milliseconds: 200),
      curve: Motion.ease,
      alignment: Alignment.topCenter,
      child: _gone
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Press(
                onTap: _pick,
                onLongPress: _more,
                depth: 0.98,
                child: AnimatedContainer(
                  duration: Motion.quick,
                  padding: const EdgeInsetsDirectional.only(start: 12, top: 12, bottom: 12, end: 14),
                  decoration: BoxDecoration(color: _picked ? c.accentSoft : c.surface, borderRadius: BorderRadius.circular(24)),
                  child: Row(
                    children: [
                      ItemTile(art: artOf(item.key, item.category), category: item.category, size: 72, faded: item.missing),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(w.name(item), maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.heading.copyWith(height: 1.2, color: item.missing ? c.muted : c.ink)),
                            if (other != null) Text(other, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.body.copyWith(color: c.muted)),
                            const SizedBox(height: 7),
                            Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                                  decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(11)),
                                  child: Text(w.quantity(item.quantity), style: Type.name.copyWith(fontWeight: FontWeight.w800, color: context.isDark ? Color.lerp(c.accent, c.ink, 0.35) : c.accent)),
                                ),
                                if (item.note.isNotEmpty) Text(item.note, style: Type.small.copyWith(color: c.ink)),
                              ],
                            ),
                          ],
                        ),
                      ),
                      RoundButton(LucideIcons.ellipsisVertical, label: context.s.edit, size: 40, back: Colors.transparent, front: c.muted, onTap: _more),
                      const SizedBox(width: 2),
                      AnimatedContainer(
                        duration: Motion.normal,
                        curve: Motion.pop,
                        width: 46,
                        height: 46,
                        decoration: BoxDecoration(color: _picked ? c.accent : Colors.transparent, shape: BoxShape.circle, border: Border.all(color: _picked ? c.accent : c.muted.withValues(alpha: 0.6), width: 2.5)),
                        child: AnimatedScale(scale: _picked ? 1 : 0, duration: Motion.normal, curve: Motion.pop, child: Icon(LucideIcons.check, size: 27, color: c.accentInk)),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}

/// For when the store has less, something else, or nothing.
class _MoreSheet extends ConsumerWidget {
  const _MoreSheet(this.month, this.id);

  final String month;
  final num id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final item = ref.watch(monthListProvider(month)).items.where((item) => item.id == id).firstOrNull;
    if (item == null) return const SizedBox(height: 120);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(context.w.name(item), text: context.w.otherName(item)),
        QuantityStepper(text: context.w.quantity(item.quantity), height: 58, onStep: (direction) => ref.step(context, month, item, direction)),
        const SizedBox(height: 16),
        RowGroup([
          if (!item.checked)
            RowButton(
              icon: item.missing ? LucideIcons.undo2 : LucideIcons.circleSlash,
              title: item.missing ? s.putBack : s.notInStore,
              onTap: () {
                ref.app.editItem(month, item, {'missing': item.missing ? null : true});
                Navigator.pop(context);
              },
            ),
          RowButton(icon: LucideIcons.tag, title: s.price, value: context.w.round(item.estimate(ref.watch(pricesProvider)).total), onTap: () => editPrice(context, month, item)),
          RowButton(icon: LucideIcons.messageSquareText, title: s.note, text: item.note.isEmpty ? null : item.note, onTap: () => editNote(context, month, item)),
        ]),
      ],
    );
  }
}

/// Everything found. Next comes the bill.
class _AllDone extends StatelessWidget {
  const _AllDone(this.month);

  final String month;

  @override
  Widget build(BuildContext context) => Stack(
        children: [
          Nothing(
            picture: const BasketScene(['tomato', 'milk', 'banana', 'bread', 'coriander-leaves'], size: 220, color: Color(0xFF7C5CD6), tick: Colors.white),
            title: context.s.allBought,
            text: context.s.allBoughtText,
            children: [
              BigButton(context.s.scanBill, icon: LucideIcons.scanLine, onTap: () => scanBill(context, month)),
              const SizedBox(height: 10),
              BigButton(context.s.typeBill, tone: Tone.soft, icon: LucideIcons.keyboard, onTap: () => openBill(context, month)),
            ],
          ),
          const Positioned.fill(child: Confetti()),
        ],
      );
}

/// What is in the cart, and what it should cost at the till.
class CartPage extends ConsumerWidget {
  const CartPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final month = ref.watch(monthProvider);
    final items = ref.watch(monthListProvider(month)).items.where((item) => item.checked).toList();
    final costs = ref.watch(costsProvider(month));
    final total = items.fold<double>(0, (sum, item) => sum + (costs.paidByItem[item.id] ?? item.estimate(ref.watch(pricesProvider)).total));
    return MainPage(slivers: [
      if (items.isEmpty)
        SliverToBoxAdapter(
          child: Nothing(picture: const BasketScene([], size: 200, color: Color(0xFF7C5CD6)), title: s.cartEmpty, text: s.cartEmptyText),
        )
      else ...[
        SliverToBoxAdapter(
          child: Panel(
            radius: 28,
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${s.inCart} · ${s.itemCount(items.length)}', style: Type.label.copyWith(color: c.muted)),
                const SizedBox(height: 2),
                Rolling(total, format: w.round, style: Type.display),
                const SizedBox(height: 18),
                BigButton(s.scanBill, icon: LucideIcons.scanLine, onTap: () => scanBill(context, month)),
              ],
            ),
          ),
        ),
        for (final (category, group) in byCategory(items)) ...[
          SliverToBoxAdapter(child: _Aisle(category, group.length)),
          DecoratedSliver(
            decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(24)),
            sliver: SliverPadding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              sliver: SliverList.separated(
                itemCount: group.length,
                separatorBuilder: (_, _) => Padding(padding: const EdgeInsetsDirectional.only(start: 80), child: Divider(color: c.line)),
                itemBuilder: (context, i) => _CartRow(month, group[i], key: ValueKey(group[i].id)),
              ),
            ),
          ),
        ],
      ],
    ]);
  }
}

class _CartRow extends ConsumerWidget {
  const _CartRow(this.month, this.item, {super.key});

  final String month;
  final ListItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, w) = (context.c, context.w);
    final paid = ref.watch(costsProvider(month).select((costs) => costs.paidByItem[item.id]));
    return Press(
      onTap: () => showSheet<void>(context, builder: (_) => _MoreSheet(month, item.id)),
      depth: 0.985,
      child: Padding(
        padding: const EdgeInsetsDirectional.only(start: 12, end: 6, top: 8, bottom: 8),
        child: Row(
          children: [
            ItemTile(art: artOf(item.key, item.category), category: item.category),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(w.name(item), maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.name),
                  Text(w.quantity(item.quantity), style: Type.small.copyWith(color: c.muted)),
                ],
              ),
            ),
            PriceTag(item.estimate(ref.watch(pricesProvider)), paid: paid),
            RoundButton(
              LucideIcons.undo2,
              label: context.s.putBack,
              size: 44,
              back: Colors.transparent,
              front: c.muted,
              onTap: () {
                HapticFeedback.lightImpact();
                ref.app.editItem(month, item, {'checked': false});
              },
            ),
          ],
        ),
      ),
    );
  }
}
