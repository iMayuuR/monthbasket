import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/catalog.dart';
import '../core/estimates.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'add_page.dart';
import 'ads.dart';
import 'drawings.dart';
import 'home.dart';
import 'item_sheet.dart';
import 'parts.dart';
import 'review.dart';
import 'share_list.dart';
import 'shelf.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Entries by aisle, in the order of a store.
List<(String, List<ListItem>)> byCategory(Iterable<ListItem> items) {
  final groups = <String, List<ListItem>>{};
  for (final item in items) {
    (groups[item.category] ??= []).add(item);
  }
  return [for (final name in sortCategories(groups.keys)) (name, groups[name]!)];
}

/// The List Maker's page: what the month will cost, and everything on its list.
class ListPage extends ConsumerWidget {
  const ListPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final month = ref.watch(monthProvider);
    final items = ref.watch(monthListProvider(month)).items;
    return MainPage(slivers: [
      if (items.isEmpty)
        SliverToBoxAdapter(child: _Fresh(month, key: ValueKey(month)))
      else ...[
        SliverToBoxAdapter(child: _Hero(month, items)),
        SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.only(top: 14), child: QuickAdd(month))),
        for (final (category, group) in byCategory(items)) ...[
          SliverToBoxAdapter(child: _CategoryTitle(category, group)),
          _Rows(month, group),
        ],
        const SliverToBoxAdapter(child: AdSlot()),
      ],
    ]);
  }
}

/// The big card: estimate, budget, and who is in the shop.
class _Hero extends ConsumerWidget {
  const _Hero(this.month, this.items);

  final String month;
  final List<ListItem> items;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final costs = ref.watch(costsProvider(month));
    final budget = ref.watch(monthListProvider(month)).budget;
    final shopping = ref.watch(appProvider.select((app) => [for (final id in app.shopping) ?app.member(id)]));
    final ink = c.accentInk;
    final amount = costs.paid ?? costs.estimated;
    final left = (budget ?? 0) - amount;
    final pictures = {for (final item in items.where((item) => !item.checked).followedBy(items)) artOf(item.key, item.category)};

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: c.accent, borderRadius: BorderRadius.circular(30)),
      child: Stack(
        children: [
          // A soft light behind the basket.
          PositionedDirectional(
            end: -90,
            top: -80,
            child: Container(
              width: 330,
              height: 330,
              decoration: BoxDecoration(shape: BoxShape.circle, gradient: RadialGradient(colors: [Colors.white.withValues(alpha: 0.3), Colors.white.withValues(alpha: 0)])),
            ),
          ),
          PositionedDirectional(end: 12, top: 14, child: BasketScene(pictures.toList(), size: 124, tick: c.accent)),
          Padding(
            padding: const EdgeInsets.fromLTRB(22, 20, 22, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 132),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(costs.paid == null ? s.estimated : s.paid, style: Type.label.copyWith(color: ink.withValues(alpha: 0.78))),
                      const SizedBox(height: 2),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: Rolling(amount, format: w.round, style: Type.display.copyWith(color: ink)),
                      ),
                      const SizedBox(height: 4),
                      Text(s.itemCount(items.length), style: Type.name.copyWith(color: ink)),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                if (budget != null)
                  Press(
                    onTap: () => editBudget(context, month),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Meter(budget <= 0 ? 1 : amount / budget, color: ink, track: ink.withValues(alpha: 0.2)),
                        const SizedBox(height: 9),
                        Row(
                          children: [
                            if (left < 0) Padding(padding: const EdgeInsetsDirectional.only(end: 7), child: Icon(LucideIcons.triangleAlert, size: 16, color: ink)),
                            Expanded(child: Text(left < 0 ? s.budgetOver(w.round(-left)) : s.budgetLeft(w.round(left)), style: Type.label.copyWith(color: ink))),
                            Text('${s.budget} ${w.round(budget)}', style: Type.label.copyWith(color: ink.withValues(alpha: 0.78))),
                          ],
                        ),
                      ],
                    ),
                  )
                else
                  Row(
                    children: [
                      _Chip(s.setBudget, icon: LucideIcons.target, color: ink, onTap: () => editBudget(context, month)),
                      const SizedBox(width: 8),
                      _Chip(s.share, icon: LucideIcons.share2, color: ink, onTap: () => shareList(context, ref, month)),
                    ],
                  ),
                if (shopping.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.fromLTRB(8, 7, 16, 7),
                    decoration: BoxDecoration(color: ink.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(99)),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Face(shopping.first.avatar, size: 30),
                        const SizedBox(width: 10),
                        Flexible(child: Text(s.isShopping(shopping.map((member) => member.name).join(', ')), style: Type.label.copyWith(color: ink))),
                        const SizedBox(width: 6),
                        LiveDot(color: ink),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip(this.text, {required this.icon, required this.color, required this.onTap});

  final String text;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Flexible(
        child: Press(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 42),
            padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 9),
            decoration: BoxDecoration(color: color.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(14)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 17, color: color),
                const SizedBox(width: 8),
                Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.label.copyWith(color: color))),
              ],
            ),
          ),
        ),
      );
}

