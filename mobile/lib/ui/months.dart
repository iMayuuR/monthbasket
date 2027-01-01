import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/months.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'theme.dart';
import 'widgets.dart';
import 'words.dart';

/// Every month with a list, and the next ones to write.
Future<void> chooseMonth(BuildContext context) => showSheet<void>(
      context,
      builder: (context) => Consumer(builder: (context, ref, _) {
        final (c, w) = (context.c, context.w);
        final shown = ref.watch(monthProvider);
        final lists = ref.watch(dataProvider.select((data) => data.months));
        final today = monthKey(now());
        final months = {
          nextMonth(today), today, shown, //
          for (final MapEntry(:key, :value) in lists.entries)
            if (value.items.isNotEmpty) key,
        }.toList()
          ..sort((a, b) => b.compareTo(a));
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetTitle(context.s.months),
            for (final month in months)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Press(
                  selected: month == shown,
                  onTap: () {
                    ref.read(monthProvider.notifier).show(month);
                    Navigator.pop(context);
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                    decoration: BoxDecoration(color: month == shown ? c.accentSoft : c.surface, borderRadius: BorderRadius.circular(20)),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(w.month(month), style: Type.name),
                              const SizedBox(height: 2),
                              Text(context.s.itemCount(lists[month]?.items.length ?? 0), style: Type.small.copyWith(color: c.muted)),
                            ],
                          ),
                        ),
                        if (lists[month]?.items.isNotEmpty ?? false) _Amount(month),
                        if (month == shown) Padding(padding: const EdgeInsetsDirectional.only(start: 12), child: Icon(LucideIcons.check, size: 20, color: c.accent)),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        );
      }),
    );

class _Amount extends ConsumerWidget {
  const _Amount(this.month);

  final String month;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final costs = ref.watch(costsProvider(month));
    final paid = costs.paid;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Text(context.w.round(paid ?? costs.estimated), style: Type.name),
        Text(paid == null ? context.s.estimated : context.s.paid, style: Type.small.copyWith(color: context.c.muted)),
      ],
    );
  }
}
