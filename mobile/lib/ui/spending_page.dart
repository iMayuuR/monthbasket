import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/quantity.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'ads.dart';
import 'bill_page.dart';
import 'bills_page.dart';
import 'drawings.dart';
import 'home.dart';
import 'list_page.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// What the month costs, how that compares, and which prices moved.
class SpendingPage extends ConsumerWidget {
  const SpendingPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final month = ref.watch(monthProvider);
    final list = ref.watch(monthListProvider(month));
    final bills = ref.watch(dataProvider.select((data) => data.bills)).values.where((bill) => bill.month == month).toList()..sort((a, b) => b.date.compareTo(a.date));
    final months = ref.watch(_chartMonthsProvider(month));
    final changes = ref.watch(priceChangesProvider);
    if (list.items.isEmpty && bills.isEmpty && months.length < 2) {
      return MainPage(slivers: [
        SliverToBoxAdapter(
          child: Nothing(
            picture: const BasketScene([], size: 190, color: brandOrange, tick: Colors.white),
            title: s.tabSpending,
            text: s.spendingEmpty,
            children: [BigButton(s.scanBill, icon: LucideIcons.scanLine, onTap: () => scanBill(context, month))],
          ),
        ),
      ]);
    }
    return MainPage(slivers: [
      SliverToBoxAdapter(child: _Summary(month)),
      if (months.length > 1) ...[
        SliverToBoxAdapter(child: SectionTitle(s.lastMonths)),
        SliverToBoxAdapter(child: Panel(child: MonthsChart(months, key: ValueKey(months.join())))),
      ],
      SliverToBoxAdapter(child: SectionTitle(s.byCategory)),
      SliverToBoxAdapter(child: _Categories(month)),
      if (changes.isNotEmpty) ...[
        SliverToBoxAdapter(child: SectionTitle(s.priceChanges)),
        SliverToBoxAdapter(
          child: Panel(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Column(
              children: [
                for (final (i, change) in changes.take(8).indexed) ...[
                  if (i > 0) Padding(padding: const EdgeInsetsDirectional.only(start: 74), child: Divider(color: context.c.line)),
                  _ChangeRow(change),
                ],
              ],
            ),
          ),
        ),
      ],
      SliverToBoxAdapter(child: SectionTitle(s.tabBills)),
      SliverList.list(children: [for (final bill in bills) BillRow(bill)]),
      SliverToBoxAdapter(
        child: BigButton(s.scanBill, tone: Tone.soft, icon: LucideIcons.scanLine, onTap: () => scanBill(context, month)),
      ),
      const SliverToBoxAdapter(child: AdSlot()),
    ]);
  }
}

/// Up to six months with something on them, oldest first, ending with the one on screen.
final _chartMonthsProvider = Provider.family<List<String>, String>((ref, month) {
  final data = ref.watch(dataProvider);
  final used = {
    for (final MapEntry(:key, :value) in data.months.entries)
      if (value.items.isNotEmpty) key,
    for (final bill in data.bills.values) bill.month,
  }.where((key) => key.compareTo(month) <= 0).toList()
    ..sort();
  return used.length > 6 ? used.sublist(used.length - 6) : used;
});

class _Summary extends ConsumerWidget {
  const _Summary(this.month);