/// Looks like a search field. It opens the add page, or listens, or takes a photo of a list.
class QuickAdd extends ConsumerWidget {
  const QuickAdd(this.month, {super.key});

  final String month;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.c;
    return Container(
      height: 58,
      padding: const EdgeInsetsDirectional.only(start: 18, end: 6),
      decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(20)),
      child: Row(
        children: [
          Expanded(
            child: Press(
              onTap: () => openAdd(context, month, typing: true),
              label: context.s.addItems,
              depth: 0.985,
              child: ExcludeSemantics(
                child: Row(
                  children: [
                    Icon(LucideIcons.search, size: 20, color: c.muted),
                    const SizedBox(width: 12),
                    Expanded(child: Text(context.s.quickAdd, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.body.copyWith(color: c.muted))),
                  ],
                ),
              ),
            ),
          ),
          RoundButton(LucideIcons.mic, label: context.s.speakList, onTap: () => speakList(context, ref, month), back: Colors.transparent),
          RoundButton(LucideIcons.camera, label: context.s.photoOfList, onTap: () => photoOfList(context, ref, month), back: Colors.transparent),
        ],
      ),
    );
  }
}

class _CategoryTitle extends ConsumerWidget {
  const _CategoryTitle(this.category, this.items);

  final String category;
  final List<ListItem> items;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final prices = ref.watch(pricesProvider);
    final total = items.fold<double>(0, (sum, item) => sum + item.estimate(prices).total);
    return SectionTitle(
      context.w.category(category),
      padding: const EdgeInsets.fromLTRB(6, 24, 6, 10),
      trailing: total > 0 ? Text(context.w.round(total)) : null,
    );
  }
}

class _Rows extends StatelessWidget {
  const _Rows(this.month, this.items);

  final String month;
  final List<ListItem> items;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return DecoratedSliver(
      decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(24)),
      sliver: SliverPadding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        sliver: SliverList.separated(
          itemCount: items.length,
          separatorBuilder: (_, _) => Padding(padding: const EdgeInsetsDirectional.only(start: 80), child: Divider(color: c.line)),
          itemBuilder: (context, i) => ItemRow(month, items[i], key: ValueKey(items[i].id)),
        ),
      ),
    );
  }
}

/// One thing on the list. Tap to change it, swipe to remove it.
class ItemRow extends ConsumerWidget {
  const ItemRow(this.month, this.item, {super.key});

  final String month;
  final ListItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final estimate = item.estimate(ref.watch(pricesProvider));
    final paid = ref.watch(costsProvider(month).select((costs) => costs.paidByItem[item.id]));
    final others = ref.watch(appProvider.select((app) => app.members.length > 1 ? app.member(item.addedBy) : null));
    final note = [if (item.missing) s.notInStore, item.note].where((text) => text.isNotEmpty).join(' · ');
    final done = item.checked;
    return Dismissible(
      key: ValueKey('swipe-${item.id}'),
      direction: DismissDirection.endToStart,
      onUpdate: (drag) {
        if (drag.reached != drag.previousReached) HapticFeedback.selectionClick();
      },
      onDismissed: (_) => ref.takeOff(context, month, item),
      background: Container(
        color: c.danger,
        alignment: AlignmentDirectional.centerEnd,
        padding: const EdgeInsets.symmetric(horizontal: 26),
        child: Icon(LucideIcons.trash2, color: c.bg),
      ),
      child: Press(
        onTap: () => showItem(context, month, item),
        depth: 0.985,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
          child: Row(
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  ItemTile(art: artOf(item.key, item.category), category: item.category, faded: done),
                  if (done)
                    PositionedDirectional(
                      end: -4,
                      bottom: -4,
                      child: Container(
                        padding: const EdgeInsets.all(4),
                        decoration: BoxDecoration(color: c.accent, shape: BoxShape.circle, border: Border.all(color: c.surface, width: 2.5)),
                        child: Icon(LucideIcons.check, size: 11, color: c.accentInk),
                      ),
                    )
                  else if (others != null)
                    PositionedDirectional(end: -5, bottom: -5, child: Face(others.avatar, size: 22, ring: c.surface)),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(w.name(item), maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.name.copyWith(color: done ? c.muted : c.ink, decoration: done ? TextDecoration.lineThrough : null, decorationColor: c.muted)),
                    const SizedBox(height: 3),
                    Text.rich(
                      TextSpan(children: [
                        TextSpan(text: w.quantity(item.quantity), style: Type.label.copyWith(color: done ? c.muted : c.ink.withValues(alpha: 0.82))),
                        if (note.isNotEmpty) TextSpan(text: '  ·  $note', style: TextStyle(color: item.missing ? c.danger : null)),
                      ]),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Type.small.copyWith(color: c.muted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              PriceTag(estimate, paid: paid),
            ],
          ),
        ),
      ),
    );
  }
}

