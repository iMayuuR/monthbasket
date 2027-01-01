import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import '../data/models.dart';
import 'bill_page.dart';
import 'home.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Every bill the family kept, newest month first.
class BillsPage extends ConsumerWidget {
  const BillsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final month = ref.watch(monthProvider);
    final bills = ref.watch(dataProvider.select((data) => data.bills)).values.toList()..sort((a, b) => b.date.compareTo(a.date));
    final months = {for (final bill in bills) bill.month}.toList()..sort((a, b) => b.compareTo(a));
    final buttons = Row(
      children: [
        Expanded(child: BigButton(s.scanBill, icon: LucideIcons.scanLine, onTap: () => scanBill(context, month))),
        const SizedBox(width: 10),
        Expanded(child: BigButton(s.typeBill, tone: Tone.soft, icon: LucideIcons.keyboard, onTap: () => openBill(context, month))),
      ],
    );
    return MainPage(slivers: [
      if (bills.isEmpty)
        SliverToBoxAdapter(
          child: Nothing(
            picture: const Art('category-other', size: 130),
            title: s.noBills,
            text: s.noBillsText,
            children: [buttons],
          ),
        )
      else ...[
        SliverToBoxAdapter(child: buttons),
        for (final key in months) ...[
          SliverToBoxAdapter(
            child: SectionTitle(w.month(key), trailing: Text(w.round(bills.where((bill) => bill.month == key).fold<num>(0, (sum, bill) => sum + bill.total)))),
          ),
          SliverList.list(children: [for (final bill in bills.where((bill) => bill.month == key)) BillRow(bill)]),
        ],
        SliverToBoxAdapter(child: SizedBox(height: 10, child: ColoredBox(color: c.bg))),
      ],
    ]);
  }
}

class BillRow extends StatelessWidget {
  const BillRow(this.bill, {super.key});

  final Bill bill;

  @override
  Widget build(BuildContext context) {
    final (c, w) = (context.c, context.w);
    final date = DateTime.tryParse(bill.date);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Press(
        onTap: () => openBill(context, bill.month, bill: bill),
        child: Panel(
          radius: 22,
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(16)),
                child: Icon(LucideIcons.receiptText, size: 22, color: c.accent),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(bill.store.isEmpty ? context.s.tabBills : bill.store, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.name),
                    Text(
                      [if (date != null) w.day(date), context.s.itemCount(bill.lines.length)].join(' · '),
                      style: Type.small.copyWith(color: c.muted),
                    ),
                  ],
                ),
              ),
              Text(w.round(bill.total), style: Type.heading),
            ],
          ),
        ),
      ),
    );
  }
}
