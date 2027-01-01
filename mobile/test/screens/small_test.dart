import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import 'data.dart';
import 'harness.dart';

/// Pictures of the main screens on a small phone, in the languages and text size given with --dart-define.
const _only = String.fromEnvironment('ONLY', defaultValue: 'ta,or');
const _text = String.fromEnvironment('TEXT', defaultValue: '1');

void main() {
  for (final code in _only.split(',')) {
    testWidgets(code, (tester) async {
      Future<void> open(Map<String, Object?> saved) async {
        await tester.pumpWidget(const SizedBox());
        await openApp(tester, saved, size: const Size(360, 640), scale: 1.5, text: double.parse(_text));
      }

      Future<void> tap(Finder what) async {
        await tester.tap(what.first);
        await settle(tester);
      }

      final full = {...savedFamily(extraMonths: earlier, bills: bills, budget: 7000), ...prefs(language: code)};
      await open({...prefs(role: '', language: code)});
      await shoot(tester, '$code-welcome');
      await open(full);
      await shoot(tester, '$code-list');
      await tap(find.byIcon(LucideIcons.plus));
      await shoot(tester, '$code-add');
      await open(full);
      await tap(find.byIcon(LucideIcons.chartColumn));
      await shoot(tester, '$code-spending');
      await tap(find.byIcon(LucideIcons.users));
      await shoot(tester, '$code-family');
      await open({...savedFamily(items: shoppingList, extraMonths: earlier, bills: bills), ...prefs(role: 'shopper', language: code)});
      await shoot(tester, '$code-shop');
      await tap(find.byIcon(LucideIcons.receiptText));
      await tap(find.text('Reliance Smart'));
      await shoot(tester, '$code-bill');
    });
  }
}
