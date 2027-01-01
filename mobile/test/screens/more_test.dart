import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:monthbasket/core/catalog.dart';
import 'package:monthbasket/data/app.dart';
import 'package:monthbasket/ui/about.dart';
import 'package:monthbasket/ui/family_page.dart';
import 'package:monthbasket/ui/item_sheet.dart';
import 'package:monthbasket/ui/keys_sheet.dart';
import 'package:monthbasket/ui/language_sheet.dart';
import 'package:monthbasket/ui/list_page.dart';
import 'package:monthbasket/ui/months.dart';
import 'package:monthbasket/ui/review.dart';
import 'package:monthbasket/ui/role_page.dart';
import 'package:monthbasket/ui/theme.dart';
import 'package:monthbasket/ui/widgets.dart';

import 'data.dart';
import 'harness.dart';

/// The sheets and pages behind the main screens.
void main() {
  final full = {...savedFamily(extraMonths: earlier, bills: bills, budget: 7000), ...prefs()};
  const month = '2027-01';
  BuildContext inside(WidgetTester tester) => tester.element(find.byType(CustomScrollView).first);

  for (final theme in ['dark', 'light']) {
    final saved = {...full, ...prefs(theme: theme)};
    Future<void> sheet(WidgetTester tester, String name, void Function(BuildContext context) open) async {
      await tester.pumpWidget(const SizedBox());
      await openApp(tester, saved, scale: 1.5);
      open(inside(tester));
      await settle(tester);
      await shoot(tester, '$name-$theme');
    }

    testWidgets('sheets $theme', (tester) async {
      final container = await openApp(tester, saved);
      final list = container.read(monthListProvider(month)).items;
      await sheet(tester, 'months', chooseMonth);
      await sheet(tester, 'budget', (context) => editBudget(context, month));
      await sheet(tester, 'price', (context) => editPrice(context, month, list.first));
      await sheet(tester, 'ai-key', showAiKey);
      await sheet(tester, 'price-key', showPriceKey);
      await sheet(tester, 'store', editStore);
      await sheet(tester, 'language', chooseLanguage);
      await sheet(tester, 'second', chooseSecond);
      await sheet(tester, 'privacy', (context) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PrivacyPage())));
      await sheet(tester, 'review', (context) => reviewItems(context, month, [
            Draft(baseItem(1)!, quantity: '5 kg'),
            Draft(baseItem(900005)!, quantity: '500 gm'),
            Draft(baseItem(900116)!, quantity: '250 gm', sure: false),
            Draft(baseItem(900162)!, quantity: '4 pieces'),
          ]));
      await sheet(tester, 'sure', (context) => confirm(context, title: context.s.deleteBill, action: context.s.remove));
    });

    testWidgets('actions $theme', (tester) async {
      Future<void> tap(Finder what) async {
        await tester.tap(what.first);
        await settle(tester);
      }

      await openApp(tester, saved, scale: 1.5);
      await tap(find.byType(RoleSwitch));
      await shoot(tester, 'role-$theme');
      await tester.pumpWidget(const SizedBox());
      await openApp(tester, saved, scale: 1.5);
      await tap(find.byIcon(LucideIcons.users));
      await tap(find.byWidgetPredicate((widget) => widget is Press && widget.label == 'Scan this to join'));
      await shoot(tester, 'code-$theme');
      await tester.pumpWidget(const SizedBox());
      await openApp(tester, saved, scale: 1.5);
      await tap(find.byIcon(LucideIcons.plus));
      await tester.enterText(find.byType(TextField), 'kokum 200 g');
      await settle(tester);
      await shoot(tester, 'new-item-$theme');
      await tester.pumpWidget(const SizedBox());
      await openApp(tester, saved, scale: 1.5);
      await tap(find.byIcon(LucideIcons.chartColumn));
      for (var i = 0; i < 3; i++) {
        await tester.drag(find.byType(CustomScrollView).first, const Offset(0, -600));
        await settle(tester);
      }
      await shoot(tester, 'spending-3-$theme');
    });
  }
}
