import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../core/estimates.dart';
import '../data/app.dart';
import '../data/models.dart';
import 'list_page.dart';
import 'theme.dart';
import 'words.dart';

/// The month's list as plain text, ready for WhatsApp.
String listAsText(Words w, String month, List<ListItem> items, Prices prices) {
  String line(ListItem item) => [
        '${item.checked ? '✓' : '•'} ${w.name(item)}',
        if (w.otherName(item) case final other?) ' ($other)',
        if (item.quantity.isNotEmpty) ' - ${w.quantity(item.quantity)}',
        if (item.note.isNotEmpty) ', ${item.note}',
      ].join();
  final total = items.fold<double>(0, (sum, item) => sum + item.estimate(prices).total);
  return [
    'MonthBasket, ${w.month(month)}',
    '',
    for (final (category, group) in byCategory(items)) ...['*${w.category(category)}*', ...group.map(line), ''],
    if (total > 0) '${w.s.estimated}: ${w.round(total)}',
  ].join('\n').trim();
}

Future<void> shareText(BuildContext context, String text) {
  // A tablet shows the share menu next to what was tapped.
  final box = context.findRenderObject() as RenderBox?;
  final origin = box == null || !box.hasSize ? null : box.localToGlobal(Offset.zero) & Size(max(1, box.size.width), max(1, box.size.height));
  return SharePlus.instance.share(ShareParams(text: text, sharePositionOrigin: origin));
}

Future<void> shareList(BuildContext context, WidgetRef ref, String month) =>
    shareText(context, listAsText(context.w, month, ref.read(monthListProvider(month)).items, ref.read(pricesProvider)));

Future<void> shareInvite(BuildContext context, String code, String link) => shareText(context, '${context.s.inviteText(code)}\n$link');
