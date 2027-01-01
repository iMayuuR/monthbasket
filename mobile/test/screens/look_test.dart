import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:monthbasket/data/app.dart';

import 'data.dart';
import 'harness.dart';

void main() {
  final full = {...savedFamily(extraMonths: earlier, bills: bills, budget: 7000), ...prefs()};
  Future<void> tap(WidgetTester tester, Finder what) async {
    await tester.tap(what.first);
    await settle(tester);
  }

  testWidgets('welcome', (tester) async {
    await openApp(tester, prefs(role: ''));
    await shoot(tester, 'welcome-dark');
    await tap(tester, find.text('Start a family'));
    await shoot(tester, 'start');
  });
  testWidgets('roles', (tester) async {
    await openApp(tester, {...savedFamily(), ...prefs(role: '')});
    await shoot(tester, 'roles');
  });
  testWidgets('list', (tester) async {
    await openApp(tester, full);
    await shoot(tester, 'list-dark');
    await tap(tester, find.text('Rice'));
    await shoot(tester, 'item');
    await tester.tapAt(const Offset(200, 60));
    await settle(tester);
    await tap(tester, find.byIcon(LucideIcons.plus));
    await shoot(tester, 'add');
    await tester.enterText(find.byType(TextField), '2 kg tandul');
    await settle(tester);
    await shoot(tester, 'add-search');
  });
  testWidgets('spending', (tester) async {
    await openApp(tester, full);
    await tap(tester, find.byIcon(LucideIcons.chartColumn));
    await shoot(tester, 'spending');
    await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -700));
    await settle(tester);
    await shoot(tester, 'spending-2');
    await tap(tester, find.byIcon(LucideIcons.users));
    await shoot(tester, 'family');
    await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -700));
    await settle(tester);
    await shoot(tester, 'family-2');
  });
  testWidgets('shop', (tester) async {
    await openApp(tester, {...savedFamily(items: shoppingList, extraMonths: earlier, bills: bills), ...prefs(role: 'shopper')});
    await shoot(tester, 'shop');
    await tap(tester, find.byIcon(LucideIcons.shoppingCart));
    await shoot(tester, 'cart');
    await tap(tester, find.byIcon(LucideIcons.receiptText));
    await shoot(tester, 'bills');
    await tap(tester, find.text('Reliance Smart'));
    await shoot(tester, 'bill');
  });
  testWidgets('fresh', (tester) async {
    await openApp(tester, {...savedFamily(items: [], extraMonths: earlier), ...prefs(theme: 'light')});
    await shoot(tester, 'fresh-light');
  });
  testWidgets('light', (tester) async {
    final container = await openApp(tester, {...savedFamily(extraMonths: earlier, bills: bills), ...prefs(theme: 'light')});
    await shoot(tester, 'list-light');
    expect(container.read(appProvider).phase, Phase.ready);
  });
}