  final String month;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final costs = ref.watch(costsProvider(month));
    final budget = ref.watch(monthListProvider(month)).budget;
    final paid = costs.paid;
    final spent = paid ?? costs.estimated;
    final saved = costs.matched.estimated - costs.matched.paid;
    final left = (budget ?? 0) - spent;
    return Panel(
      radius: 28,
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (paid != null) Expanded(child: _Figure(s.paid, paid, mark: c.paidBar)),
              Expanded(child: _Figure(s.estimated, costs.estimated, mark: c.estimate, small: paid != null)),
            ],
          ),
          if (costs.matched.count > 0 && saved.abs() >= 1)
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: Row(
                children: [
                  Icon(saved > 0 ? LucideIcons.trendingDown : LucideIcons.trendingUp, size: 18, color: saved > 0 ? c.accent : c.danger),
                  const SizedBox(width: 9),
                  Expanded(child: Text(saved > 0 ? s.lessThanExpected(w.round(saved)) : s.moreThanExpected(w.round(-saved)), style: Type.label)),
                ],
              ),
            ),
          const SizedBox(height: 18),
          if (budget != null)
            Press(
              onTap: () => editBudget(context, month),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Meter(budget <= 0 ? 1 : spent / budget, color: left < 0 ? c.danger : c.accent),
                  const SizedBox(height: 9),
                  Row(
                    children: [
                      Expanded(child: Text(left < 0 ? s.budgetOver(w.round(-left)) : s.budgetLeft(w.round(left)), style: Type.label.copyWith(color: left < 0 ? c.danger : c.ink))),
                      Text('${s.budget} ${w.round(budget)}', style: Type.label.copyWith(color: c.muted)),
                    ],
                  ),
                ],
              ),
            )
          else
            BigButton(s.setBudget, tone: Tone.soft, small: true, icon: LucideIcons.target, onTap: () => editBudget(context, month)),
        ],
      ),
    );
  }
}

class _Figure extends StatelessWidget {
  const _Figure(this.label, this.amount, {required this.mark, this.small = false});

  final String label;
  final double amount;
  final Color mark;
  final bool small;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _Key(label, mark),
          const SizedBox(height: 4),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Rolling(amount, format: context.w.round, style: small ? Type.title.copyWith(height: 44 / 28, color: context.c.muted) : Type.display),
          ),
        ],
      );
}

class _Key extends StatelessWidget {
  const _Key(this.label, this.color);

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(width: 10, height: 10, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3))),
          const SizedBox(width: 7),
          Flexible(child: Text(label, style: Type.label.copyWith(color: context.c.muted))),
        ],
      );
}

/// A round number of even steps that covers [most].
(double top, double step) chartScale(double most) {
  if (most <= 0) return (100, 50);
  final rough = most / 3;
  final size = pow(10, (log(rough) / ln10).floor()).toDouble();
  final step = [1, 2, 2.5, 5, 10].map((n) => n * size).firstWhere((step) => step >= rough - 1e-9);
  return ((most / step).ceil() * step, step);
}

/// Expected and paid, side by side for each month. A tap shows that month's amounts.
class MonthsChart extends ConsumerStatefulWidget {
  const MonthsChart(this.months, {super.key});

  final List<String> months;

  @override
  ConsumerState<MonthsChart> createState() => _MonthsChartState();
}

class _MonthsChartState extends ConsumerState<MonthsChart> {
  late int _shown = widget.months.length - 1;