/// What something costs, or cost. Rough guesses are paler than prices someone really paid.
class PriceTag extends StatelessWidget {
  const PriceTag(this.estimate, {super.key, this.paid, this.style});

  final Estimate estimate;
  final double? paid;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final style = this.style ?? Type.name;
    if (paid case final paid?) {
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(LucideIcons.receiptText, size: 14, color: c.accent),
          const SizedBox(width: 5),
          Text(context.w.money(paid), style: style.copyWith(color: c.accent)),
        ],
      );
    }
    if (estimate.source == EstimateSource.unknown) return Text('–', style: style.copyWith(color: c.muted));
    final sure = estimate.source == EstimateSource.bill || estimate.source == EstimateSource.typed;
    return Text('${sure ? '' : '~'}${context.w.round(estimate.total)}', style: style.copyWith(color: sure ? c.ink : c.muted));
  }
}

/// An empty month. Most homes buy nearly the same things, so that is one tap away.
class _Fresh extends ConsumerWidget {
  const _Fresh(this.month, {super.key});

  final String month;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (s, w) = (context.s, context.w);
    final lists = ref.watch(dataProvider.select((data) => data.months));
    final earlier = (lists.keys.where((key) => key.compareTo(month) < 0 && lists[key]!.items.isNotEmpty).toList()..sort()).lastOrNull;
    return Nothing(
      picture: const BasketScene(['rice', 'milk', 'tomato', 'tea', 'bath-soap'], size: 210, color: brandOrange, tick: Colors.white),
      title: s.emptyTitle(w.monthName(month)),
      text: s.emptyText,
      children: [
        if (earlier != null) ...[
          BigButton(
            '${s.copyMonth(w.monthName(earlier))} (${lists[earlier]!.items.length})',
            icon: LucideIcons.copy,
            onTap: () {
              HapticFeedback.mediumImpact();
              ref.app.addItems(month, [
                for (final item in lists[earlier]!.items)
                  ListItem({
                    for (final field in const ['catalogItemId', 'marathiName', 'name', 'category', 'quantity', 'note']) field: ?item.json[field],
                    'id': newId(),
                    'checked': false,
                    'addedAt': now().toUtc().toIso8601String(),
                    'addedBy': ?ref.read(appProvider).me,
                  }),
              ]);
            },
          ),
          const SizedBox(height: 10),
        ],
        BigButton(s.usualItems, tone: earlier == null ? Tone.strong : Tone.soft, icon: LucideIcons.sparkles, onTap: () => openAdd(context, month)),
        const SizedBox(height: 18),
        QuickAdd(month),
      ],
    );
  }
}

/// How much the family wants to spend this month.
Future<void> editBudget(BuildContext context, String month) => showSheet<void>(context, builder: (_) => _BudgetSheet(month));

class _BudgetSheet extends ConsumerStatefulWidget {
  const _BudgetSheet(this.month);

  final String month;

  @override
  ConsumerState<_BudgetSheet> createState() => _BudgetSheetState();
}

class _BudgetSheetState extends ConsumerState<_BudgetSheet> {
  late final _budget = ref.read(monthListProvider(widget.month)).budget;
  late final _amount = TextEditingController(text: _budget == null ? '' : '${_budget.round()}');

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  void _save(num? budget) {
    ref.app.setBudget(widget.month, budget);
    HapticFeedback.lightImpact();
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final w = context.w;
    final estimated = ref.watch(costsProvider(widget.month)).estimated;
    // Round amounts a little above the estimate.
    final step = estimated > 5000 ? 1000 : (estimated > 1000 ? 500 : 100);
    final first = (estimated / step).ceil() * step;
    final amount = num.tryParse(_amount.text.replaceAll(',', ''));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(context.s.budget, text: estimated > 0 ? '${context.s.estimated}: ${w.round(estimated)}' : null),
        Field(
          label: w.month(widget.month),
          controller: _amount,
          autofocus: true,
          keyboard: TextInputType.number,
          style: Type.title,
          formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(9)],
          prefix: w.symbol,
          onChanged: (_) => setState(() {}),
          onSubmitted: (_) => amount == null ? null : _save(amount),
        ),
        if (estimated > 0)
          Padding(
            padding: const EdgeInsets.only(bottom: 20),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (var i = 0; i < 3; i++)
                  Pick(w.round(first + i * step), on: amount == first + i * step, onTap: () => setState(() => _amount.text = '${first + i * step}')),
              ],
            ),
          ),
        BigButton(context.s.save, onTap: amount == null || amount <= 0 ? null : () => _save(amount)),
        if (_budget != null) ...[const SizedBox(height: 10), BigButton(context.s.remove, tone: Tone.plain, onTap: () => _save(null))],
      ],
    );
  }
}