  static const _height = 168.0;

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final costs = [for (final month in widget.months) ref.watch(costsProvider(month))];
    final (top, step) = chartScale(costs.expand((cost) => [cost.estimated, cost.paid ?? 0]).reduce(max));
    final short = NumberFormat.compact(locale: 'en_US');
    String tick(double amount) => top >= 10000 ? '${w.symbol}${short.format(amount)}' : w.round(amount);
    final shown = costs[_shown];
    final labelWidth = Type.tiny.fontSize! * 0.62 * tick(top).length + 10;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(w.month(widget.months[_shown]), style: Type.name),
        const SizedBox(height: 8),
        Wrap(
          spacing: 20,
          runSpacing: 6,
          children: [
            for (final (label, amount, color) in [(s.estimated, shown.estimated, c.estimate), (s.paid, shown.paid, c.paidBar)])
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _Key(label, color),
                  const SizedBox(width: 8),
                  Text(amount == null ? '–' : w.round(amount), style: Type.label),
                ],
              ),
          ],
        ),
        const SizedBox(height: 20),
        SizedBox(
          height: _height + 14 + MediaQuery.textScalerOf(context).scale(19),
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              for (var line = 0.0; line <= top + 0.1; line += step)
                PositionedDirectional(
                  start: 0,
                  end: 0,
                  top: _height * (1 - line / top) - 7,
                  child: Row(
                    children: [
                      SizedBox(width: labelWidth, child: Text(tick(line), maxLines: 1, style: Type.tiny.copyWith(fontWeight: FontWeight.w500, color: c.muted))),
                      Expanded(child: Container(height: 1, color: c.line)),
                    ],
                  ),
                ),
              PositionedDirectional(
                start: labelWidth,
                end: 0,
                top: 0,
                bottom: 0,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final (i, cost) in costs.indexed)
                      Expanded(
                        child: Semantics(
                          button: true,
                          selected: i == _shown,
                          label: '${w.month(widget.months[i])}. ${s.estimated} ${w.round(cost.estimated)}${cost.paid == null ? '' : ', ${s.paid} ${w.round(cost.paid!)}'}',
                          excludeSemantics: true,
                          child: GestureDetector(
                            behavior: HitTestBehavior.opaque,
                            onTap: () {
                              HapticFeedback.selectionClick();
                              setState(() => _shown = i);
                            },
                            child: AnimatedOpacity(
                              duration: Motion.quick,
                              opacity: i == _shown ? 1 : 0.55,
                              child: Column(
                                children: [
                                  SizedBox(
                                    height: _height,
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      children: [
                                        _Bar(cost.estimated / top * _height, c.estimate),
                                        if (cost.paid case final paid?) ...[const SizedBox(width: 2), _Bar(paid / top * _height, c.paidBar)],
                                      ],
                                    ),
                                  ),
                                  const SizedBox(height: 9),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 2),
                                    child: FittedBox(
                                      fit: BoxFit.scaleDown,
                                      child: Text(w.shortMonth(widget.months[i]), maxLines: 1, style: Type.small.copyWith(fontWeight: i == _shown ? FontWeight.w700 : null, color: i == _shown ? c.ink : c.muted)),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar(this.height, this.color);

  final double height;
  final Color color;

  @override
  Widget build(BuildContext context) => Flexible(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: height),
          duration: context.still ? Duration.zero : Motion.slow,
          curve: Motion.ease,
          builder: (context, shown, _) => Container(
            constraints: const BoxConstraints(maxWidth: 18),
            height: shown,
            decoration: BoxDecoration(color: color, borderRadius: const BorderRadius.vertical(top: Radius.circular(4))),
          ),
        ),
      );
}

/// One bar for each aisle: what was paid, or else what it should cost.
class _Categories extends ConsumerWidget {
  const _Categories(this.month);

  final String month;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, w) = (context.c, context.w);
    final costs = ref.watch(costsProvider(month));
    final prices = ref.watch(pricesProvider);
    final totals = <String, double>{};
    for (final item in ref.watch(monthListProvider(month)).items) {
      totals.update(item.category, (sum) => sum + (costs.paidByItem[item.id] ?? item.estimate(prices).total), ifAbsent: () => costs.paidByItem[item.id] ?? item.estimate(prices).total);
    }
    if (costs.extras.paid > 0) totals.update('Other', (sum) => sum + costs.extras.paid, ifAbsent: () => costs.extras.paid);
    final order = totals.keys.where((name) => totals[name]! > 0).toList()..sort((a, b) => totals[b]!.compareTo(totals[a]!));
    final most = order.isEmpty ? 1.0 : totals[order.first]!;
    return Panel(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 6),
      child: Column(
        children: [
          for (final name in order)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Row(
                children: [
                  Art(categoryArt(name), size: 30),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text(w.category(name), maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.label)),
                            const SizedBox(width: 10),
                            Text(w.round(totals[name]!), style: Type.label),
                          ],
                        ),
                        const SizedBox(height: 7),
                        Meter(totals[name]! / most, color: c.paidBar, track: Colors.transparent, height: 8),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// A price that moved between the last two times it was bought.
typedef PriceChange = ({String key, String localName, String englishName, num? catalogId, String category, double before, double now, PriceUnit unit, String since});

final priceChangesProvider = Provider<List<PriceChange>>((ref) {
  final learned = ref.watch(pricesProvider).learned;
  final names = <String, ({String local, String english, num? id, String category})>{
    for (final item in ref.watch(catalogProvider).reversed) item.key: (local: item.localName, english: item.englishName, id: item.id, category: item.category),
  };
  final changes = <PriceChange>[];
  for (final MapEntry(:key, :value) in learned.entries) {
    final [latest, ...earlier] = value.history;
    for (final (rate, unit) in [(latest.price.perBase, PriceUnit.kg), (latest.price.perSack, PriceUnit.sack), (latest.price.perBase == null ? latest.price.perPack : null, PriceUnit.piece)]) {
      if (rate == null) continue;
      final past = earlier
          .map((entry) => (date: entry.date, rate: switch (unit) { PriceUnit.sack => entry.price.perSack, PriceUnit.piece => entry.price.perBase == null ? entry.price.perPack : null, _ => entry.price.perBase }))
          .where((entry) => entry.rate != null && entry.date != latest.date)
          .firstOrNull;
      if (past == null || (rate - past.rate!).abs() / past.rate! < 0.01) continue;
      final name = names[key] ?? (local: '', english: key.replaceFirst('name:', ''), id: null, category: 'Other');
      changes.add((
        key: key, localName: name.local, englishName: name.english, catalogId: name.id, category: name.category, //
        before: past.rate!, now: rate, unit: unit, since: past.date,
      ));
    }
  }
  double size(PriceChange change) => ((change.now - change.before) / change.before).abs();
  return changes..sort((a, b) => size(b).compareTo(size(a)));
});

/// "169 > 155 per kg", with the arrow the way the language runs.
class FromTo extends StatelessWidget {
  const FromTo(this.before, this.after, {super.key});

  final String before;
  final String after;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(before, style: Type.small.copyWith(color: context.c.muted)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 5),
            child: Icon(Directionality.of(context) == TextDirection.rtl ? LucideIcons.arrowLeft : LucideIcons.arrowRight, size: 13, color: context.c.muted),
          ),
          Flexible(child: Text(after, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: context.c.ink, fontWeight: FontWeight.w600))),
        ],
      );
}

class _ChangeRow extends StatelessWidget {
  const _ChangeRow(this.change);

  final PriceChange change;

  @override
  Widget build(BuildContext context) {
    final (c, s, w) = (context.c, context.s, context.w);
    final up = change.now > change.before;
    final percent = ((change.now - change.before).abs() / change.before * 100).round();
    final name = w.name(ListItem({'catalogItemId': change.catalogId, 'marathiName': change.localName, 'name': change.englishName}));
    final litre = const {'Oils', 'Beverages'}.contains(change.category) && change.unit == PriceUnit.kg;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      child: Row(
        children: [
          ItemTile(art: artOf(change.key, change.category), category: change.category, size: 48),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.name),
                FromTo(w.money(change.before), s.perUnit(w.money(change.now), w.perUnit(litre ? PriceUnit.litre : change.unit))),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Semantics(
            label: '${up ? s.wentUp : s.wentDown} $percent%. ${s.since(w.monthName(change.since.substring(0, 7)))}',
            excludeSemantics: true,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(color: up ? c.dangerSoft : c.raised, borderRadius: BorderRadius.circular(11)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(up ? LucideIcons.arrowUp : LucideIcons.arrowDown, size: 14, color: up ? c.danger : c.ink),
                  const SizedBox(width: 3),
                  Text('$percent%', style: Type.label.copyWith(color: up ? c.danger : c.ink)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
